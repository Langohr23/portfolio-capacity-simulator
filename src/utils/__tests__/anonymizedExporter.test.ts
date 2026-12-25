import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYERS,
  Department,
  PersonCapacity,
  Project,
  TeamCapacity
} from '../../types/portfolio';
import {
  buildAnonymizedAiPrompt,
  buildAnonymizedPlanExport,
  generateAnonymizedPlanCsv
} from '../anonymizedExporter';
import { makeMonthBucket } from '../dateUtils';

describe('anonymizedExporter', () => {
  const months = [makeMonthBucket(2027, 1), makeMonthBucket(2027, 2)];

  const departments: Department[] = [
    { id: 'dept-1', name: 'IT Core', color: '#2563eb' }
  ];

  const teamCapacities: TeamCapacity[] = [
    {
      teamName: 'Cloud Team',
      departmentId: 'dept-1',
      grossCapacityPerMonth: 20,
      runPct: 25
    }
  ];

  const people: PersonCapacity[] = [
    {
      id: 'person-secret-id-99',
      name: 'Erika Mustermann',
      teamName: 'Cloud Team',
      skills: ['Kubernetes', 'Terraform'],
      grossCapacityPerMonth: 20,
      runPct: 25,
      resourceType: 'external',
      vendor: 'Geheime Beratung GmbH',
      contractEndDate: '2027-06-30',
      startDate: '2027-01-04',
      dayRate: 1450,
      capacityOverrides: {
        '2027-02': { gross: 12, runPct: 10 }
      },
      vacations: {
        '2027-01': 3
      }
    }
  ];

  const projects: Project[] = [
    {
      id: 'internal-db-id-77',
      key: 'CLD-101',
      title: 'Plattform-Migration',
      originalLayer: 'Mandatory/Compliance',
      layer: 'Mandatory/Compliance',
      teams: ['Cloud Team'],
      originalTeams: ['Cloud Team'],
      multiTeamMode: 'split',
      originalAssignments: [{ personId: 'person-secret-id-99', effortDays: 20 }],
      assignments: [{ personId: 'person-secret-id-99', effortDays: 20 }],
      originalProjectLeadId: 'person-secret-id-99',
      projectLeadId: 'person-secret-id-99',
      originalStartDate: '2027-01-01',
      originalEndDate: '2027-02-28',
      startDate: '2027-01-01',
      endDate: '2027-02-28',
      originalEffortDays: 20,
      effortDays: 20,
      score: 90,
      dependencies: [],
      originalStatus: 'active',
      status: 'active',
      shiftMonths: 0,
      wasUnscheduled: false,
      isMandatoryOverride: null,
      hardDeadline: '2027-03-31',
      deadlineLabel: 'Vertraulicher Vorstandsbeschluss',
      exclusiveGroup: 'Migration-Option',
      cabDecisionReason: 'Geheime interne Notiz von Erika',
      isOverrideDecision: true
    }
  ];

  it('includes constraints and vacationPT while strictly stripping PII from JSON, CSV and prompt', () => {
    const exported = buildAnonymizedPlanExport({
      projects,
      departments,
      teamCapacities,
      people,
      layers: DEFAULT_LAYERS,
      months,
      horizonMonths: 12,
      options: {
        mode: 'simulated',
        omitProjectTitles: false
      }
    });

    expect(exported.capacities.overallMonthlyUtilization[0].vacationPT).toBe(3);
    expect(exported.capacities.teams[0].monthlyUtilization[0].vacationPT).toBe(3);
    expect(exported.capacities.departments[0].monthlyUtilization[0].vacationPT).toBe(3);

    const p = exported.projects[0];
    expect(p.isMandatory).toBe(true);
    expect(p.hardDeadline).toBe('2027-03-31');
    expect(p.exclusiveGroup).toBe('Migration-Option');

    const json = JSON.stringify(exported, null, 2);
    const csv = generateAnonymizedPlanCsv(exported);
    const prompt = buildAnonymizedAiPrompt(exported);

    const forbiddenValues = [
      'Erika Mustermann',
      'Erika',
      'person-secret-id-99',
      'Geheime Beratung GmbH',
      '2027-06-30',
      '2027-01-04',
      '1450',
      'capacityOverrides',
      'dayRate',
      'Geheime interne Notiz',
      'Vertraulicher Vorstandsbeschluss',
      'internal-db-id-77',
      'https://jira'
    ];

    for (const secret of forbiddenValues) {
      expect(json).not.toContain(secret);
      expect(csv).not.toContain(secret);
      expect(prompt).not.toContain(secret);
    }

    expect(csv).toContain('Pflicht (Mandatory)');
    expect(csv).toContain('Harte Frist');
    expect(csv).toContain('Entweder-oder-Gruppe');
    expect(csv).toContain('2027-03-31');
    expect(csv).toContain('Migration-Option');
    expect(prompt).toContain('```json');
  });

  it('omits project titles when omitProjectTitles is enabled', () => {
    const exported = buildAnonymizedPlanExport({
      projects,
      departments,
      teamCapacities,
      people,
      layers: DEFAULT_LAYERS,
      months,
      horizonMonths: 12,
      options: {
        mode: 'simulated',
        omitProjectTitles: true
      }
    });

    expect(exported.projects[0].title).toBeUndefined();
    const json = JSON.stringify(exported);
    const csv = generateAnonymizedPlanCsv(exported);
    expect(json).not.toContain('Plattform-Migration');
    expect(csv).not.toContain('Plattform-Migration');
    expect(json).toContain('CLD-101');
  });
});
