export type PortfolioLayer =
  | 'Mandatory/Compliance'
  | 'Grow'
  | 'Transform'
  | 'TechDebt';

export type EffortUnit = 'days' | 'hours' | 'seconds';

export type MultiTeamStrategy = 'split' | 'first';

export type ScenarioView = 'simulated' | 'original';

export type AppView =
  | 'projects'
  | 'presentation'
  | 'changes'
  | 'capacity-config';

export type ProjectStatus = 'active' | 'paused' | 'completed';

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
  contractEndDate?: string | null;
}

export function getPersonResourceType(person: PersonCapacity): ResourceType {
  return person.resourceType === 'external' ? 'external' : 'internal';
}

export interface ProjectAssignment {
  personId: string;
  effortDays: number;
}

export interface PersonMonthLoad {
  monthKey: string;
  shortLabel: string;
  label: string;
  demand: number;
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
  activeProjectsCount: number;
  totalAssignedEffortPt: number;
  monthlyLoads: PersonMonthLoad[];
}

export interface DepartmentMonthLoad {
  monthKey: string;
  shortLabel: string;
  label: string;
  demand: number;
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
  activeProjectsCount: number;
  monthlyLoads: DepartmentMonthLoad[];
}

export interface Project {
  id: string;
  key: string;
  title: string;
  issueType?: string;
  layer: PortfolioLayer;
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
  effortDays: number;
  score: number | null;
  dependencies: string[];
  originalStatus: ProjectStatus;
  status: ProjectStatus;
  shiftMonths: number;
  wasUnscheduled: boolean;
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
  | 'startDate'
  | 'endDate'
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

export interface MonthlyCapacityPoint {
  monthKey: string;
  label: string;
  shortLabel: string;
  year: number;
  month: number;
  'Mandatory/Compliance': number;
  Grow: number;
  Transform: number;
  TechDebt: number;
  totalDemand: number;
  netCapacity: number;
  utilizationPct: number;
  isOverloaded: boolean;
  overloadDelta: number;
  originalTotalDemand?: number;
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
  freeQuarterCapacityPt: number;
  originalFreeQuarterCapacityPt: number;
  quarterLabel: string;
  quarterRangeText: string;
  pausedProjectsCount: number;
  freedEffortPt: number;
  modifiedProjectsCount: number;
  totalConflictsCount: number;
}

export interface PersistedState {
  version: number;
  datasetName: string;
  isDemo: boolean;
  horizonMonths: 12 | 15 | 18;
  projects: Project[];
  departments: Department[];
  teamCapacities: TeamCapacity[];
  people?: PersonCapacity[];
  jiraBaseUrl?: string;
  appliedChangeIds?: string[];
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

export const PORTFOLIO_LAYERS: PortfolioLayer[] = [
  'Mandatory/Compliance',
  'Grow',
  'Transform',
  'TechDebt'
];

export const LAYER_CONFIG: Record<
  PortfolioLayer,
  {
    label: string;
    shortLabel: string;
    color: string;
    bgClass: string;
    textClass: string;
    borderClass: string;
  }
> = {
  'Mandatory/Compliance': {
    label: 'Mandatory / Compliance',
    shortLabel: 'Compliance',
    color: '#334155',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-800',
    borderClass: 'border-slate-300'
  },
  Grow: {
    label: 'Grow',
    shortLabel: 'Grow',
    color: '#2563eb',
    bgClass: 'bg-blue-50',
    textClass: 'text-blue-700',
    borderClass: 'border-blue-200'
  },
  Transform: {
    label: 'Transform',
    shortLabel: 'Transform',
    color: '#7c3aed',
    bgClass: 'bg-violet-50',
    textClass: 'text-violet-700',
    borderClass: 'border-violet-200'
  },
  TechDebt: {
    label: 'TechDebt',
    shortLabel: 'TechDebt',
    color: '#0d9488',
    bgClass: 'bg-teal-50',
    textClass: 'text-teal-700',
    borderClass: 'border-teal-200'
  }
};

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
