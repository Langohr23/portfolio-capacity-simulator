import { describe, expect, it } from 'vitest';
import { Project, ScenarioVariant } from '../../types/portfolio';
import {
  applyScenarioPatch,
  buildInitialScenarioState,
  extractScenarioPatch,
  materializeProjectsForScenario,
  remapScenarioOverridesOnConfigSave
} from '../scenarioHelpers';

function makeBase(): Project {
  return {
    id: 'p1',
    key: 'PRJ-1',
    title: 'Alpha',
    originalLayer: 'Grow',
    layer: 'Grow',
    teams: ['Team Old'],
    originalTeams: ['Team Old'],
    multiTeamMode: 'split',
    originalAssignments: [],
    assignments: [],
    originalProjectLeadId: null,
    projectLeadId: null,
    originalStartDate: '2027-01-01',
    originalEndDate: '2027-02-28',
    startDate: '2027-01-01',
    endDate: '2027-02-28',
    originalEffortDays: 30,
    effortDays: 30,
    score: 70,
    dependencies: [],
    originalStatus: 'active',
    status: 'active',
    shiftMonths: 0,
    wasUnscheduled: false
  };
}

describe('scenarioHelpers', () => {
  it('extracts and applies minimal scenario patches', () => {
    const base = makeBase();
    expect(extractScenarioPatch(base, base)).toBeNull();

    const modified: Project = {
      ...base,
      status: 'paused',
      shiftMonths: 2,
      startDate: '2027-03-01',
      endDate: '2027-04-30'
    };

    const patch = extractScenarioPatch(modified, base);
    expect(patch).toEqual({
      status: 'paused',
      shiftMonths: 2,
      startDate: '2027-03-01',
      endDate: '2027-04-30'
    });

    const applied = applyScenarioPatch(base, patch ?? undefined);
    expect(applied.status).toBe('paused');
    expect(applied.startDate).toBe('2027-03-01');
    expect(applied.title).toBe('Alpha');
  });

  it('materializes scenario overrides and remaps renamed teams / deleted layers', () => {
    const base = makeBase();
    const scenarios: ScenarioVariant[] = [
      {
        id: 'sc-1',
        name: 'Variante 1',
        color: '#2563eb',
        overrides: {
          p1: {
            teams: ['Team Old'],
            pinnedTeam: 'Team Old',
            layer: 'ObsoleteLayer'
          }
        },
        appliedChangeIds: []
      }
    ];

    const remapped = remapScenarioOverridesOnConfigSave(
      scenarios,
      { 'Team Old': 'Team New' },
      new Set(['Grow', 'Run']),
      'Grow'
    );

    const materialized = materializeProjectsForScenario([base], remapped[0]);
    expect(materialized[0].teams).toEqual(['Team New']);
    expect(materialized[0].pinnedTeam).toBe('Team New');
    expect(materialized[0].layer).toBe('Grow');
  });

  it('trims scenario description and omits empty description strings in buildInitialScenarioState', () => {
    const base = makeBase();
    const state = buildInitialScenarioState([base], [
      {
        id: 'sc-1',
        name: 'Fokus Q2',
        description: '  Compliance priorisieren  ',
        color: '#2563eb',
        overrides: {},
        appliedChangeIds: []
      },
      {
        id: 'sc-2',
        name: 'Leer',
        description: '   ',
        color: '#7c3aed',
        overrides: {},
        appliedChangeIds: []
      }
    ]);

    expect(state.scenarios[0].description).toBe('Compliance priorisieren');
    expect(state.scenarios[1].description).toBeUndefined();
  });

  it('materializes and remaps scenario-scoped What-If addedProjects', () => {
    const base = makeBase();
    const scenarios: ScenarioVariant[] = [
      {
        id: 'sc-wi',
        name: 'Mit Pilot',
        color: '#2563eb',
        overrides: {},
        addedProjects: [
          {
            ...makeBase(),
            id: 'wi-1',
            key: 'WHATIF-1',
            teams: ['Team Old'],
            originalTeams: ['Team Old'],
            layer: 'OldLayer',
            originalLayer: 'OldLayer',
            isWhatIf: true
          }
        ],
        appliedChangeIds: []
      }
    ];

    const remapped = remapScenarioOverridesOnConfigSave(
      scenarios,
      { 'Team Old': 'Team New' },
      new Set(['Grow', 'Run']),
      'Grow'
    );

    const materialized = materializeProjectsForScenario([base], remapped[0]);
    expect(materialized).toHaveLength(2);
    const wi = materialized.find((p) => p.id === 'wi-1')!;
    expect(wi.isWhatIf).toBe(true);
    expect(wi.teams).toEqual(['Team New']);
    expect(wi.layer).toBe('Grow');
    expect(wi.originalLayer).toBe('Grow');
  });

  it('isolates legacy leaked What-If projects into active scenario instead of baseProjects', () => {
    const base = makeBase();
    const leakedWhatIf: Project = {
      ...makeBase(),
      id: 'wi-legacy',
      key: 'WHATIF-9',
      isWhatIf: true
    };
    const state = buildInitialScenarioState(
      [base, leakedWhatIf],
      [
        {
          id: 'base-case',
          name: 'Base Case',
          color: '#2563eb',
          overrides: {},
          appliedChangeIds: []
        },
        {
          id: 'sc-alt',
          name: 'Variante A',
          color: '#7c3aed',
          overrides: {},
          appliedChangeIds: []
        }
      ],
      'sc-alt'
    );

    expect(state.baseProjects.map((p) => p.id)).toEqual(['p1']);
    expect(
      state.scenarios.find((s) => s.id === 'base-case')?.addedProjects
    ).toBeUndefined();
    expect(
      state.scenarios.find((s) => s.id === 'sc-alt')?.addedProjects?.map((p) => p.id)
    ).toEqual(['wi-legacy']);
  });

  it('removes deleted person IDs from scenario overrides and addedProjects while keeping effort and other assignees', () => {
    const base = makeBase();
    const scenarios: ScenarioVariant[] = [
      {
        id: 'sc-del',
        name: 'Variante',
        color: '#2563eb',
        overrides: {
          p1: {
            assignments: [
              { personId: 'person-a', effortDays: 20 },
              { personId: 'person-b', effortDays: 10 }
            ],
            projectLeadId: 'person-a'
          }
        },
        addedProjects: [
          {
            ...makeBase(),
            id: 'wi-del',
            key: 'WHATIF-2',
            effortDays: 40,
            originalEffortDays: 40,
            assignments: [
              { personId: 'person-a', effortDays: 25 },
              { personId: 'person-b', effortDays: 15 }
            ],
            originalAssignments: [
              { personId: 'person-a', effortDays: 40 }
            ],
            projectLeadId: 'person-a',
            originalProjectLeadId: 'person-a',
            isWhatIf: true
          }
        ],
        appliedChangeIds: []
      }
    ];

    const remapped = remapScenarioOverridesOnConfigSave(
      scenarios,
      {},
      new Set(['Grow', 'Run']),
      'Grow',
      new Set(['person-a'])
    );

    const sc = remapped[0];
    expect(sc.overrides.p1.assignments).toEqual([
      { personId: 'person-b', effortDays: 10 }
    ]);
    expect(sc.overrides.p1.projectLeadId).toBeNull();

    const wi = sc.addedProjects![0];
    expect(wi.effortDays).toBe(40);
    expect(wi.assignments).toEqual([{ personId: 'person-b', effortDays: 15 }]);
    expect(wi.originalAssignments).toEqual([]);
    expect(wi.projectLeadId).toBeNull();
    expect(wi.originalProjectLeadId).toBeNull();

    const materialized = materializeProjectsForScenario([base], sc);
    expect(materialized[0].effortDays).toBe(30);
    expect(materialized[0].assignments).toEqual([
      { personId: 'person-b', effortDays: 10 }
    ]);
    expect(materialized[0].projectLeadId).toBeNull();
  });
});
