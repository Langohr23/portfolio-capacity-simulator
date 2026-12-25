import { LayerConfig, Project } from '../types/portfolio';
import { isProjectMandatory } from './capacityEngine';
import {
  addDaysISO,
  addMonthsISO,
  computeExactMonthShift,
  diffDaysInclusive
} from './dateUtils';

export type CascadeShiftMode = 'months' | 'days';

export interface CascadeChange {
  projectId: string;
  key: string;
  title: string;
  triggeredByKeys: string[];
  oldStartDate: string;
  oldEndDate: string;
  newStartDate: string;
  newEndDate: string;
  shiftMonths: number;
  isMandatory: boolean;
  exceedsHardDeadline: boolean;
  hardDeadline: string | null;
  deadlineLabel: string;
}

export interface CascadePreviewResult {
  mode: CascadeShiftMode;
  changes: CascadeChange[];
  cycles: string[][];
  requiresOverride: boolean;
}

export function buildDependencyGraph(projects: Project[]): {
  byKey: Map<string, Project>;
  dependentsByKey: Map<string, Project[]>;
} {
  const byKey = new Map<string, Project>();
  const dependentsByKey = new Map<string, Project[]>();

  projects.forEach((p) => {
    byKey.set(p.key.toUpperCase(), p);
  });

  projects.forEach((p) => {
    p.dependencies.forEach((depRaw) => {
      const depKey = depRaw.toUpperCase();
      if (!byKey.has(depKey) || depKey === p.key.toUpperCase()) return;
      const list = dependentsByKey.get(depKey) || [];
      if (!list.some((item) => item.id === p.id)) {
        list.push(p);
      }
      dependentsByKey.set(depKey, list);
    });
  });

  return { byKey, dependentsByKey };
}

export function detectDependencyCycles(projects: Project[]): string[][] {
  const { byKey } = buildDependencyGraph(projects);
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const cycles: string[][] = [];
  const seenSignatures = new Set<string>();

  const dfs = (keyUpper: string, stack: string[]) => {
    if (visiting.has(keyUpper)) {
      const idx = stack.indexOf(keyUpper);
      if (idx !== -1) {
        const cycle = stack.slice(idx);
        const sig = [...cycle].sort().join('|');
        if (!seenSignatures.has(sig)) {
          seenSignatures.add(sig);
          cycles.push([...cycle, keyUpper]);
        }
      }
      return;
    }
    if (visited.has(keyUpper)) return;

    visiting.add(keyUpper);
    stack.push(keyUpper);

    const project = byKey.get(keyUpper);
    if (project) {
      project.dependencies.forEach((depRaw) => {
        const depKey = depRaw.toUpperCase();
        if (byKey.has(depKey)) {
          dfs(depKey, stack);
        }
      });
    }

    stack.pop();
    visiting.delete(keyUpper);
    visited.add(keyUpper);
  };

  byKey.forEach((_p, keyUpper) => {
    if (!visited.has(keyUpper)) {
      dfs(keyUpper, []);
    }
  });

  return cycles;
}

function computeShiftedDates(
  oldStart: string,
  oldEnd: string,
  minRequiredStart: string,
  mode: CascadeShiftMode
): { startDate: string; endDate: string } | null {
  if (oldStart >= minRequiredStart) return null;

  if (mode === 'days') {
    const durationDays = Math.max(1, diffDaysInclusive(oldStart, oldEnd));
    const newStart = minRequiredStart;
    const newEnd = addDaysISO(newStart, durationDays - 1);
    return { startDate: newStart, endDate: newEnd };
  }

  for (let k = 1; k <= 60; k += 1) {
    const candidateStart = addMonthsISO(oldStart, k);
    if (candidateStart >= minRequiredStart) {
      return {
        startDate: candidateStart,
        endDate: addMonthsISO(oldEnd, k)
      };
    }
  }

  return null;
}

function buildPreviewFromInitialQueue(
  projects: Project[],
  layers: LayerConfig[],
  mode: CascadeShiftMode,
  initialDates: Map<string, { startDate: string; endDate: string }>,
  initialQueueIds: string[],
  skipIds: Set<string> = new Set()
): CascadePreviewResult {
  const { byKey, dependentsByKey } = buildDependencyGraph(projects);
  const cycles = detectDependencyCycles(projects);

  const projectById = new Map<string, Project>();
  projects.forEach((p) => projectById.set(p.id, p));

  const workingDates = new Map<string, { startDate: string; endDate: string }>();
  projects.forEach((p) => {
    if (p.startDate && p.endDate) {
      workingDates.set(p.id, { startDate: p.startDate, endDate: p.endDate });
    }
  });
  initialDates.forEach((dates, id) => {
    workingDates.set(id, { ...dates });
  });

  const triggeredBy = new Map<string, Set<string>>();
  const changedIds = new Set<string>();
  const queue: string[] = [...initialQueueIds];
  const maxSteps = Math.max(20, projects.length * 6);
  let steps = 0;

  while (queue.length > 0 && steps < maxSteps) {
    steps += 1;
    const blockerId = queue.shift()!;
    const blocker = projectById.get(blockerId);
    if (!blocker || blocker.status !== 'active') continue;
    const blockerDates = workingDates.get(blockerId);
    if (!blockerDates) continue;

    const minRequiredStart = addDaysISO(blockerDates.endDate, 1);
    const dependents = dependentsByKey.get(blocker.key.toUpperCase()) || [];

    dependents.forEach((dep) => {
      if (skipIds.has(dep.id)) return;
      if (dep.status !== 'active') return;
      const depDates = workingDates.get(dep.id);
      if (!depDates) return;
      // Match detectDependencyConflicts semantics: starting on the same day as blocker end is not an overlap conflict
      if (depDates.startDate >= blockerDates.endDate) return;

      const shifted = computeShiftedDates(
        depDates.startDate,
        depDates.endDate,
        minRequiredStart,
        mode
      );
      if (!shifted) return;

      workingDates.set(dep.id, shifted);
      changedIds.add(dep.id);

      const trigSet = triggeredBy.get(dep.id) || new Set<string>();
      trigSet.add(blocker.key);
      triggeredBy.set(dep.id, trigSet);

      if (!queue.includes(dep.id)) {
        queue.push(dep.id);
      }
    });
  }

  // Also include projects originally in initialQueueIds if they themselves moved directly
  // (used by previewResolveAllConflicts when resolving a specific conflict node)
  const changes: CascadeChange[] = [];
  let requiresOverride = false;

  changedIds.forEach((id) => {
    const p = projectById.get(id);
    if (!p || !p.startDate || !p.endDate) return;
    const next = workingDates.get(id);
    if (!next) return;
    if (next.startDate === p.startDate && next.endDate === p.endDate) return;

    const isMandatory = isProjectMandatory(p, layers, 'simulated');
    const exceedsHardDeadline = Boolean(
      p.hardDeadline && next.endDate > p.hardDeadline
    );
    const newlyExceedsDeadline =
      exceedsHardDeadline && Boolean(p.hardDeadline && p.endDate <= p.hardDeadline);
    const alreadyOverridden =
      Boolean(p.isOverrideDecision) && Boolean(p.cabDecisionReason?.trim());

    if (newlyExceedsDeadline || (isMandatory && !alreadyOverridden)) {
      requiresOverride = true;
    }

    const shiftMonths = !p.wasUnscheduled
      ? computeExactMonthShift(
          p.originalStartDate,
          p.originalEndDate,
          next.startDate,
          next.endDate
        ) ?? 0
      : 0;

    changes.push({
      projectId: p.id,
      key: p.key,
      title: p.title,
      triggeredByKeys: Array.from(triggeredBy.get(id) || []),
      oldStartDate: p.startDate,
      oldEndDate: p.endDate,
      newStartDate: next.startDate,
      newEndDate: next.endDate,
      shiftMonths,
      isMandatory,
      exceedsHardDeadline,
      hardDeadline: p.hardDeadline ?? null,
      deadlineLabel: p.deadlineLabel || ''
    });
  });

  // Sort chronologically by new start date, then key
  changes.sort((a, b) => {
    if (a.newStartDate !== b.newStartDate) {
      return a.newStartDate.localeCompare(b.newStartDate);
    }
    return a.key.localeCompare(b.key);
  });

  void byKey;

  return {
    mode,
    changes,
    cycles,
    requiresOverride
  };
}

export function previewCascadeForShift(
  projects: Project[],
  rootProjectId: string,
  nextRootStart: string,
  nextRootEnd: string,
  layers: LayerConfig[],
  mode: CascadeShiftMode = 'months'
): CascadePreviewResult {
  const initialDates = new Map<string, { startDate: string; endDate: string }>();
  initialDates.set(rootProjectId, {
    startDate: nextRootStart,
    endDate: nextRootEnd
  });
  return buildPreviewFromInitialQueue(
    projects,
    layers,
    mode,
    initialDates,
    [rootProjectId],
    new Set([rootProjectId])
  );
}

export function previewResolveAllConflicts(
  projects: Project[],
  layers: LayerConfig[],
  mode: CascadeShiftMode = 'months',
  targetProjectId?: string
): CascadePreviewResult {
  const { byKey } = buildDependencyGraph(projects);
  const seedBlockerIds = new Set<string>();

  if (targetProjectId) {
    const target = projects.find((p) => p.id === targetProjectId);
    if (target && target.status === 'active') {
      target.dependencies.forEach((depRaw) => {
        const blocker = byKey.get(depRaw.toUpperCase());
        if (
          blocker &&
          blocker.status === 'active' &&
          blocker.startDate &&
          blocker.endDate &&
          target.startDate &&
          target.startDate < blocker.endDate
        ) {
          seedBlockerIds.add(blocker.id);
        }
      });
      // Also include target itself if downstream dependents conflict with it
      seedBlockerIds.add(target.id);
    }
  } else {
    projects.forEach((p) => {
      if (p.status !== 'active' || !p.startDate || !p.endDate) return;
      p.dependencies.forEach((depRaw) => {
        const blocker = byKey.get(depRaw.toUpperCase());
        if (
          blocker &&
          blocker.status === 'active' &&
          blocker.startDate &&
          blocker.endDate &&
          p.startDate! < blocker.endDate
        ) {
          seedBlockerIds.add(blocker.id);
        }
      });
    });
  }

  return buildPreviewFromInitialQueue(
    projects,
    layers,
    mode,
    new Map(),
    Array.from(seedBlockerIds)
  );
}
