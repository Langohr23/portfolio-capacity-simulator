import {
  PersonCapacity,
  ResourceType,
  TeamCapacity
} from '../types/portfolio';
import { round1 } from './capacityEngine';
import { triggerTextDownload } from './csvExporter';
import { parseFlexibleDate } from './dateUtils';
import { SCENARIO_FORMAT } from './scenarioIO';

export const CAPACITY_FORMAT =
  'portfolio-capacity-simulator-capacities' as const;

export type CapacityImportMode = 'merge' | 'replace';

export interface CapacityPresetSnapshot {
  format: typeof CAPACITY_FORMAT;
  version: 2;
  exportedAt: string;
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
}

export interface ParsedCapacitiesData {
  sourceKind: 'capacities' | 'scenario';
  exportedAt: string;
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
}

export type CapacitiesParseResult =
  | { ok: true; data: ParsedCapacitiesData }
  | { ok: false; error: string };

export interface MergeCapacitiesResult {
  teams: TeamCapacity[];
  people: PersonCapacity[];
  updatedPeopleCount: number;
  addedPeopleCount: number;
  updatedTeamsCount: number;
  addedTeamsCount: number;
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
  teamCapacities: TeamCapacity[],
  people: PersonCapacity[]
): string {
  const snapshot: CapacityPresetSnapshot = {
    format: CAPACITY_FORMAT,
    version: 2,
    exportedAt: new Date().toISOString(),
    teamCapacities: teamCapacities.map((t) => ({
      teamName: t.teamName,
      grossCapacityPerMonth: t.grossCapacityPerMonth,
      runPct: t.runPct
    })),
    people: people.map((p) => ({
      id: p.id,
      name: p.name,
      teamName: p.teamName,
      skills: [...p.skills],
      grossCapacityPerMonth: p.grossCapacityPerMonth,
      runPct: p.runPct,
      resourceType: p.resourceType === 'external' ? 'external' : 'internal',
      vendor: p.vendor?.trim() || undefined,
      contractEndDate: p.contractEndDate || null
    }))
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
        : typeof rawTeam.projectPct === 'number' && isFinite(rawTeam.projectPct)
        ? Math.max(0, 100 - clampPct(rawTeam.projectPct))
        : 40;

    teamsByLower.set(teamName.toLowerCase(), {
      teamName,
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
        : typeof rawPerson.projectPct === 'number' &&
          isFinite(rawPerson.projectPct)
        ? Math.max(0, 100 - clampPct(rawPerson.projectPct))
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
    const contractEndDate =
      typeof rawPerson.contractEndDate === 'string'
        ? parseFlexibleDate(rawPerson.contractEndDate)
        : null;

    normalizedPeople.push({
      id,
      name,
      teamName,
      skills,
      grossCapacityPerMonth: gross,
      runPct,
      resourceType,
      vendor,
      contractEndDate
    });

    if (!teamsByLower.has(teamName.toLowerCase())) {
      teamsByLower.set(teamName.toLowerCase(), {
        teamName,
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

  return {
    ok: true,
    data: {
      sourceKind,
      exportedAt,
      teamCapacities: normalizedTeams,
      people: normalizedPeople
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
  currentTeams: TeamCapacity[];
  currentPeople: PersonCapacity[];
  assignedPersonIds: string[];
  referencedTeamNames: string[];
  importedTeams: TeamCapacity[];
  importedPeople: PersonCapacity[];
  mode: CapacityImportMode;
}): MergeCapacitiesResult {
  const {
    currentTeams,
    currentPeople,
    assignedPersonIds,
    referencedTeamNames,
    importedTeams,
    importedPeople,
    mode
  } = params;

  const assignedSet = new Set(assignedPersonIds);
  const referencedTeamLower = new Set(
    referencedTeamNames.map((t) => t.toLowerCase())
  );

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
        skills: [...imp.skills],
        grossCapacityPerMonth: imp.grossCapacityPerMonth,
        runPct: imp.runPct,
        resourceType: imp.resourceType === 'external' ? 'external' : 'internal',
        vendor: imp.vendor || '',
        contractEndDate: imp.contractEndDate ?? null
      });
    } else {
      addedPeopleCount += 1;
      const newId = makeUniqueId(imp.id, imp.name, usedIds, idx + 1);
      resultPeopleById.set(newId, {
        id: newId,
        name: imp.name,
        teamName: imp.teamName,
        skills: [...imp.skills],
        grossCapacityPerMonth: imp.grossCapacityPerMonth,
        runPct: imp.runPct,
        resourceType: imp.resourceType === 'external' ? 'external' : 'internal',
        vendor: imp.vendor || '',
        contractEndDate: imp.contractEndDate ?? null
      });
    }
  });

  let preservedReferencedCount = 0;
  currentPeople.forEach((curr) => {
    if (matchedCurrentIds.has(curr.id)) return;
    if (mode === 'merge') {
      resultPeopleById.set(curr.id, { ...curr, skills: [...curr.skills] });
    } else if (assignedSet.has(curr.id)) {
      preservedReferencedCount += 1;
      resultPeopleById.set(curr.id, { ...curr, skills: [...curr.skills] });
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
    resultTeamsLower.set(low, { ...imp });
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

  return {
    teams: finalTeams.sort((a, b) =>
      a.teamName.localeCompare(b.teamName, 'de')
    ),
    people: finalPeople,
    updatedPeopleCount,
    addedPeopleCount,
    updatedTeamsCount,
    addedTeamsCount,
    preservedReferencedCount
  };
}
