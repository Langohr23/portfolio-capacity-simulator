import { LayerConfig, Project, ProjectStatus } from '../types/portfolio';
import { isProjectMandatory, shiftAssignmentsWithProject } from './capacityEngine';
import { computeExactMonthShift, formatDateDE, parseIsoParts } from './dateUtils';

export interface RawAiPatch {
  key?: string;
  startDate?: string | null;
  endDate?: string | null;
  status?: string;
  reason?: string;
}

export interface ValidatedAiPatchItem {
  id: string;
  projectId: string;
  key: string;
  title: string;
  oldStartDate: string | null;
  oldEndDate: string | null;
  oldStatus: ProjectStatus;
  newStartDate: string | null;
  newEndDate: string | null;
  newStatus: ProjectStatus;
  reason: string;
  isMandatoryAffected: boolean;
  exceedsHardDeadline: boolean;
  warnings: string[];
}

export interface AiPatchParseResult {
  items: ValidatedAiPatchItem[];
  unknownKeys: string[];
  errors: string[];
}

const VALID_STATUS_SET = new Set<string>([
  'active',
  'paused',
  'stopped',
  'completed',
  'unscheduled'
]);

/**
 * Extracts a JSON payload from raw text, stripping surrounding Markdown code fences
 * when the user pastes a full LLM response.
 */
export function extractJsonPayload(rawText: string): string {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return '';

  const typedJsonMatch = trimmed.match(/```(?:json|JSON)\s*([\s\S]*?)```/);
  if (typedJsonMatch && typedJsonMatch[1]) {
    return typedJsonMatch[1].trim();
  }

  const genericFenceMatch = trimmed.match(/```\s*([\s\S]*?)```/);
  if (genericFenceMatch && genericFenceMatch[1]) {
    return genericFenceMatch[1].trim();
  }

  return trimmed;
}

function isValidDateOrNull(val: unknown): val is string | null | undefined {
  if (val === undefined || val === null || val === '') return true;
  if (typeof val !== 'string') return false;
  return Boolean(parseIsoParts(val.trim()));
}

export function parseAiPatchJson(
  rawText: string,
  projects: Project[],
  layers: LayerConfig[]
): AiPatchParseResult {
  const errors: string[] = [];
  const unknownKeys: string[] = [];
  const items: ValidatedAiPatchItem[] = [];

  const jsonText = extractJsonPayload(rawText);
  if (!jsonText) {
    return {
      items: [],
      unknownKeys: [],
      errors: ['Bitte fügen Sie einen JSON-Vorschlag oder eine KI-Antwort ein.']
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Ungültiges JSON-Format.';
    return {
      items: [],
      unknownKeys: [],
      errors: [`JSON konnte nicht geparst werden: ${msg}`]
    };
  }

  let rawEntries: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawEntries = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const candidate = obj.patches ?? obj.changes ?? obj.proposals ?? obj.projects;
    if (Array.isArray(candidate)) {
      rawEntries = candidate;
    }
  }

  if (!rawEntries) {
    return {
      items: [],
      unknownKeys: [],
      errors: [
        'Erwartet wird ein JSON-Array `[{ "key": "...", ... }]` oder ein Objekt mit `patches`, `changes`, `proposals` oder `projects`.'
      ]
    };
  }

  const projectByKey = new Map<string, Project>();
  projects.forEach((p) => {
    projectByKey.set(p.key.trim().toUpperCase(), p);
  });

  const seenProjectIds = new Set<string>();

  rawEntries.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`Eintrag #${idx + 1}: Kein gültiges Objekt.`);
      return;
    }

    const rec = entry as RawAiPatch;
    const rawKey = typeof rec.key === 'string' ? rec.key.trim() : '';
    if (!rawKey) {
      errors.push(`Eintrag #${idx + 1}: Feld "key" fehlt.`);
      return;
    }

    const project = projectByKey.get(rawKey.toUpperCase());
    if (!project) {
      if (!unknownKeys.includes(rawKey)) {
        unknownKeys.push(rawKey);
      }
      return;
    }

    if (seenProjectIds.has(project.id)) {
      errors.push(
        `Eintrag #${idx + 1} (${project.key}): Doppelter Eintrag wird übersprungen.`
      );
      return;
    }

    if (!isValidDateOrNull(rec.startDate)) {
      errors.push(
        `${project.key}: Ungültiges Startdatum „${String(rec.startDate)}“ (erwartet YYYY-MM-DD).`
      );
      return;
    }

    if (!isValidDateOrNull(rec.endDate)) {
      errors.push(
        `${project.key}: Ungültiges Enddatum „${String(rec.endDate)}“ (erwartet YYYY-MM-DD).`
      );
      return;
    }

    let rawStatus =
      typeof rec.status === 'string' ? rec.status.trim().toLowerCase() : undefined;
    if (rawStatus !== undefined && rawStatus !== '' && !VALID_STATUS_SET.has(rawStatus)) {
      errors.push(
        `${project.key}: Unbekannter Status „${String(rec.status)}“ (erlaubt: active, paused, stopped, completed, unscheduled).`
      );
      return;
    }
    if (rawStatus === '') rawStatus = undefined;

    let newStartDate: string | null =
      rec.startDate === undefined
        ? project.startDate
        : rec.startDate === null || rec.startDate === ''
        ? null
        : rec.startDate.trim();
    let newEndDate: string | null =
      rec.endDate === undefined
        ? project.endDate
        : rec.endDate === null || rec.endDate === ''
        ? null
        : rec.endDate.trim();
    let newStatus: ProjectStatus = project.status;

    if (rawStatus === 'unscheduled') {
      newStartDate = null;
      newEndDate = null;
      newStatus = 'active';
    } else if (rawStatus) {
      newStatus = rawStatus as ProjectStatus;
    }

    if (Boolean(newStartDate) !== Boolean(newEndDate)) {
      errors.push(
        `${project.key}: Start- und Enddatum müssen entweder beide gesetzt oder beide leer sein.`
      );
      return;
    }

    if (newStartDate && newEndDate && newEndDate < newStartDate) {
      errors.push(
        `${project.key}: Enddatum (${formatDateDE(
          newEndDate
        )}) liegt vor Startdatum (${formatDateDE(newStartDate)}).`
      );
      return;
    }

    const datesChanged =
      newStartDate !== project.startDate || newEndDate !== project.endDate;
    const statusChanged = newStatus !== project.status;
    if (!datesChanged && !statusChanged) {
      return;
    }

    const warnings: string[] = [];
    const mandatory = isProjectMandatory(project, layers, 'simulated');
    const isRestrictive =
      newStatus === 'paused' ||
      newStatus === 'stopped' ||
      (project.endDate !== null &&
        newEndDate !== null &&
        newEndDate > project.endDate) ||
      (project.startDate !== null && newStartDate === null);
    const isMandatoryAffected = mandatory && isRestrictive;

    if (isMandatoryAffected) {
      warnings.push(
        'Pflichtprojekt (Mandatory) wird pausiert, gestoppt oder verzögert.'
      );
    }

    const exceedsHardDeadline = Boolean(
      project.hardDeadline &&
        newEndDate &&
        newEndDate > project.hardDeadline &&
        newStatus === 'active'
    );
    if (exceedsHardDeadline && project.hardDeadline) {
      warnings.push(
        `Enddatum überschreitet harte Frist${
          project.deadlineLabel ? ` „${project.deadlineLabel}“` : ''
        } (${formatDateDE(project.hardDeadline)}).`
      );
    }

    seenProjectIds.add(project.id);
    items.push({
      id: `ai-patch-${project.id}`,
      projectId: project.id,
      key: project.key,
      title: project.title,
      oldStartDate: project.startDate,
      oldEndDate: project.endDate,
      oldStatus: project.status,
      newStartDate,
      newEndDate,
      newStatus,
      reason: typeof rec.reason === 'string' ? rec.reason.trim() : '',
      isMandatoryAffected,
      exceedsHardDeadline,
      warnings
    });
  });

  return {
    items,
    unknownKeys,
    errors
  };
}

export function applyAiPatchItems(
  projects: Project[],
  selectedItems: ValidatedAiPatchItem[]
): Project[] {
  const byId = new Map<string, ValidatedAiPatchItem>();
  selectedItems.forEach((item) => byId.set(item.projectId, item));

  return projects.map((p) => {
    const item = byId.get(p.id);
    if (!item) return p;

    const shiftMonths = !p.wasUnscheduled
      ? computeExactMonthShift(
          p.originalStartDate,
          p.originalEndDate,
          item.newStartDate,
          item.newEndDate
        ) ?? 0
      : 0;

    return {
      ...p,
      startDate: item.newStartDate,
      endDate: item.newEndDate,
      status: item.newStatus,
      shiftMonths,
      assignments: shiftAssignmentsWithProject(
        p.assignments,
        p.startDate,
        p.endDate,
        item.newStartDate,
        item.newEndDate
      ),
      ...(item.reason ? { cabDecisionReason: item.reason } : {}),
      ...(item.isMandatoryAffected || item.exceedsHardDeadline
        ? { isOverrideDecision: true }
        : {})
    };
  });
}
