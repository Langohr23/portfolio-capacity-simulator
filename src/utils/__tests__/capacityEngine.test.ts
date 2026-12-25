import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYERS,
  Department,
  MonthBucket,
  PersonCapacity,
  Project,
  TeamCapacity
} from '../../types/portfolio';
import {
  calculateDepartmentLoadSummaries,
  calculateMonthProjectBreakdown,
  calculateMonthlySeries,
  calculateTeamLoadSummaries,
  computeKpis,
  detectDependencyConflicts,
  detectGovernanceWarnings,
  getProjectDatesForMode,
  getPersonNetCapacityForMonth,
  isProjectModified,
  normalizeVacationsMap
} from '../capacityEngine';
import { makeMonthBucket } from '../dateUtils';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: overrides.id ?? 'p1',
    key: overrides.key ?? 'PRJ-1',
    title: overrides.title ?? 'Testprojekt',
    originalLayer: overrides.originalLayer ?? 'Grow',
    layer: overrides.layer ?? 'Grow',
    teams: overrides.teams ?? ['Team A'],
    originalTeams: overrides.originalTeams ?? ['Team A'],
    multiTeamMode: overrides.multiTeamMode ?? 'split',
    originalAssignments: overrides.originalAssignments ?? [],
    assignments: overrides.assignments ?? [],
    originalProjectLeadId: overrides.originalProjectLeadId ?? null,
    projectLeadId: overrides.projectLeadId ?? null,
    originalStartDate: overrides.originalStartDate ?? '2027-01-01',
    originalEndDate: overrides.originalEndDate ?? '2027-02-28',
    startDate: overrides.startDate ?? '2027-01-01',
    endDate: overrides.endDate ?? '2027-02-28',
    originalEffortDays: overrides.originalEffortDays ?? 59,
    effortDays: overrides.effortDays ?? 59,
    score: overrides.score ?? 70,
    dependencies: overrides.dependencies ?? [],
    originalStatus: overrides.originalStatus ?? 'active',
    status: overrides.status ?? 'active',
    shiftMonths: overrides.shiftMonths ?? 0,
    wasUnscheduled: overrides.wasUnscheduled ?? false,
    ...overrides
  };
}

describe('capacityEngine', () => {
  const jan = makeMonthBucket(2027, 1);
  const feb = makeMonthBucket(2027, 2);
  const mar = makeMonthBucket(2027, 3);
  const months: MonthBucket[] = [jan, feb, mar];

  const departments: Department[] = [
    { id: 'dept-eng', name: 'Engineering', color: '#2563eb' }
  ];
  const teams: TeamCapacity[] = [
    {
      teamName: 'Team A',
      departmentId: 'dept-eng',
      grossCapacityPerMonth: 20,
      runPct: 50
    }
  ];

  it('normalizes vacation maps and ignores invalid keys or non-positive values', () => {
    expect(
      normalizeVacationsMap({
        '2027-01': 3.44,
        '2027-02': 0,
        '2027-13': 5,
        bad: 4,
        '2027-03': -2,
        '2027-04': 2.06
      })
    ).toEqual({
      '2027-01': 3.4,
      '2027-04': 2.1
    });
    expect(normalizeVacationsMap(null)).toEqual({});
    expect(normalizeVacationsMap([])).toEqual({});
  });

  it('clamps person monthly net capacity to 0 PT with vacations and respects contractEndDate', () => {
    const internalWithHighVacation: PersonCapacity = {
      id: 'alice',
      name: 'Alice',
      teamName: 'Team A',
      skills: ['Cloud'],
      grossCapacityPerMonth: 20,
      runPct: 50, // 10 PT base net
      resourceType: 'internal',
      vacations: {
        '2027-01': 4,
        '2027-02': 20 // exceeds 10 PT -> clamped to 0 PT
      }
    };

    expect(getPersonNetCapacityForMonth(internalWithHighVacation, jan)).toBe(6);
    expect(getPersonNetCapacityForMonth(internalWithHighVacation, feb)).toBe(0);
    expect(getPersonNetCapacityForMonth(internalWithHighVacation, mar)).toBe(10);

    const externalEndingMidJan: PersonCapacity = {
      id: 'bob',
      name: 'Bob',
      teamName: 'Team A',
      skills: ['SAP'],
      grossCapacityPerMonth: 20,
      runPct: 0, // 20 PT base net
      resourceType: 'external',
      vendor: 'Vendor AG',
      contractEndDate: '2027-01-15',
      vacations: {
        '2027-01': 2,
        '2027-02': 5
      }
    };

    // Jan has 31 days; active 15 days -> round1(20 * 15/31) = 9.7 PT - 2 PT vacation = 7.7 PT
    expect(getPersonNetCapacityForMonth(externalEndingMidJan, jan)).toBe(7.7);
    // Feb is after contractEndDate -> 0 PT regardless of vacation
    expect(getPersonNetCapacityForMonth(externalEndingMidJan, feb)).toBe(0);
  });

  it('distributes active project effort linearly across overlapping calendar days', () => {
    const projects = [
      makeProject({
        startDate: '2027-01-01',
        endDate: '2027-02-28',
        effortDays: 59 // 31 days Jan + 28 days Feb = 59 days -> 1 PT/day
      })
    ];

    const series = calculateMonthlySeries(
      projects,
      teams,
      months,
      'ALL',
      'ALL',
      'simulated',
      [],
      'ALL',
      'ALL',
      'ALL',
      DEFAULT_LAYERS
    );

    expect(series[0].totalDemand).toBe(31);
    expect(series[0].isOverloaded).toBe(true);
    expect(series[0].overloadDelta).toBe(21);
    expect(series[1].totalDemand).toBe(28);
    expect(series[2].totalDemand).toBe(0);
  });

  it('populates vacationPt, baseNetCapacity and totalVacationPtInHorizon in department summaries', () => {
    const people: PersonCapacity[] = [
      {
        id: 'p-alice',
        name: 'Alice',
        teamName: 'Team A',
        skills: ['React'],
        grossCapacityPerMonth: 20,
        runPct: 50, // 10 PT base net
        resourceType: 'internal',
        vacations: {
          '2027-01': 3,
          '2027-02': 1.5
        }
      },
      {
        id: 'p-bob',
        name: 'Bob',
        teamName: 'Team A',
        skills: ['Node'],
        grossCapacityPerMonth: 20,
        runPct: 25, // 15 PT base net
        resourceType: 'internal',
        vacations: {
          '2027-01': 2
        }
      }
    ];

    const projects = [
      makeProject({
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        effortDays: 22
      })
    ];

    const summaries = calculateDepartmentLoadSummaries(
      projects,
      departments,
      teams,
      people,
      months,
      'ALL',
      'simulated'
    );

    expect(summaries).toHaveLength(1);
    const eng = summaries[0];
    // Baseline net capacity should NOT be reduced by Jan vacation
    expect(eng.netCapacity).toBe(25);
    expect(eng.totalVacationPtInHorizon).toBe(6.5);

    expect(eng.monthlyLoads[0].baseNetCapacity).toBe(25);
    expect(eng.monthlyLoads[0].vacationPt).toBe(5);
    expect(eng.monthlyLoads[0].netCapacity).toBe(20);
    expect(eng.monthlyLoads[0].isOverloaded).toBe(true); // 22 > 20

    expect(eng.monthlyLoads[1].baseNetCapacity).toBe(25);
    expect(eng.monthlyLoads[1].vacationPt).toBe(1.5);
    expect(eng.monthlyLoads[1].netCapacity).toBe(23.5);

    expect(eng.monthlyLoads[2].vacationPt).toBe(0);
    expect(eng.monthlyLoads[2].netCapacity).toBe(25);
  });

  it('detects hard deadline violations and mutually exclusive group collisions', () => {
    const projects = [
      makeProject({
        id: 'a',
        key: 'GOV-1',
        startDate: '2027-01-01',
        endDate: '2027-04-30',
        hardDeadline: '2027-03-31',
        deadlineLabel: 'Audit Q1',
        exclusiveGroup: 'CRM-Wahl'
      }),
      makeProject({
        id: 'b',
        key: 'GOV-2',
        startDate: '2027-02-01',
        endDate: '2027-03-15',
        exclusiveGroup: 'crm-wahl'
      }),
      makeProject({
        id: 'c',
        key: 'GOV-3',
        status: 'paused',
        exclusiveGroup: 'CRM-Wahl'
      })
    ];

    const warnings = detectGovernanceWarnings(projects, 'simulated');
    expect(warnings.get('a')).toHaveLength(2);
    expect(warnings.get('a')?.some((w) => w.kind === 'deadline')).toBe(true);
    expect(warnings.get('a')?.some((w) => w.kind === 'exclusive')).toBe(true);
    expect(warnings.get('b')).toHaveLength(1);
    expect(warnings.get('b')?.[0].relatedKeys).toEqual(['GOV-1']);
    expect(warnings.has('c')).toBe(false);
  });

  it('computes KPIs comparing simulated vs original series and freed effort', () => {
    const projects = [
      makeProject({
        id: 'p1',
        key: 'P-1',
        originalStatus: 'active',
        status: 'paused',
        originalStartDate: '2027-01-01',
        originalEndDate: '2027-01-31',
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        effortDays: 15
      })
    ];

    const origSeries = calculateMonthlySeries(
      projects,
      teams,
      months,
      'ALL',
      'ALL',
      'original'
    );
    const simSeries = calculateMonthlySeries(
      projects,
      teams,
      months,
      'ALL',
      'ALL',
      'simulated'
    );
    const conflicts = detectDependencyConflicts(projects, 'simulated');
    const gov = detectGovernanceWarnings(projects, 'simulated');

    const kpis = computeKpis(
      simSeries,
      origSeries,
      projects,
      conflicts,
      months,
      [],
      'ALL',
      'ALL',
      'ALL',
      'ALL',
      teams,
      gov
    );

    expect(kpis.originalOverloadedMonthsCount).toBe(1);
    expect(kpis.overloadedMonthsCount).toBe(0);
    expect(kpis.pausedProjectsCount).toBe(1);
    expect(kpis.freedEffortPt).toBe(15);
    expect(kpis.modifiedProjectsCount).toBe(1);
  });

  it('computes team summaries with vacations and builds sorted month bottleneck breakdowns', () => {
    const people: PersonCapacity[] = [
      {
        id: 'p-alice',
        name: 'Alice',
        teamName: 'Team A',
        skills: ['Cloud'],
        grossCapacityPerMonth: 20,
        runPct: 50, // 10 PT base
        vacations: { '2027-01': 2 }
      }
    ];
    const projects = [
      makeProject({
        id: 'big',
        key: 'BIG-1',
        title: 'Großes Projekt',
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        effortDays: 10
      }),
      makeProject({
        id: 'small',
        key: 'SML-1',
        title: 'Kleines Projekt',
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        effortDays: 4
      })
    ];

    const teamSummaries = calculateTeamLoadSummaries(
      projects,
      departments,
      teams,
      people,
      months,
      'ALL',
      'simulated'
    );
    expect(teamSummaries).toHaveLength(1);
    expect(teamSummaries[0].netCapacity).toBe(10);
    expect(teamSummaries[0].totalVacationPtInHorizon).toBe(2);
    expect(teamSummaries[0].monthlyLoads[0].baseNetCapacity).toBe(10);
    expect(teamSummaries[0].monthlyLoads[0].vacationPt).toBe(2);
    expect(teamSummaries[0].monthlyLoads[0].netCapacity).toBe(8);
    expect(teamSummaries[0].monthlyLoads[0].isOverloaded).toBe(true); // 14 > 8

    const breakdown = calculateMonthProjectBreakdown({
      projects,
      teamCapacities: teams,
      people,
      monthBucket: jan,
      scope: { kind: 'team', id: 'Team A', label: 'Team A' },
      layerFilter: 'ALL',
      mode: 'simulated'
    });
    expect(breakdown.totalDemand).toBe(14);
    expect(breakdown.netCapacity).toBe(8);
    expect(breakdown.vacationPt).toBe(2);
    expect(breakdown.overloadDelta).toBe(6);
    expect(breakdown.items.map((i) => i.project.key)).toEqual([
      'BIG-1',
      'SML-1'
    ]);
  });

  it('treats What-If projects as modified and excludes them in original mode', () => {
    const whatIf = makeProject({
      id: 'wi-1',
      key: 'WHATIF-1',
      isWhatIf: true
    });
    expect(isProjectModified(whatIf)).toBe(true);
    expect(getProjectDatesForMode(whatIf, 'original')).toEqual({
      startDate: null,
      endDate: null,
      isActive: false
    });
    expect(getProjectDatesForMode(whatIf, 'simulated').isActive).toBe(true);
  });
});
