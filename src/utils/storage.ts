import { PersistedState } from '../types/portfolio';

const STORAGE_KEY = 'portfolio_capacity_simulator_v3';

function normalizeRunPct(val: unknown): number {
  return typeof val === 'number' && isFinite(val)
    ? Math.min(100, Math.max(0, val))
    : 40;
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
            contractEndDate:
              typeof p.contractEndDate === 'string' && p.contractEndDate.trim()
                ? p.contractEndDate.trim()
                : null
          }))
        : [],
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
