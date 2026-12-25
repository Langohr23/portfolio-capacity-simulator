import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYERS,
  MonthBucket,
  Project,
  TeamCapacity
} from '../../types/portfolio';
import { makeMonthBucket } from '../dateUtils';
import {
  applyLevelingProposals,
  computeAutoLevelingProposals
} from '../levelingEngine';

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
    originalEndDate: overrides.originalEndDate ?? '2027-01-31',
    startDate: overrides.startDate ?? '2027-01-01',
    endDate: overrides.endDate ?? '2027-01-31',
    originalEffortDays: overrides.originalEffortDays ?? 10,
    effortDays: overrides.effortDays ?? 10,
    score: overrides.score ?? 50,
    dependencies: overrides.dependencies ?? [],
    originalStatus: overrides.originalStatus ?? 'active',
    status: overrides.status ?? 'active',
    shiftMonths: overrides.shiftMonths ?? 0,
    wasUnscheduled: overrides.wasUnscheduled ?? false,
    ...overrides
  };
}

describe('levelingEngine', () => {
  const months: MonthBucket[] = [
    makeMonthBucket(2027, 1),
    makeMonthBucket(2027, 2),
    makeMonthBucket(2027, 3),
    makeMonthBucket(2027, 4),
    makeMonthBucket(2027, 5),
    makeMonthBucket(2027, 6)
  ];

  const teams: TeamCapacity[] = [
    {
      teamName: 'Team A',
      departmentId: null,
      grossCapacityPerMonth: 20,
      runPct: 50 // 10 PT net/month
    }
  ];

  it('protects mandatory projects and shifts the lowest-score flexible project first', () => {
    const projects: Project[] = [
      makeProject({
        id: 'mand',
        key: 'MAND-1',
        title: 'Pflichtprojekt',
        layer: 'Mandatory/Compliance',
        originalLayer: 'Mandatory/Compliance',
        score: 10,
        effortDays: 8
      }),
      makeProject({
        id: 'low',
        key: 'LOW-1',
        title: 'Niedrige Prio',
        layer: 'Grow',
        score: 20,
        effortDays: 6
      }),
      makeProject({
        id: 'high',
        key: 'HIGH-1',
        title: 'Hohe Prio',
        layer: 'Transform',
        score: 90,
        effortDays: 4
      })
    ];

    const res = computeAutoLevelingProposals({
      projects,
      teamCapacities: teams,
      people: [],
      months,
      layers: DEFAULT_LAYERS
    });

    expect(res.skippedProtectedCount).toBe(1);
    expect(res.proposals.length).toBeGreaterThanOrEqual(1);
    expect(res.proposals[0].key).toBe('LOW-1');
    expect(res.proposals[0].action).toBe('shift');
    expect(res.proposals.some((p) => p.key === 'MAND-1')).toBe(false);
    expect(res.projectedOverloadPt).toBeLessThan(res.initialOverloadPt);

    const applied = applyLevelingProposals(projects, res.proposals);
    const mandAfter = applied.find((p) => p.id === 'mand');
    const lowAfter = applied.find((p) => p.id === 'low');
    expect(mandAfter?.startDate).toBe('2027-01-01');
    expect(lowAfter?.startDate).not.toBe('2027-01-01');
  });

  it('respects hardDeadline and falls back to pause when no active dependents exist', () => {
    const projects: Project[] = [
      makeProject({
        id: 'a',
        key: 'PRJ-A',
        score: 80,
        effortDays: 8
      }),
      makeProject({
        id: 'b',
        key: 'PRJ-B',
        score: 20,
        effortDays: 6,
        hardDeadline: '2027-01-31'
      })
    ];

    const res = computeAutoLevelingProposals({
      projects,
      teamCapacities: teams,
      people: [],
      months,
      layers: DEFAULT_LAYERS,
      options: { allowPauseFallback: true, maxShiftMonths: 3 }
    });

    const propB = res.proposals.find((p) => p.key === 'PRJ-B');
    expect(propB?.action).toBe('pause');
    expect(res.projectedOverloadPt).toBe(0);

    const applied = applyLevelingProposals(projects, res.proposals);
    expect(applied.find((p) => p.id === 'b')?.status).toBe('paused');
  });

  it('cascades downstream shifts and refuses to pause an active blocker', () => {
    const projects: Project[] = [
      makeProject({
        id: 'blocker',
        key: 'BLK-1',
        score: 20,
        effortDays: 8,
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        originalStartDate: '2027-01-01',
        originalEndDate: '2027-01-31'
      }),
      makeProject({
        id: 'anchor',
        key: 'ANC-1',
        layer: 'Mandatory/Compliance',
        originalLayer: 'Mandatory/Compliance',
        score: 95,
        effortDays: 8,
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        originalStartDate: '2027-01-01',
        originalEndDate: '2027-01-31'
      }),
      makeProject({
        id: 'dep',
        key: 'DEP-1',
        score: 60,
        effortDays: 4,
        dependencies: ['BLK-1'],
        startDate: '2027-02-01',
        endDate: '2027-02-28',
        originalStartDate: '2027-02-01',
        originalEndDate: '2027-02-28'
      })
    ];

    const res = computeAutoLevelingProposals({
      projects,
      teamCapacities: teams,
      people: [],
      months,
      layers: DEFAULT_LAYERS
    });

    const blkProp = res.proposals.find((p) => p.key === 'BLK-1');
    expect(blkProp).toBeDefined();
    expect(blkProp?.action).toBe('shift');
    expect(blkProp?.cascadedKeys).toContain('DEP-1');

    const applied = applyLevelingProposals(projects, res.proposals);
    const blkAfter = applied.find((p) => p.id === 'blocker')!;
    const depAfter = applied.find((p) => p.id === 'dep')!;
    expect(depAfter.startDate! > blkAfter.endDate!).toBe(true);
  });

  it('does not pause a blocker when hardDeadline prevents shifting it', () => {
    const projects: Project[] = [
      makeProject({
        id: 'blocker',
        key: 'BLK-2',
        score: 10,
        effortDays: 8,
        hardDeadline: '2027-01-31',
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        originalStartDate: '2027-01-01',
        originalEndDate: '2027-01-31'
      }),
      makeProject({
        id: 'dep',
        key: 'DEP-2',
        score: 90,
        effortDays: 4,
        dependencies: ['BLK-2'],
        startDate: '2027-02-01',
        endDate: '2027-02-28',
        originalStartDate: '2027-02-01',
        originalEndDate: '2027-02-28'
      }),
      makeProject({
        id: 'mand',
        key: 'MAND-2',
        layer: 'Mandatory/Compliance',
        originalLayer: 'Mandatory/Compliance',
        score: 95,
        effortDays: 8
      })
    ];

    const res = computeAutoLevelingProposals({
      projects,
      teamCapacities: teams,
      people: [],
      months,
      layers: DEFAULT_LAYERS
    });

    expect(res.proposals.find((p) => p.key === 'BLK-2')).toBeUndefined();
  });

  it('combines teamFilter and resourceTypeFilter with logical AND', () => {
    const people = [
      {
        id: 'ext-a',
        name: 'Ext A',
        teamName: 'Team A',
        skills: [],
        grossCapacityPerMonth: 10,
        runPct: 0,
        resourceType: 'external' as const
      },
      {
        id: 'int-a',
        name: 'Int A',
        teamName: 'Team A',
        skills: [],
        grossCapacityPerMonth: 10,
        runPct: 0,
        resourceType: 'internal' as const
      }
    ];
    const projects: Project[] = [
      makeProject({
        id: 'ext-only',
        key: 'EXT-1',
        score: 10,
        effortDays: 10,
        assignments: [{ personId: 'ext-a', effortDays: 10 }],
        originalAssignments: [{ personId: 'ext-a', effortDays: 10 }]
      }),
      makeProject({
        id: 'int-1',
        key: 'INT-1',
        score: 80,
        effortDays: 12,
        assignments: [{ personId: 'int-a', effortDays: 12 }],
        originalAssignments: [{ personId: 'int-a', effortDays: 12 }]
      })
    ];

    const res = computeAutoLevelingProposals({
      projects,
      teamCapacities: teams,
      people,
      months,
      layers: DEFAULT_LAYERS,
      teamFilter: 'Team A',
      resourceTypeFilter: 'internal'
    });

    // External-only project must NOT be touched when filtering internal resources in Team A
    expect(res.proposals.find((p) => p.key === 'EXT-1')).toBeUndefined();
    expect(res.proposals.find((p) => p.key === 'INT-1')).toBeDefined();
  });
});
