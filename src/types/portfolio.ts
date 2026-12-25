export type PortfolioLayer = string;

export interface LayerConfig {
  id: string;
  label: string;
  shortLabel: string;
  color: string;
  isMandatory?: boolean;
}

export function isDefaultMandatoryLayerId(value: string): boolean {
  return /mandat|complian|pflicht|regulat/i.test((value || '').trim());
}

export const LAYER_COLORS: string[] = [
  '#334155',
  '#0d9488',
  '#2563eb',
  '#7c3aed',
  '#d97706',
  '#e11d48',
  '#16a34a',
  '#0891b2',
  '#4f46e5',
  '#9333ea'
];

export type EffortUnit = 'days' | 'hours' | 'seconds';

export type MultiTeamStrategy = 'split' | 'first';

export type ScenarioView = 'simulated' | 'original';

export type AppView =
  | 'projects'
  | 'presentation'
  | 'changes'
  | 'capacity-config'
  | 'data';

export type ProjectStatus = 'active' | 'paused' | 'stopped' | 'completed';

export type ResourceType = 'internal' | 'external';

export type ResourceTypeFilter = 'ALL' | ResourceType;

export const UNASSIGNED_DEPARTMENT_ID = '__UNASSIGNED__';

export interface Department {
  id: string;
  name: string;
  color: string;
}

export const DEFAULT_DEPARTMENTS: Department[] = [
  { id: 'dept-portfolio-pm', name: 'Portfolio & PM', color: '#7c3aed' },
  { id: 'dept-applications', name: 'Applications', color: '#2563eb' },
  { id: 'dept-netzwerk', name: 'Netzwerk', color: '#0d9488' },
  { id: 'dept-service-lizenzen', name: 'Service & Lizenzen', color: '#d97706' }
];

export type EffortProfile = 'linear' | 'frontloaded' | 'backloaded' | 'bell';

export interface PersonMonthlyCapacityOverride {
  gross?: number;
  runPct?: number;
}

export interface PersonCapacity {
  id: string;
  name: string;
  teamName: string;
  departmentId?: string | null; // Optional override; inherits team's department when null/omitted
  skills: string[];
  grossCapacityPerMonth: number;
  runPct: number;
  resourceType?: ResourceType;
  vendor?: string;
  startDate?: string | null;
  contractEndDate?: string | null;
  dayRate?: number | null; // Optional daily rate in EUR for external resources (never exported to AI JSON)
  vacations?: Record<string, number>; // YYYY-MM -> planned vacation/absence PT
  capacityOverrides?: Record<string, PersonMonthlyCapacityOverride>; // YYYY-MM -> monthly gross/runPct overrides
}

export function getPersonResourceType(person: PersonCapacity): ResourceType {
  return person.resourceType === 'external' ? 'external' : 'internal';
}

export interface ProjectAssignment {
  personId: string;
  effortDays: number;
  effortProfile?: EffortProfile;
  startDate?: string | null;
  endDate?: string | null;
  monthlyEffort?: Record<string, number>;
}

export interface PersonMonthLoad {
  monthKey: string;
  shortLabel: string;
  label: string;
  demand: number;
  baseNetCapacity?: number;
  vacationPt?: number;
  netCapacity?: number;
  utilizationPct: number;
  isOverloaded: boolean;
  overloadDelta: number;
  afterContractEnd?: boolean;
}

export interface PersonLoadSummary {
  person: PersonCapacity;
  netCapacity: number;
  maxUtilizationPct: number;
  peakMonthLabel: string | null;
  overloadedMonthsCount: number;
  afterContractEndMonthsCount?: number;
  totalVacationPtInHorizon?: number;
  activeProjectsCount: number;
  totalAssignedEffortPt: number;
  monthlyLoads: PersonMonthLoad[];
}

export interface DepartmentMonthLoad {
  monthKey: string;
  shortLabel: string;
  label: string;
  demand: number;
  baseNetCapacity?: number;
  vacationPt?: number;
  netCapacity?: number;
  utilizationPct: number;
  isOverloaded: boolean;
  overloadDelta: number;
}

export interface DepartmentLoadSummary {
  department: Department;
  teamsCount: number;
  peopleCount: number;
  netCapacity: number;
  maxUtilizationPct: number;
  peakMonthLabel: string | null;
  overloadedMonthsCount: number;
  totalVacationPtInHorizon?: number;
  activeProjectsCount: number;
  monthlyLoads: DepartmentMonthLoad[];
}

export interface TeamMonthLoad {
  monthKey: string;
  shortLabel: string;
  label: string;
  demand: number;
  baseNetCapacity: number;
  vacationPt: number;
  netCapacity: number;
  utilizationPct: number;
  isOverloaded: boolean;
  overloadDelta: number;
}

export interface TeamLoadSummary {
  teamName: string;
  departmentId: string | null;
  departmentName: string | null;
  departmentColor: string;
  peopleCount: number;
  netCapacity: number;
  maxUtilizationPct: number;
  peakMonthLabel: string | null;
  overloadedMonthsCount: number;
  totalVacationPtInHorizon: number;
  activeProjectsCount: number;
  monthlyLoads: TeamMonthLoad[];
}

export interface MonthProjectBreakdownItem {
  project: Project;
  monthEffortPt: number;
  totalApplicableEffortPt: number;
  shareOfDemandPct: number;
  shareOfCapacityPct: number;
}

export interface MonthProjectBreakdown {
  scopeLabel: string;
  monthBucket: MonthBucket;
  totalDemand: number;
  baseNetCapacity: number;
  vacationPt: number;
  netCapacity: number;
  utilizationPct: number;
  isOverloaded: boolean;
  overloadDelta: number;
  items: MonthProjectBreakdownItem[];
}

export interface Project {
  id: string;
  key: string;
  title: string;
  issueType?: string;
  originalLayer: PortfolioLayer;
  layer: PortfolioLayer;
  originalTeams?: string[];
  teams: string[];
  multiTeamMode: 'split' | 'single';
  pinnedTeam?: string;
  originalAssignments: ProjectAssignment[];
  assignments: ProjectAssignment[];
  originalProjectLeadId?: string | null;
  projectLeadId?: string | null;
  originalStartDate: string | null;
  originalEndDate: string | null;
  startDate: string | null;
  endDate: string | null;
  originalEffortDays?: number;
  effortDays: number;
  score: number | null;
  dependencies: string[];
  originalStatus: ProjectStatus;
  status: ProjectStatus;
  shiftMonths: number;
  wasUnscheduled: boolean;
  isMandatoryOverride?: boolean | null;
  hardDeadline?: string | null;
  deadlineLabel?: string;
  exclusiveGroup?: string | null;
  cabDecisionReason?: string;
  isOverrideDecision?: boolean;
  isWhatIf?: boolean;
  effortProfile?: EffortProfile;
  requiredSkills?: string[];
}

export interface GovernanceWarning {
  kind: 'deadline' | 'exclusive';
  severity: 'error' | 'warning';
  message: string;
  relatedKeys?: string[];
}

export interface LayerMixItem {
  layer: LayerConfig;
  effortDays: number;
  sharePct: number;
  projectsCount: number;
}

export interface TeamCapacity {
  teamName: string;
  departmentId: string | null;
  grossCapacityPerMonth: number;
  runPct: number;
}

export type MappingFieldKey =
  | 'key'
  | 'title'
  | 'issueType'
  | 'status'
  | 'layer'
  | 'department'
  | 'team'
  | 'assignee'
  | 'projectLead'
  | 'requiredSkills'
  | 'startDate'
  | 'endDate'
  | 'hardDeadline'
  | 'effort'
  | 'score'
  | 'dependencies';

export type ColumnMapping = Record<MappingFieldKey, string | null>;

export interface MonthBucket {
  key: string; // YYYY-MM
  label: string; // e.g. "Jan 27"
  shortLabel: string; // e.g. "Jan"
  year: number;
  month: number; // 1..12
  startIso: string; // YYYY-MM-DD
  endIso: string; // YYYY-MM-DD
}

export interface QuarterBucket {
  key: string; // e.g. "2027-Q1"
  label: string; // e.g. "Q1 27"
  year: number;
  quarter: number; // 1..4
  monthKeys: string[];
  months: MonthBucket[];
}

export interface SkillMonthLoad {
  monthKey: string;
  shortLabel: string;
  label: string;
  demand: number;
  netCapacity: number;
  utilizationPct: number;
  isOverloaded: boolean;
  overloadDelta: number;
}

export interface SkillGapSummary {
  skill: string;
  headcount: number;
  internalCount: number;
  externalCount: number;
  peopleNames: string[];
  isSinglePointOfFailure: boolean;
  isMissingSkill: boolean;
  netCapacityPerMonth: number;
  activeProjectsCount: number;
  maxUtilizationPct: number;
  peakMonthLabel: string | null;
  overloadedMonthsCount: number;
  monthlyLoads: SkillMonthLoad[];
}

export interface MonthlyCapacityPoint {
  monthKey: string;
  label: string;
  shortLabel: string;
  year: number;
  month: number;
  layerDemands: Record<string, number>;
  totalDemand: number;
  netCapacity: number;
  vacationPt?: number;
  utilizationPct: number;
  isOverloaded: boolean;
  overloadDelta: number;
  originalTotalDemand?: number;
  compareTotalDemand?: number;
}

export interface DependencyConflict {
  blockerKey: string;
  reason: string;
  severity: 'error' | 'warning';
}

export interface PortfolioKpis {
  overloadedMonthsCount: number;
  originalOverloadedMonthsCount: number;
  maxUtilizationPct: number;
  originalMaxUtilizationPct: number;
  freeQuarterCapacityPt: number;
  originalFreeQuarterCapacityPt: number;
  quarterLabel: string;
  quarterRangeText: string;
  pausedProjectsCount: number;
  stoppedProjectsCount: number;
  originalPausedProjectsCount?: number;
  originalStoppedProjectsCount?: number;
  freedEffortPt: number;
  modifiedProjectsCount: number;
  totalConflictsCount: number;
  governanceWarningsCount: number;
  externalCostEur?: number;
  originalExternalCostEur?: number;
  hasExternalDayRates?: boolean;
}

export const SCENARIO_COLORS: string[] = [
  '#2563eb',
  '#7c3aed',
  '#0d9488',
  '#d97706',
  '#e11d48'
];

export interface ProjectScenarioPatch {
  layer?: PortfolioLayer;
  teams?: string[];
  multiTeamMode?: 'split' | 'single';
  pinnedTeam?: string;
  assignments?: ProjectAssignment[];
  projectLeadId?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  effortDays?: number;
  status?: ProjectStatus;
  shiftMonths?: number;
  isMandatoryOverride?: boolean | null;
  hardDeadline?: string | null;
  deadlineLabel?: string;
  exclusiveGroup?: string | null;
  cabDecisionReason?: string;
  isOverrideDecision?: boolean;
  isWhatIf?: boolean;
  effortProfile?: EffortProfile;
  requiredSkills?: string[];
}

export interface ScenarioVariant {
  id: string;
  name: string;
  description?: string;
  color: string;
  overrides: Record<string, ProjectScenarioPatch>;
  addedProjects?: Project[];
  appliedChangeIds: string[];
}

export interface PersistedState {
  version: number;
  datasetName: string;
  isDemo: boolean;
  horizonMonths: 12 | 15 | 18;
  horizonStartMonth?: string | null;
  holidays?: string[];
  projects: Project[];
  layers: LayerConfig[];
  departments: Department[];
  teamCapacities: TeamCapacity[];
  people?: PersonCapacity[];
  jiraBaseUrl?: string;
  scenarios?: ScenarioVariant[];
  activeScenarioId?: string;
  compareScenarioId?: string | null;
}

export interface ScenarioSnapshot extends PersistedState {
  format: 'portfolio-capacity-simulator-scenario';
  exportedAt: string; // ISO timestamp
  selectedDepartmentId?: string;
  selectedTeam?: string;
  selectedPersonId?: string;
  selectedResourceType?: ResourceTypeFilter;
  selectedLayer?: PortfolioLayer | 'ALL';
  scenarioView?: ScenarioView;
}

export const DEFAULT_LAYERS: LayerConfig[] = [
  {
    id: 'Mandatory/Compliance',
    label: 'Mandatory / Compliance',
    shortLabel: 'Compliance',
    color: '#334155',
    isMandatory: true
  },
  {
    id: 'TechDebt',
    label: 'TechDebt',
    shortLabel: 'TechDebt',
    color: '#0d9488',
    isMandatory: false
  },
  {
    id: 'Grow',
    label: 'Grow',
    shortLabel: 'Grow',
    color: '#2563eb',
    isMandatory: false
  },
  {
    id: 'Transform',
    label: 'Transform',
    shortLabel: 'Transform',
    color: '#7c3aed',
    isMandatory: false
  },
  {
    id: 'Run',
    label: 'Run',
    shortLabel: 'Run',
    color: '#d97706',
    isMandatory: false
  }
];

function normalizeLayerKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s*\/\s*/g, '/');
}

export function resolveLayerConfig(
  layerId: string,
  layers: LayerConfig[] = DEFAULT_LAYERS
): LayerConfig {
  const exact = layers.find((l) => l.id === layerId);
  if (exact) return exact;

  const target = normalizeLayerKey(layerId || '');
  const fuzzy = layers.find(
    (l) =>
      normalizeLayerKey(l.id) === target ||
      normalizeLayerKey(l.label) === target ||
      normalizeLayerKey(l.shortLabel) === target
  );
  if (fuzzy) return fuzzy;

  const fallback = (layerId || '').trim() || 'Unbekannt';
  return {
    id: fallback,
    label: fallback,
    shortLabel: fallback,
    color: '#64748b'
  };
}

export function getLayerBadgeStyle(hexColor: string): {
  backgroundColor: string;
  color: string;
  borderColor: string;
} {
  const match = /^#([0-9a-f]{6})$/i.exec((hexColor || '').trim());
  if (!match) {
    return {
      backgroundColor: 'rgba(100, 116, 139, 0.12)',
      color: '#475569',
      borderColor: 'rgba(100, 116, 139, 0.35)'
    };
  }
  const intVal = parseInt(match[1], 16);
  const r = (intVal >> 16) & 255;
  const g = (intVal >> 8) & 255;
  const b = intVal & 255;
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, 0.12)`,
    color: hexColor,
    borderColor: `rgba(${r}, ${g}, ${b}, 0.35)`
  };
}

export function getPriorityMeta(
  score: number | null
): { label: string; badgeClass: string } | null {
  if (score === null) return null;
  if (score >= 90) {
    return {
      label: 'Höchste',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200'
    };
  }
  if (score >= 75) {
    return {
      label: 'Hoch',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
    };
  }
  if (score >= 45) {
    return {
      label: 'Mittel',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200'
    };
  }
  if (score >= 25) {
    return {
      label: 'Niedrig',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200'
    };
  }
  return {
    label: 'Niedrigste',
    badgeClass: 'bg-slate-100 text-slate-500 border-slate-200'
  };
}
