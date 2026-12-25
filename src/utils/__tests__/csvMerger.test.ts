import { describe, expect, it } from 'vitest';
import { Project, ScenarioVariant } from '../../types/portfolio';
import { mergeCsvProjects } from '../csvMerger';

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
    originalAssignments: overrides.originalAssignments ?? [],
    assignments: overrides.assignments ?? [],
    originalProjectLeadId: overrides.originalProjectLeadId ?? null,
    projectLeadId: overrides.projectLeadId ?? null,
    originalStartDate: overrides.originalStartDate ?? '2027-01-01',
    originalEndDate: overrides.originalEndDate ?? '2027-02-28',
    startDate: overrides.startDate ?? '2027-01-01',
    endDate: overrides.endDate ?? '2027-02-28',
    originalEffortDays: overrides.originalEffortDays ?? 30,
    effortDays: overrides.effortDays ?? 30,
    score: overrides.score ?? 60,
    dependencies: overrides.dependencies ?? [],
    originalStatus: overrides.originalStatus ?? 'active',
    status: overrides.status ?? 'active',
    shiftMonths: 0,
    wasUnscheduled: false,
    ...overrides
  };
}

describe('csvMerger', () => {
  it('merges added, updated, unchanged and missing projects while preserving IDs, governance and manual assignments', () => {
    const existingBase: Project[] = [
      makeProject({
        id: 'existing-id-1',
        key: 'PRJ-1',
        title: 'Alpha',
        originalEffortDays: 30,
        effortDays: 30,
        originalAssignments: [{ personId: 'alice', effortDays: 30 }],
        assignments: [{ personId: 'alice', effortDays: 30 }],
        originalProjectLeadId: 'bob',
        projectLeadId: 'bob',
        hardDeadline: '2027-06-30',
        deadlineLabel: 'Audit',
        exclusiveGroup: 'Grp-A',
        isMandatoryOverride: true
      }),
      makeProject({
        id: 'existing-id-2',
        key: 'PRJ-2',
        title: 'Beta',
        originalEffortDays: 20,
        effortDays: 20
      }),
      makeProject({
        id: 'existing-id-3',
        key: 'PRJ-3',
        title: 'Removed In Jira'
      })
    ];

    const scenarios: ScenarioVariant[] = [
      {
        id: 'sc-1',
        name: 'Variante 1',
        color: '#2563eb',
        overrides: {
          'existing-id-1': { shiftMonths: 1, startDate: '2027-02-01', endDate: '2027-03-31' },
          'existing-id-3': { status: 'paused' }
        },
        addedProjects: [
          makeProject({ id: 'whatif-1', key: 'WHATIF-1', title: 'Pilot', isWhatIf: true })
        ],
        appliedChangeIds: ['existing-id-1', 'existing-id-3']
      }
    ];

    const imported: Project[] = [
      makeProject({
        id: 'new-random-id-1',
        key: 'prj-1', // case-insensitive match
        title: 'Alpha v2',
        originalEffortDays: 45,
        effortDays: 45,
        originalAssignments: [],
        assignments: [],
        originalProjectLeadId: null,
        projectLeadId: null
      }),
      makeProject({
        id: 'new-random-id-2',
        key: 'PRJ-2',
        title: 'Beta',
        originalEffortDays: 20,
        effortDays: 20
      }),
      makeProject({
        id: 'new-random-id-4',
        key: 'PRJ-4',
        title: 'Gamma Neu'
      })
    ];

    const kept = mergeCsvProjects({
      existingBaseProjects: existingBase,
      existingScenarios: scenarios,
      importedProjects: imported,
      options: {
        preserveGovernanceMetadata: true,
        preserveManualAssignments: true,
        missingStrategy: 'keep'
      }
    });

    expect(kept.summary).toEqual({
      addedCount: 1,
      updatedCount: 1,
      unchangedCount: 1,
      missingCount: 1,
      removedCount: 0,
      keptCount: 1
    });

    const prj1 = kept.baseProjects.find((p) => p.key.toUpperCase() === 'PRJ-1')!;
    expect(prj1.id).toBe('existing-id-1'); // ID preserved for scenario overrides!
    expect(prj1.title).toBe('Alpha v2');
    expect(prj1.effortDays).toBe(45);
    expect(prj1.hardDeadline).toBe('2027-06-30');
    expect(prj1.deadlineLabel).toBe('Audit');
    expect(prj1.exclusiveGroup).toBe('Grp-A');
    expect(prj1.isMandatoryOverride).toBe(true);
    expect(prj1.assignments).toEqual([{ personId: 'alice', effortDays: 30 }]);
    expect(prj1.projectLeadId).toBe('bob');

    const delta1 = kept.deltaItems.find((d) => d.key.toUpperCase() === 'PRJ-1');
    expect(delta1?.changedFields.map((f) => f.field)).toContain('Titel');
    expect(delta1?.changedFields.map((f) => f.field)).toContain('Aufwand (PT)');

    // When removing missing tickets, orphaned IDs are stripped from overrides/appliedChangeIds while What-If stays
    const removed = mergeCsvProjects({
      existingBaseProjects: existingBase,
      existingScenarios: scenarios,
      importedProjects: imported,
      options: {
        preserveGovernanceMetadata: true,
        preserveManualAssignments: true,
        missingStrategy: 'remove'
      }
    });
    expect(removed.summary.removedCount).toBe(1);
    expect(removed.baseProjects.some((p) => p.id === 'existing-id-3')).toBe(false);
    expect(removed.scenarios[0].overrides['existing-id-3']).toBeUndefined();
    expect(removed.scenarios[0].overrides['existing-id-1']).toBeDefined();
    expect(removed.scenarios[0].appliedChangeIds).toEqual(['existing-id-1']);
    expect(removed.scenarios[0].addedProjects).toHaveLength(1);
  });

  it('merges requiredSkills, tracks hardDeadline/lead changes, and deep-clones assignments', () => {
    const existingBase: Project[] = [
      makeProject({
        id: 'p1',
        key: 'PRJ-1',
        originalAssignments: [
          {
            personId: 'alice',
            effortDays: 10,
            monthlyEffort: { '2027-01': 10 }
          }
        ],
        assignments: [
          {
            personId: 'alice',
            effortDays: 10,
            monthlyEffort: { '2027-01': 10 }
          }
        ],
        requiredSkills: ['Java'],
        hardDeadline: null,
        originalProjectLeadId: null
      })
    ];
    const imported: Project[] = [
      makeProject({
        id: 'imp-1',
        key: 'PRJ-1',
        originalAssignments: [],
        assignments: [],
        requiredSkills: ['SAP', 'IAM'],
        hardDeadline: '2027-05-31',
        originalProjectLeadId: 'bob'
      })
    ];

    const res = mergeCsvProjects({
      existingBaseProjects: existingBase,
      existingScenarios: [],
      importedProjects: imported,
      options: {
        preserveGovernanceMetadata: true,
        preserveManualAssignments: true,
        missingStrategy: 'keep'
      }
    });

    const p1 = res.baseProjects[0];
    expect(p1.requiredSkills).toEqual(['IAM', 'SAP']);
    expect(p1.hardDeadline).toBe('2027-05-31');
    expect(p1.projectLeadId).toBe('bob');
    // Ensure deep clone of monthlyEffort map
    p1.assignments[0].monthlyEffort!['2027-01'] = 99;
    expect(p1.originalAssignments[0].monthlyEffort!['2027-01']).toBe(10);

    const changed = res.deltaItems[0].changedFields.map((f) => f.field);
    expect(changed).toContain('Benötigte Skills');
    expect(changed).toContain('Harte Frist');
    expect(changed).toContain('Projektleiter');
  });
});
