import {
  DEFAULT_LAYERS,
  Department,
  DepartmentLoadSummary,
  DepartmentMonthLoad,
  DependencyConflict,
  EffortProfile,
  GovernanceWarning,
  LayerConfig,
  LayerMixItem,
  MonthBucket,
  MonthlyCapacityPoint,
  MonthProjectBreakdown,
  MonthProjectBreakdownItem,
  PersonCapacity,
  PersonLoadSummary,
  PersonMonthLoad,
  PersonMonthlyCapacityOverride,
  PortfolioKpis,
  PortfolioLayer,
  Project,
  ProjectAssignment,
  ProjectStatus,
  ResourceTypeFilter,
  ScenarioView,
  SkillGapSummary,
  SkillMonthLoad,
  TeamCapacity,
  TeamLoadSummary,
  TeamMonthLoad,
  UNASSIGNED_DEPARTMENT_ID,
  getPersonResourceType,
  isDefaultMandatoryLayerId,
  resolveLayerConfig
} from '../types/portfolio';
import {
  addDaysISO,
  addMonthsISO,
  computeExactMonthShift,
  computeProjectMonthlyShares,
  countWorkdaysInclusive,
  diffDaysInclusive,
  formatDateDE,
  getNextQuarterInfo,
  groupMonthsByQuarter,
  parseIsoParts,
  shiftMonthKey
} from './dateUtils';

export interface EffortCalcOptions {
  holidays?: Set<string> | string[];
}

function toHolidaysSet(holidays?: Set<string> | string[]): Set<string> | undefined {
  if (!holidays) return undefined;
  if (holidays instanceof Set) return holidays.size > 0 ? holidays : undefined;
  return holidays.length > 0 ? new Set(holidays) : undefined;
}

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function getNetCapacity(team: TeamCapacity): number {
  const runPct = Math.min(100, Math.max(0, team.runPct));
  return Math.max(0, round1(team.grossCapacityPerMonth * (1 - runPct / 100)));
}

export function getPersonNetCapacity(person: PersonCapacity): number {
  const runPct = Math.min(100, Math.max(0, person.runPct));
  return Math.max(
    0,
    round1(person.grossCapacityPerMonth * (1 - runPct / 100))
  );
}

const VALID_MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const VALID_ISO_DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/**
 * Normalizes a holidays array to sorted, unique valid YYYY-MM-DD strings.
 */
export function normalizeHolidaysList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (VALID_ISO_DATE_RE.test(trimmed)) {
      out.add(trimmed);
    }
  }
  return Array.from(out).sort();
}

/**
 * Normalizes a person's monthly capacity overrides map (YYYY-MM -> { gross?, runPct? }).
 */
export function normalizeCapacityOverridesMap(
  raw: unknown
): Record<string, PersonMonthlyCapacityOverride> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, PersonMonthlyCapacityOverride> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_MONTH_KEY_RE.test(key) || !val || typeof val !== 'object') {
      continue;
    }
    const rec = val as Record<string, unknown>;
    const entry: PersonMonthlyCapacityOverride = {};
    if (typeof rec.gross === 'number' && isFinite(rec.gross) && rec.gross >= 0) {
      entry.gross = round1(rec.gross);
    }
    if (typeof rec.runPct === 'number' && isFinite(rec.runPct)) {
      entry.runPct = Math.min(100, Math.max(0, round1(rec.runPct)));
    }
    if (entry.gross !== undefined || entry.runPct !== undefined) {
      out[key] = entry;
    }
  }
  return out;
}

/**
 * Normalizes a vacations record to valid YYYY-MM keys with positive PT rounded to 0.1.
 */
export function normalizeVacationsMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, number> = {};
  const entries = Object.entries(raw as Record<string, unknown>);
  for (let i = 0; i < entries.length; i += 1) {
    const [key, val] = entries[i];
    if (!VALID_MONTH_KEY_RE.test(key)) continue;
    if (typeof val === 'number' && isFinite(val) && val > 0) {
      const rounded = round1(val);
      if (rounded > 0) {
        out[key] = rounded;
      }
    }
  }
  return out;
}

export function getPersonVacationPtForMonth(
  person: PersonCapacity,
  monthKey: string
): number {
  const val = person.vacations?.[monthKey];
  if (typeof val !== 'number' || !isFinite(val) || val <= 0) {
    return 0;
  }
  return round1(val);
}

/**
 * Computes a person's base net project capacity for a specific calendar month
 * BEFORE vacation deduction, respecting monthly capacity overrides,
 * onboarding startDate (internal & external), and contractEndDate (external).
 */
export function getPersonBaseNetCapacityForMonth(
  person: PersonCapacity,
  monthBucket: MonthBucket,
  holidays?: Set<string>
): number {
  const ov = person.capacityOverrides?.[monthBucket.key];
  const gross =
    ov?.gross !== undefined && isFinite(ov.gross)
      ? Math.max(0, ov.gross)
      : person.grossCapacityPerMonth;
  const rawRun =
    ov?.runPct !== undefined && isFinite(ov.runPct) ? ov.runPct : person.runPct;
  const runPct = Math.min(100, Math.max(0, rawRun));
  const baseNet = Math.max(0, round1(gross * (1 - runPct / 100)));

  const startIso = person.startDate?.trim() || '';
  const endIso =
    getPersonResourceType(person) === 'external'
      ? person.contractEndDate?.trim() || ''
      : '';

  if (!startIso && !endIso) {
    return baseNet;
  }

  const effStart =
    startIso && startIso > monthBucket.startIso
      ? startIso
      : monthBucket.startIso;
  const effEnd =
    endIso && endIso < monthBucket.endIso ? endIso : monthBucket.endIso;

  if (effEnd < effStart) return 0;
  if (effStart === monthBucket.startIso && effEnd === monthBucket.endIso) {
    return baseNet;
  }

  const totalWorkdays = countWorkdaysInclusive(
    monthBucket.startIso,
    monthBucket.endIso,
    holidays
  );
  if (totalWorkdays > 0) {
    const activeWorkdays = countWorkdaysInclusive(effStart, effEnd, holidays);
    if (activeWorkdays <= 0) return 0;
    return round1(baseNet * (activeWorkdays / totalWorkdays));
  }
  const totalDays = diffDaysInclusive(monthBucket.startIso, monthBucket.endIso);
  const activeDays = diffDaysInclusive(effStart, effEnd);
  if (totalDays <= 0 || activeDays <= 0) return 0;
  return round1(baseNet * (activeDays / totalDays));
}

export function getScopedBaseNetCapacityForMonth(
  teamCapacities: TeamCapacity[],
  teamFilter: string,
  monthBucket: MonthBucket,
  people: PersonCapacity[] = [],
  personFilter: string = 'ALL',
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL',
  holidays?: Set<string>
): number {
  const matchesResource = (p: PersonCapacity) =>
    resourceTypeFilter === 'ALL' ||
    getPersonResourceType(p) === resourceTypeFilter;

  if (personFilter !== 'ALL' && personFilter !== 'UNASSIGNED') {
    const person = people.find((p) => p.id === personFilter);
    if (!person || !matchesResource(person)) return 0;
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(person, teamCapacities),
        departmentFilter
      )
    ) {
      return 0;
    }
    return getPersonBaseNetCapacityForMonth(person, monthBucket, holidays);
  }

  if (teamFilter === 'ALL') {
    if (departmentFilter !== 'ALL') {
      const peopleCap = people
        .filter(
          (p) =>
            matchesResource(p) &&
            matchesDepartment(
              getEffectivePersonDepartmentId(p, teamCapacities),
              departmentFilter
            )
        )
        .reduce(
          (sum, p) =>
            sum + getPersonBaseNetCapacityForMonth(p, monthBucket, holidays),
          0
        );

      const emptyTeamsCap =
        resourceTypeFilter === 'external'
          ? 0
          : teamCapacities
              .filter(
                (team) =>
                  matchesDepartment(team.departmentId ?? null, departmentFilter) &&
                  !people.some((p) => p.teamName === team.teamName)
              )
              .reduce((sum, team) => sum + getNetCapacity(team), 0);

      return round1(peopleCap + emptyTeamsCap);
    }

    const knownTeams = new Set(teamCapacities.map((t) => t.teamName));
    const teamSum = teamCapacities.reduce((sum, team) => {
      const members = people.filter((p) => p.teamName === team.teamName);
      if (members.length > 0) {
        return (
          sum +
          members
            .filter(matchesResource)
            .reduce(
              (s, p) =>
                s + getPersonBaseNetCapacityForMonth(p, monthBucket, holidays),
              0
            )
        );
      }
      return resourceTypeFilter === 'external'
        ? sum
        : sum + getNetCapacity(team);
    }, 0);
    const orphanPeopleSum = people
      .filter((p) => !knownTeams.has(p.teamName) && matchesResource(p))
      .reduce(
        (sum, p) =>
          sum + getPersonBaseNetCapacityForMonth(p, monthBucket, holidays),
        0
      );
    return round1(teamSum + orphanPeopleSum);
  }

  const teamMembers = people.filter((p) => {
    if (p.teamName !== teamFilter) return false;
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(p, teamCapacities),
        departmentFilter
      )
    ) {
      return false;
    }
    return true;
  });
  if (people.some((p) => p.teamName === teamFilter)) {
    return round1(
      teamMembers
        .filter(matchesResource)
        .reduce(
          (sum, p) =>
            sum + getPersonBaseNetCapacityForMonth(p, monthBucket, holidays),
          0
        )
    );
  }
  if (resourceTypeFilter === 'external') {
    return 0;
  }
  const found = teamCapacities.find((t) => t.teamName === teamFilter);
  if (!found) return 0;
  if (
    departmentFilter !== 'ALL' &&
    !matchesDepartment(found.departmentId ?? null, departmentFilter)
  ) {
    return 0;
  }
  return getNetCapacity(found);
}

/**
 * Computes a person's available net project capacity for a specific calendar month,
 * respecting contractEndDate on external resources AND deducting planned vacations
 * (clamped at minimum 0 PT).
 */
export function getPersonNetCapacityForMonth(
  person: PersonCapacity,
  monthBucket: MonthBucket
): number {
  const baseNet = getPersonBaseNetCapacityForMonth(person, monthBucket);
  if (baseNet <= 0) return 0;
  const vacPt = getPersonVacationPtForMonth(person, monthBucket.key);
  return Math.max(0, round1(baseNet - vacPt));
}

/**
 * Sums planned vacation PT across all people matching the active filter scope
 * (only counting vacations for months in which the person has baseNet > 0).
 */
export function getTeamVacationPtForMonth(
  teamCapacities: TeamCapacity[],
  teamFilter: string,
  monthBucket: MonthBucket,
  people: PersonCapacity[] = [],
  personFilter: string = 'ALL',
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL'
): number {
  if (personFilter === 'UNASSIGNED') return 0;

  const matchesResource = (p: PersonCapacity) =>
    resourceTypeFilter === 'ALL' ||
    getPersonResourceType(p) === resourceTypeFilter;

  const personVacInMonth = (p: PersonCapacity) => {
    const baseNet = getPersonBaseNetCapacityForMonth(p, monthBucket);
    if (baseNet <= 0) return 0;
    return getPersonVacationPtForMonth(p, monthBucket.key);
  };

  if (personFilter !== 'ALL') {
    const person = people.find((p) => p.id === personFilter);
    if (!person || !matchesResource(person)) return 0;
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(person, teamCapacities),
        departmentFilter
      )
    ) {
      return 0;
    }
    return personVacInMonth(person);
  }

  const matchingPeople = people.filter((p) => {
    if (!matchesResource(p)) return false;
    if (teamFilter !== 'ALL' && p.teamName !== teamFilter) return false;
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(p, teamCapacities),
        departmentFilter
      )
    ) {
      return false;
    }
    return true;
  });

  return round1(
    matchingPeople.reduce((sum, p) => sum + personVacInMonth(p), 0)
  );
}

export function getTeamNetCapacityForMonth(
  teamCapacities: TeamCapacity[],
  teamFilter: string,
  monthBucket: MonthBucket,
  people: PersonCapacity[] = [],
  personFilter: string = 'ALL',
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL'
): number {
  const matchesResource = (p: PersonCapacity) =>
    resourceTypeFilter === 'ALL' ||
    getPersonResourceType(p) === resourceTypeFilter;

  if (personFilter !== 'ALL' && personFilter !== 'UNASSIGNED') {
    const person = people.find((p) => p.id === personFilter);
    if (!person || !matchesResource(person)) return 0;
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(person, teamCapacities),
        departmentFilter
      )
    ) {
      return 0;
    }
    return getPersonNetCapacityForMonth(person, monthBucket);
  }

  if (teamFilter === 'ALL') {
    if (departmentFilter !== 'ALL') {
      const peopleCap = people
        .filter(
          (p) =>
            matchesResource(p) &&
            matchesDepartment(
              getEffectivePersonDepartmentId(p, teamCapacities),
              departmentFilter
            )
        )
        .reduce((sum, p) => sum + getPersonNetCapacityForMonth(p, monthBucket), 0);

      const emptyTeamsCap =
        resourceTypeFilter === 'external'
          ? 0
          : teamCapacities
              .filter(
                (team) =>
                  matchesDepartment(team.departmentId ?? null, departmentFilter) &&
                  !people.some((p) => p.teamName === team.teamName)
              )
              .reduce((sum, team) => sum + getNetCapacity(team), 0);

      return round1(peopleCap + emptyTeamsCap);
    }

    const knownTeams = new Set(teamCapacities.map((t) => t.teamName));
    const teamSum = teamCapacities.reduce((sum, team) => {
      const members = people.filter((p) => p.teamName === team.teamName);
      if (members.length > 0) {
        return (
          sum +
          members
            .filter(matchesResource)
            .reduce(
              (s, p) => s + getPersonNetCapacityForMonth(p, monthBucket),
              0
            )
        );
      }
      return resourceTypeFilter === 'external'
        ? sum
        : sum + getNetCapacity(team);
    }, 0);
    const orphanPeopleSum = people
      .filter((p) => !knownTeams.has(p.teamName) && matchesResource(p))
      .reduce(
        (sum, p) => sum + getPersonNetCapacityForMonth(p, monthBucket),
        0
      );
    return round1(teamSum + orphanPeopleSum);
  }

  const teamMembers = people.filter((p) => {
    if (p.teamName !== teamFilter) return false;
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(p, teamCapacities),
        departmentFilter
      )
    ) {
      return false;
    }
    return true;
  });
  if (people.some((p) => p.teamName === teamFilter)) {
    return round1(
      teamMembers
        .filter(matchesResource)
        .reduce((sum, p) => sum + getPersonNetCapacityForMonth(p, monthBucket), 0)
    );
  }
  if (resourceTypeFilter === 'external') {
    return 0;
  }
  const found = teamCapacities.find((t) => t.teamName === teamFilter);
  if (!found) return 0;
  if (
    departmentFilter !== 'ALL' &&
    !matchesDepartment(found.departmentId ?? null, departmentFilter)
  ) {
    return 0;
  }
  return getNetCapacity(found);
}

export function getEffectiveTeamNetCapacity(
  team: TeamCapacity,
  people: PersonCapacity[]
): number {
  const members = people.filter((p) => p.teamName === team.teamName);
  if (members.length > 0) {
    return round1(members.reduce((sum, p) => sum + getPersonNetCapacity(p), 0));
  }
  return getNetCapacity(team);
}

export function getEffectiveTeams(
  project: Project,
  mode: ScenarioView = 'simulated'
): string[] {
  if (mode === 'original') {
    return Array.isArray(project.originalTeams) && project.originalTeams.length > 0
      ? project.originalTeams
      : project.teams;
  }
  if (
    project.multiTeamMode === 'single' &&
    project.pinnedTeam &&
    project.teams.includes(project.pinnedTeam)
  ) {
    return [project.pinnedTeam];
  }
  return project.teams.length > 0 ? project.teams : ['Allgemein'];
}

export function getTeamDepartmentId(
  teamName: string,
  teamCapacities: TeamCapacity[]
): string | null {
  const found = teamCapacities.find((t) => t.teamName === teamName);
  return found?.departmentId ?? null;
}

export function getEffectivePersonDepartmentId(
  person: PersonCapacity,
  teamCapacities: TeamCapacity[]
): string | null {
  if (person.departmentId !== undefined && person.departmentId !== null && person.departmentId !== '') {
    return person.departmentId;
  }
  return getTeamDepartmentId(person.teamName, teamCapacities);
}

function matchesDepartment(
  actualDeptId: string | null,
  departmentFilter: string
): boolean {
  if (departmentFilter === 'ALL') return true;
  if (departmentFilter === UNASSIGNED_DEPARTMENT_ID) {
    return actualDeptId === null;
  }
  return actualDeptId === departmentFilter;
}

export function getDepartmentBaseNetCapacityForMonth(
  departmentId: string,
  teamCapacities: TeamCapacity[],
  monthBucket: MonthBucket,
  people: PersonCapacity[],
  resourceTypeFilter: ResourceTypeFilter = 'ALL'
): number {
  const matchesResource = (p: PersonCapacity) =>
    resourceTypeFilter === 'ALL' ||
    getPersonResourceType(p) === resourceTypeFilter;

  const peopleCap = people
    .filter(
      (p) =>
        matchesResource(p) &&
        matchesDepartment(
          getEffectivePersonDepartmentId(p, teamCapacities),
          departmentId
        )
    )
    .reduce(
      (sum, p) => sum + getPersonBaseNetCapacityForMonth(p, monthBucket),
      0
    );

  const emptyTeamsCap =
    resourceTypeFilter === 'external'
      ? 0
      : teamCapacities
          .filter(
            (team) =>
              matchesDepartment(team.departmentId ?? null, departmentId) &&
              !people.some((p) => p.teamName === team.teamName)
          )
          .reduce((sum, team) => sum + getNetCapacity(team), 0);

  return round1(peopleCap + emptyTeamsCap);
}

export function getDepartmentNetCapacity(
  departmentId: string,
  teamCapacities: TeamCapacity[],
  people: PersonCapacity[],
  resourceTypeFilter: ResourceTypeFilter = 'ALL'
): number {
  const matchesResource = (p: PersonCapacity) =>
    resourceTypeFilter === 'ALL' ||
    getPersonResourceType(p) === resourceTypeFilter;

  const peopleCap = people
    .filter(
      (p) =>
        matchesResource(p) &&
        matchesDepartment(
          getEffectivePersonDepartmentId(p, teamCapacities),
          departmentId
        )
    )
    .reduce((sum, p) => sum + getPersonNetCapacity(p), 0);

  const emptyTeamsCap =
    resourceTypeFilter === 'external'
      ? 0
      : teamCapacities
          .filter(
            (team) =>
              matchesDepartment(team.departmentId ?? null, departmentId) &&
              !people.some((p) => p.teamName === team.teamName)
          )
          .reduce((sum, team) => sum + getNetCapacity(team), 0);

  return round1(peopleCap + emptyTeamsCap);
}

export function getProjectAssignmentsForMode(
  project: Project,
  mode: ScenarioView
): ProjectAssignment[] {
  const list =
    mode === 'original' ? project.originalAssignments : project.assignments;
  return Array.isArray(list) ? list : [];
}

export function getAssignedEffortSum(assignments: ProjectAssignment[]): number {
  return round1(
    assignments.reduce((sum, a) => sum + Math.max(0, a.effortDays || 0), 0)
  );
}

export function getProjectEffortDaysForMode(
  project: Project,
  mode: ScenarioView
): number {
  return mode === 'original'
    ? project.originalEffortDays ?? project.effortDays
    : project.effortDays;
}

export function getUnassignedProjectEffort(
  project: Project,
  mode: ScenarioView
): number {
  const assigned = getAssignedEffortSum(
    getProjectAssignmentsForMode(project, mode)
  );
  return Math.max(0, round1(getProjectEffortDaysForMode(project, mode) - assigned));
}

const VALID_EFFORT_PROFILES = new Set<string>([
  'linear',
  'frontloaded',
  'backloaded',
  'bell'
]);

/**
 * Normalizes a manual monthly effort record (YYYY-MM -> positive PT rounded to 0.1).
 */
export function normalizeMonthlyEffortMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_MONTH_KEY_RE.test(key)) continue;
    if (typeof val === 'number' && isFinite(val) && val > 0) {
      const rounded = round1(val);
      if (rounded > 0) {
        out[key] = rounded;
      }
    }
  }
  return out;
}

export function hasAssignmentFinePlanning(a: ProjectAssignment): boolean {
  return Boolean(
    (a.effortProfile && a.effortProfile !== 'linear') ||
      a.startDate ||
      a.endDate ||
      (a.monthlyEffort && Object.keys(a.monthlyEffort).length > 0)
  );
}

/**
 * Deep-clones a ProjectAssignment including optional fine-planning fields.
 */
export function cloneAssignment(a: ProjectAssignment): ProjectAssignment {
  const monthly = a.monthlyEffort ? normalizeMonthlyEffortMap(a.monthlyEffort) : {};
  const hasMonthly = Object.keys(monthly).length > 0;
  const out: ProjectAssignment = {
    personId: a.personId,
    effortDays: round1(Math.max(0, a.effortDays || 0))
  };
  if (a.effortProfile && VALID_EFFORT_PROFILES.has(a.effortProfile)) {
    out.effortProfile = a.effortProfile;
  }
  if (typeof a.startDate === 'string' && a.startDate.trim() && parseIsoParts(a.startDate.trim())) {
    out.startDate = a.startDate.trim();
  }
  if (typeof a.endDate === 'string' && a.endDate.trim() && parseIsoParts(a.endDate.trim())) {
    out.endDate = a.endDate.trim();
  }
  if (hasMonthly) {
    out.monthlyEffort = monthly;
  }
  return out;
}

/**
 * Normalizes an unknown raw assignment record, preserving valid fine-planning fields.
 */
export function normalizeAssignment(raw: unknown): ProjectAssignment | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const personId = typeof rec.personId === 'string' ? rec.personId.trim() : '';
  if (!personId) return null;

  const monthly = normalizeMonthlyEffortMap(rec.monthlyEffort);
  const monthlyKeys = Object.keys(monthly);
  const monthlySum =
    monthlyKeys.length > 0
      ? round1(monthlyKeys.reduce((sum, k) => sum + monthly[k], 0))
      : 0;

  const rawEffort =
    typeof rec.effortDays === 'number' && isFinite(rec.effortDays) && rec.effortDays >= 0
      ? round1(rec.effortDays)
      : monthlySum;

  const out: ProjectAssignment = {
    personId,
    effortDays: monthlyKeys.length > 0 ? monthlySum : rawEffort
  };
  if (
    typeof rec.effortProfile === 'string' &&
    VALID_EFFORT_PROFILES.has(rec.effortProfile)
  ) {
    out.effortProfile = rec.effortProfile as EffortProfile;
  }
  if (
    typeof rec.startDate === 'string' &&
    rec.startDate.trim() &&
    parseIsoParts(rec.startDate.trim())
  ) {
    out.startDate = rec.startDate.trim();
  }
  if (
    typeof rec.endDate === 'string' &&
    rec.endDate.trim() &&
    parseIsoParts(rec.endDate.trim())
  ) {
    out.endDate = rec.endDate.trim();
  }
  if (out.startDate && out.endDate && out.endDate < out.startDate) {
    delete out.startDate;
    delete out.endDate;
  }
  if (monthlyKeys.length > 0) {
    out.monthlyEffort = monthly;
  }
  return out;
}

/**
 * Shifts fine-planning dates and manual monthlyEffort keys whenever a project is moved.
 */
export function shiftAssignmentsWithProject(
  assignments: ProjectAssignment[] | undefined,
  oldStart: string | null,
  oldEnd: string | null,
  newStart: string | null,
  newEnd: string | null
): ProjectAssignment[] {
  if (!Array.isArray(assignments) || assignments.length === 0) return [];
  if (!oldStart || !newStart || (oldStart === newStart && oldEnd === newEnd)) {
    return assignments.map(cloneAssignment);
  }

  const exactMonths = computeExactMonthShift(oldStart, oldEnd, newStart, newEnd);
  const oldParts = parseIsoParts(oldStart);
  const newParts = parseIsoParts(newStart);
  const approxMonthDelta =
    exactMonths !== null
      ? exactMonths
      : oldParts && newParts
      ? (newParts.year - oldParts.year) * 12 + (newParts.month - oldParts.month)
      : 0;

  let dayDelta = 0;
  if (exactMonths === null && oldParts && newParts) {
    const msA = Date.UTC(oldParts.year, oldParts.month - 1, oldParts.day);
    const msB = Date.UTC(newParts.year, newParts.month - 1, newParts.day);
    dayDelta = Math.round((msB - msA) / (24 * 60 * 60 * 1000));
  }

  return assignments.map((a) => {
    const cloned = cloneAssignment(a);
    if (exactMonths !== null && exactMonths !== 0) {
      if (cloned.startDate) {
        cloned.startDate = addMonthsISO(cloned.startDate, exactMonths);
      }
      if (cloned.endDate) {
        cloned.endDate = addMonthsISO(cloned.endDate, exactMonths);
      }
    } else if (dayDelta !== 0) {
      if (cloned.startDate) {
        cloned.startDate = addDaysISO(cloned.startDate, dayDelta);
      }
      if (cloned.endDate) {
        cloned.endDate = addDaysISO(cloned.endDate, dayDelta);
      }
    }

    if (cloned.monthlyEffort && approxMonthDelta !== 0) {
      const shifted: Record<string, number> = {};
      for (const [mk, pt] of Object.entries(cloned.monthlyEffort)) {
        const nextKey = shiftMonthKey(mk, approxMonthDelta);
        shifted[nextKey] = round1((shifted[nextKey] ?? 0) + pt);
      }
      cloned.monthlyEffort = shifted;
    }

    return cloned;
  });
}

/**
 * Computes monthly effort shares for a single ProjectAssignment, respecting:
 * - Stage 2: explicit manual `monthlyEffort` (if non-empty)
 * - Stage 1: per-assignment `startDate`/`endDate` sub-range (clamped to project dates)
 *            and per-assignment `effortProfile` (falling back to project profile)
 */
export function computeAssignmentMonthlyShares(params: {
  assignment: ProjectAssignment;
  projectStartDate: string | null;
  projectEndDate: string | null;
  projectEffortProfile?: EffortProfile;
  months: MonthBucket[];
  holidays?: Set<string>;
}): number[] {
  const {
    assignment,
    projectStartDate,
    projectEndDate,
    projectEffortProfile = 'linear',
    months,
    holidays
  } = params;

  const shares = months.map(() => 0);
  if (months.length === 0) return shares;

  const manual = assignment.monthlyEffort
    ? normalizeMonthlyEffortMap(assignment.monthlyEffort)
    : {};
  if (Object.keys(manual).length > 0) {
    for (let i = 0; i < months.length; i += 1) {
      const val = manual[months[i].key];
      if (val && val > 0) {
        shares[i] = val;
      }
    }
    return shares;
  }

  if (assignment.effortDays <= 0 || !projectStartDate || !projectEndDate) {
    return shares;
  }

  let effStart =
    assignment.startDate && assignment.startDate > projectStartDate
      ? assignment.startDate
      : projectStartDate;
  let effEnd =
    assignment.endDate && assignment.endDate < projectEndDate
      ? assignment.endDate
      : projectEndDate;

  if (effEnd < effStart) {
    effStart = projectStartDate;
    effEnd = projectEndDate;
  }

  return computeProjectMonthlyShares({
    startDate: effStart,
    endDate: effEnd,
    totalEffort: assignment.effortDays,
    months,
    holidays,
    profile: assignment.effortProfile ?? projectEffortProfile ?? 'linear'
  });
}

export function areAssignmentsEqual(
  a: ProjectAssignment[] | undefined,
  b: ProjectAssignment[] | undefined
): boolean {
  const serializeMonthly = (m: Record<string, number> | undefined): string => {
    const norm = normalizeMonthlyEffortMap(m);
    const keys = Object.keys(norm).sort();
    return keys.map((k) => `${k}:${norm[k]}`).join(',');
  };
  const normalize = (list: ProjectAssignment[] | undefined) => {
    const map = new Map<
      string,
      {
        effortDays: number;
        effortProfile: string;
        startDate: string;
        endDate: string;
        monthly: string;
      }
    >();
    if (!Array.isArray(list)) return map;
    for (const item of list) {
      const val = round1(Math.max(0, item.effortDays || 0));
      const monthly = serializeMonthly(item.monthlyEffort);
      if (val > 0 || monthly.length > 0) {
        const prev = map.get(item.personId);
        if (!prev) {
          map.set(item.personId, {
            effortDays: val,
            effortProfile: item.effortProfile || '',
            startDate: item.startDate || '',
            endDate: item.endDate || '',
            monthly
          });
        } else {
          prev.effortDays = round1(prev.effortDays + val);
          if (item.effortProfile && !prev.effortProfile) {
            prev.effortProfile = item.effortProfile;
          }
          if (item.startDate && !prev.startDate) prev.startDate = item.startDate;
          if (item.endDate && !prev.endDate) prev.endDate = item.endDate;
          if (monthly && !prev.monthly) prev.monthly = monthly;
        }
      }
    }
    return map;
  };
  const mapA = normalize(a);
  const mapB = normalize(b);
  if (mapA.size !== mapB.size) return false;
  let equal = true;
  mapA.forEach((va, key) => {
    const vb = mapB.get(key);
    if (
      !vb ||
      Math.abs(vb.effortDays - va.effortDays) > 0.05 ||
      vb.effortProfile !== va.effortProfile ||
      vb.startDate !== va.startDate ||
      vb.endDate !== va.endDate ||
      vb.monthly !== va.monthly
    ) {
      equal = false;
    }
  });
  return equal;
}

export function getProjectEffortForTeamFilter(
  project: Project,
  teamFilter: string,
  mode: ScenarioView = 'simulated'
): number {
  const effortDays = getProjectEffortDaysForMode(project, mode);
  if (effortDays <= 0) return 0;
  if (teamFilter === 'ALL') return effortDays;
  const effectiveTeams = getEffectiveTeams(project, mode);
  if (!effectiveTeams.includes(teamFilter)) return 0;
  return effortDays / effectiveTeams.length;
}

export function getProjectEffortForFilter(
  project: Project,
  people: PersonCapacity[],
  teamFilter: string,
  personFilter: string,
  mode: ScenarioView,
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL',
  teamCapacities: TeamCapacity[] = []
): number {
  const assignments = getProjectAssignmentsForMode(project, mode);
  const assignedSum = getAssignedEffortSum(assignments);
  const baseEffort = getProjectEffortDaysForMode(project, mode);

  if (personFilter !== 'ALL' && personFilter !== 'UNASSIGNED') {
    const target = people.find((p) => p.id === personFilter);
    if (
      target &&
      resourceTypeFilter !== 'ALL' &&
      getPersonResourceType(target) !== resourceTypeFilter
    ) {
      return 0;
    }
    if (
      target &&
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(target, teamCapacities),
        departmentFilter
      )
    ) {
      return 0;
    }
    return round1(
      assignments
        .filter((a) => a.personId === personFilter && a.effortDays > 0)
        .reduce((sum, a) => sum + a.effortDays, 0)
    );
  }

  if (personFilter === 'UNASSIGNED') {
    if (resourceTypeFilter === 'external') return 0;
    const unassigned = Math.max(0, round1(baseEffort - assignedSum));
    if (unassigned <= 0) return 0;
    if (teamFilter !== 'ALL') {
      const effTeams = getEffectiveTeams(project, mode);
      if (!effTeams.includes(teamFilter)) return 0;
      if (
        departmentFilter !== 'ALL' &&
        !matchesDepartment(
          getTeamDepartmentId(teamFilter, teamCapacities),
          departmentFilter
        )
      ) {
        return 0;
      }
      return round1(unassigned / effTeams.length);
    }
    if (departmentFilter !== 'ALL') {
      const effTeams = getEffectiveTeams(project, mode);
      const matchingCount = effTeams.filter((t) =>
        matchesDepartment(getTeamDepartmentId(t, teamCapacities), departmentFilter)
      ).length;
      return matchingCount > 0
        ? round1((unassigned * matchingCount) / effTeams.length)
        : 0;
    }
    return unassigned;
  }

  // personFilter === 'ALL'
  if (resourceTypeFilter !== 'ALL' || departmentFilter !== 'ALL') {
    const personById = new Map<string, PersonCapacity>();
    people.forEach((p) => personById.set(p.id, p));

    let total = 0;
    for (const a of assignments) {
      if (a.effortDays <= 0) continue;
      const person = personById.get(a.personId);
      if (!person) continue;
      if (
        resourceTypeFilter !== 'ALL' &&
        getPersonResourceType(person) !== resourceTypeFilter
      ) {
        continue;
      }
      if (teamFilter !== 'ALL' && person.teamName !== teamFilter) continue;
      if (
        departmentFilter !== 'ALL' &&
        !matchesDepartment(
          getEffectivePersonDepartmentId(person, teamCapacities),
          departmentFilter
        )
      ) {
        continue;
      }
      total += a.effortDays;
    }

    // Unassigned project effort counts toward internal pool & the project's team department(s)
    if (resourceTypeFilter !== 'external') {
      const unassigned = Math.max(0, round1(baseEffort - assignedSum));
      if (unassigned > 0) {
        const effTeams = getEffectiveTeams(project, mode);
        const matchingTeams = effTeams.filter((t) => {
          if (teamFilter !== 'ALL' && t !== teamFilter) return false;
          if (
            departmentFilter !== 'ALL' &&
            !matchesDepartment(
              getTeamDepartmentId(t, teamCapacities),
              departmentFilter
            )
          ) {
            return false;
          }
          return true;
        });
        if (matchingTeams.length > 0) {
          total += (unassigned * matchingTeams.length) / effTeams.length;
        }
      }
    }
    return round1(total);
  }

  if (teamFilter === 'ALL') {
    return Math.max(baseEffort, assignedSum);
  }

  if (assignments.length > 0) {
    const personTeamMap = new Map<string, string>();
    people.forEach((p) => personTeamMap.set(p.id, p.teamName));

    let total = 0;
    for (const a of assignments) {
      if (a.effortDays > 0 && personTeamMap.get(a.personId) === teamFilter) {
        total += a.effortDays;
      }
    }

    const unassigned = Math.max(0, round1(baseEffort - assignedSum));
    if (unassigned > 0) {
      const effTeams = getEffectiveTeams(project, mode);
      if (effTeams.includes(teamFilter)) {
        total += unassigned / effTeams.length;
      }
    }
    return round1(total);
  }

  return getProjectEffortForTeamFilter(project, teamFilter, mode);
}

/**
 * Computes monthly effort shares for a project within the given filter scope,
 * honoring per-assignment fine planning (profile, sub-range, manual monthlyEffort)
 * and distributing any remaining unassigned effort with the project-level profile.
 */
export function computeProjectMonthlySharesForFilter(params: {
  project: Project;
  people: PersonCapacity[];
  teamFilter: string;
  personFilter: string;
  mode: ScenarioView;
  months: MonthBucket[];
  resourceTypeFilter?: ResourceTypeFilter;
  departmentFilter?: string;
  teamCapacities?: TeamCapacity[];
  holidays?: Set<string>;
}): number[] {
  const {
    project,
    people,
    teamFilter,
    personFilter,
    mode,
    months,
    resourceTypeFilter = 'ALL',
    departmentFilter = 'ALL',
    teamCapacities = [],
    holidays
  } = params;

  const shares = months.map(() => 0);
  if (months.length === 0) return shares;

  const { startDate, endDate, isActive } = getProjectDatesForMode(project, mode);
  if (!isActive) return shares;

  const assignments = getProjectAssignmentsForMode(project, mode);
  const assignedSum = getAssignedEffortSum(assignments);
  const baseEffort =
    mode === 'original'
      ? project.originalEffortDays ?? project.effortDays
      : project.effortDays;
  const projectProfile = project.effortProfile ?? 'linear';

  const addShares = (inc: number[]) => {
    for (let i = 0; i < months.length; i += 1) {
      if (inc[i] > 0) shares[i] += inc[i];
    }
  };

  const addUnassigned = (amount: number) => {
    if (amount <= 0 || !startDate || !endDate) return;
    addShares(
      computeProjectMonthlyShares({
        startDate,
        endDate,
        totalEffort: amount,
        months,
        holidays,
        profile: projectProfile
      })
    );
  };

  const personById = new Map<string, PersonCapacity>();
  people.forEach((p) => personById.set(p.id, p));

  if (personFilter !== 'ALL' && personFilter !== 'UNASSIGNED') {
    const target = personById.get(personFilter);
    if (
      target &&
      resourceTypeFilter !== 'ALL' &&
      getPersonResourceType(target) !== resourceTypeFilter
    ) {
      return shares;
    }
    if (
      target &&
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(target, teamCapacities),
        departmentFilter
      )
    ) {
      return shares;
    }
    for (const a of assignments) {
      if (a.personId !== personFilter) continue;
      addShares(
        computeAssignmentMonthlyShares({
          assignment: a,
          projectStartDate: startDate,
          projectEndDate: endDate,
          projectEffortProfile: projectProfile,
          months,
          holidays
        })
      );
    }
    return shares;
  }

  if (personFilter === 'UNASSIGNED') {
    if (resourceTypeFilter === 'external') return shares;
    const unassigned = Math.max(0, round1(baseEffort - assignedSum));
    if (unassigned <= 0) return shares;
    if (teamFilter !== 'ALL') {
      const effTeams = getEffectiveTeams(project, mode);
      if (!effTeams.includes(teamFilter)) return shares;
      if (
        departmentFilter !== 'ALL' &&
        !matchesDepartment(
          getTeamDepartmentId(teamFilter, teamCapacities),
          departmentFilter
        )
      ) {
        return shares;
      }
      addUnassigned(unassigned / effTeams.length);
      return shares;
    }
    if (departmentFilter !== 'ALL') {
      const effTeams = getEffectiveTeams(project, mode);
      const matchingCount = effTeams.filter((t) =>
        matchesDepartment(getTeamDepartmentId(t, teamCapacities), departmentFilter)
      ).length;
      if (matchingCount > 0) {
        addUnassigned((unassigned * matchingCount) / effTeams.length);
      }
      return shares;
    }
    addUnassigned(unassigned);
    return shares;
  }

  // personFilter === 'ALL'
  if (resourceTypeFilter !== 'ALL' || departmentFilter !== 'ALL') {
    for (const a of assignments) {
      const person = personById.get(a.personId);
      if (!person) continue;
      if (
        resourceTypeFilter !== 'ALL' &&
        getPersonResourceType(person) !== resourceTypeFilter
      ) {
        continue;
      }
      if (teamFilter !== 'ALL' && person.teamName !== teamFilter) continue;
      if (
        departmentFilter !== 'ALL' &&
        !matchesDepartment(
          getEffectivePersonDepartmentId(person, teamCapacities),
          departmentFilter
        )
      ) {
        continue;
      }
      addShares(
        computeAssignmentMonthlyShares({
          assignment: a,
          projectStartDate: startDate,
          projectEndDate: endDate,
          projectEffortProfile: projectProfile,
          months,
          holidays
        })
      );
    }

    if (resourceTypeFilter !== 'external') {
      const unassigned = Math.max(0, round1(baseEffort - assignedSum));
      if (unassigned > 0) {
        const effTeams = getEffectiveTeams(project, mode);
        const matchingTeams = effTeams.filter((t) => {
          if (teamFilter !== 'ALL' && t !== teamFilter) return false;
          if (
            departmentFilter !== 'ALL' &&
            !matchesDepartment(
              getTeamDepartmentId(t, teamCapacities),
              departmentFilter
            )
          ) {
            return false;
          }
          return true;
        });
        if (matchingTeams.length > 0) {
          addUnassigned((unassigned * matchingTeams.length) / effTeams.length);
        }
      }
    }
    return shares;
  }

  if (teamFilter === 'ALL') {
    for (const a of assignments) {
      addShares(
        computeAssignmentMonthlyShares({
          assignment: a,
          projectStartDate: startDate,
          projectEndDate: endDate,
          projectEffortProfile: projectProfile,
          months,
          holidays
        })
      );
    }
    const unassigned = Math.max(0, round1(baseEffort - assignedSum));
    if (unassigned > 0) {
      addUnassigned(unassigned);
    }
    return shares;
  }

  if (assignments.length > 0) {
    for (const a of assignments) {
      const person = personById.get(a.personId);
      if (person && person.teamName === teamFilter) {
        addShares(
          computeAssignmentMonthlyShares({
            assignment: a,
            projectStartDate: startDate,
            projectEndDate: endDate,
            projectEffortProfile: projectProfile,
            months,
            holidays
          })
        );
      }
    }
    const unassigned = Math.max(0, round1(baseEffort - assignedSum));
    if (unassigned > 0) {
      const effTeams = getEffectiveTeams(project, mode);
      if (effTeams.includes(teamFilter)) {
        addUnassigned(unassigned / effTeams.length);
      }
    }
    return shares;
  }

  addUnassigned(getProjectEffortForTeamFilter(project, teamFilter));
  return shares;
}

export function getTeamNetCapacityForFilter(
  teamCapacities: TeamCapacity[],
  teamFilter: string,
  people: PersonCapacity[] = [],
  personFilter: string = 'ALL',
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL'
): number {
  const matchesResource = (p: PersonCapacity) =>
    resourceTypeFilter === 'ALL' ||
    getPersonResourceType(p) === resourceTypeFilter;

  if (personFilter !== 'ALL' && personFilter !== 'UNASSIGNED') {
    const person = people.find((p) => p.id === personFilter);
    if (!person || !matchesResource(person)) return 0;
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(person, teamCapacities),
        departmentFilter
      )
    ) {
      return 0;
    }
    return getPersonNetCapacity(person);
  }

  if (teamFilter === 'ALL') {
    if (departmentFilter !== 'ALL') {
      return getDepartmentNetCapacity(
        departmentFilter,
        teamCapacities,
        people,
        resourceTypeFilter
      );
    }
    const knownTeams = new Set(teamCapacities.map((t) => t.teamName));
    const teamSum = teamCapacities.reduce((sum, team) => {
      const members = people.filter((p) => p.teamName === team.teamName);
      if (members.length > 0) {
        return (
          sum +
          members
            .filter(matchesResource)
            .reduce((s, p) => s + getPersonNetCapacity(p), 0)
        );
      }
      return resourceTypeFilter === 'external'
        ? sum
        : sum + getNetCapacity(team);
    }, 0);
    const orphanPeopleSum = people
      .filter((p) => !knownTeams.has(p.teamName) && matchesResource(p))
      .reduce((sum, p) => sum + getPersonNetCapacity(p), 0);
    return round1(teamSum + orphanPeopleSum);
  }

  const teamMembers = people.filter((p) => {
    if (p.teamName !== teamFilter) return false;
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(p, teamCapacities),
        departmentFilter
      )
    ) {
      return false;
    }
    return true;
  });
  if (people.some((p) => p.teamName === teamFilter)) {
    return round1(
      teamMembers
        .filter(matchesResource)
        .reduce((sum, p) => sum + getPersonNetCapacity(p), 0)
    );
  }
  if (resourceTypeFilter === 'external') {
    return 0;
  }
  const found = teamCapacities.find((t) => t.teamName === teamFilter);
  if (!found) return 0;
  if (
    departmentFilter !== 'ALL' &&
    !matchesDepartment(found.departmentId ?? null, departmentFilter)
  ) {
    return 0;
  }
  return getNetCapacity(found);
}

export function getProjectDatesForMode(
  project: Project,
  mode: ScenarioView
): {
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
} {
  if (mode === 'original') {
    if (project.isWhatIf) {
      return {
        startDate: null,
        endDate: null,
        isActive: false
      };
    }
    return {
      startDate: project.originalStartDate,
      endDate: project.originalEndDate,
      isActive: project.originalStatus === 'active'
    };
  }
  return {
    startDate: project.startDate,
    endDate: project.endDate,
    isActive: project.status === 'active'
  };
}

export function getProjectLayerForMode(
  project: Project,
  mode: ScenarioView
): PortfolioLayer {
  return mode === 'original' ? project.originalLayer : project.layer;
}

/**
 * Linearly distributes each active project's effort over overlapping days
 * between startDate and endDate across the monthly horizon.
 */
export function calculateMonthlySeries(
  projects: Project[],
  teamCapacities: TeamCapacity[],
  months: MonthBucket[],
  teamFilter: string,
  layerFilter: PortfolioLayer | 'ALL',
  mode: ScenarioView,
  people: PersonCapacity[] = [],
  personFilter: string = 'ALL',
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL',
  layers: LayerConfig[] = DEFAULT_LAYERS,
  calcOptions?: EffortCalcOptions
): MonthlyCapacityPoint[] {
  const holidaysSet = toHolidaysSet(calcOptions?.holidays);
  const buckets: MonthlyCapacityPoint[] = months.map((m) => {
    const layerDemands: Record<string, number> = {};
    layers.forEach((l) => {
      layerDemands[l.id] = 0;
    });
    const monthNetCapacity = getTeamNetCapacityForMonth(
      teamCapacities,
      teamFilter,
      m,
      people,
      personFilter,
      resourceTypeFilter,
      departmentFilter
    );
    const monthVacationPt = getTeamVacationPtForMonth(
      teamCapacities,
      teamFilter,
      m,
      people,
      personFilter,
      resourceTypeFilter,
      departmentFilter
    );
    return {
      monthKey: m.key,
      label: m.label,
      shortLabel: m.shortLabel,
      year: m.year,
      month: m.month,
      layerDemands,
      totalDemand: 0,
      netCapacity: monthNetCapacity,
      vacationPt: monthVacationPt,
      utilizationPct: 0,
      isOverloaded: false,
      overloadDelta: 0
    };
  });

  for (const project of projects) {
    const projectLayer = getProjectLayerForMode(project, mode);
    if (layerFilter !== 'ALL' && projectLayer !== layerFilter) {
      continue;
    }

    const { isActive } = getProjectDatesForMode(project, mode);
    if (!isActive) {
      continue;
    }

    const shares = computeProjectMonthlySharesForFilter({
      project,
      people,
      teamFilter,
      personFilter,
      mode,
      months,
      resourceTypeFilter,
      departmentFilter,
      teamCapacities,
      holidays: holidaysSet
    });
    for (let i = 0; i < months.length; i++) {
      if (shares[i] > 0) {
        buckets[i].layerDemands[projectLayer] =
          (buckets[i].layerDemands[projectLayer] ?? 0) + shares[i];
      }
    }
  }

  for (const b of buckets) {
    let sum = 0;
    Object.keys(b.layerDemands).forEach((layerId) => {
      const rounded = round1(b.layerDemands[layerId]);
      b.layerDemands[layerId] = rounded;
      sum += rounded;
    });
    b.totalDemand = round1(sum);
    b.utilizationPct =
      b.netCapacity > 0
        ? Math.round((b.totalDemand / b.netCapacity) * 100)
        : b.totalDemand > 0
        ? 999
        : 0;
    b.isOverloaded =
      b.netCapacity > 0
        ? b.totalDemand > b.netCapacity + 0.05
        : b.totalDemand > 0;
    b.overloadDelta = b.isOverloaded ? round1(b.totalDemand - b.netCapacity) : 0;
  }

  return buckets;
}

export function getProjectStatusForMode(
  project: Project,
  mode: ScenarioView
): ProjectStatus {
  return mode === 'original' ? project.originalStatus : project.status;
}

export function areTeamsEqual(
  a: string[] | undefined,
  b: string[] | undefined
): boolean {
  const norm = (list: string[] | undefined) =>
    Array.from(
      new Set((list || []).map((t) => t.trim()).filter(Boolean))
    ).sort();
  const normA = norm(a);
  const normB = norm(b);
  if (normA.length !== normB.length) return false;
  for (let i = 0; i < normA.length; i++) {
    if (normA[i] !== normB[i]) return false;
  }
  return true;
}

export function isProjectMandatory(
  project: Project,
  layers: LayerConfig[] = DEFAULT_LAYERS,
  mode: ScenarioView = 'simulated'
): boolean {
  if (project.isMandatoryOverride === true) return true;
  if (project.isMandatoryOverride === false) return false;
  const layerCfg = resolveLayerConfig(getProjectLayerForMode(project, mode), layers);
  if (typeof layerCfg.isMandatory === 'boolean') {
    return layerCfg.isMandatory;
  }
  return isDefaultMandatoryLayerId(layerCfg.id || layerCfg.label);
}

/**
 * Checks active projects for dependency violations against their blocker keys:
 * 1) Blocker is completed -> no conflict
 * 2) Blocker is stopped or paused -> error
 * 3) Blocker is unscheduled -> warning
 * 4) Dependent starts before blocker finishes -> error
 */
export function detectDependencyConflicts(
  projects: Project[],
  mode: ScenarioView
): Map<string, DependencyConflict[]> {
  const byKey = new Map<string, Project>();
  projects.forEach((p) => {
    byKey.set(p.key.toUpperCase(), p);
  });

  const conflictsMap = new Map<string, DependencyConflict[]>();

  for (const project of projects) {
    const { startDate, isActive } = getProjectDatesForMode(project, mode);
    if (!isActive || project.dependencies.length === 0) {
      continue;
    }

    const projectConflicts: DependencyConflict[] = [];

    for (const depKeyRaw of project.dependencies) {
      const depKey = depKeyRaw.toUpperCase();
      const blocker = byKey.get(depKey);
      if (!blocker) continue;

      const blockerStatus = getProjectStatusForMode(blocker, mode);
      if (blockerStatus === 'completed') {
        continue;
      }

      if (blockerStatus === 'stopped') {
        projectConflicts.push({
          blockerKey: blocker.key,
          reason: `Blocker ${blocker.key} ist gestoppt`,
          severity: 'error'
        });
        continue;
      }

      if (blockerStatus === 'paused') {
        projectConflicts.push({
          blockerKey: blocker.key,
          reason: `Blocker ${blocker.key} ist pausiert`,
          severity: 'error'
        });
        continue;
      }

      const blockerDates = getProjectDatesForMode(blocker, mode);

      if (!blockerDates.startDate || !blockerDates.endDate) {
        projectConflicts.push({
          blockerKey: blocker.key,
          reason: `Blocker ${blocker.key} ist noch nicht eingeplant`,
          severity: 'warning'
        });
        continue;
      }

      if (startDate && startDate < blockerDates.endDate) {
        projectConflicts.push({
          blockerKey: blocker.key,
          reason: `Startet vor Ende von ${blocker.key} (${formatDateDE(
            blockerDates.endDate
          )})`,
          severity: 'error'
        });
      }
    }

    if (projectConflicts.length > 0) {
      conflictsMap.set(project.id, projectConflicts);
    }
  }

  return conflictsMap;
}

/**
 * Checks active projects for CAB governance warnings:
 * 1) Hard deadline exceeded (endDate > hardDeadline)
 * 2) Mutually exclusive group collision (>= 2 active projects sharing exclusiveGroup)
 */
export function detectGovernanceWarnings(
  projects: Project[],
  mode: ScenarioView
): Map<string, GovernanceWarning[]> {
  const warningsMap = new Map<string, GovernanceWarning[]>();
  const addWarning = (projectId: string, warning: GovernanceWarning) => {
    const existing = warningsMap.get(projectId) || [];
    existing.push(warning);
    warningsMap.set(projectId, existing);
  };

  const exclusiveGroups = new Map<
    string,
    { label: string; projects: Project[] }
  >();

  for (const project of projects) {
    const { endDate, isActive } = getProjectDatesForMode(project, mode);
    if (!isActive) continue;

    if (project.hardDeadline && endDate && endDate > project.hardDeadline) {
      const labelPart = project.deadlineLabel?.trim()
        ? `„${project.deadlineLabel.trim()}“ `
        : '';
      addWarning(project.id, {
        kind: 'deadline',
        severity: 'error',
        message: `Überschreitet Frist ${labelPart}(${formatDateDE(
          project.hardDeadline
        )})`
      });
    }

    const groupRaw = project.exclusiveGroup?.trim();
    if (groupRaw) {
      const key = groupRaw.toLowerCase();
      const entry = exclusiveGroups.get(key) || {
        label: groupRaw,
        projects: []
      };
      entry.projects.push(project);
      exclusiveGroups.set(key, entry);
    }
  }

  exclusiveGroups.forEach(({ label, projects: groupProjects }) => {
    if (groupProjects.length < 2) return;
    groupProjects.forEach((p) => {
      const otherKeys = groupProjects
        .filter((other) => other.id !== p.id)
        .map((other) => other.key);
      addWarning(p.id, {
        kind: 'exclusive',
        severity: 'warning',
        relatedKeys: otherKeys,
        message: `Entweder-oder-Gruppe „${label}“: parallel aktiv mit ${otherKeys.join(
          ', '
        )}`
      });
    });
  });

  return warningsMap;
}

export function calculateLayerMix(
  projects: Project[],
  layers: LayerConfig[],
  mode: ScenarioView,
  people: PersonCapacity[] = [],
  teamFilter: string = 'ALL',
  personFilter: string = 'ALL',
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL',
  teamCapacities: TeamCapacity[] = []
): LayerMixItem[] {
  const totals = new Map<string, { effort: number; count: number }>();

  for (const project of projects) {
    if (!getProjectDatesForMode(project, mode).isActive) continue;
    const effort = getProjectEffortForFilter(
      project,
      people,
      teamFilter,
      personFilter,
      mode,
      resourceTypeFilter,
      departmentFilter,
      teamCapacities
    );
    if (effort <= 0) continue;
    const layerId = getProjectLayerForMode(project, mode);
    const prev = totals.get(layerId) || { effort: 0, count: 0 };
    totals.set(layerId, {
      effort: prev.effort + effort,
      count: prev.count + 1
    });
  }

  let grandTotal = 0;
  totals.forEach((v) => {
    grandTotal += v.effort;
  });

  if (grandTotal <= 0) return [];

  const result: LayerMixItem[] = [];
  const seen = new Set<string>();

  layers.forEach((layer) => {
    seen.add(layer.id);
    const entry = totals.get(layer.id);
    if (entry && entry.effort > 0) {
      result.push({
        layer,
        effortDays: round1(entry.effort),
        sharePct: round1((entry.effort / grandTotal) * 100),
        projectsCount: entry.count
      });
    }
  });

  totals.forEach((entry, layerId) => {
    if (seen.has(layerId) || entry.effort <= 0) return;
    result.push({
      layer: resolveLayerConfig(layerId, layers),
      effortDays: round1(entry.effort),
      sharePct: round1((entry.effort / grandTotal) * 100),
      projectsCount: entry.count
    });
  });

  return result;
}

export function getProjectLeadIdForMode(
  project: Project,
  mode: ScenarioView
): string | null {
  return (
    (mode === 'original'
      ? project.originalProjectLeadId
      : project.projectLeadId) ?? null
  );
}

export function isProjectModified(project: Project): boolean {
  const effortChanged =
    project.originalEffortDays !== undefined &&
    Math.abs(project.effortDays - project.originalEffortDays) > 0.05;
  const teamsChanged =
    project.originalTeams !== undefined &&
    !areTeamsEqual(project.teams, project.originalTeams);
  return (
    Boolean(project.isWhatIf) ||
    project.status !== project.originalStatus ||
    project.shiftMonths !== 0 ||
    project.startDate !== project.originalStartDate ||
    project.endDate !== project.originalEndDate ||
    project.multiTeamMode === 'single' ||
    project.layer !== project.originalLayer ||
    effortChanged ||
    teamsChanged ||
    !areAssignmentsEqual(project.assignments, project.originalAssignments) ||
    (project.projectLeadId ?? null) !== (project.originalProjectLeadId ?? null) ||
    Boolean(project.cabDecisionReason?.trim()) ||
    Boolean(project.isOverrideDecision)
  );
}

export function calculatePersonLoadSummaries(
  projects: Project[],
  people: PersonCapacity[],
  months: MonthBucket[],
  layerFilter: PortfolioLayer | 'ALL',
  mode: ScenarioView,
  teamFilter: string,
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL',
  teamCapacities: TeamCapacity[] = [],
  calcOptions?: EffortCalcOptions
): PersonLoadSummary[] {
  const holidaysSet = toHolidaysSet(calcOptions?.holidays);
  const filteredPeople = people.filter((p) => {
    if (teamFilter !== 'ALL' && p.teamName !== teamFilter) return false;
    if (
      resourceTypeFilter !== 'ALL' &&
      getPersonResourceType(p) !== resourceTypeFilter
    ) {
      return false;
    }
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(p, teamCapacities),
        departmentFilter
      )
    ) {
      return false;
    }
    return true;
  });

  const summaries: PersonLoadSummary[] = filteredPeople.map((person) => {
    const netCapacity = getPersonNetCapacity(person);
    const monthlyDemand = months.map(() => 0);
    let activeProjectsCount = 0;
    let totalAssignedEffortPt = 0;

    for (const project of projects) {
      if (
        layerFilter !== 'ALL' &&
        getProjectLayerForMode(project, mode) !== layerFilter
      ) {
        continue;
      }

      const { startDate, endDate, isActive } = getProjectDatesForMode(
        project,
        mode
      );
      if (!isActive) continue;

      const assignments = getProjectAssignmentsForMode(project, mode);
      const personAssignments = assignments.filter(
        (a) => a.personId === person.id
      );
      const personEffort = personAssignments.reduce(
        (sum, a) => sum + (a.effortDays > 0 ? a.effortDays : 0),
        0
      );
      const isLead = getProjectLeadIdForMode(project, mode) === person.id;

      if (personEffort <= 0 && !isLead) continue;

      activeProjectsCount += 1;
      if (personEffort <= 0) continue;

      totalAssignedEffortPt += personEffort;

      for (const a of personAssignments) {
        const shares = computeAssignmentMonthlyShares({
          assignment: a,
          projectStartDate: startDate,
          projectEndDate: endDate,
          projectEffortProfile: project.effortProfile ?? 'linear',
          months,
          holidays: holidaysSet
        });
        for (let i = 0; i < months.length; i++) {
          monthlyDemand[i] += shares[i];
        }
      }
    }

    let maxUtilizationPct = 0;
    let peakMonthLabel: string | null = null;
    let overloadedMonthsCount = 0;
    let afterContractEndMonthsCount = 0;
    let totalVacationPtInHorizon = 0;
    const isExternal = getPersonResourceType(person) === 'external';
    const contractEndDate = isExternal ? person.contractEndDate || null : null;

    const monthlyLoads: PersonMonthLoad[] = months.map((m, i) => {
      const demand = round1(monthlyDemand[i]);
      const baseNet = getPersonBaseNetCapacityForMonth(person, m);
      const vacationPt =
        baseNet > 0 ? getPersonVacationPtForMonth(person, m.key) : 0;
      const monthNetCap = getPersonNetCapacityForMonth(person, m);
      const utilizationPct =
        monthNetCap > 0
          ? Math.round((demand / monthNetCap) * 100)
          : demand > 0
          ? 999
          : 0;
      const isOverloaded =
        monthNetCap > 0 ? demand > monthNetCap + 0.05 : demand > 0;
      const overloadDelta = isOverloaded ? round1(demand - monthNetCap) : 0;
      const afterContractEnd =
        Boolean(contractEndDate) && demand > 0 && m.endIso > contractEndDate!;

      if (isOverloaded) overloadedMonthsCount += 1;
      if (afterContractEnd) afterContractEndMonthsCount += 1;
      totalVacationPtInHorizon += vacationPt;
      if (utilizationPct > maxUtilizationPct) {
        maxUtilizationPct = utilizationPct;
        peakMonthLabel = m.label;
      }

      return {
        monthKey: m.key,
        shortLabel: m.shortLabel,
        label: m.label,
        demand,
        baseNetCapacity: baseNet,
        vacationPt,
        netCapacity: monthNetCap,
        utilizationPct,
        isOverloaded,
        overloadDelta,
        afterContractEnd
      };
    });

    return {
      person,
      netCapacity,
      maxUtilizationPct,
      peakMonthLabel,
      overloadedMonthsCount,
      afterContractEndMonthsCount,
      totalVacationPtInHorizon: round1(totalVacationPtInHorizon),
      activeProjectsCount,
      totalAssignedEffortPt: round1(totalAssignedEffortPt),
      monthlyLoads
    };
  });

  return summaries.sort((a, b) => {
    if (b.overloadedMonthsCount !== a.overloadedMonthsCount) {
      return b.overloadedMonthsCount - a.overloadedMonthsCount;
    }
    if (b.maxUtilizationPct !== a.maxUtilizationPct) {
      return b.maxUtilizationPct - a.maxUtilizationPct;
    }
    return a.person.name.localeCompare(b.person.name, 'de');
  });
}

export function calculateDepartmentLoadSummaries(
  projects: Project[],
  departments: Department[],
  teamCapacities: TeamCapacity[],
  people: PersonCapacity[],
  months: MonthBucket[],
  layerFilter: PortfolioLayer | 'ALL',
  mode: ScenarioView,
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  calcOptions?: EffortCalcOptions
): DepartmentLoadSummary[] {
  const hasUnassignedTeam = teamCapacities.some(
    (t) => t.departmentId === null
  );
  const hasUnassignedPerson = people.some(
    (p) => getEffectivePersonDepartmentId(p, teamCapacities) === null
  );

  const buckets: Department[] = [...departments];
  if (hasUnassignedTeam || hasUnassignedPerson) {
    buckets.push({
      id: UNASSIGNED_DEPARTMENT_ID,
      name: 'Ohne Abteilung',
      color: '#64748b'
    });
  }

  return buckets
    .map((dept) => {
      const series = calculateMonthlySeries(
        projects,
        teamCapacities,
        months,
        'ALL',
        layerFilter,
        mode,
        people,
        'ALL',
        resourceTypeFilter,
        dept.id,
        DEFAULT_LAYERS,
        calcOptions
      );

      const teamsCount = teamCapacities.filter((t) =>
        matchesDepartment(t.departmentId ?? null, dept.id)
      ).length;

      const peopleCount = people.filter((p) => {
        if (
          resourceTypeFilter !== 'ALL' &&
          getPersonResourceType(p) !== resourceTypeFilter
        ) {
          return false;
        }
        return matchesDepartment(
          getEffectivePersonDepartmentId(p, teamCapacities),
          dept.id
        );
      }).length;

      const activeProjectsCount = projects.filter((p) => {
        if (
          layerFilter !== 'ALL' &&
          getProjectLayerForMode(p, mode) !== layerFilter
        ) {
          return false;
        }
        if (!getProjectDatesForMode(p, mode).isActive) return false;
        return (
          getProjectEffortForFilter(
            p,
            people,
            'ALL',
            'ALL',
            mode,
            resourceTypeFilter,
            dept.id,
            teamCapacities
          ) > 0
        );
      }).length;

      let maxUtilizationPct = 0;
      let peakMonthLabel: string | null = null;
      let overloadedMonthsCount = 0;
      let totalVacationPtInHorizon = 0;

      const monthlyLoads: DepartmentMonthLoad[] = series.map((pt, idx) => {
        const vacPt = round1(pt.vacationPt ?? 0);
        const baseNetCap = getDepartmentBaseNetCapacityForMonth(
          dept.id,
          teamCapacities,
          months[idx],
          people,
          resourceTypeFilter
        );
        if (pt.isOverloaded) overloadedMonthsCount += 1;
        totalVacationPtInHorizon += vacPt;
        if (pt.utilizationPct > maxUtilizationPct) {
          maxUtilizationPct = pt.utilizationPct;
          peakMonthLabel = pt.label;
        }
        return {
          monthKey: pt.monthKey,
          shortLabel: pt.shortLabel,
          label: pt.label,
          demand: pt.totalDemand,
          baseNetCapacity: baseNetCap,
          vacationPt: vacPt,
          netCapacity: pt.netCapacity,
          utilizationPct: pt.utilizationPct,
          isOverloaded: pt.isOverloaded,
          overloadDelta: pt.overloadDelta
        };
      });

      const netCapacity = getDepartmentNetCapacity(
        dept.id,
        teamCapacities,
        people,
        resourceTypeFilter
      );

      return {
        department: dept,
        teamsCount,
        peopleCount,
        netCapacity,
        maxUtilizationPct,
        peakMonthLabel,
        overloadedMonthsCount,
        totalVacationPtInHorizon: round1(totalVacationPtInHorizon),
        activeProjectsCount,
        monthlyLoads
      };
    })
    .sort((a, b) => {
      if (b.overloadedMonthsCount !== a.overloadedMonthsCount) {
        return b.overloadedMonthsCount - a.overloadedMonthsCount;
      }
      if (b.maxUtilizationPct !== a.maxUtilizationPct) {
        return b.maxUtilizationPct - a.maxUtilizationPct;
      }
      if (a.department.id === UNASSIGNED_DEPARTMENT_ID) return 1;
      if (b.department.id === UNASSIGNED_DEPARTMENT_ID) return -1;
      return a.department.name.localeCompare(b.department.name, 'de');
    });
}

export function getTeamBaseNetCapacityForMonth(
  teamCapacities: TeamCapacity[],
  teamName: string,
  monthBucket: MonthBucket,
  people: PersonCapacity[] = [],
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL'
): number {
  const matchesResource = (p: PersonCapacity) =>
    resourceTypeFilter === 'ALL' ||
    getPersonResourceType(p) === resourceTypeFilter;

  const teamMembers = people.filter((p) => {
    if (p.teamName !== teamName) return false;
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(p, teamCapacities),
        departmentFilter
      )
    ) {
      return false;
    }
    return true;
  });

  if (people.some((p) => p.teamName === teamName)) {
    return round1(
      teamMembers
        .filter(matchesResource)
        .reduce(
          (sum, p) => sum + getPersonBaseNetCapacityForMonth(p, monthBucket),
          0
        )
    );
  }
  if (resourceTypeFilter === 'external') return 0;
  const found = teamCapacities.find((t) => t.teamName === teamName);
  if (!found) return 0;
  if (
    departmentFilter !== 'ALL' &&
    !matchesDepartment(found.departmentId ?? null, departmentFilter)
  ) {
    return 0;
  }
  return getNetCapacity(found);
}

export function calculateTeamLoadSummaries(
  projects: Project[],
  departments: Department[],
  teamCapacities: TeamCapacity[],
  people: PersonCapacity[],
  months: MonthBucket[],
  layerFilter: PortfolioLayer | 'ALL',
  mode: ScenarioView,
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL',
  calcOptions?: EffortCalcOptions
): TeamLoadSummary[] {
  const deptById = new Map<string, Department>();
  departments.forEach((d) => deptById.set(d.id, d));

  const teamNames = new Set<string>();
  teamCapacities.forEach((t) => teamNames.add(t.teamName));
  people.forEach((p) => teamNames.add(p.teamName));

  const summaries: TeamLoadSummary[] = [];

  teamNames.forEach((teamName) => {
    const teamCfg = teamCapacities.find((t) => t.teamName === teamName);
    const deptId = teamCfg?.departmentId ?? null;
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(deptId, departmentFilter) &&
      !people.some(
        (p) =>
          p.teamName === teamName &&
          matchesDepartment(
            getEffectivePersonDepartmentId(p, teamCapacities),
            departmentFilter
          )
      )
    ) {
      return;
    }

    const dept = deptId ? deptById.get(deptId) : undefined;
    const series = calculateMonthlySeries(
      projects,
      teamCapacities,
      months,
      teamName,
      layerFilter,
      mode,
      people,
      'ALL',
      resourceTypeFilter,
      departmentFilter,
      DEFAULT_LAYERS,
      calcOptions
    );

    const peopleCount = people.filter((p) => {
      if (p.teamName !== teamName) return false;
      if (
        resourceTypeFilter !== 'ALL' &&
        getPersonResourceType(p) !== resourceTypeFilter
      ) {
        return false;
      }
      if (
        departmentFilter !== 'ALL' &&
        !matchesDepartment(
          getEffectivePersonDepartmentId(p, teamCapacities),
          departmentFilter
        )
      ) {
        return false;
      }
      return true;
    }).length;

    const activeProjectsCount = projects.filter((p) => {
      if (
        layerFilter !== 'ALL' &&
        getProjectLayerForMode(p, mode) !== layerFilter
      ) {
        return false;
      }
      if (!getProjectDatesForMode(p, mode).isActive) return false;
      return (
        getProjectEffortForFilter(
          p,
          people,
          teamName,
          'ALL',
          mode,
          resourceTypeFilter,
          departmentFilter,
          teamCapacities
        ) > 0
      );
    }).length;

    let maxUtilizationPct = 0;
    let peakMonthLabel: string | null = null;
    let overloadedMonthsCount = 0;
    let totalVacationPtInHorizon = 0;

    const monthlyLoads: TeamMonthLoad[] = series.map((pt, idx) => {
      const vacPt = round1(pt.vacationPt ?? 0);
      const baseNetCap = getTeamBaseNetCapacityForMonth(
        teamCapacities,
        teamName,
        months[idx],
        people,
        resourceTypeFilter,
        departmentFilter
      );
      if (pt.isOverloaded) overloadedMonthsCount += 1;
      totalVacationPtInHorizon += vacPt;
      if (pt.utilizationPct > maxUtilizationPct) {
        maxUtilizationPct = pt.utilizationPct;
        peakMonthLabel = pt.label;
      }
      return {
        monthKey: pt.monthKey,
        shortLabel: pt.shortLabel,
        label: pt.label,
        demand: pt.totalDemand,
        baseNetCapacity: baseNetCap,
        vacationPt: vacPt,
        netCapacity: pt.netCapacity,
        utilizationPct: pt.utilizationPct,
        isOverloaded: pt.isOverloaded,
        overloadDelta: pt.overloadDelta
      };
    });

    const netCapacity = getTeamNetCapacityForFilter(
      teamCapacities,
      teamName,
      people,
      'ALL',
      resourceTypeFilter,
      departmentFilter
    );

    summaries.push({
      teamName,
      departmentId: deptId,
      departmentName: dept?.name ?? null,
      departmentColor: dept?.color ?? '#64748b',
      peopleCount,
      netCapacity,
      maxUtilizationPct,
      peakMonthLabel,
      overloadedMonthsCount,
      totalVacationPtInHorizon: round1(totalVacationPtInHorizon),
      activeProjectsCount,
      monthlyLoads
    });
  });

  return summaries.sort((a, b) => {
    if (b.overloadedMonthsCount !== a.overloadedMonthsCount) {
      return b.overloadedMonthsCount - a.overloadedMonthsCount;
    }
    if (b.maxUtilizationPct !== a.maxUtilizationPct) {
      return b.maxUtilizationPct - a.maxUtilizationPct;
    }
    return a.teamName.localeCompare(b.teamName, 'de');
  });
}

export interface MonthBreakdownScope {
  kind: 'all' | 'department' | 'team' | 'person' | 'unassigned';
  id?: string;
  teamFilter?: string;
  departmentFilter?: string;
  label: string;
}

export function calculateMonthProjectBreakdown(params: {
  projects: Project[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  monthBucket: MonthBucket;
  scope: MonthBreakdownScope;
  layerFilter: PortfolioLayer | 'ALL';
  mode: ScenarioView;
  resourceTypeFilter?: ResourceTypeFilter;
  calcOptions?: EffortCalcOptions;
}): MonthProjectBreakdown {
  const {
    projects,
    teamCapacities,
    people,
    monthBucket,
    scope,
    layerFilter,
    mode,
    resourceTypeFilter = 'ALL',
    calcOptions
  } = params;
  const holidaysSet = toHolidaysSet(calcOptions?.holidays);

  const departmentFilter =
    scope.kind === 'department' && scope.id
      ? scope.id
      : scope.kind === 'unassigned' && scope.departmentFilter
      ? scope.departmentFilter
      : 'ALL';
  const teamFilter =
    scope.kind === 'team' && scope.id
      ? scope.id
      : scope.kind === 'unassigned' && scope.teamFilter
      ? scope.teamFilter
      : 'ALL';
  const personFilter =
    scope.kind === 'person' && scope.id
      ? scope.id
      : scope.kind === 'unassigned'
      ? 'UNASSIGNED'
      : 'ALL';

  const netCapacity = getTeamNetCapacityForMonth(
    teamCapacities,
    teamFilter,
    monthBucket,
    people,
    personFilter,
    resourceTypeFilter,
    departmentFilter
  );
  const vacationPt = getTeamVacationPtForMonth(
    teamCapacities,
    teamFilter,
    monthBucket,
    people,
    personFilter,
    resourceTypeFilter,
    departmentFilter
  );
  const baseNetCapacity = getScopedBaseNetCapacityForMonth(
    teamCapacities,
    teamFilter,
    monthBucket,
    people,
    personFilter,
    resourceTypeFilter,
    departmentFilter,
    holidaysSet
  );

  const rawItems: Array<{
    project: Project;
    rawShare: number;
    monthEffortPt: number;
    totalApplicableEffortPt: number;
  }> = [];
  let rawDemandSum = 0;

  for (const project of projects) {
    if (
      layerFilter !== 'ALL' &&
      getProjectLayerForMode(project, mode) !== layerFilter
    ) {
      continue;
    }
    const { isActive } = getProjectDatesForMode(project, mode);
    if (!isActive) continue;

    const share = computeProjectMonthlySharesForFilter({
      project,
      people,
      teamFilter,
      personFilter,
      mode,
      months: [monthBucket],
      resourceTypeFilter,
      departmentFilter,
      teamCapacities,
      holidays: holidaysSet
    })[0];
    if (share <= 0) continue;
    rawDemandSum += share;

    const monthEffortPt = round1(share);
    if (monthEffortPt <= 0) continue;

    const applicableEffort = getProjectEffortForFilter(
      project,
      people,
      teamFilter,
      personFilter,
      mode,
      resourceTypeFilter,
      departmentFilter,
      teamCapacities
    );

    rawItems.push({
      project,
      rawShare: share,
      monthEffortPt,
      totalApplicableEffortPt: round1(Math.max(monthEffortPt, applicableEffort))
    });
  }

  rawItems.sort((a, b) => {
    if (b.rawShare !== a.rawShare) {
      return b.rawShare - a.rawShare;
    }
    return (b.project.score ?? 0) - (a.project.score ?? 0);
  });

  const totalDemand = round1(rawDemandSum);
  const utilizationPct =
    netCapacity > 0
      ? Math.round((totalDemand / netCapacity) * 100)
      : totalDemand > 0
      ? 999
      : 0;
  const isOverloaded =
    netCapacity > 0 ? totalDemand > netCapacity + 0.05 : totalDemand > 0;
  const overloadDelta = isOverloaded ? round1(totalDemand - netCapacity) : 0;

  const items: MonthProjectBreakdownItem[] = rawItems.map((item) => ({
    project: item.project,
    monthEffortPt: item.monthEffortPt,
    totalApplicableEffortPt: item.totalApplicableEffortPt,
    shareOfDemandPct:
      totalDemand > 0 ? round1((item.monthEffortPt / totalDemand) * 100) : 0,
    shareOfCapacityPct:
      netCapacity > 0 ? round1((item.monthEffortPt / netCapacity) * 100) : 0
  }));

  return {
    scopeLabel: scope.label,
    monthBucket,
    totalDemand,
    baseNetCapacity,
    vacationPt,
    netCapacity,
    utilizationPct,
    isOverloaded,
    overloadDelta,
    items
  };
}

export interface AggregatedQuarterLoad {
  quarterKey: string;
  label: string;
  demand: number;
  baseNetCapacity: number;
  vacationPt: number;
  netCapacity: number;
  utilizationPct: number;
  isOverloaded: boolean;
  overloadDelta: number;
  monthKeys: string[];
}

export function aggregateMonthlyLoadsByQuarter(
  monthlyLoads: Array<{
    monthKey: string;
    demand: number;
    baseNetCapacity?: number;
    vacationPt?: number;
    netCapacity?: number;
  }>,
  months: MonthBucket[]
): AggregatedQuarterLoad[] {
  const byKey = new Map(monthlyLoads.map((ml) => [ml.monthKey, ml]));
  return groupMonthsByQuarter(months).map((q) => {
    let demand = 0;
    let baseNetCapacity = 0;
    let vacationPt = 0;
    let netCapacity = 0;
    q.monthKeys.forEach((mk) => {
      const ml = byKey.get(mk);
      if (!ml) return;
      demand += ml.demand;
      netCapacity += ml.netCapacity ?? 0;
      vacationPt += ml.vacationPt ?? 0;
      baseNetCapacity += ml.baseNetCapacity ?? (ml.netCapacity ?? 0) + (ml.vacationPt ?? 0);
    });
    demand = round1(demand);
    netCapacity = round1(netCapacity);
    vacationPt = round1(vacationPt);
    baseNetCapacity = round1(baseNetCapacity);
    const utilizationPct =
      netCapacity > 0
        ? Math.round((demand / netCapacity) * 100)
        : demand > 0
        ? 999
        : 0;
    const isOverloaded =
      netCapacity > 0 ? demand > netCapacity + 0.05 : demand > 0;
    return {
      quarterKey: q.key,
      label: q.label,
      demand,
      baseNetCapacity,
      vacationPt,
      netCapacity,
      utilizationPct,
      isOverloaded,
      overloadDelta: isOverloaded ? round1(demand - netCapacity) : 0,
      monthKeys: q.monthKeys
    };
  });
}

export function calculateSkillGapSummaries(
  projects: Project[],
  people: PersonCapacity[],
  months: MonthBucket[],
  layerFilter: PortfolioLayer | 'ALL',
  mode: ScenarioView,
  calcOptions?: EffortCalcOptions,
  filters?: {
    teamFilter?: string;
    personFilter?: string;
    resourceTypeFilter?: ResourceTypeFilter;
    departmentFilter?: string;
    teamCapacities?: TeamCapacity[];
  }
): SkillGapSummary[] {
  const holidaysSet = toHolidaysSet(calcOptions?.holidays);
  const teamFilter = filters?.teamFilter ?? 'ALL';
  const personFilter = filters?.personFilter ?? 'ALL';
  const resourceTypeFilter = filters?.resourceTypeFilter ?? 'ALL';
  const departmentFilter = filters?.departmentFilter ?? 'ALL';
  const teamCapacities = filters?.teamCapacities ?? [];

  const filteredPeople = people.filter((person) => {
    if (
      personFilter !== 'ALL' &&
      personFilter !== 'UNASSIGNED' &&
      person.id !== personFilter
    ) {
      return false;
    }
    if (teamFilter !== 'ALL' && person.teamName !== teamFilter) return false;
    if (
      resourceTypeFilter !== 'ALL' &&
      getPersonResourceType(person) !== resourceTypeFilter
    ) {
      return false;
    }
    if (
      departmentFilter !== 'ALL' &&
      !matchesDepartment(
        getEffectivePersonDepartmentId(person, teamCapacities),
        departmentFilter
      )
    ) {
      return false;
    }
    return true;
  });

  const skillMeta = new Map<
    string,
    {
      displayName: string;
      members: PersonCapacity[];
      monthlyDemand: number[];
      activeProjectsCount: number;
    }
  >();

  const ensureSkill = (rawSkill: string) => {
    const cleaned = (rawSkill || '').trim();
    if (!cleaned) return null;
    const key = cleaned.toLowerCase();
    let entry = skillMeta.get(key);
    if (!entry) {
      entry = {
        displayName: cleaned,
        members: [],
        monthlyDemand: months.map(() => 0),
        activeProjectsCount: 0
      };
      skillMeta.set(key, entry);
    }
    return entry;
  };

  for (const person of filteredPeople) {
    const seen = new Set<string>();
    for (const s of person.skills || []) {
      const key = (s || '').trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const entry = ensureSkill(s);
      entry?.members.push(person);
    }
  }

  for (const project of projects) {
    if (
      layerFilter !== 'ALL' &&
      getProjectLayerForMode(project, mode) !== layerFilter
    ) {
      continue;
    }
    const { startDate, endDate, isActive } = getProjectDatesForMode(
      project,
      mode
    );
    if (!isActive || !startDate || !endDate) continue;

    const reqSkills = Array.from(
      new Set(
        (project.requiredSkills || [])
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    if (reqSkills.length === 0) continue;

    const hasScopeFilter =
      teamFilter !== 'ALL' ||
      personFilter !== 'ALL' ||
      resourceTypeFilter !== 'ALL' ||
      departmentFilter !== 'ALL';
    const applicableEffort = hasScopeFilter
      ? getProjectEffortForFilter(
          project,
          people,
          teamFilter,
          personFilter,
          mode,
          resourceTypeFilter,
          departmentFilter,
          teamCapacities
        )
      : getProjectEffortDaysForMode(project, mode);
    if (applicableEffort <= 0) continue;

    const sharePerSkill = applicableEffort / reqSkills.length;
    const shares = computeProjectMonthlyShares({
      startDate,
      endDate,
      totalEffort: sharePerSkill,
      months,
      holidays: holidaysSet,
      profile: project.effortProfile ?? 'linear'
    });

    for (const s of reqSkills) {
      const entry = ensureSkill(s);
      if (!entry) continue;
      entry.activeProjectsCount += 1;
      for (let i = 0; i < months.length; i++) {
        entry.monthlyDemand[i] += shares[i];
      }
    }
  }

  const summaries: SkillGapSummary[] = [];
  skillMeta.forEach((entry) => {
    const headcount = entry.members.length;
    const internalCount = entry.members.filter(
      (p) => getPersonResourceType(p) === 'internal'
    ).length;
    const externalCount = headcount - internalCount;
    const netCapacityPerMonth = round1(
      entry.members.reduce((sum, p) => sum + getPersonNetCapacity(p), 0)
    );
    const isSinglePointOfFailure = headcount === 1;
    const isMissingSkill = headcount === 0 && entry.activeProjectsCount > 0;

    let maxUtilizationPct = 0;
    let peakMonthLabel: string | null = null;
    let overloadedMonthsCount = 0;

    const monthlyLoads: SkillMonthLoad[] = months.map((m, i) => {
      const demand = round1(entry.monthlyDemand[i]);
      const monthNetCap = round1(
        entry.members.reduce(
          (sum, p) => sum + getPersonNetCapacityForMonth(p, m),
          0
        )
      );
      const utilizationPct =
        monthNetCap > 0
          ? Math.round((demand / monthNetCap) * 100)
          : demand > 0
          ? 999
          : 0;
      const isOverloaded =
        monthNetCap > 0 ? demand > monthNetCap + 0.05 : demand > 0;
      if (isOverloaded) overloadedMonthsCount += 1;
      if (utilizationPct > maxUtilizationPct) {
        maxUtilizationPct = utilizationPct;
        peakMonthLabel = m.label;
      }
      return {
        monthKey: m.key,
        shortLabel: m.shortLabel,
        label: m.label,
        demand,
        netCapacity: monthNetCap,
        utilizationPct,
        isOverloaded,
        overloadDelta: isOverloaded ? round1(demand - monthNetCap) : 0
      };
    });

    summaries.push({
      skill: entry.displayName,
      headcount,
      internalCount,
      externalCount,
      peopleNames: entry.members.map((p) => p.name),
      isSinglePointOfFailure,
      isMissingSkill,
      netCapacityPerMonth,
      activeProjectsCount: entry.activeProjectsCount,
      maxUtilizationPct,
      peakMonthLabel,
      overloadedMonthsCount,
      monthlyLoads
    });
  });

  return summaries.sort((a, b) => {
    if (a.isMissingSkill !== b.isMissingSkill) return a.isMissingSkill ? -1 : 1;
    if (b.overloadedMonthsCount !== a.overloadedMonthsCount) {
      return b.overloadedMonthsCount - a.overloadedMonthsCount;
    }
    if (a.isSinglePointOfFailure !== b.isSinglePointOfFailure) {
      return a.isSinglePointOfFailure ? -1 : 1;
    }
    if (b.maxUtilizationPct !== a.maxUtilizationPct) {
      return b.maxUtilizationPct - a.maxUtilizationPct;
    }
    return a.skill.localeCompare(b.skill, 'de');
  });
}

export function calculateExternalBudgetSummary(params: {
  projects: Project[];
  people: PersonCapacity[];
  months: MonthBucket[];
  mode: ScenarioView;
  layerFilter?: PortfolioLayer | 'ALL';
  teamFilter?: string;
  personFilter?: string;
  resourceTypeFilter?: ResourceTypeFilter;
  departmentFilter?: string;
  teamCapacities?: TeamCapacity[];
  calcOptions?: EffortCalcOptions;
}): { totalCostEur: number; hasExternalDayRates: boolean } {
  const {
    projects,
    people,
    months,
    mode,
    layerFilter = 'ALL',
    teamFilter = 'ALL',
    personFilter = 'ALL',
    resourceTypeFilter = 'ALL',
    departmentFilter = 'ALL',
    teamCapacities = [],
    calcOptions
  } = params;

  const externalsWithRate = people.filter(
    (p) =>
      getPersonResourceType(p) === 'external' &&
      typeof p.dayRate === 'number' &&
      isFinite(p.dayRate) &&
      p.dayRate > 0
  );

  if (externalsWithRate.length === 0 || resourceTypeFilter === 'internal') {
    return { totalCostEur: 0, hasExternalDayRates: false };
  }

  const summaries = calculatePersonLoadSummaries(
    projects,
    externalsWithRate,
    months,
    layerFilter,
    mode,
    teamFilter,
    'external',
    departmentFilter,
    teamCapacities,
    calcOptions
  );

  let totalCost = 0;
  for (const s of summaries) {
    if (personFilter !== 'ALL' && s.person.id !== personFilter) continue;
    const rate = s.person.dayRate ?? 0;
    const totalPt = s.monthlyLoads.reduce((sum, ml) => sum + ml.demand, 0);
    totalCost += totalPt * rate;
  }

  return {
    totalCostEur: Math.round(totalCost),
    hasExternalDayRates: true
  };
}

export function computeKpis(
  simulatedSeries: MonthlyCapacityPoint[],
  originalSeries: MonthlyCapacityPoint[],
  projects: Project[],
  conflictsMap: Map<string, DependencyConflict[]>,
  months: MonthBucket[],
  people: PersonCapacity[] = [],
  teamFilter: string = 'ALL',
  personFilter: string = 'ALL',
  resourceTypeFilter: ResourceTypeFilter = 'ALL',
  departmentFilter: string = 'ALL',
  teamCapacities: TeamCapacity[] = [],
  governanceWarningsMap?: Map<string, GovernanceWarning[]>,
  externalBudget?: {
    externalCostEur?: number;
    originalExternalCostEur?: number;
    hasExternalDayRates?: boolean;
  }
): PortfolioKpis {
  const overloadedMonthsCount = simulatedSeries.filter((p) => p.isOverloaded).length;
  const originalOverloadedMonthsCount = originalSeries.filter(
    (p) => p.isOverloaded
  ).length;
  const maxUtilizationPct = simulatedSeries.reduce(
    (max, p) => Math.max(max, p.utilizationPct),
    0
  );
  const originalMaxUtilizationPct = originalSeries.reduce(
    (max, p) => Math.max(max, p.utilizationPct),
    0
  );

  const quarterInfo = getNextQuarterInfo(months);
  const simByKey = new Map(simulatedSeries.map((s) => [s.monthKey, s]));
  const origByKey = new Map(originalSeries.map((s) => [s.monthKey, s]));

  let freeQuarterCapacityPt = 0;
  let originalFreeQuarterCapacityPt = 0;

  quarterInfo.monthKeys.forEach((mk) => {
    const sim = simByKey.get(mk);
    const orig = origByKey.get(mk);
    if (sim) freeQuarterCapacityPt += sim.netCapacity - sim.totalDemand;
    if (orig) originalFreeQuarterCapacityPt += orig.netCapacity - orig.totalDemand;
  });

  const pausedProjects = projects.filter((p) => p.status === 'paused');
  const stoppedProjects = projects.filter((p) => p.status === 'stopped');
  const originalPausedProjects = projects.filter(
    (p) => !p.isWhatIf && p.originalStatus === 'paused'
  );
  const originalStoppedProjects = projects.filter(
    (p) => !p.isWhatIf && p.originalStatus === 'stopped'
  );
  const freedProjects = projects.filter(
    (p) =>
      ((p.status === 'paused' || p.status === 'stopped') &&
        p.originalStatus === 'active') ||
      (p.status === 'active' &&
        !p.startDate &&
        Boolean(p.originalStartDate))
  );
  const freedEffortPt = round1(
    freedProjects.reduce((sum, p) => {
      if (
        teamFilter === 'ALL' &&
        personFilter === 'ALL' &&
        resourceTypeFilter === 'ALL' &&
        departmentFilter === 'ALL'
      ) {
        return sum + p.effortDays;
      }
      return (
        sum +
        getProjectEffortForFilter(
          p,
          people,
          teamFilter,
          personFilter,
          'simulated',
          resourceTypeFilter,
          departmentFilter,
          teamCapacities
        )
      );
    }, 0)
  );

  const modifiedProjectsCount = projects.filter(isProjectModified).length;
  let totalConflictsCount = 0;
  conflictsMap.forEach((list) => {
    totalConflictsCount += list.length;
  });
  let governanceWarningsCount = 0;
  if (governanceWarningsMap) {
    governanceWarningsMap.forEach((list) => {
      governanceWarningsCount += list.length;
    });
  }

  return {
    overloadedMonthsCount,
    originalOverloadedMonthsCount,
    maxUtilizationPct,
    originalMaxUtilizationPct,
    freeQuarterCapacityPt: round1(freeQuarterCapacityPt),
    originalFreeQuarterCapacityPt: round1(originalFreeQuarterCapacityPt),
    quarterLabel: quarterInfo.quarterLabel,
    quarterRangeText: quarterInfo.rangeText,
    pausedProjectsCount: pausedProjects.length,
    stoppedProjectsCount: stoppedProjects.length,
    originalPausedProjectsCount: originalPausedProjects.length,
    originalStoppedProjectsCount: originalStoppedProjects.length,
    freedEffortPt,
    modifiedProjectsCount,
    totalConflictsCount,
    governanceWarningsCount,
    ...(externalBudget?.hasExternalDayRates
      ? {
          externalCostEur: externalBudget.externalCostEur ?? 0,
          originalExternalCostEur: externalBudget.originalExternalCostEur ?? 0,
          hasExternalDayRates: true
        }
      : {})
  };
}
