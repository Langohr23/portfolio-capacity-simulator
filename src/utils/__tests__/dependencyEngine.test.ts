import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYERS, Project } from '../../types/portfolio';
import {
  detectDependencyCycles,
  previewCascadeForShift,
  previewResolveAllConflicts
} from '../dependencyEngine';

function makeProject(overrides: Partial<Project>): Project {
  return {
    id: overrides.id ?? 'p1',
    key: overrides.key ?? 'PRJ-1',
    title: overrides.title ?? 'Projekt',
    originalLayer: overrides.originalLayer ?? 'Grow',
    layer: overrides.layer ?? 'Grow',
    teams: overrides.teams ?? ['Team A'],
    originalTeams: overrides.originalTeams ?? ['Team A'],
    multiTeamMode: 'split',
    originalAssignments: [],
    assignments: [],
    originalStartDate: overrides.startDate ?? '2027-01-01',
    originalEndDate: overrides.endDate ?? '2027-01-31',
    startDate: overrides.startDate ?? '2027-01-01',
    endDate: overrides.endDate ?? '2027-01-31',
    originalEffortDays: 20,
    effortDays: 20,
    score: 50,
    dependencies: overrides.dependencies ?? [],
    originalStatus: overrides.status ?? 'active',
    status: overrides.status ?? 'active',
    shiftMonths: 0,
    wasUnscheduled: false,
    ...overrides
  };
}

describe('dependencyEngine', () => {
  it('detects dependency cycles cleanly', () => {
    const projects = [
      makeProject({ id: '1', key: 'A', dependencies: ['C'] }),
      makeProject({ id: '2', key: 'B', dependencies: ['A'] }),
      makeProject({ id: '3', key: 'C', dependencies: ['B'] }),
      makeProject({ id: '4', key: 'D', dependencies: [] })
    ];

    const cycles = detectDependencyCycles(projects);
    expect(cycles).toHaveLength(1);
    expect(cycles[0]).toHaveLength(4);
    expect(cycles[0][0]).toBe(cycles[0][3]);
  });

  it('cascades downstream shifts in months mode and flags mandatory/deadline overrides', () => {
    const projects = [
      makeProject({
        id: '1',
        key: 'BASE-1',
        startDate: '2027-01-01',
        endDate: '2027-01-31'
      }),
      makeProject({
        id: '2',
        key: 'DEP-1',
        layer: 'Mandatory/Compliance',
        originalLayer: 'Mandatory/Compliance',
        startDate: '2027-02-01',
        endDate: '2027-02-28',
        hardDeadline: '2027-03-15',
        dependencies: ['BASE-1']
      }),
      makeProject({
        id: '3',
        key: 'DEP-2',
        startDate: '2027-03-01',
        endDate: '2027-03-31',
        dependencies: ['DEP-1']
      })
    ];

    const preview = previewCascadeForShift(
      projects,
      '1',
      '2027-02-01',
      '2027-02-28',
      DEFAULT_LAYERS,
      'months'
    );

    expect(preview.changes).toHaveLength(2);
    expect(preview.requiresOverride).toBe(true);

    const dep1 = preview.changes.find((c) => c.key === 'DEP-1');
    const dep2 = preview.changes.find((c) => c.key === 'DEP-2');
    expect(dep1?.newStartDate).toBe('2027-03-01');
    expect(dep1?.isMandatory).toBe(true);
    expect(dep1?.exceedsHardDeadline).toBe(true);
    expect(dep2?.newStartDate).toBe('2027-04-01');
  });

  it('cascades exact duration in days mode', () => {
    const projects = [
      makeProject({
        id: '1',
        key: 'A',
        startDate: '2027-01-01',
        endDate: '2027-01-31'
      }),
      makeProject({
        id: '2',
        key: 'B',
        startDate: '2027-02-01',
        endDate: '2027-02-10', // 10 days inclusive
        dependencies: ['A']
      })
    ];

    const preview = previewCascadeForShift(
      projects,
      '1',
      '2027-01-15',
      '2027-02-05',
      DEFAULT_LAYERS,
      'days'
    );

    expect(preview.changes).toHaveLength(1);
    expect(preview.changes[0].newStartDate).toBe('2027-02-06');
    expect(preview.changes[0].newEndDate).toBe('2027-02-15');
  });

  it('resolves existing overlap conflicts via previewResolveAllConflicts', () => {
    const projects = [
      makeProject({
        id: '1',
        key: 'BLK-1',
        startDate: '2027-01-01',
        endDate: '2027-03-15'
      }),
      makeProject({
        id: '2',
        key: 'FOL-1',
        startDate: '2027-02-01',
        endDate: '2027-02-28',
        dependencies: ['BLK-1']
      })
    ];

    const res = previewResolveAllConflicts(projects, DEFAULT_LAYERS, 'months');
    expect(res.changes).toHaveLength(1);
    expect(res.changes[0].key).toBe('FOL-1');
    expect(res.changes[0].newStartDate).toBe('2027-04-01');
  });
});
