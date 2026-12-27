import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Flag,
  GitBranch,
  HelpCircle,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sliders,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  X
} from 'lucide-react';
import {
  DependencyConflict,
  GovernanceWarning,
  LayerConfig,
  MonthBucket,
  PersonCapacity,
  PortfolioLayer,
  Project,
  ProjectStatus,
  ResourceTypeFilter,
  ScenarioView,
  TeamCapacity,
  getLayerBadgeStyle,
  getPersonResourceType,
  getPriorityMeta,
  resolveLayerConfig
} from '../types/portfolio';
import {
  getEffectiveTeams,
  getProjectAssignmentsForMode,
  getProjectDatesForMode,
  getProjectEffortDaysForMode,
  getProjectEffortForFilter,
  getProjectLayerForMode,
  getProjectLeadIdForMode,
  getUnassignedProjectEffort,
  isProjectMandatory,
  isProjectModified,
  round1
} from '../utils/capacityEngine';
import {
  diffDaysInclusive,
  formatDateDE,
  formatDateShortDE,
  isoToUtcMs
} from '../utils/dateUtils';
import { formatPt } from '../utils/formatters';

import { ProjectDrawerTab } from './ProjectDetailDrawer';

export type SortField = 'score' | 'startDate' | 'effort' | 'key';
export type SortDirection = 'asc' | 'desc';
export type TableQuickFilter =
  | 'all'
  | 'modified'
  | 'conflicts'
  | 'paused'
  | 'stopped'
  | 'completed';

interface ProjectTableProps {
  projects: Project[];
  layers: LayerConfig[];
  people: PersonCapacity[];
  teamCapacities: TeamCapacity[];
  months: MonthBucket[];
  selectedDepartmentId: string;
  selectedTeam: string;
  selectedPersonId: string;
  selectedResourceType: ResourceTypeFilter;
  scenarioView: ScenarioView;
  conflictsMap: Map<string, DependencyConflict[]>;
  governanceWarningsMap: Map<string, GovernanceWarning[]>;
  onChangeStatus: (projectId: string, status: ProjectStatus) => void;
  onChangeLayer: (projectId: string, layer: PortfolioLayer) => void;
  onMoveToBacklog: (projectId: string) => void;
  onShiftMonths: (projectId: string, delta: number) => void;
  onUpdateDates: (projectId: string, startDate: string, endDate: string) => void;
  onRevertProject: (projectId: string) => void;
  onSetMultiTeamPin: (projectId: string, pinnedTeam: string | null) => void;
  onOpenProjectDrawer: (project: Project, tab?: ProjectDrawerTab) => void;
  onPauseExclusivePeers?: (project: Project) => void;
  onResolveDependencyConflicts?: (projectId?: string) => void;
  onOpenCreateProject?: () => void;
  onDuplicateProject?: (project: Project) => void;
  onDeleteWhatIfProject?: (projectId: string) => void;
  quickFilter?: TableQuickFilter;
  onChangeQuickFilter?: (filter: TableQuickFilter) => void;
  searchQuery?: string;
  onChangeSearchQuery?: (query: string) => void;
  embedded?: boolean;
}

const SHOW_COMPLETED_STORAGE_KEY = 'portfolio_table_show_completed_v1';

function loadShowCompleted(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(SHOW_COMPLETED_STORAGE_KEY) === 'true';
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

function saveShowCompleted(value: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SHOW_COMPLETED_STORAGE_KEY, String(value));
    }
  } catch {
    // Ignore storage access errors
  }
}

export const ProjectTable: React.FC<ProjectTableProps> = ({
  projects,
  layers,
  people,
  teamCapacities,
  months,
  selectedDepartmentId,
  selectedTeam,
  selectedPersonId,
  selectedResourceType,
  scenarioView,
  conflictsMap,
  governanceWarningsMap,
  onChangeStatus,
  onChangeLayer,
  onMoveToBacklog,
  onShiftMonths,
  onUpdateDates,
  onRevertProject,
  onSetMultiTeamPin,
  onOpenProjectDrawer,
  onPauseExclusivePeers,
  onResolveDependencyConflicts,
  onOpenCreateProject,
  onDuplicateProject,
  onDeleteWhatIfProject,
  quickFilter: controlledQuickFilter,
  onChangeQuickFilter,
  searchQuery: controlledSearchQuery,
  onChangeSearchQuery,
  embedded = false
}) => {
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const [internalQuickFilter, setInternalQuickFilter] =
    useState<TableQuickFilter>('all');
  const searchQuery = controlledSearchQuery ?? internalSearchQuery;
  const setSearchQuery = (next: string) => {
    setInternalSearchQuery(next);
    onChangeSearchQuery?.(next);
  };
  const quickFilter = controlledQuickFilter ?? internalQuickFilter;
  const setQuickFilter = (next: TableQuickFilter) => {
    setInternalQuickFilter(next);
    onChangeQuickFilter?.(next);
  };
  const [sortField, setSortField] = useState<SortField>('score');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [density, setDensity] = useState<'compact' | 'detailed'>('compact');
  const [showCompleted, setShowCompleted] = useState<boolean>(() =>
    loadShowCompleted()
  );
  const [openMenuProjectId, setOpenMenuProjectId] = useState<string | null>(
    null
  );
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const [editingDatesProjectId, setEditingDatesProjectId] = useState<string | null>(
    null
  );
  const [draftStartDate, setDraftStartDate] = useState('');
  const [draftEndDate, setDraftEndDate] = useState('');

  useEffect(() => {
    if (!openMenuProjectId) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuProjectId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuProjectId(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuProjectId]);

  const isCompact = density === 'compact';
  const cellPy = isCompact ? 'py-2' : 'py-3';

  const startEditDates = (project: Project) => {
    setEditingDatesProjectId(project.id);
    setDraftStartDate(project.startDate || '');
    setDraftEndDate(project.endDate || '');
  };

  const cancelEditDates = () => {
    setEditingDatesProjectId(null);
  };

  const commitEditDates = (projectId: string) => {
    if (!draftStartDate || !draftEndDate || draftEndDate < draftStartDate) {
      return;
    }
    onUpdateDates(projectId, draftStartDate, draftEndDate);
    setEditingDatesProjectId(null);
  };

  const isOriginalView = scenarioView === 'original';
  const horizonStartMs = months[0] ? isoToUtcMs(months[0].startIso) : 0;
  const horizonEndMs = months[months.length - 1]
    ? isoToUtcMs(months[months.length - 1].endIso)
    : 1;
  const horizonSpanMs = Math.max(1, horizonEndMs - horizonStartMs);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'startDate' || field === 'key' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
    );
  };

  const peopleById = useMemo(() => {
    const map = new Map<string, PersonCapacity>();
    people.forEach((p) => map.set(p.id, p));
    return map;
  }, [people]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = projects.filter((p) => {
      if (q) {
        const assignedNamesAndSkills = getProjectAssignmentsForMode(
          p,
          scenarioView
        )
          .map((a) => {
            const person = peopleById.get(a.personId);
            return person ? `${person.name} ${person.skills.join(' ')}` : '';
          })
          .join(' ');
        const leadId = getProjectLeadIdForMode(p, scenarioView);
        const leadPerson = leadId ? peopleById.get(leadId) : undefined;
        const leadText = leadPerson ? `${leadPerson.name} PL Projektleiter` : '';
        const modeTeams = getEffectiveTeams(p, scenarioView).join(' ');
        const modeLayer = getProjectLayerForMode(p, scenarioView);
        const reqSkills = (p.requiredSkills || []).join(' ');
        const hay = `${p.key} ${p.title} ${modeTeams} ${modeLayer} ${reqSkills} ${assignedNamesAndSkills} ${leadText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const rowStatus = scenarioView === 'original' ? p.originalStatus : p.status;
      if (!showCompleted && quickFilter !== 'completed' && rowStatus === 'completed') {
        return false;
      }
      if (quickFilter === 'modified' && !isProjectModified(p)) return false;
      if (
        quickFilter === 'conflicts' &&
        !conflictsMap.has(p.id) &&
        !governanceWarningsMap.has(p.id)
      ) {
        return false;
      }
      if (quickFilter === 'paused' && rowStatus !== 'paused') return false;
      if (quickFilter === 'stopped' && rowStatus !== 'stopped') return false;
      if (quickFilter === 'completed' && rowStatus !== 'completed') return false;
      return true;
    });

    return filtered.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'score') {
        const sa = a.score ?? -1;
        const sb = b.score ?? -1;
        if (sa !== sb) return (sa - sb) * mul;
        return a.key.localeCompare(b.key);
      }
      if (sortField === 'effort') {
        const ea = getProjectEffortForFilter(
          a,
          people,
          selectedTeam,
          selectedPersonId,
          scenarioView,
          selectedResourceType,
          selectedDepartmentId,
          teamCapacities
        );
        const eb = getProjectEffortForFilter(
          b,
          people,
          selectedTeam,
          selectedPersonId,
          scenarioView,
          selectedResourceType,
          selectedDepartmentId,
          teamCapacities
        );
        if (ea !== eb) return (ea - eb) * mul;
        return a.key.localeCompare(b.key);
      }
      if (sortField === 'startDate') {
        const da = getProjectDatesForMode(a, scenarioView).startDate || '9999-12-31';
        const db = getProjectDatesForMode(b, scenarioView).startDate || '9999-12-31';
        if (da !== db) return da.localeCompare(db) * mul;
        return a.key.localeCompare(b.key);
      }
      return a.key.localeCompare(b.key) * mul;
    });
  }, [
    projects,
    people,
    peopleById,
    teamCapacities,
    searchQuery,
    quickFilter,
    sortField,
    sortDir,
    conflictsMap,
    governanceWarningsMap,
    selectedDepartmentId,
    selectedTeam,
    selectedPersonId,
    selectedResourceType,
    scenarioView,
    showCompleted
  ]);

  const counts = useMemo(() => {
    let modified = 0;
    let conflicts = 0;
    let paused = 0;
    let stopped = 0;
    let completed = 0;
    for (const p of projects) {
      const rowStatus = scenarioView === 'original' ? p.originalStatus : p.status;
      if (rowStatus === 'completed') {
        completed++;
        if (!showCompleted) continue;
      }
      if (isProjectModified(p)) modified++;
      if (conflictsMap.has(p.id) || governanceWarningsMap.has(p.id)) conflicts++;
      if (rowStatus === 'paused') paused++;
      if (rowStatus === 'stopped') stopped++;
    }
    const visibleTotal = showCompleted
      ? projects.length
      : projects.length - completed;
    return { modified, conflicts, paused, stopped, completed, visibleTotal };
  }, [projects, conflictsMap, governanceWarningsMap, scenarioView, showCompleted]);

  const computeBarStyle = (
    startIso: string | null,
    endIso: string | null
  ): { leftPct: number; widthPct: number; visible: boolean } => {
    if (!startIso || !endIso) {
      return { leftPct: 0, widthPct: 0, visible: false };
    }
    const s = isoToUtcMs(startIso);
    const e = isoToUtcMs(endIso);
    if (e < horizonStartMs || s > horizonEndMs) {
      return { leftPct: 0, widthPct: 0, visible: false };
    }
    const clampedS = Math.max(horizonStartMs, s);
    const clampedE = Math.min(horizonEndMs, e);
    const leftPct = ((clampedS - horizonStartMs) / horizonSpanMs) * 100;
    const widthPct = Math.max(
      2.5,
      ((clampedE - clampedS) / horizonSpanMs) * 100
    );
    return { leftPct, widthPct, visible: true };
  };

  return (
    <section
      className={
        embedded
          ? ''
          : 'bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden'
      }
    >
      {/* Table Toolbar */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-slate-900">
            Projekt-Steuerungstabelle &amp; Timeline ({filteredAndSorted.length})
          </h2>
          <span
            className="text-slate-400 hover:text-slate-600 cursor-help"
            title={
              isOriginalView
                ? 'Ansicht „Original (CSV-Stand)“ aktiv — wechseln Sie auf „Simuliertes Szenario“, um Projekte zu verschieben oder zu pausieren.'
                : 'Projekte aktivieren/pausieren/stoppen, monatlich oder taggenau verschieben und sofort Kapazitäts- & Abhängigkeitswirkungen prüfen.'
            }
          >
            <HelpCircle className="w-4 h-4" />
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isOriginalView && onOpenCreateProject && (
            <button
              type="button"
              onClick={onOpenCreateProject}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-fuchsia-700 hover:bg-fuchsia-800 text-white text-xs font-semibold shadow-sm transition-colors"
              title="Ad-hoc What-If-Projekt in der aktiven Szenario-Variante simulieren"
            >
              <Plus className="w-3.5 h-3.5" />
              What-If-Projekt
            </button>
          )}
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]"
            title="Tabellendichte umschalten"
          >
            <button
              type="button"
              onClick={() => setDensity('compact')}
              className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                isCompact
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Kompakt
            </button>
            <button
              type="button"
              onClick={() => setDensity('detailed')}
              className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                !isCompact
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Details
            </button>
          </div>
          {!isOriginalView &&
            onResolveDependencyConflicts &&
            conflictsMap.size > 0 && (
              <button
                type="button"
                onClick={() => onResolveDependencyConflicts()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold transition-colors"
                title="Alle abhängigen Projekte mit Terminkonflikt automatisch nachziehen (Vorschau)"
              >
                <GitBranch className="w-3.5 h-3.5" />
                Konflikte auflösen
              </button>
            )}
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Key, Titel, Team, Skill, Person..."
              className={`pl-8 py-1.5 rounded-lg border text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-400 w-56 ${
                searchQuery.trim()
                  ? 'pr-7 border-blue-300 bg-blue-50/40'
                  : 'pr-3 border-slate-200'
              }`}
            />
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Suche leeren"
                title="Suche leeren"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(
              [
                { id: 'all', label: `Alle (${counts.visibleTotal})` },
                { id: 'modified', label: `Geändert (${counts.modified})` },
                { id: 'conflicts', label: `Konflikte (${counts.conflicts})` },
                { id: 'paused', label: `Pausiert (${counts.paused})` },
                ...(counts.stopped > 0
                  ? [
                      {
                        id: 'stopped' as const,
                        label: `Gestoppt (${counts.stopped})`
                      }
                    ]
                  : []),
                ...(showCompleted && counts.completed > 0
                  ? [
                      {
                        id: 'completed' as const,
                        label: `Abgeschlossen (${counts.completed})`
                      }
                    ]
                  : [])
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setQuickFilter(f.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  quickFilter === f.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {counts.completed > 0 && (
            <button
              type="button"
              onClick={() => {
                const next = !showCompleted;
                setShowCompleted(next);
                saveShowCompleted(next);
                if (!next && quickFilter === 'completed') {
                  setQuickFilter('all');
                }
              }}
              aria-pressed={showCompleted}
              title={
                showCompleted
                  ? 'Abgeschlossene Projekte in der Tabelle ausblenden'
                  : 'Abgeschlossene Projekte in der Tabelle einblenden'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                showCompleted
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {showCompleted ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>Abgeschlossene ({counts.completed})</span>
            </button>
          )}
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-4 w-24">Status</th>
              <th className="py-2.5 px-3">
                <button
                  type="button"
                  onClick={() => handleSort('key')}
                  className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-800"
                >
                  Projekt / Layer {renderSortIcon('key')}
                </button>
              </th>
              <th className="py-2.5 px-3 w-56">Team &amp; Personen</th>
              <th className="py-2.5 px-3 w-20 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('score')}
                  className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-800"
                >
                  Priorität {renderSortIcon('score')}
                </button>
              </th>
              <th className="py-2.5 px-3 w-28 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('effort')}
                  className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-800"
                >
                  Aufwand {renderSortIcon('effort')}
                </button>
              </th>
              <th className="py-2.5 px-3 min-w-[180px]">
                Timeline ({months[0]?.shortLabel} –{' '}
                {months[months.length - 1]?.label})
              </th>
              <th className="py-2.5 px-4 w-72">
                <button
                  type="button"
                  onClick={() => handleSort('startDate')}
                  className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-800"
                >
                  Zeitraum &amp; Zeit-Shift {renderSortIcon('startDate')}
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-xs">
            {filteredAndSorted.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-10 text-center text-slate-500 text-sm"
                >
                  Keine passenden Projekte für den aktuellen Filter gefunden.
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((p, rowIndex) => {
                const layerCfg = resolveLayerConfig(
                  getProjectLayerForMode(p, scenarioView),
                  layers
                );
                const { startDate, endDate, isActive } = getProjectDatesForMode(
                  p,
                  scenarioView
                );
                const rowStatus = isOriginalView ? p.originalStatus : p.status;
                const isCompleted = rowStatus === 'completed';
                const isPaused = rowStatus === 'paused';
                const isStopped = rowStatus === 'stopped';
                const conflicts = conflictsMap.get(p.id) || [];
                const govWarnings = governanceWarningsMap.get(p.id) || [];
                const isMandatory = isProjectMandatory(p, layers, scenarioView);
                const deadlineExceeded = govWarnings.some(
                  (w) => w.kind === 'deadline'
                );
                const deadlineMarkerPct = p.hardDeadline
                  ? (() => {
                      const dMs = isoToUtcMs(p.hardDeadline);
                      if (dMs < horizonStartMs || dMs > horizonEndMs) return null;
                      return ((dMs - horizonStartMs) / horizonSpanMs) * 100;
                    })()
                  : null;
                const modified = !isOriginalView && isProjectModified(p);
                const effectiveTeams = getEffectiveTeams(p, scenarioView);
                const displayEffortDays = getProjectEffortDaysForMode(
                  p,
                  scenarioView
                );
                const assignments = getProjectAssignmentsForMode(p, scenarioView).filter(
                  (a) => a.effortDays > 0
                );
                const unassignedPt = getUnassignedProjectEffort(p, scenarioView);
                const filteredEffort = round1(
                  getProjectEffortForFilter(
                    p,
                    people,
                    selectedTeam,
                    selectedPersonId,
                    scenarioView,
                    selectedResourceType,
                    selectedDepartmentId,
                    teamCapacities
                  )
                );

                const activeBar = computeBarStyle(startDate, endDate);
                const origBar = computeBarStyle(
                  p.originalStartDate,
                  p.originalEndDate
                );
                const datesChanged =
                  p.startDate !== p.originalStartDate ||
                  p.endDate !== p.originalEndDate;
                const isEditingDates =
                  !isOriginalView &&
                  !isCompleted &&
                  editingDatesProjectId === p.id;
                const isDraftRangeValid =
                  Boolean(draftStartDate) &&
                  Boolean(draftEndDate) &&
                  draftEndDate >= draftStartDate;

                return (
                  <tr
                    key={p.id}
                    className={`transition-colors ${
                      !isActive
                        ? 'bg-slate-50/70 opacity-75'
                        : modified
                        ? 'bg-blue-50/20 hover:bg-blue-50/40'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    {/* Status Selector */}
                    <td className={`${cellPy} px-4 align-top`}>
                      <div className="flex flex-col gap-1 w-[116px]">
                        <select
                          aria-label={`Status für ${p.key}`}
                          disabled={isOriginalView}
                          value={rowStatus}
                          onChange={(e) =>
                            onChangeStatus(p.id, e.target.value as ProjectStatus)
                          }
                          className={`w-full px-2 py-1 rounded-full text-[11px] font-semibold border focus:outline-none transition-colors ${
                            isOriginalView ? 'opacity-65 cursor-not-allowed ' : 'cursor-pointer '
                          }${
                            rowStatus === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : rowStatus === 'paused'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : rowStatus === 'stopped'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          <option value="active">Aktiv</option>
                          <option value="paused">Pausiert</option>
                          <option value="stopped">Gestoppt</option>
                          <option value="completed">Abgeschlossen</option>
                        </select>
                        {!isCompact &&
                          !isOriginalView &&
                          !isCompleted &&
                          startDate &&
                          endDate && (
                            <button
                              type="button"
                              onClick={() => onMoveToBacklog(p.id)}
                              className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-200 hover:text-amber-800 text-slate-500 text-[10px] font-medium transition-colors"
                              title="Projekt aus der Planung nehmen und zurück ins Backlog setzen"
                            >
                              <ArrowDownToLine className="w-2.5 h-2.5" />
                              Ins Backlog
                            </button>
                          )}
                      </div>
                    </td>

                    {/* Project & Layer & Conflicts */}
                    <td className={`${cellPy} px-3 align-top`}>
                      <div className="flex items-start gap-2">
                        <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0 mt-0.5">
                          {p.key}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {p.isWhatIf && (
                              <span
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200 text-[10px] font-bold shrink-0"
                                title="Hypothetisches What-If-Projekt (nur in dieser Variante)"
                              >
                                What-If
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onOpenProjectDrawer(p, 'resources')
                              }
                              className={`font-semibold leading-snug text-left hover:text-blue-700 hover:underline underline-offset-2 transition-colors ${
                                isPaused || isStopped
                                  ? 'line-through text-slate-500'
                                  : isCompleted
                                  ? 'text-slate-600'
                                  : 'text-slate-900'
                              }`}
                              title="Projekt-Details im Seitenpanel öffnen"
                            >
                              {p.title}
                            </button>
                            {!isOriginalView && p.cabDecisionReason?.trim() && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenProjectDrawer(p, 'governance')
                                }
                                className="inline-flex items-center text-blue-600 hover:text-blue-800"
                                title={`CAB-Notiz: ${p.cabDecisionReason}`}
                              >
                                <MessageSquare className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            {isOriginalView ? (
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                                style={getLayerBadgeStyle(layerCfg.color)}
                              >
                                {layerCfg.shortLabel}
                              </span>
                            ) : (
                              <select
                                aria-label={`Portfolio-Layer für ${p.key}`}
                                value={layerCfg.id}
                                onChange={(e) =>
                                  onChangeLayer(p.id, e.target.value)
                                }
                                className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer focus:outline-none"
                                style={getLayerBadgeStyle(layerCfg.color)}
                                title="Portfolio-Layer direkt ändern"
                              >
                                {layers.map((l) => (
                                  <option
                                    key={l.id}
                                    value={l.id}
                                    className="bg-white text-slate-900 font-medium"
                                  >
                                    {l.shortLabel}
                                  </option>
                                ))}
                                {!layers.some((l) => l.id === layerCfg.id) && (
                                  <option
                                    value={layerCfg.id}
                                    className="bg-white text-slate-900 font-medium"
                                  >
                                    {layerCfg.shortLabel}
                                  </option>
                                )}
                              </select>
                            )}
                            {isMandatory && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-800 bg-slate-100 border border-slate-300 px-1.5 py-0.5 rounded"
                                title="Pflichtvorhaben (CAB-Schutz aktiv)"
                              >
                                <Lock className="w-2.5 h-2.5" />
                                Pflicht
                              </span>
                            )}
                            {!isOriginalView && p.isOverrideDecision && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded"
                                title={
                                  p.cabDecisionReason ||
                                  'CAB-Override durchgeführt'
                                }
                              >
                                <ShieldAlert className="w-2.5 h-2.5" />
                                Override
                              </span>
                            )}
                            {p.hardDeadline && (
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-medium tabular-nums ${
                                  deadlineExceeded
                                    ? 'px-1.5 py-0.5 rounded border bg-red-50 text-red-700 border-red-300 font-semibold'
                                    : 'text-slate-500'
                                }`}
                                title={`Harte Frist${
                                  p.deadlineLabel ? ` (${p.deadlineLabel})` : ''
                                }: ${formatDateDE(p.hardDeadline)}`}
                              >
                                <Flag className="w-2.5 h-2.5" />
                                {p.deadlineLabel
                                  ? `${p.deadlineLabel}: `
                                  : 'Frist '}
                                {formatDateShortDE(p.hardDeadline)}
                              </span>
                            )}
                            {p.exclusiveGroup && (
                              <span
                                className="inline-flex items-center text-[10px] font-medium text-violet-700"
                                title={`Entweder-oder-Gruppe „${p.exclusiveGroup}“ (Mutually Exclusive)`}
                              >
                                {isCompact
                                  ? `⊻ ${p.exclusiveGroup}`
                                  : `Entweder-oder: ${p.exclusiveGroup}`}
                              </span>
                            )}
                            {!isCompact && p.issueType && (
                              <span className="text-[10px] text-slate-400">
                                {p.issueType}
                              </span>
                            )}
                            {p.dependencies.length > 0 && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10px] text-slate-500"
                                title={`Abhängig von: ${p.dependencies.join(', ')}`}
                              >
                                <GitBranch className="w-2.5 h-2.5" />
                                {p.dependencies.join(', ')}
                              </span>
                            )}
                            {!isCompact && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenProjectDrawer(p, 'governance')
                                }
                                className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                                title="Ressourcen, Governance/CAB & Termine im Seitenpanel öffnen"
                              >
                                <Sliders className="w-2.5 h-2.5" />
                                Details
                              </button>
                            )}
                          </div>

                          {/* Dependency & Governance Warnings */}
                          {(conflicts.length > 0 || govWarnings.length > 0) && (
                            <div className="mt-1.5 space-y-1">
                              {conflicts.map((c, idx) => (
                                <div
                                  key={`dep-${idx}`}
                                  className={`inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium mr-1 ${
                                    c.severity === 'error'
                                      ? 'bg-red-50 text-red-700 border border-red-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>{c.reason}</span>
                                  {!isOriginalView &&
                                    onResolveDependencyConflicts &&
                                    c.reason.startsWith('Startet vor Ende') && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onResolveDependencyConflicts(p.id)
                                        }
                                        className="ml-0.5 px-1.5 py-0.5 rounded bg-white border border-red-300 text-red-700 hover:bg-red-100 text-[10px] font-semibold"
                                        title="Dieses Projekt und nachfolgende Abhängigkeiten automatisch nachziehen"
                                      >
                                        Nachziehen
                                      </button>
                                    )}
                                </div>
                              ))}
                              {govWarnings.map((w, idx) => (
                                <div
                                  key={`gov-${idx}`}
                                  className={`inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium mr-1 ${
                                    w.severity === 'error'
                                      ? 'bg-red-50 text-red-700 border border-red-200'
                                      : 'bg-violet-50 text-violet-800 border border-violet-200'
                                  }`}
                                >
                                  {w.kind === 'deadline' ? (
                                    <Flag className="w-3 h-3 shrink-0" />
                                  ) : (
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                  )}
                                  <span>{w.message}</span>
                                  {!isOriginalView &&
                                    w.kind === 'exclusive' &&
                                    onPauseExclusivePeers && (
                                      <button
                                        type="button"
                                        onClick={() => onPauseExclusivePeers(p)}
                                        className="ml-1 px-1.5 py-0.5 rounded bg-white border border-violet-300 text-violet-800 hover:bg-violet-100 text-[10px] font-semibold"
                                        title="Alle anderen aktiven Projekte dieser Entweder-oder-Gruppe pausieren"
                                      >
                                        Andere Option pausieren
                                      </button>
                                    )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Teams & People */}
                    <td className={`${cellPy} px-3 align-top`}>
                      {isCompact ? (
                        <div className="flex flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-x-1.5 text-[10px] text-slate-500 leading-tight">
                            <span className="truncate max-w-[180px]" title={effectiveTeams.join(', ')}>
                              {effectiveTeams.join(', ')}
                            </span>
                            {(() => {
                              const leadId = getProjectLeadIdForMode(p, scenarioView);
                              if (!leadId) return null;
                              const leadPerson = peopleById.get(leadId);
                              const isHighlighted = selectedPersonId === leadId;
                              return (
                                <span
                                  className={`inline-flex items-center gap-0.5 font-semibold ${
                                    isHighlighted
                                      ? 'text-sky-700 underline'
                                      : 'text-sky-700/85'
                                  }`}
                                  title={
                                    leadPerson
                                      ? `Projektleiter: ${leadPerson.name} (${leadPerson.teamName})`
                                      : `Projektleiter: ${leadId}`
                                  }
                                >
                                  · PL: {leadPerson ? leadPerson.name : leadId}
                                </span>
                              );
                            })()}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {assignments.length > 0 ? (() => {
                              const fullListTitle = assignments
                                .map((a) => {
                                  const person = peopleById.get(a.personId);
                                  const ext = person && getPersonResourceType(person) === 'external'
                                    ? ' [Extern]'
                                    : '';
                                  return `${person ? person.name : a.personId}${ext}: ${round1(a.effortDays)} PT`;
                                })
                                .join('\n');
                              const anyHighlighted = assignments.some(
                                (a) => a.personId === selectedPersonId
                              );
                              return (
                                <button
                                  type="button"
                                  onClick={() => onOpenProjectDrawer(p, 'resources')}
                                  className={`inline-flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] font-medium text-left hover:text-blue-700 hover:underline underline-offset-2 leading-snug ${
                                    anyHighlighted ? 'text-blue-700 font-semibold' : 'text-slate-700'
                                  }`}
                                  title={`${fullListTitle}\n\nKlicken zum Bearbeiten`}
                                >
                                  <User className="w-3 h-3 text-slate-400 shrink-0" />
                                  {assignments.map((a, idx) => {
                                    const person = peopleById.get(a.personId);
                                    const name = person ? person.name : a.personId;
                                    const isExternal = person
                                      ? getPersonResourceType(person) === 'external'
                                      : false;
                                    const isHighlighted = selectedPersonId === a.personId;
                                    return (
                                      <span
                                        key={a.personId}
                                        className={`inline-flex items-center gap-0.5 ${
                                          isHighlighted ? 'text-blue-700 font-semibold' : ''
                                        }`}
                                      >
                                        <span>{name}</span>
                                        {isExternal && (
                                          <span className="px-1 rounded bg-amber-100 text-amber-900 text-[9px] font-bold">
                                            Ext
                                          </span>
                                        )}
                                        {idx < assignments.length - 1 && (
                                          <span className="text-slate-400">,</span>
                                        )}
                                      </span>
                                    );
                                  })}
                                </button>
                              );
                            })() : !isOriginalView && !isCompleted ? (
                              <button
                                type="button"
                                onClick={() => onOpenProjectDrawer(p, 'resources')}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 hover:text-amber-900 hover:underline underline-offset-2"
                                title="Personen & PT-Anteile zuweisen"
                              >
                                <UserPlus className="w-3 h-3" />
                                Zuweisen
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Offen</span>
                            )}
                            {unassignedPt > 0.1 && assignments.length > 0 && (
                              <span
                                className="text-[10px] font-semibold text-amber-700 tabular-nums"
                                title="Noch nicht auf Personen aufgeteilter Aufwand"
                              >
                                +{unassignedPt} offen
                              </span>
                            )}
                          </div>

                          {p.teams.length > 1 &&
                            assignments.length === 0 &&
                            !isOriginalView &&
                            !isCompleted && (
                              <select
                                value={
                                  p.multiTeamMode === 'single' && p.pinnedTeam
                                    ? p.pinnedTeam
                                    : '__SPLIT__'
                                }
                                onChange={(e) =>
                                  onSetMultiTeamPin(
                                    p.id,
                                    e.target.value === '__SPLIT__'
                                      ? null
                                      : e.target.value
                                  )
                                }
                                className="text-[10px] text-slate-500 bg-white border border-slate-200 rounded px-1.5 py-0.5 focus:outline-none w-fit mt-0.5"
                                title="Multi-Team-Verteilung anpassen"
                              >
                                <option value="__SPLIT__">
                                  Aufgeteilt (je {round1(p.effortDays / p.teams.length)} PT)
                                </option>
                                {p.teams.map((t) => (
                                  <option key={t} value={t}>
                                    Nur {t}
                                  </option>
                                ))}
                              </select>
                            )}
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                        <div className="flex flex-wrap gap-1">
                          {effectiveTeams.map((t) => (
                            <span
                              key={t}
                              className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium w-fit"
                            >
                              {t}
                            </span>
                          ))}
                        </div>

                        {(() => {
                          const leadId = getProjectLeadIdForMode(p, scenarioView);
                          if (!leadId) return null;
                          const leadPerson = peopleById.get(leadId);
                          const isHighlighted = selectedPersonId === leadId;
                          return (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border w-fit ${
                                isHighlighted
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-sky-50 text-sky-800 border-sky-200'
                              }`}
                              title={
                                leadPerson
                                  ? `Projektleiter: ${leadPerson.name} (${leadPerson.teamName})`
                                  : `Projektleiter: ${leadId}`
                              }
                            >
                              <UserCheck className="w-2.5 h-2.5 shrink-0" />
                              PL: {leadPerson ? leadPerson.name : leadId}
                            </span>
                          );
                        })()}

                        {assignments.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {assignments.map((a) => {
                              const person = peopleById.get(a.personId);
                              const isHighlighted = selectedPersonId === a.personId;
                              const isExternal = person
                                ? getPersonResourceType(person) === 'external'
                                : false;
                              return (
                                <span
                                  key={a.personId}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                                    isHighlighted
                                      ? 'bg-blue-600 text-white border-blue-600'
                                      : isExternal
                                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                                      : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                  }`}
                                  title={
                                    isExternal && person
                                      ? `Externe Ressource${
                                          person.vendor
                                            ? ` (${person.vendor})`
                                            : ''
                                        }${
                                          person.contractEndDate
                                            ? ` · Vertrag bis ${formatDateDE(
                                                person.contractEndDate
                                              )}`
                                            : ''
                                        }`
                                      : undefined
                                  }
                                >
                                  <User className="w-2.5 h-2.5 shrink-0" />
                                  <span>{person ? person.name : a.personId}</span>
                                  {isExternal && (
                                    <span className="px-1 rounded bg-amber-200/80 text-amber-950 text-[9px] font-bold">
                                      Ext
                                    </span>
                                  )}
                                  <span className="opacity-75 tabular-nums">
                                    ({round1(a.effortDays)} PT)
                                  </span>
                                </span>
                              );
                            })}
                            {unassignedPt > 0.1 && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                                +{unassignedPt} PT offen
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-medium w-fit">
                            Nicht zugewiesen
                          </span>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          {!isOriginalView && !isCompleted && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenProjectDrawer(p, 'resources')
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 text-slate-600 text-[10px] font-semibold transition-colors"
                              title="Personen & PT-Anteile zuweisen"
                            >
                              {assignments.length > 0 ? (
                                <>
                                  <Pencil className="w-2.5 h-2.5" />
                                  Personen
                                </>
                              ) : (
                                <>
                                  <UserPlus className="w-2.5 h-2.5" />
                                  Zuweisen
                                </>
                              )}
                            </button>
                          )}

                          {p.teams.length > 1 &&
                            assignments.length === 0 &&
                            !isOriginalView &&
                            !isCompleted && (
                              <select
                                value={
                                  p.multiTeamMode === 'single' && p.pinnedTeam
                                    ? p.pinnedTeam
                                    : '__SPLIT__'
                                }
                                onChange={(e) =>
                                  onSetMultiTeamPin(
                                    p.id,
                                    e.target.value === '__SPLIT__'
                                      ? null
                                      : e.target.value
                                  )
                                }
                                className="text-[10px] text-slate-500 bg-white border border-slate-200 rounded px-1.5 py-0.5 focus:outline-none"
                                title="Multi-Team-Verteilung anpassen"
                              >
                                <option value="__SPLIT__">
                                  Aufgeteilt (je {round1(p.effortDays / p.teams.length)} PT)
                                </option>
                                {p.teams.map((t) => (
                                  <option key={t} value={t}>
                                    Nur {t}
                                  </option>
                                ))}
                              </select>
                            )}
                        </div>
                      </div>
                      )}
                    </td>

                    {/* Priority / Score */}
                    <td className={`${cellPy} px-3 align-top text-right tabular-nums`}>
                      {(() => {
                        const meta = getPriorityMeta(p.score);
                        if (!meta || p.score === null) {
                          return <span className="text-slate-400">—</span>;
                        }
                        return (
                          <div
                            className="inline-flex flex-col items-end gap-0.5"
                            title={`Priorität: ${meta.label} (Score ${p.score})`}
                          >
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                            {!isCompact && (
                              <span className="text-[10px] text-slate-400 pr-0.5">
                                {p.score}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    {/* Effort */}
                    <td className={`${cellPy} px-3 align-top text-right tabular-nums`}>
                      <div className="font-semibold text-slate-900">
                        {formatPt(displayEffortDays)}
                      </div>
                      {!isOriginalView &&
                        p.effortProfile &&
                        p.effortProfile !== 'linear' && (
                          <div className="mt-0.5 flex justify-end">
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[9px] font-semibold"
                              title="Nicht-lineares Aufwandsprofil"
                            >
                              {p.effortProfile === 'frontloaded'
                                ? 'Frontloaded'
                                : p.effortProfile === 'backloaded'
                                ? 'Backloaded'
                                : 'Glockenkurve'}
                            </span>
                          </div>
                        )}
                      {(selectedDepartmentId !== 'ALL' ||
                        selectedTeam !== 'ALL' ||
                        selectedPersonId !== 'ALL' ||
                        selectedResourceType !== 'ALL') &&
                        Math.abs(filteredEffort - displayEffortDays) > 0.1 && (
                          <div className="text-[10px] text-blue-700 font-medium">
                            Anteil: {formatPt(filteredEffort)}
                          </div>
                        )}
                    </td>

                    {/* Mini Timeline Bar */}
                    <td className={`${cellPy} px-3 align-top`}>
                      <div className="relative h-6 bg-slate-100 rounded-md overflow-hidden border border-slate-200/70">
                        {/* Subtle quarter dividers */}
                        {[25, 50, 75].map((pct) => (
                          <div
                            key={pct}
                            className="absolute top-0 bottom-0 w-px bg-slate-200/70"
                            style={{ left: `${pct}%` }}
                          />
                        ))}

                        {/* Original ghost bar when shifted */}
                        {origBar.visible &&
                          scenarioView === 'simulated' &&
                          (p.shiftMonths !== 0 ||
                            p.wasUnscheduled ||
                            datesChanged) && (
                            <div
                              className="absolute top-1.5 h-3 rounded-sm border border-dashed border-slate-400 bg-slate-300/35"
                              style={{
                                left: `${origBar.leftPct}%`,
                                width: `${origBar.widthPct}%`
                              }}
                              title={`Original: ${formatDateShortDE(
                                p.originalStartDate
                              )} – ${formatDateShortDE(p.originalEndDate)}`}
                            />
                          )}

                        {/* Current bar */}
                        {activeBar.visible && (
                          <div
                            className={`absolute top-1.5 h-3 rounded-sm transition-all ${
                              !isActive ? 'opacity-35' : 'opacity-90'
                            }`}
                            style={{
                              left: `${activeBar.leftPct}%`,
                              width: `${activeBar.widthPct}%`,
                              backgroundColor: layerCfg.color
                            }}
                          />
                        )}

                        {/* Hard Deadline marker */}
                        {deadlineMarkerPct !== null && (
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-red-600 z-10 pointer-events-none"
                            style={{ left: `${deadlineMarkerPct}%` }}
                            title={`Harte Frist${
                              p.deadlineLabel ? ` (${p.deadlineLabel})` : ''
                            }: ${formatDateDE(p.hardDeadline)}`}
                          />
                        )}
                      </div>
                    </td>

                    {/* Dates & Shift Controls */}
                    <td className={`${cellPy} px-4 align-top`}>
                      {isEditingDates ? (
                        <div className="space-y-1.5 rounded-lg border border-blue-200 bg-blue-50/60 p-2">
                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="block text-[10px] font-semibold text-slate-600">
                              Start
                              <input
                                type="date"
                                value={draftStartDate}
                                onChange={(e) =>
                                  setDraftStartDate(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    commitEditDates(p.id);
                                  } else if (e.key === 'Escape') {
                                    cancelEditDates();
                                  }
                                }}
                                className="mt-0.5 w-full px-1.5 py-1 rounded border border-slate-300 bg-white text-[11px] font-medium text-slate-800"
                              />
                            </label>
                            <label className="block text-[10px] font-semibold text-slate-600">
                              Ende
                              <input
                                type="date"
                                value={draftEndDate}
                                onChange={(e) => setDraftEndDate(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    commitEditDates(p.id);
                                  } else if (e.key === 'Escape') {
                                    cancelEditDates();
                                  }
                                }}
                                className="mt-0.5 w-full px-1.5 py-1 rounded border border-slate-300 bg-white text-[11px] font-medium text-slate-800"
                              />
                            </label>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            {!isDraftRangeValid &&
                            draftStartDate &&
                            draftEndDate ? (
                              <span className="text-[10px] font-semibold text-red-600">
                                Enddatum muss ≥ Startdatum sein
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-600 tabular-nums">
                                {isDraftRangeValid
                                  ? `${diffDaysInclusive(
                                      draftStartDate,
                                      draftEndDate
                                    )} Tage`
                                  : 'Datum wählen'}
                              </span>
                            )}
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={!isDraftRangeValid}
                                onClick={() => commitEditDates(p.id)}
                                className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-[10px] font-semibold"
                                title="Zeitraum speichern"
                              >
                                <Check className="w-3 h-3" />
                                Speichern
                              </button>
                              <button
                                type="button"
                                onClick={cancelEditDates}
                                className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 text-[10px] font-semibold"
                                title="Abbrechen"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="tabular-nums">
                            {!isOriginalView && !isCompleted ? (
                              <button
                                type="button"
                                onClick={() => startEditDates(p)}
                                className="font-medium text-slate-800 hover:text-blue-700 hover:underline underline-offset-2 text-left transition-colors"
                                title="Start- und Enddatum exakt bearbeiten"
                              >
                                {formatDateShortDE(startDate)} –{' '}
                                {formatDateShortDE(endDate)}
                              </button>
                            ) : (
                              <div className="font-medium text-slate-800">
                                {formatDateShortDE(startDate)} –{' '}
                                {formatDateShortDE(endDate)}
                              </div>
                            )}
                            {scenarioView === 'simulated' && p.shiftMonths !== 0 && (
                              <span
                                className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  p.shiftMonths > 0
                                    ? 'bg-blue-50 text-blue-700'
                                    : 'bg-violet-50 text-violet-700'
                                }`}
                              >
                                {p.shiftMonths > 0
                                  ? `+${p.shiftMonths} Mon. verschoben`
                                  : `${p.shiftMonths} Mon. vorgezogen`}
                              </span>
                            )}
                            {scenarioView === 'simulated' &&
                              !p.wasUnscheduled &&
                              p.shiftMonths === 0 &&
                              datesChanged && (
                                <span
                                  className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700"
                                  title={`Original: ${formatDateDE(
                                    p.originalStartDate
                                  )} – ${formatDateDE(p.originalEndDate)}`}
                                >
                                  Zeitraum angepasst
                                </span>
                              )}
                            {scenarioView === 'simulated' && p.wasUnscheduled && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700">
                                Neu eingeplant
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {!isOriginalView && !isCompleted && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onShiftMonths(p.id, -1)}
                                  className="inline-flex items-center px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                                  title="Um 1 Monat vorziehen (-1 Mon.)"
                                >
                                  <ChevronLeft className="w-3 h-3" />
                                  1M
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onShiftMonths(p.id, 1)}
                                  className="inline-flex items-center px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                                  title="Um 1 Monat nach hinten verschieben (+1 Mon.)"
                                >
                                  1M
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                              </>
                            )}
                            <div
                              className="relative"
                              ref={openMenuProjectId === p.id ? menuContainerRef : undefined}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMenuProjectId((prev) =>
                                    prev === p.id ? null : p.id
                                  )
                                }
                                className={`p-1 rounded border transition-colors ${
                                  openMenuProjectId === p.id
                                    ? 'border-blue-300 bg-blue-50 text-blue-700'
                                    : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-800'
                                }`}
                                title="Weitere Aktionen"
                                aria-label={`Aktionen für ${p.key}`}
                              >
                                <MoreHorizontal className="w-3.5 h-3.5" />
                              </button>
                              {openMenuProjectId === p.id && (
                                <div
                                  className={`absolute right-0 w-52 rounded-xl border border-slate-200 bg-white shadow-xl py-1 z-40 text-xs ${
                                    rowIndex >= filteredAndSorted.length - 2 &&
                                    filteredAndSorted.length > 2
                                      ? 'bottom-full mb-1'
                                      : 'top-full mt-1'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuProjectId(null);
                                      onOpenProjectDrawer(p, 'governance');
                                    }}
                                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700 font-medium"
                                  >
                                    <Sliders className="w-3.5 h-3.5 text-slate-400" />
                                    Details &amp; Governance
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuProjectId(null);
                                      onOpenProjectDrawer(p, 'resources');
                                    }}
                                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700 font-medium"
                                  >
                                    <User className="w-3.5 h-3.5 text-slate-400" />
                                    Personen &amp; Teams
                                  </button>
                                  {!isOriginalView && !isCompleted && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuProjectId(null);
                                          startEditDates(p);
                                        }}
                                        className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700 font-medium"
                                      >
                                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                                        Datum exakt bearbeiten
                                      </button>
                                      {startDate && endDate && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMenuProjectId(null);
                                            onMoveToBacklog(p.id);
                                          }}
                                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-amber-50 text-amber-800 font-medium"
                                        >
                                          <ArrowDownToLine className="w-3.5 h-3.5 text-amber-600" />
                                          Ins Backlog verschieben
                                        </button>
                                      )}
                                    </>
                                  )}
                                  {!isOriginalView && onDuplicateProject && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuProjectId(null);
                                        onDuplicateProject(p);
                                      }}
                                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-fuchsia-50 text-fuchsia-800 font-medium"
                                    >
                                      <Copy className="w-3.5 h-3.5 text-fuchsia-600" />
                                      Als What-If duplizieren
                                    </button>
                                  )}
                                  {!isOriginalView && p.isWhatIf && onDeleteWhatIfProject && (
                                    <div className="mt-1 pt-1 border-t border-slate-100">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuProjectId(null);
                                          onDeleteWhatIfProject(p.id);
                                        }}
                                        className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-rose-50 text-rose-700 font-semibold"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                        What-If-Projekt löschen
                                      </button>
                                    </div>
                                  )}
                                  {!isOriginalView && !p.isWhatIf && modified && (
                                    <div className="mt-1 pt-1 border-t border-slate-100">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenMenuProjectId(null);
                                          onRevertProject(p.id);
                                        }}
                                        className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-amber-50 text-amber-800 font-semibold"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                                        Auf Original zurücksetzen
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
