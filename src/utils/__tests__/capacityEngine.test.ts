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
  aggregateMonthlyLoadsByQuarter,
  areAssignmentsEqual,
  calculateDepartmentLoadSummaries,
  calculateExternalBudgetSummary,
  calculateMonthProjectBreakdown,
  calculateMonthlySeries,
  calculatePersonLoadSummaries,
  calculateSkillGapSummaries,
  calculateTeamLoadSummaries,
  computeKpis,
  detectDependencyConflicts,
  detectGovernanceWarnings,
  getProjectDatesForMode,
  getPersonNetCapacityForMonth,
  isProjectModified,
  normalizeVacationsMap,
  shiftAssignmentsWithProject
} from '../capacityEngine';
import {
  computeProjectMonthlyShares,
  distributeVacationRangeByMonth,
  generateMonthHorizon,
  getDefaultGermanHolidays,
  groupMonthsByQuarter,
  makeMonthBucket
} from '../dateUtils';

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

    // Jan 2027 has 21 workdays; Jan 1..15 has 11 workdays -> round1(20 * 11/21) = 10.5 PT - 2 PT vacation = 8.5 PT
    expect(getPersonNetCapacityForMonth(externalEndingMidJan, jan)).toBe(8.5);
    // Feb is after contractEndDate -> 0 PT regardless of vacation
    expect(getPersonNetCapacityForMonth(externalEndingMidJan, feb)).toBe(0);
  });

  it('distributes active project effort linearly across overlapping workdays (Mon-Fri)', () => {
    const projects = [
      makeProject({
        startDate: '2027-01-01',
        endDate: '2027-02-28',
        effortDays: 41 // 21 workdays Jan + 20 workdays Feb = 41 -> 1 PT/workday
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

    expect(series[0].totalDemand).toBe(21);
    expect(series[0].isOverloaded).toBe(true);
    expect(series[0].overloadDelta).toBe(11);
    expect(series[1].totalDemand).toBe(20);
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

  it('distributes effort using workdays + holidays and non-linear effort profiles summing to totalEffort', () => {
    const holidays = new Set(getDefaultGermanHolidays([2027]));
    const lin = computeProjectMonthlyShares({
      startDate: '2027-01-01',
      endDate: '2027-03-31',
      totalEffort: 60,
      months,
      holidays,
      profile: 'linear'
    });
    const front = computeProjectMonthlyShares({
      startDate: '2027-01-01',
      endDate: '2027-03-31',
      totalEffort: 60,
      months,
      holidays,
      profile: 'frontloaded'
    });
    const back = computeProjectMonthlyShares({
      startDate: '2027-01-01',
      endDate: '2027-03-31',
      totalEffort: 60,
      months,
      holidays,
      profile: 'backloaded'
    });
    const bell = computeProjectMonthlyShares({
      startDate: '2027-01-01',
      endDate: '2027-03-31',
      totalEffort: 60,
      months,
      profile: 'bell'
    });

    const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
    expect(sum(lin)).toBeCloseTo(60, 5);
    expect(sum(front)).toBeCloseTo(60, 5);
    expect(sum(back)).toBeCloseTo(60, 5);
    expect(sum(bell)).toBeCloseTo(60, 5);
    expect(front[0]).toBeGreaterThan(front[2]);
    expect(back[2]).toBeGreaterThan(back[0]);
    expect(bell[1]).toBeGreaterThan(bell[0]);
    expect(bell[1]).toBeGreaterThan(bell[2]);
  });

  it('respects person startDate and monthly capacityOverrides', () => {
    const onboarding: PersonCapacity = {
      id: 'new-hire',
      name: 'Chris',
      teamName: 'Team A',
      skills: ['Cloud'],
      grossCapacityPerMonth: 20,
      runPct: 50, // 10 PT base net
      startDate: '2027-02-15',
      capacityOverrides: {
        '2027-03': { gross: 16, runPct: 25 } // 12 PT net
      }
    };
    expect(getPersonNetCapacityForMonth(onboarding, jan)).toBe(0);
    // Feb 2027 has 20 workdays; active Feb 15..28 = 10 workdays -> 5.0 PT
    expect(getPersonNetCapacityForMonth(onboarding, feb)).toBe(5);
    expect(getPersonNetCapacityForMonth(onboarding, mar)).toBe(12);
  });

  it('groups months by quarter and aggregates monthly loads', () => {
    const quarters = groupMonthsByQuarter(months);
    expect(quarters).toHaveLength(1);
    expect(quarters[0].label).toBe('Q1 27');
    expect(quarters[0].monthKeys).toEqual(['2027-01', '2027-02', '2027-03']);

    const agg = aggregateMonthlyLoadsByQuarter(
      [
        {
          monthKey: '2027-01',
          demand: 10,
          baseNetCapacity: 10,
          vacationPt: 2,
          netCapacity: 8
        },
        {
          monthKey: '2027-02',
          demand: 5,
          baseNetCapacity: 10,
          vacationPt: 0,
          netCapacity: 10
        },
        {
          monthKey: '2027-03',
          demand: 6,
          baseNetCapacity: 10,
          vacationPt: 0,
          netCapacity: 10
        }
      ],
      months
    );
    expect(agg).toHaveLength(1);
    expect(agg[0].demand).toBe(21);
    expect(agg[0].vacationPt).toBe(2);
    expect(agg[0].netCapacity).toBe(28);
    expect(agg[0].utilizationPct).toBe(75);
    expect(agg[0].isOverloaded).toBe(false);
  });

  it('detects missing skills, SPOF risks, and computes external budget', () => {
    const people: PersonCapacity[] = [
      {
        id: 'ext-1',
        name: 'Ext Expert',
        teamName: 'Team A',
        skills: ['SAP'],
        grossCapacityPerMonth: 20,
        runPct: 0,
        resourceType: 'external',
        dayRate: 1000
      }
    ];
    const projects = [
      makeProject({
        id: 's1',
        key: 'SK-1',
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        effortDays: 10,
        assignments: [{ personId: 'ext-1', effortDays: 10 }],
        requiredSkills: ['SAP', 'COBOL']
      })
    ];

    const skillGaps = calculateSkillGapSummaries(
      projects,
      people,
      months,
      'ALL',
      'simulated'
    );
    const cobol = skillGaps.find((s) => s.skill === 'COBOL');
    const sap = skillGaps.find((s) => s.skill === 'SAP');
    expect(cobol?.isMissingSkill).toBe(true);
    expect(cobol?.headcount).toBe(0);
    expect(sap?.isSinglePointOfFailure).toBe(true);
    expect(sap?.headcount).toBe(1);

    const budget = calculateExternalBudgetSummary({
      projects,
      people,
      months,
      mode: 'simulated'
    });
    expect(budget.hasExternalDayRates).toBe(true);
    expect(budget.totalCostEur).toBe(10000);
  });

  it('supports per-person effortProfile, sub-range dates, and manual monthlyEffort on assignments', () => {
    const people: PersonCapacity[] = [
      {
        id: 'arch',
        name: 'Architekt',
        teamName: 'Team A',
        skills: ['Architektur'],
        grossCapacityPerMonth: 20,
        runPct: 0
      },
      {
        id: 'dev',
        name: 'Entwickler',
        teamName: 'Team A',
        skills: ['React'],
        grossCapacityPerMonth: 20,
        runPct: 0
      },
      {
        id: 'sec',
        name: 'Security',
        teamName: 'Team A',
        skills: ['IAM'],
        grossCapacityPerMonth: 20,
        runPct: 0
      }
    ];

    const projects = [
      makeProject({
        id: 'fine-1',
        key: 'FINE-1',
        startDate: '2027-01-01',
        endDate: '2027-03-31',
        effortDays: 60,
        effortProfile: 'linear',
        assignments: [
          { personId: 'arch', effortDays: 20, effortProfile: 'frontloaded' },
          {
            personId: 'dev',
            effortDays: 25,
            startDate: '2027-02-01',
            endDate: '2027-03-31',
            effortProfile: 'backloaded'
          },
          {
            personId: 'sec',
            effortDays: 15,
            monthlyEffort: { '2027-01': 12, '2027-03': 3 }
          }
        ]
      })
    ];

    const personSums = calculatePersonLoadSummaries(
      projects,
      people,
      months,
      'ALL',
      'simulated',
      'ALL'
    );
    const arch = personSums.find((s) => s.person.id === 'arch')!;
    const dev = personSums.find((s) => s.person.id === 'dev')!;
    const sec = personSums.find((s) => s.person.id === 'sec')!;

    expect(arch.monthlyLoads[0].demand).toBeGreaterThan(arch.monthlyLoads[2].demand);
    expect(dev.monthlyLoads[0].demand).toBe(0);
    expect(dev.monthlyLoads[2].demand).toBeGreaterThan(dev.monthlyLoads[1].demand);
    expect(sec.monthlyLoads.map((m) => m.demand)).toEqual([12, 0, 3]);

    const series = calculateMonthlySeries(
      projects,
      teams,
      months,
      'ALL',
      'ALL',
      'simulated',
      people
    );
    const totalAcrossSeries =
      series[0].totalDemand + series[1].totalDemand + series[2].totalDemand;
    expect(totalAcrossSeries).toBeCloseTo(60, 1);

    const breakdownJan = calculateMonthProjectBreakdown({
      projects,
      teamCapacities: teams,
      people,
      monthBucket: jan,
      scope: { kind: 'person', id: 'sec', label: 'Security' },
      layerFilter: 'ALL',
      mode: 'simulated'
    });
    expect(breakdownJan.totalDemand).toBe(12);
    expect(breakdownJan.items[0].monthEffortPt).toBe(12);
  });

  it('shifts assignment sub-range dates and manual monthlyEffort keys across year boundaries and compares fine planning', () => {
    const shifted = shiftAssignmentsWithProject(
      [
        {
          personId: 'p1',
          effortDays: 15,
          effortProfile: 'frontloaded',
          startDate: '2027-11-01',
          endDate: '2027-12-31',
          monthlyEffort: { '2027-11': 10, '2027-12': 5 }
        }
      ],
      '2027-11-01',
      '2027-12-31',
      '2028-01-01',
      '2028-02-29'
    );

    expect(shifted[0].startDate).toBe('2028-01-01');
    expect(shifted[0].endDate).toBe('2028-02-29');
    expect(shifted[0].monthlyEffort).toEqual({ '2028-01': 10, '2028-02': 5 });
    expect(
      areAssignmentsEqual(
        [{ personId: 'p1', effortDays: 15 }],
        [{ personId: 'p1', effortDays: 15, effortProfile: 'frontloaded' }]
      )
    ).toBe(false);
    expect(
      areAssignmentsEqual(
        [{ personId: 'p1', effortDays: 15, monthlyEffort: { '2027-01': 15 } }],
        [{ personId: 'p1', effortDays: 15, monthlyEffort: { '2027-02': 15 } }]
      )
    ).toBe(false);
  });

  it('generates valid 1-based month horizons starting in January and excludes holidays from vacation ranges', () => {
    const janHorizon = generateMonthHorizon(2027, 1, 12);
    expect(janHorizon).toHaveLength(12);
    expect(janHorizon[0].key).toBe('2027-01');
    expect(janHorizon[11].key).toBe('2027-12');

    const withHolidays = distributeVacationRangeByMonth(
      '2026-12-24',
      '2026-12-27',
      ['2026-12-25']
    );
    const withoutHolidays = distributeVacationRangeByMonth(
      '2026-12-24',
      '2026-12-27'
    );
    expect(withoutHolidays['2026-12']).toBe(2); // Thu 24, Fri 25
    expect(withHolidays['2026-12']).toBe(1); // Only Thu 24 when Fri 25 is a holiday
  });
});
