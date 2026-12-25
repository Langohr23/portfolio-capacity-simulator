import {
  LayerConfig,
  MonthBucket,
  MonthlyCapacityPoint,
  PersonCapacity,
  PortfolioLayer,
  Project,
  ResourceTypeFilter,
  TeamCapacity,
  UNASSIGNED_DEPARTMENT_ID
} from '../types/portfolio';
import {
  EffortCalcOptions,
  calculateMonthlySeries,
  cloneAssignment,
  getEffectiveTeams,
  getProjectAssignmentsForMode,
  getUnassignedProjectEffort,
  isProjectMandatory,
  round1,
  shiftAssignmentsWithProject
} from './capacityEngine';
import { addMonthsISO, computeExactMonthShift, formatDateDE } from './dateUtils';
import { buildDependencyGraph, previewCascadeForShift } from './dependencyEngine';

export type LevelingActionKind = 'shift' | 'pause';

export interface LevelingOptions {
  maxShiftMonths: number;
  allowPauseFallback: boolean;
  maxUtilizationPct: number;
}

export interface LevelingCascadeItem {
  projectId: string;
  key: string;
  oldStartDate: string;
  oldEndDate: string;
  newStartDate: string;
  newEndDate: string;
}

export interface LevelingProposal {
  projectId: string;
  key: string;
  title: string;
  score: number | null;
  effortDays: number;
  action: LevelingActionKind;
  shiftDeltaMonths?: number;
  oldStartDate: string;
  oldEndDate: string;
  newStartDate: string | null;
  newEndDate: string | null;
  cascadedChanges: LevelingCascadeItem[];
  cascadedKeys: string[];
  overloadReductionPt: number;
  reason: string;
}

export interface LevelingResult {
  proposals: LevelingProposal[];
  skippedProtectedCount: number;
  initialOverloadedMonthsCount: number;
  projectedOverloadedMonthsCount: number;
  initialPeakUtilizationPct: number;
  projectedPeakUtilizationPct: number;
  initialOverloadPt: number;
  projectedOverloadPt: number;
  projectedProjects: Project[];
}

export interface ComputeAutoLevelingParams {
  projects: Project[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  months: MonthBucket[];
  layers: LayerConfig[];
  teamFilter?: string;
  layerFilter?: PortfolioLayer | 'ALL';
  personFilter?: string;
  resourceTypeFilter?: ResourceTypeFilter;
  departmentFilter?: string;
  calcOptions?: EffortCalcOptions;
  options?: Partial<LevelingOptions>;
}

const DEFAULT_LEVELING_OPTIONS: LevelingOptions = {
  maxShiftMonths: 6,
  allowPauseFallback: true,
  maxUtilizationPct: 100
};

function evaluateSeriesMetrics(
  series: MonthlyCapacityPoint[],
  maxUtilizationPct: number
): {
  overloadedMonthKeys: Set<string>;
  overloadedMonthsCount: number;
  peakUtilizationPct: number;
  totalOverloadPt: number;
} {
  const overloadedMonthKeys = new Set<string>();
  let peakUtilizationPct = 0;
  let totalOverloadPt = 0;

  for (const pt of series) {
    if (pt.utilizationPct > peakUtilizationPct) {
      peakUtilizationPct = pt.utilizationPct;
    }
    const allowedCap = pt.netCapacity * (maxUtilizationPct / 100);
    const excess = pt.totalDemand - allowedCap;
    if (excess > 0.05) {
      overloadedMonthKeys.add(pt.monthKey);
      totalOverloadPt += excess;
    }
  }

  return {
    overloadedMonthKeys,
    overloadedMonthsCount: overloadedMonthKeys.size,
    peakUtilizationPct: Math.round(peakUtilizationPct),
    totalOverloadPt: round1(totalOverloadPt)
  };
}

function projectOverlapsMonths(
  project: Project,
  months: MonthBucket[],
  monthKeys: Set<string>
): boolean {
  if (!project.startDate || !project.endDate || monthKeys.size === 0) {
    return false;
  }
  for (const m of months) {
    if (!monthKeys.has(m.key)) continue;
    if (project.startDate <= m.endIso && project.endDate >= m.startIso) {
      return true;
    }
  }
  return false;
}

function matchesScopeFilters(
  project: Project,
  peopleById: Map<string, PersonCapacity>,
  teamFilter: string,
  layerFilter: PortfolioLayer | 'ALL',
  personFilter: string,
  resourceTypeFilter: ResourceTypeFilter,
  departmentFilter: string,
  teamCapacities: TeamCapacity[]
): boolean {
  if (layerFilter !== 'ALL' && project.layer !== layerFilter) {
    return false;
  }

  const assignments = getProjectAssignmentsForMode(project, 'simulated');

  if (personFilter !== 'ALL' && personFilter !== 'UNASSIGNED') {
    if (!assignments.some((a) => a.personId === personFilter && a.effortDays > 0)) {
      return false;
    }
    if (resourceTypeFilter !== 'ALL') {
      const target = peopleById.get(personFilter);
      const rType = target?.resourceType === 'external' ? 'external' : 'internal';
      if (rType !== resourceTypeFilter) return false;
    }
    return true;
  }

  if (personFilter === 'UNASSIGNED') {
    if (resourceTypeFilter === 'external') return false;
    if (getUnassignedProjectEffort(project, 'simulated') <= 0.1) return false;
  }

  if (teamFilter !== 'ALL') {
    const teamMatches =
      getEffectiveTeams(project, 'simulated').includes(teamFilter) ||
      assignments.some((a) => {
        const person = peopleById.get(a.personId);
        return person?.teamName === teamFilter && a.effortDays > 0;
      });
    if (!teamMatches) return false;
  }

  if (departmentFilter !== 'ALL') {
    const teamDeptMap = new Map<string, string | null>();
    teamCapacities.forEach((t) =>
      teamDeptMap.set(t.teamName, t.departmentId ?? null)
    );
    const matchesDept = (deptId: string | null) =>
      departmentFilter === UNASSIGNED_DEPARTMENT_ID
        ? deptId === null
        : deptId === departmentFilter;
    const deptMatches =
      getEffectiveTeams(project, 'simulated').some((t) =>
        matchesDept(teamDeptMap.get(t) ?? null)
      ) ||
      assignments.some((a) => {
        const person = peopleById.get(a.personId);
        if (!person || a.effortDays <= 0) return false;
        const pDept =
          person.departmentId ?? teamDeptMap.get(person.teamName) ?? null;
        return matchesDept(pDept);
      });
    if (!deptMatches) return false;
  }

  if (resourceTypeFilter !== 'ALL') {
    const hasMatchingResource =
      assignments.some((a) => {
        const person = peopleById.get(a.personId);
        const rType =
          person?.resourceType === 'external' ? 'external' : 'internal';
        return rType === resourceTypeFilter && a.effortDays > 0;
      }) ||
      (resourceTypeFilter === 'internal' &&
        getUnassignedProjectEffort(project, 'simulated') > 0.1);
    if (!hasMatchingResource) return false;
  }

  return true;
}

function cloneProject(p: Project): Project {
  return {
    ...p,
    teams: [...p.teams],
    originalTeams: p.originalTeams ? [...p.originalTeams] : undefined,
    assignments: (p.assignments || []).map(cloneAssignment),
    originalAssignments: (p.originalAssignments || []).map(cloneAssignment),
    dependencies: [...p.dependencies],
    requiredSkills: p.requiredSkills ? [...p.requiredSkills] : undefined
  };
}

function applyShiftToProjects(
  projects: Project[],
  projectId: string,
  newStartDate: string,
  newEndDate: string,
  cascadedChanges: LevelingCascadeItem[]
): Project[] {
  const cascadeById = new Map<string, LevelingCascadeItem>();
  cascadedChanges.forEach((c) => cascadeById.set(c.projectId, c));

  return projects.map((p) => {
    if (p.id === projectId) {
      const shiftMonths = !p.wasUnscheduled
        ? computeExactMonthShift(
            p.originalStartDate,
            p.originalEndDate,
            newStartDate,
            newEndDate
          ) ?? 0
        : 0;
      return {
        ...p,
        startDate: newStartDate,
        endDate: newEndDate,
        shiftMonths,
        assignments: shiftAssignmentsWithProject(
          p.assignments,
          p.startDate,
          p.endDate,
          newStartDate,
          newEndDate
        )
      };
    }
    const ch = cascadeById.get(p.id);
    if (!ch) return p;
    const shiftMonths = !p.wasUnscheduled
      ? computeExactMonthShift(
          p.originalStartDate,
          p.originalEndDate,
          ch.newStartDate,
          ch.newEndDate
        ) ?? 0
      : 0;
    return {
      ...p,
      startDate: ch.newStartDate,
      endDate: ch.newEndDate,
      shiftMonths,
      assignments: shiftAssignmentsWithProject(
        p.assignments,
        p.startDate,
        p.endDate,
        ch.newStartDate,
        ch.newEndDate
      )
    };
  });
}

export function applyLevelingProposals(
  projects: Project[],
  selectedProposals: LevelingProposal[]
): Project[] {
  let working = projects.map(cloneProject);

  for (const prop of selectedProposals) {
    if (prop.action === 'shift' && prop.newStartDate && prop.newEndDate) {
      working = applyShiftToProjects(
        working,
        prop.projectId,
        prop.newStartDate,
        prop.newEndDate,
        prop.cascadedChanges
      );
    } else if (prop.action === 'pause') {
      working = working.map((p) =>
        p.id === prop.projectId ? { ...p, status: 'paused' } : p
      );
    }
  }

  return working;
}

export function computeAutoLevelingProposals(
  params: ComputeAutoLevelingParams
): LevelingResult {
  const {
    projects,
    teamCapacities,
    people,
    months,
    layers,
    teamFilter = 'ALL',
    layerFilter = 'ALL',
    personFilter = 'ALL',
    resourceTypeFilter = 'ALL',
    departmentFilter = 'ALL',
    calcOptions
  } = params;

  const opts: LevelingOptions = {
    ...DEFAULT_LEVELING_OPTIONS,
    ...params.options
  };

  const peopleById = new Map<string, PersonCapacity>();
  people.forEach((p) => peopleById.set(p.id, p));

  const calcMetrics = (projectList: Project[]) => {
    const series = calculateMonthlySeries(
      projectList,
      teamCapacities,
      months,
      teamFilter,
      layerFilter,
      'simulated',
      people,
      personFilter,
      resourceTypeFilter,
      departmentFilter,
      layers,
      calcOptions
    );
    return evaluateSeriesMetrics(series, opts.maxUtilizationPct);
  };

  let workingProjects = projects.map(cloneProject);
  const initialMetrics = calcMetrics(workingProjects);
  let currentMetrics = initialMetrics;

  const proposals: LevelingProposal[] = [];
  const processedIds = new Set<string>();

  const scopedActiveProjects = workingProjects.filter(
    (p) =>
      p.status === 'active' &&
      Boolean(p.startDate && p.endDate) &&
      matchesScopeFilters(
        p,
        peopleById,
        teamFilter,
        layerFilter,
        personFilter,
        resourceTypeFilter,
        departmentFilter,
        teamCapacities
      )
  );

  let skippedProtectedCount = 0;
  const candidateIds = scopedActiveProjects
    .filter((p) => {
      if (isProjectMandatory(p, layers, 'simulated')) {
        skippedProtectedCount += 1;
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const sa = a.score ?? 0;
      const sb = b.score ?? 0;
      if (sa !== sb) return sa - sb;
      if (b.effortDays !== a.effortDays) return b.effortDays - a.effortDays;
      return a.key.localeCompare(b.key);
    })
    .map((p) => p.id);

  const maxIterations = Math.max(20, candidateIds.length * 2);
  let iterations = 0;

  while (currentMetrics.totalOverloadPt > 0.1 && iterations < maxIterations) {
    iterations += 1;
    let madeProgress = false;

    for (const candidateId of candidateIds) {
      if (processedIds.has(candidateId)) continue;
      if (currentMetrics.totalOverloadPt <= 0.1) break;

      const candidate = workingProjects.find((p) => p.id === candidateId);
      if (
        !candidate ||
        candidate.status !== 'active' ||
        !candidate.startDate ||
        !candidate.endDate
      ) {
        processedIds.add(candidateId);
        continue;
      }

      if (!projectOverlapsMonths(candidate, months, currentMetrics.overloadedMonthKeys)) {
        continue;
      }

      let bestShift: {
        delta: number;
        newStart: string;
        newEnd: string;
        cascadedChanges: LevelingCascadeItem[];
        gain: number;
        trialProjects: Project[];
        trialMetrics: ReturnType<typeof evaluateSeriesMetrics>;
      } | null = null;

      for (let delta = 1; delta <= opts.maxShiftMonths; delta += 1) {
        const candStart = addMonthsISO(candidate.startDate, delta);
        const candEnd = addMonthsISO(candidate.endDate, delta);

        if (candidate.hardDeadline && candEnd > candidate.hardDeadline) {
          break;
        }

        const cascade = previewCascadeForShift(
          workingProjects,
          candidate.id,
          candStart,
          candEnd,
          layers,
          'months'
        );

        const violatesConstraint = cascade.changes.some(
          (ch) => ch.isMandatory || ch.exceedsHardDeadline
        );
        if (violatesConstraint) {
          continue;
        }

        const cascadedChanges: LevelingCascadeItem[] = cascade.changes.map(
          (ch) => ({
            projectId: ch.projectId,
            key: ch.key,
            oldStartDate: ch.oldStartDate,
            oldEndDate: ch.oldEndDate,
            newStartDate: ch.newStartDate,
            newEndDate: ch.newEndDate
          })
        );

        const trialProjects = applyShiftToProjects(
          workingProjects,
          candidate.id,
          candStart,
          candEnd,
          cascadedChanges
        );
        const trialMetrics = calcMetrics(trialProjects);
        const gain = round1(
          currentMetrics.totalOverloadPt - trialMetrics.totalOverloadPt
        );

        if (gain > 0.2) {
          if (
            !bestShift ||
            gain > bestShift.gain + 0.05 ||
            (Math.abs(gain - bestShift.gain) <= 0.05 && delta < bestShift.delta)
          ) {
            bestShift = {
              delta,
              newStart: candStart,
              newEnd: candEnd,
              cascadedChanges,
              gain,
              trialProjects,
              trialMetrics
            };
          }
        }
      }

      if (bestShift) {
        const cascadeInfo =
          bestShift.cascadedChanges.length > 0
            ? ` (inkl. Nachziehen: ${bestShift.cascadedChanges
                .map((c) => c.key)
                .join(', ')})`
            : '';
        proposals.push({
          projectId: candidate.id,
          key: candidate.key,
          title: candidate.title,
          score: candidate.score ?? null,
          effortDays: candidate.effortDays,
          action: 'shift',
          shiftDeltaMonths: bestShift.delta,
          oldStartDate: candidate.startDate,
          oldEndDate: candidate.endDate,
          newStartDate: bestShift.newStart,
          newEndDate: bestShift.newEnd,
          cascadedChanges: bestShift.cascadedChanges,
          cascadedKeys: bestShift.cascadedChanges.map((c) => c.key),
          overloadReductionPt: bestShift.gain,
          reason: `Score ${candidate.score ?? 0}, um +${
            bestShift.delta
          } Mon. verschoben (${formatDateDE(candidate.startDate)} → ${formatDateDE(
            bestShift.newStart
          )})${cascadeInfo}. Reduziert Überlast um ${bestShift.gain} PT.`
        });
        workingProjects = bestShift.trialProjects;
        currentMetrics = bestShift.trialMetrics;
        processedIds.add(candidate.id);
        bestShift.cascadedChanges.forEach((c) => processedIds.add(c.projectId));
        madeProgress = true;
        break;
      }

      if (opts.allowPauseFallback) {
        const { dependentsByKey } = buildDependencyGraph(workingProjects);
        const activeDependents = (
          dependentsByKey.get(candidate.key.toUpperCase()) || []
        ).filter((dep) => dep.status === 'active');

        if (activeDependents.length === 0) {
          const trialProjects = workingProjects.map((p) =>
            p.id === candidate.id ? { ...p, status: 'paused' as const } : p
          );
          const trialMetrics = calcMetrics(trialProjects);
          const gain = round1(
            currentMetrics.totalOverloadPt - trialMetrics.totalOverloadPt
          );
          if (gain > 0.2) {
            const deadlineNote = candidate.hardDeadline
              ? ` (Verschiebung blockiert durch Frist ${formatDateDE(
                  candidate.hardDeadline
                )})`
              : '';
            proposals.push({
              projectId: candidate.id,
              key: candidate.key,
              title: candidate.title,
              score: candidate.score ?? null,
              effortDays: candidate.effortDays,
              action: 'pause',
              oldStartDate: candidate.startDate,
              oldEndDate: candidate.endDate,
              newStartDate: null,
              newEndDate: null,
              cascadedChanges: [],
              cascadedKeys: [],
              overloadReductionPt: gain,
              reason: `Score ${candidate.score ?? 0}, ohne aktive Nachfolger pausiert${deadlineNote}. Reduziert Überlast um ${gain} PT.`
            });
            workingProjects = trialProjects;
            currentMetrics = trialMetrics;
            processedIds.add(candidate.id);
            madeProgress = true;
            break;
          }
        }
      }

      processedIds.add(candidate.id);
    }

    if (!madeProgress) break;
  }

  return {
    proposals,
    skippedProtectedCount,
    initialOverloadedMonthsCount: initialMetrics.overloadedMonthsCount,
    projectedOverloadedMonthsCount: currentMetrics.overloadedMonthsCount,
    initialPeakUtilizationPct: initialMetrics.peakUtilizationPct,
    projectedPeakUtilizationPct: currentMetrics.peakUtilizationPct,
    initialOverloadPt: initialMetrics.totalOverloadPt,
    projectedOverloadPt: currentMetrics.totalOverloadPt,
    projectedProjects: workingProjects
  };
}
