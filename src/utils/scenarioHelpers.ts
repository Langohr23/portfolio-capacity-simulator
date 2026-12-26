import {
  Project,
  ProjectScenarioPatch,
  SCENARIO_COLORS,
  ScenarioVariant
} from '../types/portfolio';
import { areAssignmentsEqual, areTeamsEqual, cloneAssignment } from './capacityEngine';

export const DEFAULT_SCENARIO_ID = 'base-case';
export const MAX_SCENARIOS = 5;

export function createBaseProjectFromProject(p: Project): Project {
  const teams = p.originalTeams ? [...p.originalTeams] : [...p.teams];
  const effortDays =
    p.originalEffortDays !== undefined ? p.originalEffortDays : p.effortDays;
  return {
    ...p,
    layer: p.originalLayer,
    originalTeams: [...teams],
    teams,
    multiTeamMode: 'split',
    pinnedTeam: undefined,
    assignments: (p.originalAssignments || []).map(cloneAssignment),
    projectLeadId: p.originalProjectLeadId ?? null,
    startDate: p.originalStartDate,
    endDate: p.originalEndDate,
    originalEffortDays: effortDays,
    effortDays,
    status: p.originalStatus,
    shiftMonths: 0,
    cabDecisionReason: '',
    isOverrideDecision: false
  };
}

export function extractScenarioPatch(
  project: Project,
  base: Project
): ProjectScenarioPatch | null {
  const patch: ProjectScenarioPatch = {};
  let hasDiff = false;

  if (project.layer !== base.layer) {
    patch.layer = project.layer;
    hasDiff = true;
  }
  if (!areTeamsEqual(project.teams, base.teams)) {
    patch.teams = [...project.teams];
    hasDiff = true;
  }
  if (project.multiTeamMode !== base.multiTeamMode) {
    patch.multiTeamMode = project.multiTeamMode;
    hasDiff = true;
  }
  if ((project.pinnedTeam || undefined) !== (base.pinnedTeam || undefined)) {
    patch.pinnedTeam = project.pinnedTeam;
    hasDiff = true;
  }
  if (!areAssignmentsEqual(project.assignments, base.assignments)) {
    patch.assignments = (project.assignments || []).map(cloneAssignment);
    hasDiff = true;
  }
  if ((project.projectLeadId ?? null) !== (base.projectLeadId ?? null)) {
    patch.projectLeadId = project.projectLeadId ?? null;
    hasDiff = true;
  }
  if (project.startDate !== base.startDate) {
    patch.startDate = project.startDate;
    hasDiff = true;
  }
  if (project.endDate !== base.endDate) {
    patch.endDate = project.endDate;
    hasDiff = true;
  }
  if (Math.abs(project.effortDays - base.effortDays) > 0.05) {
    patch.effortDays = project.effortDays;
    hasDiff = true;
  }
  if (project.status !== base.status) {
    patch.status = project.status;
    hasDiff = true;
  }
  if (project.shiftMonths !== base.shiftMonths) {
    patch.shiftMonths = project.shiftMonths;
    hasDiff = true;
  }
  if (
    (project.isMandatoryOverride ?? null) !== (base.isMandatoryOverride ?? null)
  ) {
    patch.isMandatoryOverride = project.isMandatoryOverride ?? null;
    hasDiff = true;
  }
  if ((project.hardDeadline ?? null) !== (base.hardDeadline ?? null)) {
    patch.hardDeadline = project.hardDeadline ?? null;
    hasDiff = true;
  }
  if ((project.deadlineLabel || '') !== (base.deadlineLabel || '')) {
    patch.deadlineLabel = project.deadlineLabel || '';
    hasDiff = true;
  }
  if ((project.exclusiveGroup ?? null) !== (base.exclusiveGroup ?? null)) {
    patch.exclusiveGroup = project.exclusiveGroup ?? null;
    hasDiff = true;
  }
  if ((project.cabDecisionReason || '') !== (base.cabDecisionReason || '')) {
    patch.cabDecisionReason = project.cabDecisionReason || '';
    hasDiff = true;
  }
  if (Boolean(project.isOverrideDecision) !== Boolean(base.isOverrideDecision)) {
    patch.isOverrideDecision = Boolean(project.isOverrideDecision);
    hasDiff = true;
  }
  if ((project.effortProfile ?? 'linear') !== (base.effortProfile ?? 'linear')) {
    patch.effortProfile = project.effortProfile ?? 'linear';
    hasDiff = true;
  }
  const normSkills = (list?: string[]) =>
    Array.from(
      new Set((list || []).map((s) => s.trim()).filter(Boolean))
    ).sort();
  if (
    JSON.stringify(normSkills(project.requiredSkills)) !==
    JSON.stringify(normSkills(base.requiredSkills))
  ) {
    patch.requiredSkills = normSkills(project.requiredSkills);
    hasDiff = true;
  }

  return hasDiff ? patch : null;
}

export function applyScenarioPatch(
  base: Project,
  patch?: ProjectScenarioPatch
): Project {
  if (!patch) return base;
  return {
    ...base,
    layer: patch.layer !== undefined ? patch.layer : base.layer,
    teams: patch.teams !== undefined ? [...patch.teams] : base.teams,
    multiTeamMode:
      patch.multiTeamMode !== undefined
        ? patch.multiTeamMode
        : base.multiTeamMode,
    pinnedTeam:
      patch.pinnedTeam !== undefined ? patch.pinnedTeam : base.pinnedTeam,
    assignments:
      patch.assignments !== undefined
        ? patch.assignments.map(cloneAssignment)
        : base.assignments,
    projectLeadId:
      patch.projectLeadId !== undefined
        ? patch.projectLeadId
        : base.projectLeadId,
    startDate:
      patch.startDate !== undefined ? patch.startDate : base.startDate,
    endDate: patch.endDate !== undefined ? patch.endDate : base.endDate,
    effortDays:
      patch.effortDays !== undefined ? patch.effortDays : base.effortDays,
    status: patch.status !== undefined ? patch.status : base.status,
    shiftMonths:
      patch.shiftMonths !== undefined ? patch.shiftMonths : base.shiftMonths,
    isMandatoryOverride:
      patch.isMandatoryOverride !== undefined
        ? patch.isMandatoryOverride
        : base.isMandatoryOverride,
    hardDeadline:
      patch.hardDeadline !== undefined ? patch.hardDeadline : base.hardDeadline,
    deadlineLabel:
      patch.deadlineLabel !== undefined
        ? patch.deadlineLabel
        : base.deadlineLabel,
    exclusiveGroup:
      patch.exclusiveGroup !== undefined
        ? patch.exclusiveGroup
        : base.exclusiveGroup,
    cabDecisionReason:
      patch.cabDecisionReason !== undefined
        ? patch.cabDecisionReason
        : base.cabDecisionReason,
    isOverrideDecision:
      patch.isOverrideDecision !== undefined
        ? patch.isOverrideDecision
        : base.isOverrideDecision,
    effortProfile:
      patch.effortProfile !== undefined
        ? patch.effortProfile
        : base.effortProfile,
    requiredSkills:
      patch.requiredSkills !== undefined
        ? [...patch.requiredSkills]
        : base.requiredSkills
  };
}

export function materializeProjectsForScenario(
  baseProjects: Project[],
  scenario?: ScenarioVariant | null
): Project[] {
  if (!scenario) return baseProjects;
  const mapped = baseProjects.map((base) =>
    applyScenarioPatch(base, scenario.overrides[base.id])
  );
  const added = Array.isArray(scenario.addedProjects)
    ? scenario.addedProjects.map((p) => ({ ...p, isWhatIf: true }))
    : [];
  return added.length > 0 ? [...mapped, ...added] : mapped;
}

export function computeOverridesFromProjects(
  baseProjects: Project[],
  nextProjects: Project[]
): Record<string, ProjectScenarioPatch> {
  const baseMap = new Map<string, Project>();
  baseProjects.forEach((p) => baseMap.set(p.id, p));

  const overrides: Record<string, ProjectScenarioPatch> = {};
  nextProjects.forEach((p) => {
    const base = baseMap.get(p.id);
    if (!base) return;
    const patch = extractScenarioPatch(p, base);
    if (patch) {
      overrides[p.id] = patch;
    }
  });
  return overrides;
}

export function buildInitialScenarioState(
  loadedProjects: Project[],
  loadedScenarios?: ScenarioVariant[],
  loadedActiveId?: string,
  loadedCompareId?: string | null
): {
  baseProjects: Project[];
  scenarios: ScenarioVariant[];
  activeScenarioId: string;
  compareScenarioId: string | null;
} {
  const hasLoadedScenarios =
    Array.isArray(loadedScenarios) && loadedScenarios.length > 0;
  // Backwards compatibility: older persisted states/exports stored materialized projects
  // including active scenario's What-If items inside loadedProjects.
  const leakedWhatIfProjects = hasLoadedScenarios
    ? loadedProjects.filter((p) => Boolean(p.isWhatIf))
    : [];
  const baseProjects = (
    hasLoadedScenarios
      ? loadedProjects.filter((p) => !p.isWhatIf)
      : loadedProjects
  ).map(createBaseProjectFromProject);
  const validProjectIds = new Set(baseProjects.map((p) => p.id));

  if (hasLoadedScenarios && loadedScenarios) {
    const activeTargetId =
      loadedActiveId && loadedScenarios.some((s) => s.id === loadedActiveId)
        ? loadedActiveId
        : loadedScenarios[0].id;

    const normalizedScenarios: ScenarioVariant[] = loadedScenarios
      .slice(0, MAX_SCENARIOS)
      .map((s, idx) => {
        const cleanOverrides: Record<string, ProjectScenarioPatch> = {};
        if (s.overrides && typeof s.overrides === 'object') {
          Object.keys(s.overrides).forEach((pid) => {
            if (validProjectIds.has(pid) && s.overrides[pid]) {
              cleanOverrides[pid] = s.overrides[pid];
            }
          });
        }
        const description =
          typeof s.description === 'string' && s.description.trim()
            ? s.description.trim()
            : undefined;
        const addedProjects = Array.isArray(s.addedProjects)
          ? s.addedProjects
              .filter((p) => p && typeof p === 'object' && !validProjectIds.has(p.id))
              .map((p) => ({ ...p, isWhatIf: true }))
          : [];
        const addedIds = new Set(addedProjects.map((p) => p.id));
        const scId = s.id || `scenario-${idx + 1}`;
        if (
          leakedWhatIfProjects.length > 0 &&
          (scId === activeTargetId || s.id === activeTargetId)
        ) {
          leakedWhatIfProjects.forEach((wi) => {
            if (!addedIds.has(wi.id)) {
              addedProjects.push({ ...wi, isWhatIf: true });
              addedIds.add(wi.id);
            }
          });
        }
        return {
          id: scId,
          name: s.name?.trim() || `Szenario ${idx + 1}`,
          ...(description ? { description } : {}),
          color: s.color || SCENARIO_COLORS[idx % SCENARIO_COLORS.length],
          overrides: cleanOverrides,
          ...(addedProjects.length > 0 ? { addedProjects } : {}),
          appliedChangeIds: Array.isArray(s.appliedChangeIds)
            ? s.appliedChangeIds.filter(
                (id) => validProjectIds.has(id) || addedIds.has(id)
              )
            : []
        };
      });

    const activeScenarioId =
      loadedActiveId && normalizedScenarios.some((s) => s.id === loadedActiveId)
        ? loadedActiveId
        : normalizedScenarios[0].id;

    const compareScenarioId =
      loadedCompareId &&
      loadedCompareId !== activeScenarioId &&
      normalizedScenarios.some((s) => s.id === loadedCompareId)
        ? loadedCompareId
        : null;

    return {
      baseProjects,
      scenarios: normalizedScenarios,
      activeScenarioId,
      compareScenarioId
    };
  }

  const baseScenario: ScenarioVariant = {
    id: DEFAULT_SCENARIO_ID,
    name: 'Base Case',
    color: SCENARIO_COLORS[0],
    overrides: {},
    appliedChangeIds: []
  };

  return {
    baseProjects,
    scenarios: [baseScenario],
    activeScenarioId: DEFAULT_SCENARIO_ID,
    compareScenarioId: null
  };
}

export function remapScenarioOverridesOnConfigSave(
  scenarios: ScenarioVariant[],
  teamRenames: Record<string, string>,
  validLayerIds: Set<string>,
  fallbackLayerId: string,
  removedPersonIds?: Set<string>
): ScenarioVariant[] {
  const hasRenames = Object.keys(teamRenames).length > 0;
  const hasRemovedPeople = Boolean(removedPersonIds && removedPersonIds.size > 0);
  return scenarios.map((scenario) => {
    const nextOverrides: Record<string, ProjectScenarioPatch> = {};
    Object.keys(scenario.overrides).forEach((pid) => {
      const patch = scenario.overrides[pid];
      const nextPatch: ProjectScenarioPatch = { ...patch };
      if (hasRenames && Array.isArray(patch.teams)) {
        const renamed: string[] = [];
        patch.teams.forEach((t) => {
          const r = teamRenames[t] ?? t;
          if (!renamed.includes(r)) renamed.push(r);
        });
        nextPatch.teams = renamed;
      }
      if (hasRenames && patch.pinnedTeam) {
        nextPatch.pinnedTeam = teamRenames[patch.pinnedTeam] ?? patch.pinnedTeam;
      }
      if (patch.layer && !validLayerIds.has(patch.layer)) {
        nextPatch.layer = fallbackLayerId;
      }
      if (hasRemovedPeople && removedPersonIds) {
        if (Array.isArray(patch.assignments)) {
          nextPatch.assignments = patch.assignments.filter(
            (a) => !removedPersonIds.has(a.personId)
          );
        }
        if (patch.projectLeadId && removedPersonIds.has(patch.projectLeadId)) {
          nextPatch.projectLeadId = null;
        }
      }
      nextOverrides[pid] = nextPatch;
    });
    const nextAdded = Array.isArray(scenario.addedProjects)
      ? scenario.addedProjects.map((p) => {
          const nextTeams = hasRenames
            ? Array.from(new Set(p.teams.map((t) => teamRenames[t] ?? t)))
            : p.teams;
          const nextOrigTeams =
            hasRenames && p.originalTeams
              ? Array.from(new Set(p.originalTeams.map((t) => teamRenames[t] ?? t)))
              : p.originalTeams;
          const nextPinned =
            hasRenames && p.pinnedTeam
              ? teamRenames[p.pinnedTeam] ?? p.pinnedTeam
              : p.pinnedTeam;
          const nextLayer = validLayerIds.has(p.layer) ? p.layer : fallbackLayerId;
          const nextOrigLayer = validLayerIds.has(p.originalLayer)
            ? p.originalLayer
            : fallbackLayerId;
          const nextAssignments =
            hasRemovedPeople && removedPersonIds && Array.isArray(p.assignments)
              ? p.assignments.filter((a) => !removedPersonIds.has(a.personId))
              : p.assignments;
          const nextOrigAssignments =
            hasRemovedPeople &&
            removedPersonIds &&
            Array.isArray(p.originalAssignments)
              ? p.originalAssignments.filter(
                  (a) => !removedPersonIds.has(a.personId)
                )
              : p.originalAssignments;
          const nextLeadId =
            hasRemovedPeople &&
            removedPersonIds &&
            p.projectLeadId &&
            removedPersonIds.has(p.projectLeadId)
              ? null
              : p.projectLeadId;
          const nextOrigLeadId =
            hasRemovedPeople &&
            removedPersonIds &&
            p.originalProjectLeadId &&
            removedPersonIds.has(p.originalProjectLeadId)
              ? null
              : p.originalProjectLeadId;
          return {
            ...p,
            teams: nextTeams,
            originalTeams: nextOrigTeams,
            pinnedTeam: nextPinned,
            layer: nextLayer,
            originalLayer: nextOrigLayer,
            ...(nextAssignments !== p.assignments
              ? { assignments: nextAssignments }
              : {}),
            ...(nextOrigAssignments !== p.originalAssignments
              ? { originalAssignments: nextOrigAssignments }
              : {}),
            ...(nextLeadId !== p.projectLeadId
              ? { projectLeadId: nextLeadId }
              : {}),
            ...(nextOrigLeadId !== p.originalProjectLeadId
              ? { originalProjectLeadId: nextOrigLeadId }
              : {})
          };
        })
      : undefined;
    return {
      ...scenario,
      overrides: nextOverrides,
      ...(nextAdded !== undefined ? { addedProjects: nextAdded } : {})
    };
  });
}

export function createScenarioId(name: string, existing: ScenarioVariant[]): string {
  const slug = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const base = slug || 'variante';
  const used = new Set(existing.map((s) => s.id));
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base}-${i}`)) {
    i += 1;
  }
  return `${base}-${i}`;
}
