import {
  DEFAULT_LAYERS,
  DependencyConflict,
  Department,
  LayerConfig,
  MonthBucket,
  MonthlyCapacityPoint,
  PersonCapacity,
  Project,
  ScenarioView,
  TeamCapacity,
  getPersonResourceType,
  resolveLayerConfig
} from '../types/portfolio';
import {
  EffortCalcOptions,
  calculateMonthlySeries,
  computeAssignmentMonthlyShares,
  detectDependencyConflicts,
  getAssignedEffortSum,
  getEffectivePersonDepartmentId,
  getEffectiveTeams,
  getNetCapacity,
  getPersonNetCapacity,
  getProjectAssignmentsForMode,
  getProjectDatesForMode,
  getProjectLayerForMode,
  getProjectStatusForMode,
  getTeamDepartmentId,
  isProjectMandatory,
  round1
} from './capacityEngine';
import { triggerTextDownload } from './csvExporter';
import { computeProjectMonthlyShares } from './dateUtils';

export interface AnonymizedExportOptions {
  mode: ScenarioView;
  omitProjectTitles: boolean;
}

export type AnonymizedProjectStatus =
  | 'active'
  | 'paused'
  | 'stopped'
  | 'completed'
  | 'unscheduled';

export interface AnonymizedHeadcount {
  total: number;
  internal: number;
  external: number;
}

export interface AnonymizedResourceSplitPt {
  internal: number;
  external: number;
}

export interface AnonymizedSkillPool {
  skill: string;
  headcount: number;
  internal: number;
  external: number;
  netProjectPtPerMonth: number;
}

export interface AnonymizedMonthUtilization {
  monthKey: string;
  label: string;
  plannedPT: number;
  netCapacityPT: number;
  vacationPT: number;
  utilizationPct: number;
  isOverloaded: boolean;
}

export interface AnonymizedTeamCapacity {
  team: string;
  department: string | null;
  headcount: AnonymizedHeadcount;
  grossPtPerMonth: number;
  runPct: number;
  projectPct: number;
  netProjectPtPerMonth: number;
  netCapacityByResourceType: AnonymizedResourceSplitPt;
  skillPools: AnonymizedSkillPool[];
  monthlyUtilization: AnonymizedMonthUtilization[];
}

export interface AnonymizedDepartmentCapacity {
  department: string;
  teams: string[];
  headcount: AnonymizedHeadcount;
  grossPtPerMonth: number;
  runPct: number;
  projectPct: number;
  netProjectPtPerMonth: number;
  netCapacityByResourceType: AnonymizedResourceSplitPt;
  skillPools: AnonymizedSkillPool[];
  monthlyUtilization: AnonymizedMonthUtilization[];
}

export interface AnonymizedProjectTeamEffort {
  team: string;
  department: string | null;
  effortPT: number;
  monthlyPT: Record<string, number>;
}

export interface AnonymizedProjectDepartmentEffort {
  department: string;
  effortPT: number;
  monthlyPT: Record<string, number>;
}

export interface AnonymizedProjectEntry {
  key: string;
  title?: string;
  layer: string;
  teams: string[];
  departments: string[];
  status: AnonymizedProjectStatus;
  startDate: string | null;
  endDate: string | null;
  effortPT: number;
  effortByResourceType: AnonymizedResourceSplitPt;
  score: number | null;
  isMandatory: boolean;
  hardDeadline: string | null;
  exclusiveGroup: string | null;
  dependencies: string[];
  hasDependencyConflict: boolean;
  effortByTeam: AnonymizedProjectTeamEffort[];
  effortByDepartment: AnonymizedProjectDepartmentEffort[];
}

export interface AnonymizedPortfolioExport {
  meta: {
    exportType: 'anonymized_portfolio_plan';
    schemaVersion: 1;
    exportedAt: string;
    horizonMonths: 12 | 15 | 18;
    scenarioView: ScenarioView;
    omitProjectTitles: boolean;
    piiStripped: true;
  };
  capacities: {
    overallMonthlyUtilization: AnonymizedMonthUtilization[];
    departments: AnonymizedDepartmentCapacity[];
    teams: AnonymizedTeamCapacity[];
  };
  projects: AnonymizedProjectEntry[];
}

export interface BuildAnonymizedPlanExportParams {
  projects: Project[];
  departments: Department[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  layers?: LayerConfig[];
  months: MonthBucket[];
  horizonMonths: 12 | 15 | 18;
  options: AnonymizedExportOptions;
  conflictsMap?: Map<string, DependencyConflict[]>;
  calcOptions?: EffortCalcOptions;
}

function mapMonthlyPoints(
  points: MonthlyCapacityPoint[]
): AnonymizedMonthUtilization[] {
  return points.map((p) => ({
    monthKey: p.monthKey,
    label: p.label,
    plannedPT: round1(p.totalDemand),
    netCapacityPT: round1(p.netCapacity),
    vacationPT: round1(p.vacationPt ?? 0),
    utilizationPct: p.utilizationPct,
    isOverloaded: p.isOverloaded
  }));
}

function buildHeadcount(members: PersonCapacity[]): AnonymizedHeadcount {
  let internal = 0;
  let external = 0;
  for (const member of members) {
    if (getPersonResourceType(member) === 'external') {
      external += 1;
    } else {
      internal += 1;
    }
  }
  return {
    total: internal + external,
    internal,
    external
  };
}

function aggregateSkillPools(members: PersonCapacity[]): AnonymizedSkillPool[] {
  const poolMap = new Map<string, AnonymizedSkillPool>();

  for (const member of members) {
    const resourceType = getPersonResourceType(member);
    const personNet = getPersonNetCapacity(member);
    const seenForPerson = new Set<string>();

    const skills = Array.isArray(member.skills) ? member.skills : [];
    for (const rawSkill of skills) {
      const cleaned = (rawSkill || '').trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seenForPerson.has(key)) continue;
      seenForPerson.add(key);

      const existing = poolMap.get(key);
      if (existing) {
        existing.headcount += 1;
        if (resourceType === 'external') {
          existing.external += 1;
        } else {
          existing.internal += 1;
        }
        existing.netProjectPtPerMonth = round1(
          existing.netProjectPtPerMonth + personNet
        );
      } else {
        poolMap.set(key, {
          skill: cleaned,
          headcount: 1,
          internal: resourceType === 'internal' ? 1 : 0,
          external: resourceType === 'external' ? 1 : 0,
          netProjectPtPerMonth: round1(personNet)
        });
      }
    }
  }

  return Array.from(poolMap.values()).sort((a, b) => {
    if (b.headcount !== a.headcount) return b.headcount - a.headcount;
    return a.skill.localeCompare(b.skill, 'de');
  });
}

function getEffectiveTeamsForMode(
  project: Project,
  mode: ScenarioView
): string[] {
  if (mode === 'original') {
    if (project.originalTeams && project.originalTeams.length > 0) {
      return project.originalTeams;
    }
    return project.teams.length > 0 ? project.teams : ['Allgemein'];
  }
  return getEffectiveTeams(project);
}

function distributeEffortByMonth(
  effort: number,
  startDate: string | null,
  endDate: string | null,
  isActive: boolean,
  months: MonthBucket[],
  profile: Project['effortProfile'] = 'linear',
  calcOptions?: EffortCalcOptions
): Record<string, number> {
  const result: Record<string, number> = {};
  if (!isActive || !startDate || !endDate || effort <= 0) {
    return result;
  }

  const holidaysSet = calcOptions?.holidays
    ? calcOptions.holidays instanceof Set
      ? calcOptions.holidays
      : new Set(calcOptions.holidays)
    : undefined;

  const shares = computeProjectMonthlyShares({
    startDate,
    endDate,
    totalEffort: effort,
    months,
    holidays: holidaysSet,
    profile: profile ?? 'linear'
  });

  for (let i = 0; i < months.length; i++) {
    const monthlyShare = round1(shares[i]);
    if (monthlyShare > 0) {
      result[months[i].key] = monthlyShare;
    }
  }

  return result;
}

/**
 * Builds an anonymized, PII-free portfolio & capacity plan suitable for AI-assisted planning.
 * Strictly omits person names, person IDs, project leads, external vendor names, contract end dates,
 * free-text governance notes, Jira URLs, dataset/scenario names, and internal record IDs.
 */
export function buildAnonymizedPlanExport(
  params: BuildAnonymizedPlanExportParams
): AnonymizedPortfolioExport {
  const {
    projects,
    departments,
    teamCapacities,
    people,
    layers = DEFAULT_LAYERS,
    months,
    horizonMonths,
    options,
    calcOptions
  } = params;

  const mode = options.mode;
  const conflictsMap =
    params.conflictsMap ?? detectDependencyConflicts(projects, mode);

  const deptNameById = new Map<string, string>();
  departments.forEach((d) => {
    deptNameById.set(d.id, d.name);
  });

  const personById = new Map<string, PersonCapacity>();
  people.forEach((p) => {
    personById.set(p.id, p);
  });

  const teamConfigByName = new Map<string, TeamCapacity>();
  teamCapacities.forEach((t) => {
    teamConfigByName.set(t.teamName, t);
  });

  const resolveDeptName = (deptId: string | null | undefined): string | null => {
    if (!deptId) return null;
    return deptNameById.get(deptId) ?? null;
  };

  // Overall monthly utilization across the entire portfolio
  const overallMonthlyUtilization = mapMonthlyPoints(
    calculateMonthlySeries(
      projects,
      teamCapacities,
      months,
      'ALL',
      'ALL',
      mode,
      people,
      'ALL',
      'ALL',
      'ALL',
      layers,
      calcOptions
    )
  );

  // Collect all unique team names (teamCapacities order first, then alphabetical extras)
  const orderedTeams: string[] = [];
  const seenTeams = new Set<string>();
  const addTeamName = (name: string) => {
    const trimmed = (name || '').trim();
    if (!trimmed || seenTeams.has(trimmed)) return;
    seenTeams.add(trimmed);
    orderedTeams.push(trimmed);
  };

  teamCapacities.forEach((t) => addTeamName(t.teamName));

  const extraTeamNames = new Set<string>();
  people.forEach((p) => {
    const trimmed = (p.teamName || '').trim();
    if (trimmed && !seenTeams.has(trimmed)) extraTeamNames.add(trimmed);
  });
  projects.forEach((proj) => {
    getEffectiveTeamsForMode(proj, mode).forEach((t) => {
      const trimmed = (t || '').trim();
      if (trimmed && !seenTeams.has(trimmed)) extraTeamNames.add(trimmed);
    });
  });
  Array.from(extraTeamNames)
    .sort((a, b) => a.localeCompare(b, 'de'))
    .forEach(addTeamName);

  // Aggregated per-team capacities
  const teams: AnonymizedTeamCapacity[] = orderedTeams.map((teamName) => {
    const teamCfg = teamConfigByName.get(teamName);
    const members = people.filter((p) => p.teamName === teamName);
    const headcount = buildHeadcount(members);

    let grossPtPerMonth = 0;
    let internalNet = 0;
    let externalNet = 0;
    let netProjectPtPerMonth = 0;
    let runPct = 0;

    if (members.length > 0) {
      grossPtPerMonth = round1(
        members.reduce((sum, p) => sum + (p.grossCapacityPerMonth || 0), 0)
      );
      internalNet = round1(
        members
          .filter((p) => getPersonResourceType(p) === 'internal')
          .reduce((sum, p) => sum + getPersonNetCapacity(p), 0)
      );
      externalNet = round1(
        members
          .filter((p) => getPersonResourceType(p) === 'external')
          .reduce((sum, p) => sum + getPersonNetCapacity(p), 0)
      );
      netProjectPtPerMonth = round1(internalNet + externalNet);
      runPct =
        grossPtPerMonth > 0
          ? round1(
              Math.min(
                100,
                Math.max(
                  0,
                  ((grossPtPerMonth - netProjectPtPerMonth) / grossPtPerMonth) *
                    100
                )
              )
            )
          : round1(Math.min(100, Math.max(0, teamCfg?.runPct ?? 0)));
    } else if (teamCfg) {
      grossPtPerMonth = round1(teamCfg.grossCapacityPerMonth || 0);
      runPct = round1(Math.min(100, Math.max(0, teamCfg.runPct || 0)));
      netProjectPtPerMonth = getNetCapacity(teamCfg);
      internalNet = netProjectPtPerMonth;
      externalNet = 0;
    }

    const projectPct = round1(Math.max(0, 100 - runPct));

    return {
      team: teamName,
      department: resolveDeptName(teamCfg?.departmentId),
      headcount,
      grossPtPerMonth,
      runPct,
      projectPct,
      netProjectPtPerMonth,
      netCapacityByResourceType: {
        internal: internalNet,
        external: externalNet
      },
      skillPools: aggregateSkillPools(members),
      monthlyUtilization: mapMonthlyPoints(
        calculateMonthlySeries(
          projects,
          teamCapacities,
          months,
          teamName,
          'ALL',
          mode,
          people,
          'ALL',
          'ALL',
          'ALL',
          layers,
          calcOptions
        )
      )
    };
  });

  // Aggregated per-department capacities
  const departmentsSummary: AnonymizedDepartmentCapacity[] = departments.map(
    (dept) => {
      const deptTeams = teamCapacities.filter(
        (t) => t.departmentId === dept.id
      );
      const deptMembers = people.filter(
        (p) => getEffectivePersonDepartmentId(p, teamCapacities) === dept.id
      );
      const emptyDeptTeams = deptTeams.filter(
        (t) => !people.some((p) => p.teamName === t.teamName)
      );

      const headcount = buildHeadcount(deptMembers);
      const membersGross = deptMembers.reduce(
        (sum, p) => sum + (p.grossCapacityPerMonth || 0),
        0
      );
      const emptyTeamsGross = emptyDeptTeams.reduce(
        (sum, t) => sum + (t.grossCapacityPerMonth || 0),
        0
      );
      const grossPtPerMonth = round1(membersGross + emptyTeamsGross);

      const internalNetFromPeople = deptMembers
        .filter((p) => getPersonResourceType(p) === 'internal')
        .reduce((sum, p) => sum + getPersonNetCapacity(p), 0);
      const internalNetFromEmptyTeams = emptyDeptTeams.reduce(
        (sum, t) => sum + getNetCapacity(t),
        0
      );
      const internalNet = round1(
        internalNetFromPeople + internalNetFromEmptyTeams
      );
      const externalNet = round1(
        deptMembers
          .filter((p) => getPersonResourceType(p) === 'external')
          .reduce((sum, p) => sum + getPersonNetCapacity(p), 0)
      );
      const netProjectPtPerMonth = round1(internalNet + externalNet);

      const runPct =
        grossPtPerMonth > 0
          ? round1(
              Math.min(
                100,
                Math.max(
                  0,
                  ((grossPtPerMonth - netProjectPtPerMonth) / grossPtPerMonth) *
                    100
                )
              )
            )
          : 0;
      const projectPct = round1(Math.max(0, 100 - runPct));

      return {
        department: dept.name,
        teams: deptTeams.map((t) => t.teamName),
        headcount,
        grossPtPerMonth,
        runPct,
        projectPct,
        netProjectPtPerMonth,
        netCapacityByResourceType: {
          internal: internalNet,
          external: externalNet
        },
        skillPools: aggregateSkillPools(deptMembers),
        monthlyUtilization: mapMonthlyPoints(
          calculateMonthlySeries(
            projects,
            teamCapacities,
            months,
            'ALL',
            'ALL',
            mode,
            people,
            'ALL',
            'ALL',
            dept.id,
            layers,
            calcOptions
          )
        )
      };
    }
  );

  // Reduced project planning entries (strictly without person names/IDs or PL)
  const scopedProjects =
    mode === 'original' ? projects.filter((p) => !p.isWhatIf) : projects;
  const exportedProjects: AnonymizedProjectEntry[] = scopedProjects.map((project) => {
    const dates = getProjectDatesForMode(project, mode);
    const rawStatus = getProjectStatusForMode(project, mode);
    const status: AnonymizedProjectStatus =
      rawStatus === 'active' && (!dates.startDate || !dates.endDate)
        ? 'unscheduled'
        : rawStatus;
    const isActiveScheduled =
      status === 'active' && Boolean(dates.startDate) && Boolean(dates.endDate);

    const baseEffort = round1(
      mode === 'original'
        ? project.originalEffortDays ?? project.effortDays
        : project.effortDays
    );
    const effTeams = getEffectiveTeamsForMode(project, mode);
    const assignments = getProjectAssignmentsForMode(project, mode);
    const assignedSum = getAssignedEffortSum(assignments);

    const holidaysSet = calcOptions?.holidays
      ? calcOptions.holidays instanceof Set
        ? calcOptions.holidays
        : new Set(calcOptions.holidays)
      : undefined;

    const teamEffortMap = new Map<
      string,
      { team: string; department: string | null; effortPT: number; monthlyRaw: number[] }
    >();
    const deptEffortMap = new Map<
      string,
      { effortPT: number; monthlyRaw: number[] }
    >();
    let internalEffortPT = 0;
    let externalEffortPT = 0;

    const addTeamEffort = (
      teamName: string,
      deptName: string | null,
      amount: number,
      shares: number[]
    ) => {
      if (amount <= 0) return;
      const existing = teamEffortMap.get(teamName);
      if (existing) {
        existing.effortPT += amount;
        if (!existing.department && deptName) {
          existing.department = deptName;
        }
        for (let i = 0; i < months.length; i += 1) {
          existing.monthlyRaw[i] += shares[i] || 0;
        }
      } else {
        const monthlyRaw = months.map((_, i) => shares[i] || 0);
        teamEffortMap.set(teamName, {
          team: teamName,
          department: deptName,
          effortPT: amount,
          monthlyRaw
        });
      }
    };

    const addDeptEffort = (
      deptName: string | null,
      amount: number,
      shares: number[]
    ) => {
      if (!deptName || amount <= 0) return;
      const existing = deptEffortMap.get(deptName);
      if (existing) {
        existing.effortPT += amount;
        for (let i = 0; i < months.length; i += 1) {
          existing.monthlyRaw[i] += shares[i] || 0;
        }
      } else {
        deptEffortMap.set(deptName, {
          effortPT: amount,
          monthlyRaw: months.map((_, i) => shares[i] || 0)
        });
      }
    };

    for (const assignment of assignments) {
      const val = assignment.effortDays || 0;
      if (val <= 0) continue;
      const aShares = isActiveScheduled
        ? computeAssignmentMonthlyShares({
            assignment,
            projectStartDate: dates.startDate,
            projectEndDate: dates.endDate,
            projectEffortProfile: project.effortProfile,
            months,
            holidays: holidaysSet
          })
        : months.map(() => 0);

      const person = personById.get(assignment.personId);
      if (person) {
        const resType = getPersonResourceType(person);
        if (resType === 'external') {
          externalEffortPT += val;
        } else {
          internalEffortPT += val;
        }
        const deptName = resolveDeptName(
          getEffectivePersonDepartmentId(person, teamCapacities)
        );
        addTeamEffort(person.teamName, deptName, val, aShares);
        addDeptEffort(deptName, val, aShares);
      } else {
        // Fallback if a referenced person no longer exists: split across project teams without IDs
        internalEffortPT += val;
        const share = val / effTeams.length;
        const scaledShares = aShares.map((v) => v / effTeams.length);
        for (const teamName of effTeams) {
          const deptName = resolveDeptName(
            getTeamDepartmentId(teamName, teamCapacities)
          );
          addTeamEffort(teamName, deptName, share, scaledShares);
          addDeptEffort(deptName, share, scaledShares);
        }
      }
    }

    const unassigned = Math.max(0, round1(baseEffort - assignedSum));
    if (unassigned > 0) {
      internalEffortPT += unassigned;
      const share = unassigned / effTeams.length;
      const uMonthlyMap = distributeEffortByMonth(
        share,
        dates.startDate,
        dates.endDate,
        isActiveScheduled,
        months,
        project.effortProfile,
        calcOptions
      );
      const uShares = months.map((m) => uMonthlyMap[m.key] ?? 0);
      for (const teamName of effTeams) {
        const deptName = resolveDeptName(
          getTeamDepartmentId(teamName, teamCapacities)
        );
        addTeamEffort(teamName, deptName, share, uShares);
        addDeptEffort(deptName, share, uShares);
      }
    }

    const toMonthlyRecord = (arr: number[]): Record<string, number> => {
      const rec: Record<string, number> = {};
      for (let i = 0; i < months.length; i += 1) {
        const r = round1(arr[i]);
        if (r > 0) rec[months[i].key] = r;
      }
      return rec;
    };

    const effortPT = round1(Math.max(baseEffort, assignedSum));

    const effortByTeam: AnonymizedProjectTeamEffort[] = Array.from(
      teamEffortMap.values()
    )
      .map((entry) => ({
        team: entry.team,
        department: entry.department,
        effortPT: round1(entry.effortPT),
        monthlyPT: toMonthlyRecord(entry.monthlyRaw)
      }))
      .sort((a, b) => {
        if (b.effortPT !== a.effortPT) return b.effortPT - a.effortPT;
        return a.team.localeCompare(b.team, 'de');
      });

    const effortByDepartment: AnonymizedProjectDepartmentEffort[] = Array.from(
      deptEffortMap.entries()
    )
      .map(([department, entry]) => ({
        department,
        effortPT: round1(entry.effortPT),
        monthlyPT: toMonthlyRecord(entry.monthlyRaw)
      }))
      .sort((a, b) => {
        if (b.effortPT !== a.effortPT) return b.effortPT - a.effortPT;
        return a.department.localeCompare(b.department, 'de');
      });

    const projectTeams =
      effortByTeam.length > 0
        ? effortByTeam.map((item) => item.team)
        : effTeams.slice();

    const projectDepartments = effortByDepartment.map((item) => item.department);
    const layerLabel = resolveLayerConfig(
      getProjectLayerForMode(project, mode),
      layers
    ).label;
    const isMandatory = isProjectMandatory(project, layers, mode);
    const hardDeadline = project.hardDeadline?.trim() || null;
    const exclusiveGroup = project.exclusiveGroup?.trim() || null;
    const hasDependencyConflict = (conflictsMap.get(project.id)?.length ?? 0) > 0;

    return {
      key: project.key,
      ...(options.omitProjectTitles ? {} : { title: project.title }),
      layer: layerLabel,
      teams: projectTeams,
      departments: projectDepartments,
      status,
      startDate: dates.startDate,
      endDate: dates.endDate,
      effortPT,
      effortByResourceType: {
        internal: round1(internalEffortPT),
        external: round1(externalEffortPT)
      },
      score: project.score,
      isMandatory,
      hardDeadline,
      exclusiveGroup,
      dependencies: Array.isArray(project.dependencies)
        ? project.dependencies.slice()
        : [],
      hasDependencyConflict,
      effortByTeam,
      effortByDepartment
    };
  });

  return {
    meta: {
      exportType: 'anonymized_portfolio_plan',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      horizonMonths,
      scenarioView: mode,
      omitProjectTitles: options.omitProjectTitles,
      piiStripped: true
    },
    capacities: {
      overallMonthlyUtilization,
      departments: departmentsSummary,
      teams
    },
    projects: exportedProjects
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatNumberDe(value: number): string {
  return String(round1(value)).replace('.', ',');
}

function formatStatusLabelDe(status: AnonymizedProjectStatus): string {
  if (status === 'completed') return 'Abgeschlossen';
  if (status === 'stopped') return 'Gestoppt';
  if (status === 'paused') return 'Pausiert';
  if (status === 'unscheduled') return 'Ungeplant';
  return 'Aktiv';
}

export function generateAnonymizedPlanCsv(
  exported: AnonymizedPortfolioExport
): string {
  const includeTitle = !exported.meta.omitProjectTitles;

  const headers: string[] = ['Key'];
  if (includeTitle) headers.push('Titel');
  headers.push(
    'Layer',
    'Teams',
    'Abteilungen',
    'Status',
    'Start',
    'Ende',
    'Aufwand (PT)',
    'Score',
    'Pflicht (Mandatory)',
    'Harte Frist',
    'Entweder-oder-Gruppe',
    'Abhängigkeiten',
    'Abhängigkeitskonflikt',
    'Team-Aufwände (PT)'
  );

  const rows = exported.projects.map((p) => {
    const teamEffortsText = p.effortByTeam
      .map((t) => `${t.team} (${formatNumberDe(t.effortPT)} PT)`)
      .join(', ');

    const cells: Array<string | number> = [p.key];
    if (includeTitle) cells.push(p.title ?? '');
    cells.push(
      p.layer,
      p.teams.join(', '),
      p.departments.join(', '),
      formatStatusLabelDe(p.status),
      p.startDate ?? '',
      p.endDate ?? '',
      formatNumberDe(p.effortPT),
      p.score ?? '',
      p.isMandatory ? 'Ja' : 'Nein',
      p.hardDeadline ?? '',
      p.exclusiveGroup ?? '',
      p.dependencies.join(', '),
      p.hasDependencyConflict ? 'Ja' : 'Nein',
      teamEffortsText
    );
    return cells.map(escapeCsvCell).join(';');
  });

  return '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows].join('\r\n');
}

export function buildAnonymizedAiPrompt(
  exported: AnonymizedPortfolioExport
): string {
  const json = JSON.stringify(exported, null, 2);
  const scenarioLabel =
    exported.meta.scenarioView === 'original'
      ? 'Original (CSV-Stand)'
      : 'Simuliertes Szenario';

  return [
    'Du bist ein erfahrener IT-Portfolio-Manager und Kapazitätsplaner.',
    'Analysiere den folgenden anonymisierten Portfolio- und Kapazitätsplan (ohne Personenbezug) und schlage konkrete, umsetzbare Optimierungen zur Entlastung von Engpässen vor.',
    '',
    'Rahmenbedingungen & Feld-Erklärung:',
    `- Planungsstand: ${scenarioLabel} | Horizont: ${exported.meta.horizonMonths} Monate`,
    '- `capacities.overallMonthlyUtilization`, `departments`, `teams`: geplante PT (`plannedPT`), verfügbare Project-Kapazität nach Urlaubsabzug (`netCapacityPT`), geplante Abwesenheiten (`vacationPT`) und Auslastung (`utilizationPct`).',
    '- `skillPools`: verfügbare Kapazität je Skill auf Team-/Abteilungsebene (Intern/Extern aufgeteilt).',
    '- `isMandatory: true`: Pflichtprojekt — darf weder pausiert noch leichtfertig verschoben werden.',
    '- `hardDeadline`: harte Frist (YYYY-MM-DD) — das Projektende (`endDate`) darf diese Frist nicht überschreiten.',
    '- `exclusiveGroup`: Entweder-oder-Gruppe — Projekte mit derselben Gruppe sollten nicht parallel aktiv sein.',
    '- `dependencies`: Vorgänger-Ticket-Keys — ein Projekt sollte nicht vor Ende seiner Blocker starten.',
    '- `score`: Priorität (höher = wichtiger). Bei Engpässen bevorzugt Projekte mit niedrigem `score` und ohne `isMandatory` verschieben oder pausieren.',
    '',
    'Gewünschtes Ergebnis:',
    '1. Kurzdiagnose der größten Engpassmonate (Gesamt, Abteilungen, Teams, Urlaubseffekte).',
    '2. Konkrete Maßnahmenliste (Projekt-Key, Aktion: verschieben/pausieren/rebalancen, neuer Zeitraum, Begründung, betroffenes Team).',
    '3. Offene Risiken (Verletzung von `hardDeadline`, `dependencies`, `exclusiveGroup`, `skillPools`).',
    '4. Optional am Ende einen kompakten JSON-Vorschlag im Format `[{ "key": "...", "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD", "status": "active|paused", "reason": "..." }]` (direkt wieder importierbar unter Import / Export → KI-Vorschlag importieren).',
    '',
    'Datenbasis (JSON):',
    '```json',
    json,
    '```'
  ].join('\n');
}

export function exportAnonymizedPlanJson(
  exported: AnonymizedPortfolioExport
): string {
  const today = new Date().toISOString().slice(0, 10);
  const filename = `portfolio-plan-anonymized-${today}.json`;
  const json = JSON.stringify(exported, null, 2);
  triggerTextDownload(json, filename, 'application/json;charset=utf-8;');
  return filename;
}

export function exportAnonymizedPlanCsv(
  exported: AnonymizedPortfolioExport
): string {
  const today = new Date().toISOString().slice(0, 10);
  const filename = `portfolio-plan-anonymized-${today}.csv`;
  const csv = generateAnonymizedPlanCsv(exported);
  triggerTextDownload(csv, filename, 'text/csv;charset=utf-8;');
  return filename;
}
