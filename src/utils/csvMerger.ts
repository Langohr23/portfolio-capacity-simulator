import { Project, ScenarioVariant } from '../types/portfolio';
import {
  areAssignmentsEqual,
  areTeamsEqual,
  cloneAssignment
} from './capacityEngine';

export type CsvImportMode = 'merge' | 'replace';

export type CsvMissingStrategy = 'keep' | 'remove';

export interface CsvDeltaChangedField {
  field: string;
  before: string;
  after: string;
}

export interface CsvDeltaItem {
  key: string;
  title: string;
  kind: 'added' | 'updated' | 'unchanged' | 'missing';
  changedFields: CsvDeltaChangedField[];
}

export interface CsvMergeOptions {
  preserveGovernanceMetadata: boolean;
  preserveManualAssignments: boolean;
  missingStrategy: CsvMissingStrategy;
}

export interface CsvMergeSummary {
  addedCount: number;
  updatedCount: number;
  unchangedCount: number;
  missingCount: number;
  removedCount: number;
  keptCount: number;
}

export interface CsvMergeResult {
  baseProjects: Project[];
  scenarios: ScenarioVariant[];
  deltaItems: CsvDeltaItem[];
  summary: CsvMergeSummary;
}

function normalizeKey(key: string): string {
  return (key || '').trim().toUpperCase();
}

function normalizeDeps(deps: string[] | undefined): string[] {
  return Array.from(
    new Set((deps || []).map((d) => d.trim().toUpperCase()).filter(Boolean))
  ).sort();
}

function areDepsEqual(
  a: string[] | undefined,
  b: string[] | undefined
): boolean {
  const na = normalizeDeps(a);
  const nb = normalizeDeps(b);
  if (na.length !== nb.length) return false;
  return na.every((val, i) => val === nb[i]);
}

function formatDateRange(start: string | null, end: string | null): string {
  if (!start || !end) return 'Ungeplant';
  return `${start} – ${end}`;
}

export function mergeCsvProjects(params: {
  existingBaseProjects: Project[];
  existingScenarios: ScenarioVariant[];
  importedProjects: Project[];
  options: CsvMergeOptions;
}): CsvMergeResult {
  const { existingBaseProjects, existingScenarios, importedProjects, options } =
    params;

  const existingByKey = new Map<string, Project>();
  existingBaseProjects.forEach((p) => {
    existingByKey.set(normalizeKey(p.key), p);
  });

  const importedByKey = new Map<string, Project>();
  importedProjects.forEach((p) => {
    importedByKey.set(normalizeKey(p.key), p);
  });

  const nextBaseProjects: Project[] = [];
  const deltaItems: CsvDeltaItem[] = [];
  const removedProjectIds = new Set<string>();

  let addedCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;
  let missingCount = 0;
  let removedCount = 0;
  let keptCount = 0;

  const seenExistingKeys = new Set<string>();

  // 1) Process existing base projects in order
  for (const existing of existingBaseProjects) {
    const keyNorm = normalizeKey(existing.key);
    seenExistingKeys.add(keyNorm);
    const incoming = importedByKey.get(keyNorm);

    if (!incoming) {
      missingCount += 1;
      deltaItems.push({
        key: existing.key,
        title: existing.title,
        kind: 'missing',
        changedFields: []
      });
      if (options.missingStrategy === 'keep') {
        nextBaseProjects.push(existing);
        keptCount += 1;
      } else {
        removedProjectIds.add(existing.id);
        removedCount += 1;
      }
      continue;
    }

    const changedFields: CsvDeltaChangedField[] = [];

    if (existing.title !== incoming.title) {
      changedFields.push({
        field: 'Titel',
        before: existing.title,
        after: incoming.title
      });
    }
    if (existing.originalLayer !== incoming.originalLayer) {
      changedFields.push({
        field: 'Layer',
        before: existing.originalLayer,
        after: incoming.originalLayer
      });
    }
    const existingTeams = existing.originalTeams ?? existing.teams;
    const incomingTeams = incoming.originalTeams ?? incoming.teams;
    if (!areTeamsEqual(existingTeams, incomingTeams)) {
      changedFields.push({
        field: 'Teams',
        before: existingTeams.join(', '),
        after: incomingTeams.join(', ')
      });
    }
    const existingEffort = existing.originalEffortDays ?? existing.effortDays;
    const incomingEffort = incoming.originalEffortDays ?? incoming.effortDays;
    if (Math.abs(existingEffort - incomingEffort) > 0.05) {
      changedFields.push({
        field: 'Aufwand (PT)',
        before: String(existingEffort),
        after: String(incomingEffort)
      });
    }
    if (
      existing.originalStartDate !== incoming.originalStartDate ||
      existing.originalEndDate !== incoming.originalEndDate
    ) {
      changedFields.push({
        field: 'Zeitraum',
        before: formatDateRange(
          existing.originalStartDate,
          existing.originalEndDate
        ),
        after: formatDateRange(
          incoming.originalStartDate,
          incoming.originalEndDate
        )
      });
    }
    if (existing.originalStatus !== incoming.originalStatus) {
      changedFields.push({
        field: 'Status',
        before: existing.originalStatus,
        after: incoming.originalStatus
      });
    }
    if ((existing.score ?? null) !== (incoming.score ?? null)) {
      changedFields.push({
        field: 'Score',
        before: existing.score !== null ? String(existing.score) : '—',
        after: incoming.score !== null ? String(incoming.score) : '—'
      });
    }
    if (!areDepsEqual(existing.dependencies, incoming.dependencies)) {
      changedFields.push({
        field: 'Abhängigkeiten',
        before: existing.dependencies.join(', ') || '—',
        after: incoming.dependencies.join(', ') || '—'
      });
    }

    const keepExistingAssignments =
      options.preserveManualAssignments &&
      (incoming.originalAssignments?.length ?? 0) === 0 &&
      (existing.originalAssignments?.length ?? 0) > 0;

    const mergedOrigAssignments = keepExistingAssignments
      ? existing.originalAssignments.map(cloneAssignment)
      : incoming.originalAssignments.map(cloneAssignment);

    if (
      !keepExistingAssignments &&
      !areAssignmentsEqual(
        existing.originalAssignments,
        incoming.originalAssignments
      )
    ) {
      changedFields.push({
        field: 'Bearbeiter',
        before: `${existing.originalAssignments.length} Pers.`,
        after: `${incoming.originalAssignments.length} Pers.`
      });
    }

    const keepExistingLead =
      options.preserveManualAssignments &&
      !incoming.originalProjectLeadId &&
      Boolean(existing.originalProjectLeadId);

    const mergedOrigLeadId = keepExistingLead
      ? existing.originalProjectLeadId ?? null
      : incoming.originalProjectLeadId ?? null;

    if (
      (existing.originalProjectLeadId ?? null) !== (mergedOrigLeadId ?? null)
    ) {
      changedFields.push({
        field: 'Projektleiter',
        before: existing.originalProjectLeadId ? 'zugewiesen' : '—',
        after: mergedOrigLeadId ? 'zugewiesen' : '—'
      });
    }

    const mergedHardDeadline = options.preserveGovernanceMetadata
      ? incoming.hardDeadline ?? existing.hardDeadline ?? null
      : incoming.hardDeadline ?? null;

    if ((existing.hardDeadline ?? null) !== (mergedHardDeadline ?? null)) {
      changedFields.push({
        field: 'Harte Frist',
        before: existing.hardDeadline ?? '—',
        after: mergedHardDeadline ?? '—'
      });
    }

    const normSkills = (list?: string[]) =>
      Array.from(
        new Set((list || []).map((s) => s.trim()).filter(Boolean))
      ).sort();
    const existingSkills = normSkills(existing.requiredSkills);
    const incomingSkills = normSkills(incoming.requiredSkills);
    const mergedRequiredSkills =
      incomingSkills.length > 0
        ? incomingSkills
        : options.preserveGovernanceMetadata
        ? existingSkills
        : [];
    if (
      JSON.stringify(existingSkills) !== JSON.stringify(mergedRequiredSkills)
    ) {
      changedFields.push({
        field: 'Benötigte Skills',
        before: existingSkills.join(', ') || '—',
        after: mergedRequiredSkills.join(', ') || '—'
      });
    }

    const mergedMandatoryOverride = options.preserveGovernanceMetadata
      ? existing.isMandatoryOverride ?? null
      : null;

    const mergedDeadlineLabel = options.preserveGovernanceMetadata
      ? existing.deadlineLabel ?? ''
      : '';

    const mergedExclusiveGroup = options.preserveGovernanceMetadata
      ? existing.exclusiveGroup ?? null
      : null;

    const mergedProject: Project = {
      ...existing,
      key: incoming.key,
      title: incoming.title,
      issueType: incoming.issueType,
      originalLayer: incoming.originalLayer,
      layer: incoming.originalLayer,
      originalTeams: [...incomingTeams],
      teams: [...incomingTeams],
      multiTeamMode: 'split',
      pinnedTeam: undefined,
      originalAssignments: mergedOrigAssignments,
      assignments: mergedOrigAssignments.map(cloneAssignment),
      originalProjectLeadId: mergedOrigLeadId,
      projectLeadId: mergedOrigLeadId,
      originalStartDate: incoming.originalStartDate,
      originalEndDate: incoming.originalEndDate,
      startDate: incoming.originalStartDate,
      endDate: incoming.originalEndDate,
      originalEffortDays: incomingEffort,
      effortDays: incomingEffort,
      score: incoming.score,
      dependencies: [...incoming.dependencies],
      requiredSkills:
        mergedRequiredSkills.length > 0 ? mergedRequiredSkills : undefined,
      originalStatus: incoming.originalStatus,
      status: incoming.originalStatus,
      shiftMonths: 0,
      wasUnscheduled: incoming.wasUnscheduled,
      isMandatoryOverride: mergedMandatoryOverride,
      hardDeadline: mergedHardDeadline,
      deadlineLabel: mergedDeadlineLabel,
      exclusiveGroup: mergedExclusiveGroup,
      cabDecisionReason: '',
      isOverrideDecision: false
    };

    nextBaseProjects.push(mergedProject);

    if (changedFields.length > 0) {
      updatedCount += 1;
      deltaItems.push({
        key: incoming.key,
        title: incoming.title,
        kind: 'updated',
        changedFields
      });
    } else {
      unchangedCount += 1;
      deltaItems.push({
        key: incoming.key,
        title: incoming.title,
        kind: 'unchanged',
        changedFields: []
      });
    }
  }

  // 2) Append newly discovered projects from CSV
  for (const incoming of importedProjects) {
    const keyNorm = normalizeKey(incoming.key);
    if (seenExistingKeys.has(keyNorm) || existingByKey.has(keyNorm)) continue;
    nextBaseProjects.push(incoming);
    addedCount += 1;
    deltaItems.push({
      key: incoming.key,
      title: incoming.title,
      kind: 'added',
      changedFields: []
    });
  }

  // 3) Clean up removed IDs from scenario overrides and appliedChangeIds (keep addedProjects intact!)
  const nextScenarios: ScenarioVariant[] = existingScenarios.map((sc) => {
    if (removedProjectIds.size === 0) return sc;
    const nextOverrides: ScenarioVariant['overrides'] = {};
    Object.keys(sc.overrides).forEach((pid) => {
      if (!removedProjectIds.has(pid)) {
        nextOverrides[pid] = sc.overrides[pid];
      }
    });
    const nextApplied = sc.appliedChangeIds.filter(
      (id) => !removedProjectIds.has(id)
    );
    return {
      ...sc,
      overrides: nextOverrides,
      appliedChangeIds: nextApplied
    };
  });

  return {
    baseProjects: nextBaseProjects,
    scenarios: nextScenarios,
    deltaItems,
    summary: {
      addedCount,
      updatedCount,
      unchangedCount,
      missingCount,
      removedCount,
      keptCount
    }
  };
}
