import {
  DEFAULT_DEPARTMENTS,
  DEFAULT_LAYERS,
  Department,
  LAYER_COLORS,
  LayerConfig,
  PersonCapacity,
  ResourceType,
  TeamCapacity,
  isDefaultMandatoryLayerId
} from '../types/portfolio';
import {
  normalizeCapacityOverridesMap,
  normalizeHolidaysList,
  normalizeVacationsMap,
  round1
} from './capacityEngine';
import { triggerTextDownload } from './csvExporter';
import { parseFlexibleDate } from './dateUtils';
import { SCENARIO_FORMAT } from './scenarioIO';

export const CAPACITY_FORMAT =
  'portfolio-capacity-simulator-capacities' as const;

export type CapacityImportMode = 'merge' | 'replace';

export interface CapacityPresetSnapshot {
  format: typeof CAPACITY_FORMAT;
  version: 7;
  exportedAt: string;
  layers: LayerConfig[];
  departments: Department[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  holidays?: string[];
}

export interface ParsedCapacitiesData {
  sourceKind: 'capacities' | 'scenario';
  exportedAt: string;
  layers?: LayerConfig[];
  departments: Department[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  holidays?: string[];
}

export type CapacitiesParseResult =
  | { ok: true; data: ParsedCapacitiesData }
  | { ok: false; error: string };

export interface MergeCapacitiesResult {
  layers: LayerConfig[];
  departments: Department[];
  teams: TeamCapacity[];
  people: PersonCapacity[];
  updatedPeopleCount: number;
  addedPeopleCount: number;
  updatedTeamsCount: number;
  addedTeamsCount: number;
  updatedLayersCount: number;
  addedLayersCount: number;
  preservedReferencedCount: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampPct(value: number): number {
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function slugifyId(name: string, index: number): string {
  const base = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return base ? `person-${base}` : `person-${index}`;
}

function makeUniqueId(
  preferred: string,
  name: string,
  usedIds: Set<string>,
  fallbackIndex: number
): string {
  const base = preferred || slugifyId(name, fallbackIndex);
  if (!usedIds.has(base)) {
    usedIds.add(base);
    return base;
  }
  let suffix = 2;
  while (usedIds.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  const unique = `${base}-${suffix}`;
  usedIds.add(unique);
  return unique;
}

export function exportCapacitiesJson(
  departments: Department[],
  teamCapacities: TeamCapacity[],
  people: PersonCapacity[],
  layers: LayerConfig[] = DEFAULT_LAYERS,
  holidays: string[] = []
): string {
  const normalizedHolidays = normalizeHolidaysList(holidays);
  const snapshot: CapacityPresetSnapshot = {
    format: CAPACITY_FORMAT,
    version: 7,
    exportedAt: new Date().toISOString(),
    layers: layers.map((l) => ({
      id: l.id,
      label: l.label,
      shortLabel: l.shortLabel,
      color: l.color,
      isMandatory:
        typeof l.isMandatory === 'boolean'
          ? l.isMandatory
          : isDefaultMandatoryLayerId(l.id || l.label)
    })),
    departments: departments.map((d) => ({
      id: d.id,
      name: d.name,
      color: d.color
    })),
    teamCapacities: teamCapacities.map((t) => ({
      teamName: t.teamName,
      departmentId: t.departmentId ?? null,
      grossCapacityPerMonth: t.grossCapacityPerMonth,
      runPct: t.runPct
    })),
    people: people.map((p) => ({
      id: p.id,
      name: p.name,
      teamName: p.teamName,
      departmentId: p.departmentId ?? null,
      skills: [...p.skills],
      grossCapacityPerMonth: p.grossCapacityPerMonth,
      runPct: p.runPct,
      resourceType: p.resourceType === 'external' ? 'external' : 'internal',
      vendor: p.vendor?.trim() || undefined,
      startDate: p.startDate || null,
      contractEndDate: p.contractEndDate || null,
      dayRate:
        typeof p.dayRate === 'number' && isFinite(p.dayRate) && p.dayRate > 0
          ? p.dayRate
          : null,
      vacations: normalizeVacationsMap(p.vacations),
      capacityOverrides: normalizeCapacityOverridesMap(p.capacityOverrides)
    })),
    ...(normalizedHolidays.length > 0 ? { holidays: normalizedHolidays } : {})
  };

  const json = JSON.stringify(snapshot, null, 2);
  const today = new Date().toISOString().slice(0, 10);
  const filename = `portfolio-kapazitaeten-${today}.json`;
  triggerTextDownload(json, filename, 'application/json;charset=utf-8;');
  return filename;
}

/**
 * Parses either a standalone capacities JSON file or extracts only
 * teamCapacities & people from a full scenario JSON file.
 */
export function parseCapacitiesJson(rawText: string): CapacitiesParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Die Datei enthält kein gültiges JSON-Format.'
    };
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      error: 'Die JSON-Datei hat eine ungültige Struktur.'
    };
  }

  let sourceKind: 'capacities' | 'scenario' = 'capacities';
  if (parsed.format === SCENARIO_FORMAT) {
    sourceKind = 'scenario';
  } else if (
    parsed.format !== undefined &&
    parsed.format !== CAPACITY_FORMAT
  ) {
    return {
      ok: false,
      error:
        'Unbekanntes Dateiformat. Bitte eine gespeicherte Kapazitäts- oder Szenario-JSON-Datei wählen.'
    };
  }

  if (!Array.isArray(parsed.teamCapacities)) {
    return {
      ok: false,
      error: 'Die JSON-Datei enthält keine gültigen Team-Kapazitäten.'
    };
  }

  if (parsed.people !== undefined && !Array.isArray(parsed.people)) {
    return {
      ok: false,
      error: 'Der Bereich „people“ in der JSON-Datei ist ungültig.'
    };
  }

  // Normalize departments
  const normalizedDepartments: Department[] = [];
  const deptIds = new Set<string>();
  const rawDepartments = Array.isArray(parsed.departments)
    ? parsed.departments
    : DEFAULT_DEPARTMENTS;

  for (let i = 0; i < rawDepartments.length; i += 1) {
    const rawDept = rawDepartments[i];
    if (!isRecord(rawDept)) {
      return {
        ok: false,
        error: 'Mindestens eine Abteilung in der JSON-Datei ist ungültig.'
      };
    }
    const name = asNonEmptyString(rawDept.name);
    if (!name) {
      return {
        ok: false,
        error: 'Mindestens eine Abteilung in der JSON-Datei hat keinen Namen.'
      };
    }
    const rawId = asNonEmptyString(rawDept.id) ?? '';
    const id = makeUniqueId(rawId, name, deptIds, i + 1);
    const color = asNonEmptyString(rawDept.color) ?? '#64748b';
    normalizedDepartments.push({ id, name, color });
  }

  // Normalize teams (case-insensitive deduplication)
  const teamsByLower = new Map<string, TeamCapacity>();
  for (let i = 0; i < parsed.teamCapacities.length; i += 1) {
    const rawTeam = parsed.teamCapacities[i];
    if (!isRecord(rawTeam)) {
      return {
        ok: false,
        error: 'Mindestens ein Team-Eintrag in der JSON-Datei ist ungültig.'
      };
    }
    const teamName = asNonEmptyString(rawTeam.teamName);
    if (!teamName) {
      return {
        ok: false,
        error: 'Mindestens ein Team in der JSON-Datei hat keinen Namen.'
      };
    }
    const gross =
      typeof rawTeam.grossCapacityPerMonth === 'number' &&
      isFinite(rawTeam.grossCapacityPerMonth) &&
      rawTeam.grossCapacityPerMonth >= 0
        ? round1(rawTeam.grossCapacityPerMonth)
        : 60;
    const runPct =
      typeof rawTeam.runPct === 'number' && isFinite(rawTeam.runPct)
        ? clampPct(rawTeam.runPct)
        : 40;
    const rawDeptId = asNonEmptyString(rawTeam.departmentId);
    const departmentId = rawDeptId && deptIds.has(rawDeptId) ? rawDeptId : null;

    teamsByLower.set(teamName.toLowerCase(), {
      teamName,
      departmentId,
      grossCapacityPerMonth: gross,
      runPct
    });
  }

  // Normalize people
  const normalizedPeople: PersonCapacity[] = [];
  const usedIds = new Set<string>();
  const rawPeople = Array.isArray(parsed.people) ? parsed.people : [];

  for (let i = 0; i < rawPeople.length; i += 1) {
    const rawPerson = rawPeople[i];
    if (!isRecord(rawPerson)) {
      return {
        ok: false,
        error: 'Mindestens ein Personen-Eintrag in der JSON-Datei ist ungültig.'
      };
    }
    const name = asNonEmptyString(rawPerson.name);
    if (!name) {
      return {
        ok: false,
        error: 'Mindestens eine Person in der JSON-Datei hat keinen Namen.'
      };
    }
    const teamName = asNonEmptyString(rawPerson.teamName) ?? 'Allgemein';
    const rawId = asNonEmptyString(rawPerson.id) ?? '';
    const id = makeUniqueId(rawId, name, usedIds, i + 1);

    const skills: string[] = [];
    if (Array.isArray(rawPerson.skills)) {
      rawPerson.skills.forEach((s) => {
        if (typeof s === 'string' && s.trim().length > 0) {
          skills.push(s.trim());
        }
      });
    }

    const gross =
      typeof rawPerson.grossCapacityPerMonth === 'number' &&
      isFinite(rawPerson.grossCapacityPerMonth) &&
      rawPerson.grossCapacityPerMonth >= 0
        ? round1(rawPerson.grossCapacityPerMonth)
        : 20;
    const runPct =
      typeof rawPerson.runPct === 'number' && isFinite(rawPerson.runPct)
        ? clampPct(rawPerson.runPct)
        : 40;

    const rawResType =
      typeof rawPerson.resourceType === 'string'
        ? rawPerson.resourceType.trim().toLowerCase()
        : '';
    const resourceType: ResourceType =
      rawResType === 'external' || rawResType === 'extern'
        ? 'external'
        : 'internal';
    const vendor = asNonEmptyString(rawPerson.vendor) ?? '';
    const startDate =
      typeof rawPerson.startDate === 'string'
        ? parseFlexibleDate(rawPerson.startDate)
        : null;
    const contractEndDate =
      typeof rawPerson.contractEndDate === 'string'
        ? parseFlexibleDate(rawPerson.contractEndDate)
        : null;
    const dayRate =
      typeof rawPerson.dayRate === 'number' &&
      isFinite(rawPerson.dayRate) &&
      rawPerson.dayRate > 0
        ? Math.round(rawPerson.dayRate * 100) / 100
        : null;

    const rawDeptId = asNonEmptyString(rawPerson.departmentId);
    const departmentId = rawDeptId && deptIds.has(rawDeptId) ? rawDeptId : null;

    normalizedPeople.push({
      id,
      name,
      teamName,
      departmentId,
      skills,
      grossCapacityPerMonth: gross,
      runPct,
      resourceType,
      vendor,
      startDate,
      contractEndDate,
      dayRate,
      vacations: normalizeVacationsMap(rawPerson.vacations),
      capacityOverrides: normalizeCapacityOverridesMap(
        rawPerson.capacityOverrides
      )
    });

    if (!teamsByLower.has(teamName.toLowerCase())) {
      teamsByLower.set(teamName.toLowerCase(), {
        teamName,
        departmentId: null,
        grossCapacityPerMonth: gross,
        runPct
      });
    }
  }

  const normalizedTeams = Array.from(teamsByLower.values());
  if (normalizedTeams.length === 0 && normalizedPeople.length === 0) {
    return {
      ok: false,
      error: 'Die JSON-Datei enthält keine Teams oder Personen.'
    };
  }

  const exportedAt =
    asNonEmptyString(parsed.exportedAt) ?? new Date().toISOString();

  let normalizedLayers: LayerConfig[] | undefined;
  if (Array.isArray(parsed.layers) && parsed.layers.length > 0) {
    const seenLayerIds = new Set<string>();
    const list: LayerConfig[] = [];
    for (let i = 0; i < parsed.layers.length; i += 1) {
      const rawL = parsed.layers[i];
      if (!isRecord(rawL)) continue;
      const label = asNonEmptyString(rawL.label);
      const id = asNonEmptyString(rawL.id) ?? label ?? `layer-${i + 1}`;
      if ((!label && !id) || seenLayerIds.has(id)) continue;
      seenLayerIds.add(id);
      const shortLabel = asNonEmptyString(rawL.shortLabel) ?? label ?? id;
      const color =
        asNonEmptyString(rawL.color) ??
        LAYER_COLORS[list.length % LAYER_COLORS.length];
      const isMandatory =
        typeof rawL.isMandatory === 'boolean'
          ? rawL.isMandatory
          : isDefaultMandatoryLayerId(id || label || '');
      list.push({ id, label: label ?? id, shortLabel, color, isMandatory });
    }
    if (list.length > 0) {
      normalizedLayers = list;
    }
  }

  const normalizedHolidays = Array.isArray(parsed.holidays)
    ? normalizeHolidaysList(parsed.holidays)
    : undefined;

  return {
    ok: true,
    data: {
      sourceKind,
      exportedAt,
      layers: normalizedLayers,
      departments: normalizedDepartments,
      teamCapacities: normalizedTeams,
      people: normalizedPeople,
      ...(normalizedHolidays !== undefined ? { holidays: normalizedHolidays } : {})
    }
  };
}

export function readCapacitiesFile(file: File): Promise<CapacitiesParseResult> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      resolve(parseCapacitiesJson(text));
    };
    reader.onerror = () => {
      resolve({
        ok: false,
        error: 'Die Datei konnte nicht gelesen werden.'
      });
    };
    reader.readAsText(file, 'utf-8');
  });
}

/**
 * Merges or replaces current team & person capacities with imported data.
 * Matches people by id OR case-insensitive name and preserves existing person.id
 * so active project assignments stay intact.
 */
export function mergeImportedCapacities(params: {
  currentLayers?: LayerConfig[];
  referencedLayerIds?: string[];
  importedLayers?: LayerConfig[];
  currentDepartments: Department[];
  currentTeams: TeamCapacity[];
  currentPeople: PersonCapacity[];
  assignedPersonIds: string[];
  referencedTeamNames: string[];
  importedDepartments: Department[];
  importedTeams: TeamCapacity[];
  importedPeople: PersonCapacity[];
  mode: CapacityImportMode;
}): MergeCapacitiesResult {
  const {
    currentLayers = DEFAULT_LAYERS,
    referencedLayerIds = [],
    importedLayers,
    currentDepartments,
    currentTeams,
    currentPeople,
    assignedPersonIds,
    referencedTeamNames,
    importedDepartments,
    importedTeams,
    importedPeople,
    mode
  } = params;

  const assignedSet = new Set(assignedPersonIds);
  const referencedTeamLower = new Set(
    referencedTeamNames.map((t) => t.toLowerCase())
  );

  // Merge departments (matching by id or case-insensitive name, preserving existing ID)
  const currDeptById = new Map<string, Department>();
  const currDeptByNameLower = new Map<string, Department>();
  currentDepartments.forEach((d) => {
    currDeptById.set(d.id, d);
    currDeptByNameLower.set(d.name.toLowerCase(), d);
  });

  const usedDeptIds = new Set<string>(currentDepartments.map((d) => d.id));
  const resultDeptsById = new Map<string, Department>();
  const impDeptIdToFinalId = new Map<string, string>();
  const matchedCurrDeptIds = new Set<string>();

  importedDepartments.forEach((imp, idx) => {
    const existing =
      currDeptById.get(imp.id) ?? currDeptByNameLower.get(imp.name.toLowerCase());
    if (existing && !matchedCurrDeptIds.has(existing.id)) {
      matchedCurrDeptIds.add(existing.id);
      impDeptIdToFinalId.set(imp.id, existing.id);
      resultDeptsById.set(existing.id, {
        id: existing.id,
        name: imp.name,
        color: imp.color
      });
    } else {
      const newId = makeUniqueId(imp.id, imp.name, usedDeptIds, idx + 1);
      impDeptIdToFinalId.set(imp.id, newId);
      resultDeptsById.set(newId, {
        id: newId,
        name: imp.name,
        color: imp.color
      });
    }
  });

  const remapDeptId = (id: string | null | undefined): string | null => {
    if (!id) return null;
    return impDeptIdToFinalId.get(id) ?? (resultDeptsById.has(id) ? id : null);
  };

  if (mode === 'merge') {
    currentDepartments.forEach((d) => {
      if (!resultDeptsById.has(d.id)) {
        resultDeptsById.set(d.id, { ...d });
      }
    });
  }

  // Index current people by id and lowercase name
  const currentById = new Map<string, PersonCapacity>();
  const currentByNameLower = new Map<string, PersonCapacity>();
  currentPeople.forEach((p) => {
    currentById.set(p.id, p);
    currentByNameLower.set(p.name.toLowerCase(), p);
  });

  const usedIds = new Set<string>(currentPeople.map((p) => p.id));
  const resultPeopleById = new Map<string, PersonCapacity>();
  const matchedCurrentIds = new Set<string>();

  let updatedPeopleCount = 0;
  let addedPeopleCount = 0;

  importedPeople.forEach((imp, idx) => {
    const existingMatch =
      currentById.get(imp.id) ?? currentByNameLower.get(imp.name.toLowerCase());

    if (existingMatch && !matchedCurrentIds.has(existingMatch.id)) {
      matchedCurrentIds.add(existingMatch.id);
      updatedPeopleCount += 1;
      resultPeopleById.set(existingMatch.id, {
        id: existingMatch.id, // Preserve existing ID so project assignments stay linked
        name: imp.name,
        teamName: imp.teamName,
        departmentId: remapDeptId(imp.departmentId),
        skills: [...imp.skills],
        grossCapacityPerMonth: imp.grossCapacityPerMonth,
        runPct: imp.runPct,
        resourceType: imp.resourceType === 'external' ? 'external' : 'internal',
        vendor: imp.vendor || '',
        startDate: imp.startDate ?? null,
        contractEndDate: imp.contractEndDate ?? null,
        dayRate:
          typeof imp.dayRate === 'number' && isFinite(imp.dayRate) && imp.dayRate > 0
            ? imp.dayRate
            : null,
        vacations: normalizeVacationsMap(imp.vacations),
        capacityOverrides: normalizeCapacityOverridesMap(imp.capacityOverrides)
      });
    } else {
      addedPeopleCount += 1;
      const newId = makeUniqueId(imp.id, imp.name, usedIds, idx + 1);
      resultPeopleById.set(newId, {
        id: newId,
        name: imp.name,
        teamName: imp.teamName,
        departmentId: remapDeptId(imp.departmentId),
        skills: [...imp.skills],
        grossCapacityPerMonth: imp.grossCapacityPerMonth,
        runPct: imp.runPct,
        resourceType: imp.resourceType === 'external' ? 'external' : 'internal',
        vendor: imp.vendor || '',
        startDate: imp.startDate ?? null,
        contractEndDate: imp.contractEndDate ?? null,
        dayRate:
          typeof imp.dayRate === 'number' && isFinite(imp.dayRate) && imp.dayRate > 0
            ? imp.dayRate
            : null,
        vacations: normalizeVacationsMap(imp.vacations),
        capacityOverrides: normalizeCapacityOverridesMap(imp.capacityOverrides)
      });
    }
  });

  let preservedReferencedCount = 0;
  currentPeople.forEach((curr) => {
    if (matchedCurrentIds.has(curr.id)) return;
    if (mode === 'merge') {
      resultPeopleById.set(curr.id, {
        ...curr,
        skills: [...curr.skills],
        vacations: normalizeVacationsMap(curr.vacations),
        capacityOverrides: normalizeCapacityOverridesMap(curr.capacityOverrides)
      });
    } else if (assignedSet.has(curr.id)) {
      preservedReferencedCount += 1;
      resultPeopleById.set(curr.id, {
        ...curr,
        skills: [...curr.skills],
        vacations: normalizeVacationsMap(curr.vacations),
        capacityOverrides: normalizeCapacityOverridesMap(curr.capacityOverrides)
      });
    }
  });

  // Merge teams (case-insensitive on teamName)
  const currentTeamsLower = new Map<string, TeamCapacity>();
  currentTeams.forEach((t) =>
    currentTeamsLower.set(t.teamName.toLowerCase(), t)
  );

  const resultTeamsLower = new Map<string, TeamCapacity>();
  let updatedTeamsCount = 0;
  let addedTeamsCount = 0;

  importedTeams.forEach((imp) => {
    const low = imp.teamName.toLowerCase();
    if (currentTeamsLower.has(low)) {
      updatedTeamsCount += 1;
    } else {
      addedTeamsCount += 1;
    }
    resultTeamsLower.set(low, {
      ...imp,
      departmentId: remapDeptId(imp.departmentId)
    });
  });

  const finalPeople = Array.from(resultPeopleById.values());

  // Preserve remaining existing teams in merge mode, or referenced teams in replace mode
  currentTeams.forEach((curr) => {
    const low = curr.teamName.toLowerCase();
    if (resultTeamsLower.has(low)) return;
    if (mode === 'merge') {
      resultTeamsLower.set(low, { ...curr });
    } else {
      const hasKeptPerson = finalPeople.some(
        (p) => p.teamName.toLowerCase() === low
      );
      if (referencedTeamLower.has(low) || hasKeptPerson) {
        resultTeamsLower.set(low, { ...curr });
        if (referencedTeamLower.has(low) && !hasKeptPerson) {
          preservedReferencedCount += 1;
        }
      }
    }
  });

  // Ensure every final person's team exists in final teams
  finalPeople.forEach((p) => {
    const low = p.teamName.toLowerCase();
    if (!resultTeamsLower.has(low)) {
      resultTeamsLower.set(low, {
        teamName: p.teamName,
        departmentId: null,
        grossCapacityPerMonth: p.grossCapacityPerMonth,
        runPct: p.runPct
      });
    }
  });

  // Sync grossCapacityPerMonth for teams that have members
  const finalTeams: TeamCapacity[] = Array.from(resultTeamsLower.values()).map(
    (team) => {
      const members = finalPeople.filter(
        (p) => p.teamName.toLowerCase() === team.teamName.toLowerCase()
      );
      if (members.length === 0) return team;
      return {
        ...team,
        grossCapacityPerMonth: round1(
          members.reduce((sum, m) => sum + m.grossCapacityPerMonth, 0)
        )
      };
    }
  );

  // Ensure any department referenced by kept teams/people exists in replace mode
  if (mode === 'replace') {
    resultTeamsLower.forEach((team) => {
      if (team.departmentId && !resultDeptsById.has(team.departmentId)) {
        const orig = currDeptById.get(team.departmentId);
        if (orig) resultDeptsById.set(orig.id, { ...orig });
      }
    });
    finalPeople.forEach((p) => {
      if (p.departmentId && !resultDeptsById.has(p.departmentId)) {
        const orig = currDeptById.get(p.departmentId);
        if (orig) resultDeptsById.set(orig.id, { ...orig });
      }
    });
  }

  // Merge layers if included in imported file
  let updatedLayersCount = 0;
  let addedLayersCount = 0;
  let finalLayers: LayerConfig[] = currentLayers.map((l) => ({ ...l }));

  if (Array.isArray(importedLayers) && importedLayers.length > 0) {
    const currById = new Map<string, LayerConfig>();
    const currByLabelLower = new Map<string, LayerConfig>();
    currentLayers.forEach((l) => {
      currById.set(l.id, l);
      currByLabelLower.set(l.label.toLowerCase(), l);
    });

    const matchedIds = new Set<string>();
    const nextLayers: LayerConfig[] = [];

    importedLayers.forEach((imp) => {
      const existing =
        currById.get(imp.id) ?? currByLabelLower.get(imp.label.toLowerCase());
      if (existing && !matchedIds.has(existing.id)) {
        matchedIds.add(existing.id);
        updatedLayersCount += 1;
        nextLayers.push({
          id: existing.id,
          label: imp.label,
          shortLabel: imp.shortLabel,
          color: imp.color,
          isMandatory:
            typeof imp.isMandatory === 'boolean'
              ? imp.isMandatory
              : existing.isMandatory ??
                isDefaultMandatoryLayerId(imp.id || imp.label)
        });
      } else {
        addedLayersCount += 1;
        const uniqueId = nextLayers.some((l) => l.id === imp.id)
          ? `${imp.id}-${nextLayers.length + 1}`
          : imp.id;
        nextLayers.push({
          id: uniqueId,
          label: imp.label,
          shortLabel: imp.shortLabel,
          color: imp.color,
          isMandatory:
            typeof imp.isMandatory === 'boolean'
              ? imp.isMandatory
              : isDefaultMandatoryLayerId(imp.id || imp.label)
        });
      }
    });

    const refLayerSet = new Set(referencedLayerIds);
    currentLayers.forEach((curr) => {
      if (matchedIds.has(curr.id)) return;
      if (mode === 'merge') {
        nextLayers.push({ ...curr });
      } else if (refLayerSet.has(curr.id)) {
        nextLayers.push({ ...curr });
      }
    });

    finalLayers = nextLayers;
  }

  return {
    layers: finalLayers,
    departments: Array.from(resultDeptsById.values()),
    teams: finalTeams.sort((a, b) =>
      a.teamName.localeCompare(b.teamName, 'de')
    ),
    people: finalPeople,
    updatedPeopleCount,
    addedPeopleCount,
    updatedTeamsCount,
    addedTeamsCount,
    updatedLayersCount,
    addedLayersCount,
    preservedReferencedCount
  };
}
