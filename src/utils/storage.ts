import {
  DEFAULT_LAYERS,
  EffortProfile,
  LayerConfig,
  PersistedState,
  Project,
  ScenarioVariant,
  isDefaultMandatoryLayerId
} from '../types/portfolio';
import {
  normalizeAssignment,
  normalizeCapacityOverridesMap,
  normalizeHolidaysList,
  normalizeVacationsMap
} from './capacityEngine';

export const STORAGE_KEY = 'portfolio_capacity_simulator_v7';

const VALID_PROFILES = new Set<EffortProfile>([
  'linear',
  'frontloaded',
  'backloaded',
  'bell'
]);

function normalizeEffortProfile(val: unknown): EffortProfile | undefined {
  return typeof val === 'string' && VALID_PROFILES.has(val as EffortProfile)
    ? (val as EffortProfile)
    : undefined;
}

function normalizeSkillsList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = Array.from(
    new Set(
      raw
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
  return out.length > 0 ? out : undefined;
}

function normalizeProjectRecord(p: Project): Project {
  const teams = Array.isArray(p.teams) ? p.teams : ['Allgemein'];
  return {
    ...p,
    originalLayer:
      typeof p.originalLayer === 'string' && p.originalLayer.trim()
        ? p.originalLayer
        : p.layer,
    teams,
    originalTeams: Array.isArray(p.originalTeams)
      ? p.originalTeams
      : [...teams],
    originalEffortDays:
      typeof p.originalEffortDays === 'number' && isFinite(p.originalEffortDays)
        ? p.originalEffortDays
        : p.effortDays,
    originalAssignments: Array.isArray(p.originalAssignments)
      ? p.originalAssignments
          .map((a) => normalizeAssignment(a))
          .filter((a): a is NonNullable<typeof a> => a !== null)
      : [],
    assignments: Array.isArray(p.assignments)
      ? p.assignments
          .map((a) => normalizeAssignment(a))
          .filter((a): a is NonNullable<typeof a> => a !== null)
      : [],
    originalProjectLeadId:
      typeof p.originalProjectLeadId === 'string'
        ? p.originalProjectLeadId
        : null,
    projectLeadId:
      typeof p.projectLeadId === 'string' ? p.projectLeadId : null,
    isMandatoryOverride:
      p.isMandatoryOverride === true
        ? true
        : p.isMandatoryOverride === false
        ? false
        : null,
    hardDeadline:
      typeof p.hardDeadline === 'string' && p.hardDeadline.trim()
        ? p.hardDeadline.trim()
        : null,
    deadlineLabel:
      typeof p.deadlineLabel === 'string' ? p.deadlineLabel.trim() : '',
    exclusiveGroup:
      typeof p.exclusiveGroup === 'string' && p.exclusiveGroup.trim()
        ? p.exclusiveGroup.trim()
        : null,
    cabDecisionReason:
      typeof p.cabDecisionReason === 'string' ? p.cabDecisionReason : '',
    isOverrideDecision: Boolean(p.isOverrideDecision),
    isWhatIf: Boolean(p.isWhatIf) || undefined,
    ...(normalizeEffortProfile(p.effortProfile)
      ? { effortProfile: normalizeEffortProfile(p.effortProfile) }
      : {}),
    ...(normalizeSkillsList(p.requiredSkills)
      ? { requiredSkills: normalizeSkillsList(p.requiredSkills) }
      : {})
  };
}

function normalizeRunPct(val: unknown): number {
  return typeof val === 'number' && isFinite(val)
    ? Math.min(100, Math.max(0, val))
    : 40;
}

function normalizeLayers(raw: unknown): LayerConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_LAYERS.map((l) => ({ ...l }));
  }
  const seenIds = new Set<string>();
  const result: LayerConfig[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const label =
      typeof rec.label === 'string' && rec.label.trim()
        ? rec.label.trim()
        : '';
    const id =
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id.trim()
        : label || `layer-${idx + 1}`;
    if (!label && !id) return;
    if (seenIds.has(id)) return;
    seenIds.add(id);
    const shortLabel =
      typeof rec.shortLabel === 'string' && rec.shortLabel.trim()
        ? rec.shortLabel.trim()
        : label || id;
    const color =
      typeof rec.color === 'string' && rec.color.trim()
        ? rec.color.trim()
        : '#64748b';
    result.push({
      id,
      label: label || id,
      shortLabel,
      color,
      isMandatory:
        typeof rec.isMandatory === 'boolean'
          ? rec.isMandatory
          : isDefaultMandatoryLayerId(id || label)
    });
  });
  return result.length > 0 ? result : DEFAULT_LAYERS.map((l) => ({ ...l }));
}

export function loadPersistedState(): PersistedState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedState;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.projects) ||
      !Array.isArray(parsed.departments) ||
      !Array.isArray(parsed.teamCapacities)
    ) {
      return null;
    }

    return {
      ...parsed,
      version: 7,
      horizonStartMonth:
        typeof parsed.horizonStartMonth === 'string' &&
        /^\d{4}-(0[1-9]|1[0-2])$/.test(parsed.horizonStartMonth.trim())
          ? parsed.horizonStartMonth.trim()
          : null,
      holidays: normalizeHolidaysList(parsed.holidays),
      layers: normalizeLayers(parsed.layers),
      departments: parsed.departments,
      teamCapacities: parsed.teamCapacities.map((t) => ({
        teamName: t.teamName,
        departmentId:
          typeof t.departmentId === 'string' && t.departmentId.trim()
            ? t.departmentId.trim()
            : null,
        grossCapacityPerMonth: t.grossCapacityPerMonth,
        runPct: normalizeRunPct(t.runPct)
      })),
      people: Array.isArray(parsed.people)
        ? parsed.people.map((p) => ({
            ...p,
            departmentId:
              typeof p.departmentId === 'string' && p.departmentId.trim()
                ? p.departmentId.trim()
                : null,
            skills: Array.isArray(p.skills) ? p.skills : [],
            runPct: normalizeRunPct(p.runPct),
            resourceType:
              p.resourceType === 'external' ? 'external' : 'internal',
            vendor: typeof p.vendor === 'string' ? p.vendor.trim() : '',
            startDate:
              typeof p.startDate === 'string' && p.startDate.trim()
                ? p.startDate.trim()
                : null,
            contractEndDate:
              typeof p.contractEndDate === 'string' && p.contractEndDate.trim()
                ? p.contractEndDate.trim()
                : null,
            dayRate:
              typeof p.dayRate === 'number' && isFinite(p.dayRate) && p.dayRate > 0
                ? Math.round(p.dayRate * 100) / 100
                : null,
            vacations: normalizeVacationsMap(p.vacations),
            capacityOverrides: normalizeCapacityOverridesMap(p.capacityOverrides)
          }))
        : [],
      jiraBaseUrl:
        typeof parsed.jiraBaseUrl === 'string' ? parsed.jiraBaseUrl : '',
      scenarios: Array.isArray(parsed.scenarios)
        ? (parsed.scenarios as ScenarioVariant[])
            .filter(
              (s) =>
                s &&
                typeof s === 'object' &&
                typeof s.id === 'string' &&
                typeof s.name === 'string' &&
                s.overrides &&
                typeof s.overrides === 'object'
            )
            .map((s) => {
              const description =
                typeof s.description === 'string' && s.description.trim()
                  ? s.description.trim()
                  : undefined;
              const addedProjects = Array.isArray(s.addedProjects)
                ? s.addedProjects
                    .filter((p) => p && typeof p === 'object')
                    .map((p) => ({
                      ...normalizeProjectRecord(p),
                      isWhatIf: true
                    }))
                : undefined;
              return {
                ...s,
                ...(description ? { description } : { description: undefined }),
                ...(addedProjects && addedProjects.length > 0
                  ? { addedProjects }
                  : { addedProjects: undefined })
              };
            })
        : undefined,
      activeScenarioId:
        typeof parsed.activeScenarioId === 'string' &&
        parsed.activeScenarioId.trim()
          ? parsed.activeScenarioId.trim()
          : undefined,
      compareScenarioId:
        typeof parsed.compareScenarioId === 'string' &&
        parsed.compareScenarioId.trim()
          ? parsed.compareScenarioId.trim()
          : null,
      projects: parsed.projects.map(normalizeProjectRecord)
    };
  } catch {
    return null;
  }
}

export function savePersistedState(state: PersistedState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private mode failures gracefully
  }
}

export function clearPersistedState(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem('portfolio_csv_assignee_role_v1');
  } catch {
    // Ignore
  }
}
