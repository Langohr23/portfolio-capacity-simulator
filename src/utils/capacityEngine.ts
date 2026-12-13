import {
  DependencyConflict,
  MonthBucket,
  MonthlyCapacityPoint,
  PORTFOLIO_LAYERS,
  PortfolioKpis,
  PortfolioLayer,
  Project,
  ScenarioView,
  TeamCapacity
} from '../types/portfolio';
import {
  diffDaysInclusive,
  formatDateDE,
  getNextQuarterInfo
} from './dateUtils';

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function getNetCapacity(team: TeamCapacity): number {
  const combinedDeduction = Math.min(
    100,
    Math.max(0, team.runCompliancePct + team.techDebtPct)
  );
  return Math.max(0, round1(team.grossCapacityPerMonth * (1 - combinedDeduction / 100)));
}

export function getEffectiveTeams(project: Project): string[] {
  if (
    project.multiTeamMode === 'single' &&
    project.pinnedTeam &&
    project.teams.includes(project.pinnedTeam)
  ) {
    return [project.pinnedTeam];
  }
  return project.teams.length > 0 ? project.teams : ['Allgemein'];
}

export function getProjectEffortForTeamFilter(
  project: Project,
  teamFilter: string
): number {
  if (project.effortDays <= 0) return 0;
  if (teamFilter === 'ALL') return project.effortDays;
  const effectiveTeams = getEffectiveTeams(project);
  if (!effectiveTeams.includes(teamFilter)) return 0;
  return project.effortDays / effectiveTeams.length;
}

export function getTeamNetCapacityForFilter(
  teamCapacities: TeamCapacity[],
  teamFilter: string
): number {
  if (teamFilter === 'ALL') {
    return round1(
      teamCapacities.reduce((sum, team) => sum + getNetCapacity(team), 0)
    );
  }
  const found = teamCapacities.find((t) => t.teamName === teamFilter);
  return found ? getNetCapacity(found) : 0;
}

export function getProjectDatesForMode(
  project: Project,
  mode: ScenarioView
): {
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
} {
  if (mode === 'original') {
    return {
      startDate: project.originalStartDate,
      endDate: project.originalEndDate,
      isActive: project.originalStatus === 'active'
    };
  }
  return {
    startDate: project.startDate,
    endDate: project.endDate,
    isActive: project.status === 'active'
  };
}

/**
 * Linearly distributes each active project's effort over overlapping days
 * between startDate and endDate across the monthly horizon.
 */
export function calculateMonthlySeries(
  projects: Project[],
  teamCapacities: TeamCapacity[],
  months: MonthBucket[],
  teamFilter: string,
  layerFilter: PortfolioLayer | 'ALL',
  mode: ScenarioView
): MonthlyCapacityPoint[] {
  const netCapacity = getTeamNetCapacityForFilter(teamCapacities, teamFilter);

  const buckets: MonthlyCapacityPoint[] = months.map((m) => ({
    monthKey: m.key,
    label: m.label,
    shortLabel: m.shortLabel,
    year: m.year,
    month: m.month,
    'Mandatory/Compliance': 0,
    Grow: 0,
    Transform: 0,
    TechDebt: 0,
    totalDemand: 0,
    netCapacity,
    utilizationPct: 0,
    isOverloaded: false,
    overloadDelta: 0
  }));

  for (const project of projects) {
    if (layerFilter !== 'ALL' && project.layer !== layerFilter) {
      continue;
    }

    const { startDate, endDate, isActive } = getProjectDatesForMode(project, mode);
    if (!isActive || !startDate || !endDate) {
      continue;
    }

    const totalDays = diffDaysInclusive(startDate, endDate);
    if (totalDays <= 0) {
      continue;
    }

    const applicableEffort = getProjectEffortForTeamFilter(project, teamFilter);
    if (applicableEffort <= 0) {
      continue;
    }

    for (let i = 0; i < months.length; i++) {
      const m = months[i];
      const overlapStart = startDate > m.startIso ? startDate : m.startIso;
      const overlapEnd = endDate < m.endIso ? endDate : m.endIso;
      if (overlapEnd < overlapStart) {
        continue;
      }

      const overlapDays = diffDaysInclusive(overlapStart, overlapEnd);
      if (overlapDays <= 0) {
        continue;
      }

      const monthlyShare = applicableEffort * (overlapDays / totalDays);
      buckets[i][project.layer] += monthlyShare;
    }
  }

  for (const b of buckets) {
    for (const layer of PORTFOLIO_LAYERS) {
      b[layer] = round1(b[layer]);
    }
    b.totalDemand = round1(
      b['Mandatory/Compliance'] + b.Grow + b.Transform + b.TechDebt
    );
    b.utilizationPct =
      netCapacity > 0
        ? Math.round((b.totalDemand / netCapacity) * 100)
        : b.totalDemand > 0
        ? 999
        : 0;
    b.isOverloaded =
      netCapacity > 0 ? b.totalDemand > netCapacity + 0.05 : b.totalDemand > 0;
    b.overloadDelta = b.isOverloaded ? round1(b.totalDemand - netCapacity) : 0;
  }

  return buckets;
}

/**
 * Checks active projects for dependency violations against their blocker keys:
 * 1) Blocker is paused
 * 2) Blocker is unscheduled
 * 3) Dependent starts before blocker finishes
 */
export function detectDependencyConflicts(
  projects: Project[],
  mode: ScenarioView
): Map<string, DependencyConflict[]> {
  const byKey = new Map<string, Project>();
  projects.forEach((p) => {
    byKey.set(p.key.toUpperCase(), p);
  });

  const conflictsMap = new Map<string, DependencyConflict[]>();

  for (const project of projects) {
    const { startDate, isActive } = getProjectDatesForMode(project, mode);
    if (!isActive || project.dependencies.length === 0) {
      continue;
    }

    const projectConflicts: DependencyConflict[] = [];

    for (const depKeyRaw of project.dependencies) {
      const depKey = depKeyRaw.toUpperCase();
      const blocker = byKey.get(depKey);
      if (!blocker) continue;

      const blockerDates = getProjectDatesForMode(blocker, mode);

      if (!blockerDates.isActive) {
        projectConflicts.push({
          blockerKey: blocker.key,
          reason: `Blocker ${blocker.key} ist pausiert`,
          severity: 'error'
        });
        continue;
      }

      if (!blockerDates.startDate || !blockerDates.endDate) {
        projectConflicts.push({
          blockerKey: blocker.key,
          reason: `Blocker ${blocker.key} ist noch nicht eingeplant`,
          severity: 'warning'
        });
        continue;
      }

      if (startDate && startDate < blockerDates.endDate) {
        projectConflicts.push({
          blockerKey: blocker.key,
          reason: `Startet vor Ende von ${blocker.key} (${formatDateDE(
            blockerDates.endDate
          )})`,
          severity: 'error'
        });
      }
    }

    if (projectConflicts.length > 0) {
      conflictsMap.set(project.id, projectConflicts);
    }
  }

  return conflictsMap;
}

export function isProjectModified(project: Project): boolean {
  return (
    project.status !== project.originalStatus ||
    project.shiftMonths !== 0 ||
    project.startDate !== project.originalStartDate ||
    project.endDate !== project.originalEndDate ||
    project.multiTeamMode === 'single'
  );
}

export function computeKpis(
  simulatedSeries: MonthlyCapacityPoint[],
  originalSeries: MonthlyCapacityPoint[],
  projects: Project[],
  conflictsMap: Map<string, DependencyConflict[]>,
  months: MonthBucket[]
): PortfolioKpis {
  const overloadedMonthsCount = simulatedSeries.filter((p) => p.isOverloaded).length;
  const originalOverloadedMonthsCount = originalSeries.filter(
    (p) => p.isOverloaded
  ).length;
  const maxUtilizationPct = simulatedSeries.reduce(
    (max, p) => Math.max(max, p.utilizationPct),
    0
  );

  const quarterInfo = getNextQuarterInfo(months);
  const simByKey = new Map(simulatedSeries.map((s) => [s.monthKey, s]));
  const origByKey = new Map(originalSeries.map((s) => [s.monthKey, s]));

  let freeQuarterCapacityPt = 0;
  let originalFreeQuarterCapacityPt = 0;

  quarterInfo.monthKeys.forEach((mk) => {
    const sim = simByKey.get(mk);
    const orig = origByKey.get(mk);
    if (sim) freeQuarterCapacityPt += sim.netCapacity - sim.totalDemand;
    if (orig) originalFreeQuarterCapacityPt += orig.netCapacity - orig.totalDemand;
  });

  const pausedProjects = projects.filter((p) => p.status === 'paused');
  const freedEffortPt = round1(
    pausedProjects.reduce((sum, p) => sum + p.effortDays, 0)
  );

  const modifiedProjectsCount = projects.filter(isProjectModified).length;
  let totalConflictsCount = 0;
  conflictsMap.forEach((list) => {
    totalConflictsCount += list.length;
  });

  return {
    overloadedMonthsCount,
    originalOverloadedMonthsCount,
    maxUtilizationPct,
    freeQuarterCapacityPt: round1(freeQuarterCapacityPt),
    originalFreeQuarterCapacityPt: round1(originalFreeQuarterCapacityPt),
    quarterLabel: quarterInfo.quarterLabel,
    quarterRangeText: quarterInfo.rangeText,
    pausedProjectsCount: pausedProjects.length,
    freedEffortPt,
    modifiedProjectsCount,
    totalConflictsCount
  };
}
