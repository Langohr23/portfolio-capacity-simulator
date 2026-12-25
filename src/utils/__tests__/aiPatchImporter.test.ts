import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYERS, Project } from '../../types/portfolio';
import {
  applyAiPatchItems,
  extractJsonPayload,
  parseAiPatchJson
} from '../aiPatchImporter';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: overrides.id ?? 'p1',
    key: overrides.key ?? 'IT-101',
    title: overrides.title ?? 'Projekt Alpha',
    originalLayer: overrides.originalLayer ?? 'Grow',
    layer: overrides.layer ?? 'Grow',
    teams: overrides.teams ?? ['Team A'],
    originalTeams: overrides.originalTeams ?? ['Team A'],
    multiTeamMode: overrides.multiTeamMode ?? 'split',
    originalAssignments: overrides.originalAssignments ?? [],
    assignments: overrides.assignments ?? [],
    originalStartDate: overrides.originalStartDate ?? '2027-01-01',
    originalEndDate: overrides.originalEndDate ?? '2027-02-28',
    startDate: overrides.startDate ?? '2027-01-01',
    endDate: overrides.endDate ?? '2027-02-28',
    originalEffortDays: overrides.originalEffortDays ?? 20,
    effortDays: overrides.effortDays ?? 20,
    score: overrides.score ?? 50,
    dependencies: overrides.dependencies ?? [],
    originalStatus: overrides.originalStatus ?? 'active',
    status: overrides.status ?? 'active',
    shiftMonths: overrides.shiftMonths ?? 0,
    wasUnscheduled: overrides.wasUnscheduled ?? false,
    ...overrides
  };
}

describe('aiPatchImporter', () => {
  const projects: Project[] = [
    makeProject({
      id: 'p1',
      key: 'IT-101',
      layer: 'Mandatory/Compliance',
      originalLayer: 'Mandatory/Compliance',
      hardDeadline: '2027-03-31',
      deadlineLabel: 'NIS2'
    }),
    makeProject({
      id: 'p2',
      key: 'IT-202',
      title: 'Projekt Beta',
      layer: 'Grow'
    })
  ];

  it('extracts JSON from fenced markdown LLM replies', () => {
    const reply = [
      'Hier ist mein Optimierungsvorschlag:',
      '```json',
      '[{"key": "IT-202", "startDate": "2027-03-01", "endDate": "2027-04-30", "reason": "Entlastung Q1"}]',
      '```',
      'Viel Erfolg!'
    ].join('\n');

    expect(extractJsonPayload(reply)).toBe(
      '[{"key": "IT-202", "startDate": "2027-03-01", "endDate": "2027-04-30", "reason": "Entlastung Q1"}]'
    );

    const parsed = parseAiPatchJson(reply, projects, DEFAULT_LAYERS);
    expect(parsed.errors).toEqual([]);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].key).toBe('IT-202');
    expect(parsed.items[0].newStartDate).toBe('2027-03-01');
  });

  it('accepts wrapper objects, tracks unknown keys, and validates date ranges', () => {
    const wrapped = JSON.stringify({
      patches: [
        { key: 'UNKNOWN-99', status: 'paused' },
        { key: 'IT-202', startDate: '2027-05-01', endDate: '2027-04-01' },
        { key: 'it-202', status: 'paused', reason: 'Prio niedrig' }
      ]
    });

    const parsed = parseAiPatchJson(wrapped, projects, DEFAULT_LAYERS);
    expect(parsed.unknownKeys).toEqual(['UNKNOWN-99']);
    expect(parsed.errors.some((e) => e.includes('vor Startdatum'))).toBe(true);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].newStatus).toBe('paused');
  });

  it('flags mandatory and hardDeadline violations and applies patch items cleanly', () => {
    const raw = JSON.stringify([
      {
        key: 'IT-101',
        startDate: '2027-02-01',
        endDate: '2027-04-30',
        status: 'active',
        reason: 'Schiebung nötig'
      }
    ]);

    const parsed = parseAiPatchJson(raw, projects, DEFAULT_LAYERS);
    expect(parsed.errors).toEqual([]);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].isMandatoryAffected).toBe(true);
    expect(parsed.items[0].exceedsHardDeadline).toBe(true);
    expect(parsed.items[0].warnings.length).toBe(2);

    const applied = applyAiPatchItems(projects, parsed.items);
    const p1 = applied.find((p) => p.id === 'p1')!;
    expect(p1.startDate).toBe('2027-02-01');
    expect(p1.endDate).toBe('2027-04-30');
    expect(p1.cabDecisionReason).toBe('Schiebung nötig');
    expect(p1.isOverrideDecision).toBe(true);
  });
});
