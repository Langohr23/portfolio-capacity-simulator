import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_DEPARTMENTS, DEFAULT_LAYERS } from '../../types/portfolio';
import { mergeImportedCapacities } from '../capacityIO';
import { SCENARIO_FORMAT, parseScenarioJson } from '../scenarioIO';
import {
  STORAGE_KEY,
  clearPersistedState,
  loadPersistedState,
  savePersistedState
} from '../storage';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
}

describe('storage & scenarioIO', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  let storageMock: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    storageMock = createMemoryStorage();
    (globalThis as { window?: unknown }).window = {
      localStorage: storageMock
    };
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('saves, loads and clears persisted v7 state cleanly', () => {
    savePersistedState({
      version: 7,
      datasetName: 'Aktuelles Portfolio',
      isDemo: false,
      horizonMonths: 12,
      horizonStartMonth: '2027-04',
      holidays: ['2027-01-01', '2027-12-25'],
      projects: [
        {
          id: 'p1',
          key: 'P-1',
          title: 'Testprojekt',
          originalLayer: 'Grow',
          layer: 'Grow',
          teams: ['Team A'],
          originalTeams: ['Team A'],
          multiTeamMode: 'split',
          originalAssignments: [],
          assignments: [
            {
              personId: 'u1',
              effortDays: 15,
              effortProfile: 'frontloaded',
              startDate: '2027-01-01',
              endDate: '2027-02-15',
              monthlyEffort: { '2027-01': 10, '2027-02': 5 }
            }
          ],
          startDate: '2027-01-01',
          endDate: '2027-02-28',
          originalStartDate: '2027-01-01',
          originalEndDate: '2027-02-28',
          originalEffortDays: 20,
          effortDays: 20,
          effortProfile: 'frontloaded',
          requiredSkills: ['Cloud', 'IAM'],
          score: 50,
          dependencies: [],
          originalStatus: 'active',
          status: 'active',
          shiftMonths: 0,
          wasUnscheduled: false
        }
      ],
      layers: DEFAULT_LAYERS,
      departments: DEFAULT_DEPARTMENTS,
      teamCapacities: [
        {
          teamName: 'Team A',
          departmentId: 'dept-applications',
          grossCapacityPerMonth: 20,
          runPct: 35
        }
      ],
      people: [
        {
          id: 'u1',
          name: 'Max',
          teamName: 'Team A',
          skills: ['Cloud'],
          grossCapacityPerMonth: 20,
          runPct: 40,
          resourceType: 'external',
          startDate: '2027-01-15',
          dayRate: 1200,
          capacityOverrides: { '2027-02': { gross: 16, runPct: 25 } },
          vacations: { '2027-01': 2 }
        }
      ],
      scenarios: [
        {
          id: 'base-case',
          name: 'Base Case',
          description: '  Fokus Compliance ohne neue Externe  ',
          color: '#2563eb',
          overrides: {},
          appliedChangeIds: []
        }
      ],
      activeScenarioId: 'base-case'
    });

    expect(storageMock.getItem(STORAGE_KEY)).not.toBeNull();
    const loaded = loadPersistedState();
    expect(loaded).not.toBeNull();
    expect(loaded?.version).toBe(7);
    expect(loaded?.datasetName).toBe('Aktuelles Portfolio');
    expect(loaded?.horizonStartMonth).toBe('2027-04');
    expect(loaded?.holidays).toEqual(['2027-01-01', '2027-12-25']);
    expect(loaded?.projects[0].effortProfile).toBe('frontloaded');
    expect(loaded?.projects[0].requiredSkills).toEqual(['Cloud', 'IAM']);
    expect(loaded?.projects[0].assignments[0]).toEqual({
      personId: 'u1',
      effortDays: 15,
      effortProfile: 'frontloaded',
      startDate: '2027-01-01',
      endDate: '2027-02-15',
      monthlyEffort: { '2027-01': 10, '2027-02': 5 }
    });
    expect(loaded?.teamCapacities[0].runPct).toBe(35);
    expect(loaded?.people?.[0].vacations).toEqual({ '2027-01': 2 });
    expect(loaded?.people?.[0].startDate).toBe('2027-01-15');
    expect(loaded?.people?.[0].dayRate).toBe(1200);
    expect(loaded?.people?.[0].capacityOverrides).toEqual({
      '2027-02': { gross: 16, runPct: 25 }
    });
    expect(loaded?.scenarios?.[0].description).toBe(
      'Fokus Compliance ohne neue Externe'
    );

    clearPersistedState();
    expect(storageMock.getItem(STORAGE_KEY)).toBeNull();
    expect(loadPersistedState()).toBeNull();
  });

  it('ignores malformed state without departments array', () => {
    storageMock.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 7,
        datasetName: 'Broken',
        projects: [],
        teamCapacities: []
      })
    );
    expect(loadPersistedState()).toBeNull();
  });

  it('returns version 7 and preserves v7 fields in parseScenarioJson', () => {
    const raw = JSON.stringify({
      format: SCENARIO_FORMAT,
      version: 7,
      datasetName: 'Test-Szenario',
      horizonMonths: 12,
      horizonStartMonth: '2027-05',
      holidays: ['2027-05-01'],
      projects: [
        {
          id: 'p1',
          key: 'PRJ-1',
          title: 'Test',
          layer: 'Grow',
          teams: ['Team A'],
          effortDays: 10,
          effortProfile: 'bell',
          requiredSkills: ['Security'],
          assignments: [
            {
              personId: 'u1',
              effortDays: 10,
              effortProfile: 'backloaded',
              startDate: '2027-02-01',
              endDate: '2027-03-31',
              monthlyEffort: { '2027-02': 4, '2027-03': 6 }
            }
          ],
          status: 'active'
        }
      ],
      teamCapacities: [
        {
          teamName: 'Team A',
          grossCapacityPerMonth: 20,
          runPct: 40
        }
      ],
      people: [
        {
          id: 'u1',
          name: 'Anna',
          teamName: 'Team A',
          skills: ['Cloud'],
          grossCapacityPerMonth: 20,
          runPct: 40,
          resourceType: 'external',
          startDate: '2027-02-01',
          dayRate: 950,
          capacityOverrides: { '2027-03': { gross: 15 } },
          vacations: { '2027-03': 5 }
        }
      ],
      scenarios: [
        {
          id: 'sc-opt',
          name: 'Constrained',
          description: ' Ohne Überlast in Q2 ',
          color: '#7c3aed',
          overrides: {},
          appliedChangeIds: []
        }
      ]
    });

    const result = parseScenarioJson(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.version).toBe(7);
      expect(result.data.horizonStartMonth).toBe('2027-05');
      expect(result.data.holidays).toEqual(['2027-05-01']);
      expect(result.data.projects[0].effortProfile).toBe('bell');
      expect(result.data.projects[0].requiredSkills).toEqual(['Security']);
      expect(result.data.projects[0].assignments[0]).toEqual({
        personId: 'u1',
        effortDays: 10,
        effortProfile: 'backloaded',
        startDate: '2027-02-01',
        endDate: '2027-03-31',
        monthlyEffort: { '2027-02': 4, '2027-03': 6 }
      });
      expect(result.data.people?.[0].vacations).toEqual({ '2027-03': 5 });
      expect(result.data.people?.[0].startDate).toBe('2027-02-01');
      expect(result.data.people?.[0].dayRate).toBe(950);
      expect(result.data.people?.[0].capacityOverrides).toEqual({
        '2027-03': { gross: 15 }
      });
      expect(result.data.scenarios?.[0].description).toBe(
        'Ohne Überlast in Q2'
      );
    }
  });

  it('rejects scenario team entries without valid runPct', () => {
    const raw = JSON.stringify({
      format: SCENARIO_FORMAT,
      version: 7,
      projects: [
        {
          id: 'p1',
          key: 'PRJ-1',
          title: 'Test',
          layer: 'Grow',
          teams: ['Team A'],
          effortDays: 10,
          status: 'active'
        }
      ],
      teamCapacities: [
        {
          teamName: 'Team A',
          grossCapacityPerMonth: 20,
          projectPct: 60
        }
      ]
    });

    const result = parseScenarioJson(raw);
    expect(result.ok).toBe(false);
  });

  it('preserves startDate, dayRate and capacityOverrides in mergeImportedCapacities', () => {
    const merged = mergeImportedCapacities({
      currentDepartments: DEFAULT_DEPARTMENTS,
      currentTeams: [
        {
          teamName: 'Team A',
          departmentId: 'dept-applications',
          grossCapacityPerMonth: 20,
          runPct: 40
        }
      ],
      currentPeople: [
        {
          id: 'p1',
          name: 'Alex',
          teamName: 'Team A',
          skills: ['Cloud'],
          grossCapacityPerMonth: 20,
          runPct: 40
        }
      ],
      assignedPersonIds: ['p1'],
      referencedTeamNames: ['Team A'],
      importedDepartments: DEFAULT_DEPARTMENTS,
      importedTeams: [
        {
          teamName: 'Team A',
          departmentId: 'dept-applications',
          grossCapacityPerMonth: 20,
          runPct: 40
        }
      ],
      importedPeople: [
        {
          id: 'imp-p1',
          name: 'Alex',
          teamName: 'Team A',
          skills: ['Cloud', 'K8s'],
          grossCapacityPerMonth: 20,
          runPct: 10,
          resourceType: 'external',
          startDate: '2027-02-01',
          contractEndDate: '2027-12-31',
          dayRate: 1200,
          capacityOverrides: { '2027-03': { gross: 16, runPct: 20 } },
          vacations: { '2027-04': 5 }
        }
      ],
      mode: 'merge'
    });

    const alex = merged.people.find((p) => p.id === 'p1');
    expect(alex?.startDate).toBe('2027-02-01');
    expect(alex?.contractEndDate).toBe('2027-12-31');
    expect(alex?.dayRate).toBe(1200);
    expect(alex?.capacityOverrides).toEqual({
      '2027-03': { gross: 16, runPct: 20 }
    });
    expect(alex?.vacations).toEqual({ '2027-04': 5 });
  });
});
