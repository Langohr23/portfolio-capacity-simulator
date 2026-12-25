import {
  DEFAULT_DEPARTMENTS,
  DEFAULT_LAYERS,
  Department,
  EffortDistributionBasis,
  EffortProfile,
  LAYER_COLORS,
  LayerConfig,
  PersonCapacity,
  PortfolioLayer,
  Project,
  ProjectAssignment,
  ProjectStatus,
  ResourceType,
  ResourceTypeFilter,
  SCENARIO_COLORS,
  ScenarioSnapshot,
  ScenarioVariant,
  ScenarioView,
  TeamCapacity,
  isDefaultMandatoryLayerId
} from '../types/portfolio';
import {
  normalizeCapacityOverridesMap,
  normalizeHolidaysList,
  normalizeVacationsMap
} from './capacityEngine';
import { triggerTextDownload } from './csvExporter';
import { parseFlexibleDate } from './dateUtils';

export const SCENARIO_FORMAT = 'portfolio-capacity-simulator-scenario' as const;

export type ScenarioParseResult =
  | { ok: true; data: ScenarioSnapshot }
  | { ok: false; error: string };

function sanitizeSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function exportScenarioJson(params: {
  datasetName: string;
  isDemo: boolean;
  horizonMonths: 12 | 15 | 18;
  horizonStartMonth?: string | null;
  distributionBasis?: EffortDistributionBasis;
  holidays?: string[];
  projects: Project[];
  layers: LayerConfig[];
  departments: Department[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  selectedDepartmentId?: string;
  selectedTeam: string;
  selectedPersonId: string;
  selectedResourceType?: ResourceTypeFilter;
  selectedLayer: PortfolioLayer | 'ALL';
  scenarioView: ScenarioView;
  jiraBaseUrl?: string;
  scenarios?: ScenarioVariant[];
  activeScenarioId?: string;
  compareScenarioId?: string | null;
}): string {
  const snapshot: ScenarioSnapshot = {
    format: SCENARIO_FORMAT,
    version: 7,
    exportedAt: new Date().toISOString(),
    datasetName: params.datasetName,
    isDemo: params.isDemo,
    horizonMonths: params.horizonMonths,
    horizonStartMonth: params.horizonStartMonth ?? null,
    distributionBasis: params.distributionBasis ?? 'calendar_days',
    holidays: params.holidays ?? [],
    selectedDepartmentId: params.selectedDepartmentId ?? 'ALL',
    selectedTeam: params.selectedTeam,
    selectedPersonId: params.selectedPersonId,
    selectedResourceType: params.selectedResourceType ?? 'ALL',
    selectedLayer: params.selectedLayer,
    scenarioView: params.scenarioView,
    jiraBaseUrl: params.jiraBaseUrl ?? '',
    scenarios: params.scenarios,
    activeScenarioId: params.activeScenarioId,
    compareScenarioId: params.compareScenarioId ?? null,
    projects: params.projects,
    layers: params.layers,
    departments: params.departments,
    teamCapacities: params.teamCapacities,
    people: params.people
  };

  const json = JSON.stringify(snapshot, null, 2);
  const today = new Date().toISOString().slice(0, 10);
  const slug = sanitizeSlug(params.datasetName);
  const filename = slug
    ? `portfolio-szenario-${slug}-${today}.json`
    : `portfolio-szenario-${today}.json`;

  triggerTextDownload(json, filename, 'application/json;charset=utf-8;');
  return filename;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asOptionalNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function asNullableDateString(value: unknown): string | null {
  return asOptionalNonEmptyString(value) ?? null;
}

function asTrimmedStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        result.push(trimmed);
      }
    }
  }
  return result;
}

function clampPct(value: number): number {
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

function parseAssignmentsArray(
  rawList: unknown,
  knownPersonIds: Set<string>
): ProjectAssignment[] {
  if (!Array.isArray(rawList)) return [];
  const result: ProjectAssignment[] = [];
  for (let i = 0; i < rawList.length; i += 1) {
    const item = rawList[i];
    if (!isRecord(item)) continue;
    const personId = asOptionalNonEmptyString(item.personId);
    const effortDays = item.effortDays;
    if (
      personId &&
      knownPersonIds.has(personId) &&
      typeof effortDays === 'number' &&
      isFinite(effortDays) &&
      effortDays >= 0
    ) {
      result.push({
        personId,
        effortDays: Math.round(effortDays * 10) / 10
      });
    }
  }
  return result;
}

export function parseScenarioJson(
  rawText: string,
  fallbackFileName?: string
): ScenarioParseResult {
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

  if (parsed.format !== undefined && parsed.format !== SCENARIO_FORMAT) {
    return {
      ok: false,
      error:
        'Unbekanntes Dateiformat. Bitte eine gespeicherte Portfolio-Szenario-JSON-Datei auswählen.'
    };
  }

  if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) {
    return {
      ok: false,
      error: 'Die Szenario-Datei enthält keine Projekte.'
    };
  }

  if (!Array.isArray(parsed.teamCapacities)) {
    return {
      ok: false,
      error: 'Die Szenario-Datei enthält keine gültigen Team-Kapazitäten.'
    };
  }

  const normalizedLayers: LayerConfig[] = [];
  const knownLayerIds = new Set<string>();
  const rawLayers =
    Array.isArray(parsed.layers) && parsed.layers.length > 0
      ? parsed.layers
      : DEFAULT_LAYERS;
  for (let i = 0; i < rawLayers.length; i += 1) {
    const rawL = rawLayers[i];
    if (!isRecord(rawL)) continue;
    const label = asOptionalNonEmptyString(rawL.label);
    const id = asOptionalNonEmptyString(rawL.id) ?? label ?? `layer-${i + 1}`;
    if ((!label && !id) || knownLayerIds.has(id)) continue;
    knownLayerIds.add(id);
    const shortLabel = asOptionalNonEmptyString(rawL.shortLabel) ?? label ?? id;
    const color =
      asOptionalNonEmptyString(rawL.color) ??
      LAYER_COLORS[normalizedLayers.length % LAYER_COLORS.length];
    const isMandatory =
      typeof rawL.isMandatory === 'boolean'
        ? rawL.isMandatory
        : isDefaultMandatoryLayerId(id || label || '');
    normalizedLayers.push({
      id,
      label: label ?? id,
      shortLabel,
      color,
      isMandatory
    });
  }
  if (normalizedLayers.length === 0) {
    DEFAULT_LAYERS.forEach((l) => {
      normalizedLayers.push({ ...l });
      knownLayerIds.add(l.id);
    });
  }

  const ensureLayerId = (rawVal: unknown, fallbackId: string): string => {
    const str = asOptionalNonEmptyString(rawVal);
    if (!str) return fallbackId;
    if (knownLayerIds.has(str)) return str;
    const byMatch = normalizedLayers.find(
      (l) =>
        l.id.toLowerCase() === str.toLowerCase() ||
        l.label.toLowerCase() === str.toLowerCase() ||
        l.shortLabel.toLowerCase() === str.toLowerCase()
    );
    if (byMatch) return byMatch.id;
    knownLayerIds.add(str);
    normalizedLayers.push({
      id: str,
      label: str,
      shortLabel: str,
      color: LAYER_COLORS[normalizedLayers.length % LAYER_COLORS.length],
      isMandatory: isDefaultMandatoryLayerId(str)
    });
    return str;
  };

  const normalizedDepartments: Department[] = [];
  const knownDepartmentIds = new Set<string>();
  const rawDepartments = Array.isArray(parsed.departments)
    ? parsed.departments
    : DEFAULT_DEPARTMENTS;
  for (let i = 0; i < rawDepartments.length; i += 1) {
    const rawDept = rawDepartments[i];
    if (!isRecord(rawDept)) continue;
    const name = asOptionalNonEmptyString(rawDept.name);
    const id = asOptionalNonEmptyString(rawDept.id) ?? `dept-${i + 1}`;
    const color = asOptionalNonEmptyString(rawDept.color) ?? '#64748b';
    if (name && !knownDepartmentIds.has(id)) {
      knownDepartmentIds.add(id);
      normalizedDepartments.push({ id, name, color });
    }
  }

  const normalizedPeople: PersonCapacity[] = [];
  const knownPersonIds = new Set<string>();
  if (Array.isArray(parsed.people)) {
    for (let i = 0; i < parsed.people.length; i += 1) {
      const rawPerson = parsed.people[i];
      if (!isRecord(rawPerson)) {
        return {
          ok: false,
          error: 'Mindestens ein Personen-Eintrag in der JSON-Datei ist ungültig.'
        };
      }
      const name = asOptionalNonEmptyString(rawPerson.name);
      const id = asOptionalNonEmptyString(rawPerson.id) ?? `person-${i + 1}`;
      const teamName = asOptionalNonEmptyString(rawPerson.teamName) ?? 'Allgemein';
      const gross =
        typeof rawPerson.grossCapacityPerMonth === 'number' &&
        isFinite(rawPerson.grossCapacityPerMonth) &&
        rawPerson.grossCapacityPerMonth >= 0
          ? rawPerson.grossCapacityPerMonth
          : 20;
      const runPct =
        typeof rawPerson.runPct === 'number' &&
        isFinite(rawPerson.runPct) &&
        rawPerson.runPct >= 0
          ? clampPct(rawPerson.runPct)
          : 40;
      if (!name) {
        return {
          ok: false,
          error: 'Mindestens eine Person in der JSON-Datei hat keinen Namen.'
        };
      }
      if (!knownPersonIds.has(id)) {
        knownPersonIds.add(id);
        const rawResType =
          typeof rawPerson.resourceType === 'string'
            ? rawPerson.resourceType.trim().toLowerCase()
            : '';
        const resourceType: ResourceType =
          rawResType === 'external' || rawResType === 'extern'
            ? 'external'
            : 'internal';
        const vendor = asOptionalNonEmptyString(rawPerson.vendor) ?? '';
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
        const rawDeptId = asOptionalNonEmptyString(rawPerson.departmentId);
        const departmentId =
          rawDeptId && knownDepartmentIds.has(rawDeptId) ? rawDeptId : null;
        normalizedPeople.push({
          id,
          name,
          teamName,
          departmentId,
          skills: asTrimmedStringArray(rawPerson.skills),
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
      }
    }
  }

  const parseProjectRecord = (
    rawProject: unknown,
    fallbackId: string,
    fallbackIndex: number
  ): Project | null => {
    if (!isRecord(rawProject)) return null;

    const rawTitle = asOptionalNonEmptyString(rawProject.title);
    const rawKey = asOptionalNonEmptyString(rawProject.key);
    const effortDays = rawProject.effortDays;

    if (
      (!rawTitle && !rawKey) ||
      typeof effortDays !== 'number' ||
      !isFinite(effortDays) ||
      effortDays < 0
    ) {
      return null;
    }

    const id = asOptionalNonEmptyString(rawProject.id) ?? fallbackId;
    const key =
      rawKey ?? asOptionalNonEmptyString(rawProject.id) ?? `ITEM-${fallbackIndex + 1}`;
    const title = rawTitle ?? key;
    const issueType = asOptionalNonEmptyString(rawProject.issueType);

    const defaultLayerId =
      normalizedLayers.find((l) => l.id === 'Grow')?.id ??
      normalizedLayers[0].id;
    const layer: PortfolioLayer = ensureLayerId(
      rawProject.layer,
      defaultLayerId
    );
    const originalLayer: PortfolioLayer = ensureLayerId(
      rawProject.originalLayer,
      layer
    );

    const parsedTeams = asTrimmedStringArray(rawProject.teams);
    const teams = parsedTeams.length > 0 ? parsedTeams : ['Unassigned'];
    const parsedOrigTeams = asTrimmedStringArray(rawProject.originalTeams);
    const originalTeams = parsedOrigTeams.length > 0 ? parsedOrigTeams : [...teams];

    const multiTeamMode =
      rawProject.multiTeamMode === 'single' ? 'single' : 'split';
    const pinnedTeam = asOptionalNonEmptyString(rawProject.pinnedTeam);

    const originalStartDate = asNullableDateString(rawProject.originalStartDate);
    const originalEndDate = asNullableDateString(rawProject.originalEndDate);
    const startDate = asNullableDateString(rawProject.startDate);
    const endDate = asNullableDateString(rawProject.endDate);

    const originalEffortDays =
      typeof rawProject.originalEffortDays === 'number' &&
      isFinite(rawProject.originalEffortDays) &&
      rawProject.originalEffortDays >= 0
        ? rawProject.originalEffortDays
        : effortDays;

    const score =
      typeof rawProject.score === 'number' && isFinite(rawProject.score)
        ? rawProject.score
        : null;

    const dependencies = asTrimmedStringArray(rawProject.dependencies);

    const parseStatus = (val: unknown): ProjectStatus => {
      if (val === 'completed') return 'completed';
      if (val === 'stopped') return 'stopped';
      if (val === 'paused') return 'paused';
      return 'active';
    };
    const originalStatus = parseStatus(rawProject.originalStatus);
    const status = parseStatus(rawProject.status);

    const shiftMonths =
      typeof rawProject.shiftMonths === 'number' && isFinite(rawProject.shiftMonths)
        ? rawProject.shiftMonths
        : 0;

    const wasUnscheduled = Boolean(rawProject.wasUnscheduled);

    const isMandatoryOverride =
      rawProject.isMandatoryOverride === true
        ? true
        : rawProject.isMandatoryOverride === false
        ? false
        : null;
    const hardDeadline =
      typeof rawProject.hardDeadline === 'string'
        ? parseFlexibleDate(rawProject.hardDeadline)
        : null;
    const deadlineLabel = asOptionalNonEmptyString(rawProject.deadlineLabel) ?? '';
    const exclusiveGroup = asOptionalNonEmptyString(rawProject.exclusiveGroup) ?? null;
    const cabDecisionReason =
      typeof rawProject.cabDecisionReason === 'string'
        ? rawProject.cabDecisionReason
        : '';
    const isOverrideDecision = Boolean(rawProject.isOverrideDecision);
    const isWhatIf = rawProject.isWhatIf === true ? true : undefined;
    const rawProfile = asOptionalNonEmptyString(rawProject.effortProfile);
    const effortProfile: EffortProfile | undefined =
      rawProfile === 'linear' ||
      rawProfile === 'frontloaded' ||
      rawProfile === 'backloaded' ||
      rawProfile === 'bell'
        ? rawProfile
        : undefined;
    const requiredSkills = asTrimmedStringArray(rawProject.requiredSkills);

    const originalAssignments = parseAssignmentsArray(
      rawProject.originalAssignments,
      knownPersonIds
    );
    const assignments = parseAssignmentsArray(
      rawProject.assignments,
      knownPersonIds
    );
    const rawOrigLead = asOptionalNonEmptyString(
      rawProject.originalProjectLeadId
    );
    const rawLead = asOptionalNonEmptyString(rawProject.projectLeadId);
    const originalProjectLeadId =
      rawOrigLead && knownPersonIds.has(rawOrigLead) ? rawOrigLead : null;
    const projectLeadId =
      rawLead && knownPersonIds.has(rawLead) ? rawLead : null;

    return {
      id,
      key,
      title,
      issueType,
      originalLayer,
      layer,
      originalTeams,
      teams,
      multiTeamMode,
      pinnedTeam,
      originalAssignments,
      assignments,
      originalProjectLeadId,
      projectLeadId,
      originalStartDate,
      originalEndDate,
      startDate,
      endDate,
      originalEffortDays,
      effortDays,
      score,
      dependencies,
      originalStatus,
      status,
      shiftMonths,
      wasUnscheduled,
      isMandatoryOverride,
      hardDeadline,
      deadlineLabel,
      exclusiveGroup,
      cabDecisionReason,
      isOverrideDecision,
      ...(isWhatIf ? { isWhatIf } : {}),
      ...(effortProfile ? { effortProfile } : {}),
      ...(requiredSkills.length > 0 ? { requiredSkills } : {})
    };
  };

  const normalizedProjects: Project[] = [];
  for (let idx = 0; idx < parsed.projects.length; idx += 1) {
    const proj = parseProjectRecord(parsed.projects[idx], `proj-${idx}`, idx);
    if (!proj) {
      return {
        ok: false,
        error:
          'Mindestens ein Projekt in der JSON-Datei ist unvollständig oder ungültig.'
      };
    }
    normalizedProjects.push(proj);
  }

  const normalizedTeams: TeamCapacity[] = [];
  const knownTeamNames = new Set<string>();

  for (let i = 0; i < parsed.teamCapacities.length; i += 1) {
    const rawTeam = parsed.teamCapacities[i];
    if (!isRecord(rawTeam)) {
      return {
        ok: false,
        error: 'Mindestens ein Team-Eintrag in der JSON-Datei ist ungültig.'
      };
    }

    const teamName = asOptionalNonEmptyString(rawTeam.teamName);
    const gross = rawTeam.grossCapacityPerMonth;
    const rawRunPct = rawTeam.runPct;
    const resolvedRunPct =
      typeof rawRunPct === 'number' && isFinite(rawRunPct) && rawRunPct >= 0
        ? clampPct(rawRunPct)
        : null;

    if (
      !teamName ||
      typeof gross !== 'number' ||
      !isFinite(gross) ||
      gross < 0 ||
      resolvedRunPct === null
    ) {
      return {
        ok: false,
        error: 'Mindestens ein Team-Eintrag in der JSON-Datei ist ungültig.'
      };
    }

    if (!knownTeamNames.has(teamName)) {
      knownTeamNames.add(teamName);
      const rawDeptId = asOptionalNonEmptyString(rawTeam.departmentId);
      const departmentId =
        rawDeptId && knownDepartmentIds.has(rawDeptId) ? rawDeptId : null;
      normalizedTeams.push({
        teamName,
        departmentId,
        grossCapacityPerMonth: gross,
        runPct: resolvedRunPct
      });
    }
  }

  // Ensure every team referenced by projects or people exists in teamCapacities
  for (let i = 0; i < normalizedProjects.length; i += 1) {
    const project = normalizedProjects[i];
    for (let j = 0; j < project.teams.length; j += 1) {
      const tName = project.teams[j];
      if (!knownTeamNames.has(tName)) {
        knownTeamNames.add(tName);
        normalizedTeams.push({
          teamName: tName,
          departmentId: null,
          grossCapacityPerMonth: 100,
          runPct: 40
        });
      }
    }
  }

  for (let i = 0; i < normalizedPeople.length; i += 1) {
    const tName = normalizedPeople[i].teamName;
    if (!knownTeamNames.has(tName)) {
      knownTeamNames.add(tName);
      normalizedTeams.push({
        teamName: tName,
        departmentId: null,
        grossCapacityPerMonth: 60,
        runPct: 40
      });
    }
  }

  const rawHorizon = parsed.horizonMonths;
  const horizonMonths: 12 | 15 | 18 =
    rawHorizon === 12 || rawHorizon === 15 || rawHorizon === 18 ? rawHorizon : 15;

  const fallbackDatasetName = fallbackFileName
    ? fallbackFileName.replace(/\.json$/i, '').trim()
    : '';
  const datasetName =
    asOptionalNonEmptyString(parsed.datasetName) ??
    (fallbackDatasetName || 'Geladenes Szenario');

  const isDemo = Boolean(parsed.isDemo);

  const rawSelectedDept = parsed.selectedDepartmentId;
  const selectedDepartmentId =
    typeof rawSelectedDept === 'string' &&
    (rawSelectedDept === 'ALL' || knownDepartmentIds.has(rawSelectedDept))
      ? rawSelectedDept
      : 'ALL';

  const rawSelectedTeam = parsed.selectedTeam;
  const selectedTeam =
    typeof rawSelectedTeam === 'string' &&
    (rawSelectedTeam === 'ALL' || knownTeamNames.has(rawSelectedTeam))
      ? rawSelectedTeam
      : 'ALL';

  const rawSelectedPersonId = parsed.selectedPersonId;
  const selectedPersonId =
    typeof rawSelectedPersonId === 'string' &&
    (rawSelectedPersonId === 'ALL' ||
      rawSelectedPersonId === 'UNASSIGNED' ||
      knownPersonIds.has(rawSelectedPersonId))
      ? rawSelectedPersonId
      : 'ALL';

  const rawResFilter = parsed.selectedResourceType;
  const selectedResourceType: ResourceTypeFilter =
    rawResFilter === 'internal' || rawResFilter === 'external'
      ? rawResFilter
      : 'ALL';

  const rawSelectedLayer = parsed.selectedLayer;
  const selectedLayer: PortfolioLayer | 'ALL' =
    typeof rawSelectedLayer === 'string' &&
    (rawSelectedLayer === 'ALL' || knownLayerIds.has(rawSelectedLayer))
      ? (rawSelectedLayer as PortfolioLayer | 'ALL')
      : 'ALL';

  const scenarioView: ScenarioView =
    parsed.scenarioView === 'original' ? 'original' : 'simulated';

  const exportedAt =
    asOptionalNonEmptyString(parsed.exportedAt) ?? new Date().toISOString();

  const jiraBaseUrl =
    typeof parsed.jiraBaseUrl === 'string' ? parsed.jiraBaseUrl.trim() : '';

  const validProjectIds = new Set(normalizedProjects.map((p) => p.id));

  let normalizedScenarios: ScenarioVariant[] | undefined;
  if (Array.isArray(parsed.scenarios) && parsed.scenarios.length > 0) {
    const list: ScenarioVariant[] = [];
    for (let i = 0; i < parsed.scenarios.length; i += 1) {
      const rawS = parsed.scenarios[i];
      if (!isRecord(rawS)) continue;
      const id = asOptionalNonEmptyString(rawS.id) ?? `scenario-${i + 1}`;
      const name = asOptionalNonEmptyString(rawS.name) ?? `Szenario ${i + 1}`;
      const description = asOptionalNonEmptyString(rawS.description);
      const color =
        asOptionalNonEmptyString(rawS.color) ??
        SCENARIO_COLORS[list.length % SCENARIO_COLORS.length];
      const overrides: ScenarioVariant['overrides'] = {};
      if (isRecord(rawS.overrides)) {
        Object.keys(rawS.overrides).forEach((pid) => {
          const rawPatch = (rawS.overrides as Record<string, unknown>)[pid];
          if (validProjectIds.has(pid) && isRecord(rawPatch)) {
            overrides[pid] = rawPatch as ScenarioVariant['overrides'][string];
          }
        });
      }
      const addedProjects: Project[] = [];
      if (Array.isArray(rawS.addedProjects)) {
        for (let j = 0; j < rawS.addedProjects.length; j += 1) {
          const parsedAdded = parseProjectRecord(
            rawS.addedProjects[j],
            `whatif-${i + 1}-${j + 1}`,
            j
          );
          if (parsedAdded && !validProjectIds.has(parsedAdded.id)) {
            addedProjects.push({ ...parsedAdded, isWhatIf: true });
          }
        }
      }
      const addedIdSet = new Set(addedProjects.map((p) => p.id));
      const scApplied = Array.isArray(rawS.appliedChangeIds)
        ? rawS.appliedChangeIds.filter(
            (idItem): idItem is string =>
              typeof idItem === 'string' &&
              (validProjectIds.has(idItem) || addedIdSet.has(idItem))
          )
        : [];
      list.push({
        id,
        name,
        ...(description ? { description } : {}),
        color,
        overrides,
        ...(addedProjects.length > 0 ? { addedProjects } : {}),
        appliedChangeIds: scApplied
      });
    }
    if (list.length > 0) {
      normalizedScenarios = list;
    }
  }

  const activeScenarioId = asOptionalNonEmptyString(parsed.activeScenarioId);
  const compareScenarioId = asOptionalNonEmptyString(parsed.compareScenarioId) ?? null;

  return {
    ok: true,
    data: {
      format: SCENARIO_FORMAT,
      version: 7,
      exportedAt,
      datasetName,
      isDemo,
      horizonMonths,
      horizonStartMonth:
        typeof parsed.horizonStartMonth === 'string' &&
        /^\d{4}-(0[1-9]|1[0-2])$/.test(parsed.horizonStartMonth.trim())
          ? parsed.horizonStartMonth.trim()
          : null,
      distributionBasis:
        parsed.distributionBasis === 'workdays' ? 'workdays' : 'calendar_days',
      holidays: normalizeHolidaysList(parsed.holidays),
      selectedDepartmentId,
      selectedTeam,
      selectedPersonId,
      selectedResourceType,
      selectedLayer,
      scenarioView,
      jiraBaseUrl,
      scenarios: normalizedScenarios,
      activeScenarioId,
      compareScenarioId,
      projects: normalizedProjects,
      layers: normalizedLayers,
      departments: normalizedDepartments,
      teamCapacities: normalizedTeams,
      people: normalizedPeople
    }
  };
}

export function readScenarioFile(file: File): Promise<ScenarioParseResult> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      resolve(parseScenarioJson(text, file.name));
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
