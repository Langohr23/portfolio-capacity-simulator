import { PersistedState } from '../types/portfolio';

const STORAGE_KEY = 'portfolio_capacity_simulator_v1';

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
      !Array.isArray(parsed.teamCapacities)
    ) {
      return null;
    }
    return {
      ...parsed,
      people: Array.isArray(parsed.people) ? parsed.people : [],
      jiraBaseUrl:
        typeof parsed.jiraBaseUrl === 'string' ? parsed.jiraBaseUrl : '',
      appliedChangeIds: Array.isArray(parsed.appliedChangeIds)
        ? parsed.appliedChangeIds.filter((id) => typeof id === 'string')
        : [],
      projects: parsed.projects.map((p) => ({
        ...p,
        originalAssignments: Array.isArray(p.originalAssignments)
          ? p.originalAssignments
          : [],
        assignments: Array.isArray(p.assignments) ? p.assignments : [],
        originalProjectLeadId:
          typeof p.originalProjectLeadId === 'string'
            ? p.originalProjectLeadId
            : null,
        projectLeadId:
          typeof p.projectLeadId === 'string' ? p.projectLeadId : null
      }))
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
  } catch {
    // Ignore
  }
}
