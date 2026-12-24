import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Search,
  User,
  UserCheck,
  UserPlus,
  X
} from 'lucide-react';
import {
  DependencyConflict,
  LayerConfig,
  MonthBucket,
  PersonCapacity,
  Project,
  ScenarioView,
  getLayerBadgeStyle,
  getPersonResourceType,
  getPriorityMeta,
  resolveLayerConfig
} from '../types/portfolio';
import {
  getEffectiveTeams,
  getProjectAssignmentsForMode,
  getProjectDatesForMode,
  getProjectEffortForFilter,
  getProjectLayerForMode,
  getProjectLeadIdForMode,
  getUnassignedProjectEffort,
  isProjectModified,
  round1
} from '../utils/capacityEngine';
import {
  diffDaysInclusive,
  formatDateDE,
  formatDateShortDE,
  isoToUtcMs
} from '../utils/dateUtils';

export type SortField = 'score' | 'startDate' | 'effort' | 'key';
export type SortDirection = 'asc' | 'desc';
export type TableQuickFilter =
  | 'all'
  | 'modified'
  | 'conflicts'
  | 'paused'
  | 'completed';

interface ProjectTableProps {
  projects: Project[];
  layers: LayerConfig[];
  people: PersonCapacity[];
  months: MonthBucket[];
  selectedTeam: string;
  selectedPersonId: string;
  scenarioView: ScenarioView;
  conflictsMap: Map<string, DependencyConflict[]>;
  onToggleStatus: (projectId: string) => void;
  onShiftMonths: (projectId: string, delta: number) => void;
  onUpdateDates: (projectId: string, startDate: string, endDate: string) => void;
  onRevertProject: (projectId: string) => void;
  onSetMultiTeamPin: (projectId: string, pinnedTeam: string | null) => void;
  onOpenAssignModal: (project: Project) => void;
}

export const ProjectTable: React.FC<ProjectTableProps> = ({
  projects,
  layers,
  people,
  months,
  selectedTeam,
  selectedPersonId,
  scenarioView,
  conflictsMap,
  onToggleStatus,
  onShiftMonths,
  onUpdateDates,
  onRevertProject,
  onSetMultiTeamPin,
  onOpenAssignModal
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState<TableQuickFilter>('all');
  const [sortField, setSortField] = useState<SortField>('score');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [editingDatesProjectId, setEditingDatesProjectId] = useState<string | null>(
    null
  );
  const [draftStartDate, setDraftStartDate] = useState('');
  const [draftEndDate, setDraftEndDate] = useState('');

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
        const hay = `${p.key} ${p.title} ${p.teams.join(' ')} ${p.layer} ${assignedNamesAndSkills} ${leadText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (quickFilter === 'modified' && !isProjectModified(p)) return false;
      if (quickFilter === 'conflicts' && !conflictsMap.has(p.id)) return false;
      if (quickFilter === 'paused' && p.status !== 'paused') return false;
      if (quickFilter === 'completed' && p.status !== 'completed') return false;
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
          scenarioView
        );
        const eb = getProjectEffortForFilter(
          b,
          people,
          selectedTeam,
          selectedPersonId,
          scenarioView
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
    searchQuery,
    quickFilter,
    sortField,
    sortDir,
    conflictsMap,
    selectedTeam,
    selectedPersonId,
    scenarioView
  ]);

  const counts = useMemo(() => {
    let modified = 0;
    let conflicts = 0;
    let paused = 0;
    let completed = 0;
    for (const p of projects) {
      if (isProjectModified(p)) modified++;
      if (conflictsMap.has(p.id)) conflicts++;
      if (p.status === 'paused') paused++;
      if (p.status === 'completed') completed++;
    }
    return { modified, conflicts, paused, completed };
  }, [projects, conflictsMap]);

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
    <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Table Toolbar */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Projekt-Steuerungstabelle &amp; Timeline ({filteredAndSorted.length})
          </h2>
          <p className="text-xs text-slate-500">
            {isOriginalView
              ? 'Ansicht „Original (CSV-Stand)“ aktiv — wechseln Sie auf „Simuliertes Szenario“, um Projekte zu verschieben oder zu pausieren.'
              : 'Aktivieren/Pausieren oder verschieben Sie Projekte monatlich und prüfen Sie sofort Kapazitäts- & Abhängigkeitswirkungen.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Key, Titel, Team, Person..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-400 w-52"
            />
          </div>

          {/* Quick Filters */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(
              [
                { id: 'all', label: `Alle (${projects.length})` },
                { id: 'modified', label: `Geändert (${counts.modified})` },
                { id: 'conflicts', label: `Konflikte (${counts.conflicts})` },
                { id: 'paused', label: `Pausiert (${counts.paused})` },
                ...(counts.completed > 0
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
                  className="inline-flex items-center gap-1 hover:text-slate-800"
                >
                  Projekt / Layer {renderSortIcon('key')}
                </button>
              </th>
              <th className="py-2.5 px-3 w-56">Team &amp; Personen</th>
              <th className="py-2.5 px-3 w-20 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('score')}
                  className="inline-flex items-center gap-1 hover:text-slate-800"
                >
                  Priorität {renderSortIcon('score')}
                </button>
              </th>
              <th className="py-2.5 px-3 w-28 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('effort')}
                  className="inline-flex items-center gap-1 hover:text-slate-800"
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
                  className="inline-flex items-center gap-1 hover:text-slate-800"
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
              filteredAndSorted.map((p) => {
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
                const conflicts = conflictsMap.get(p.id) || [];
                const modified = isProjectModified(p);
                const effectiveTeams = getEffectiveTeams(p);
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
                    scenarioView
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
                    {/* Status Toggle */}
                    <td className="py-3 px-4 align-top">
                      {isCompleted ? (
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border bg-slate-100 text-slate-700 border-slate-300"
                          title="Bereits abgeschlossen (aus Import)"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          Abgeschlossen
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isOriginalView}
                          onClick={() => onToggleStatus(p.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                            isOriginalView ? 'opacity-60 cursor-not-allowed ' : ''
                          }${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                          }`}
                          title={
                            isOriginalView
                              ? 'In Original-Ansicht schreibgeschützt'
                              : isActive
                              ? 'Klicken zum Pausieren'
                              : 'Klicken zum Aktivieren'
                          }
                        >
                          {isActive ? (
                            <>
                              <Play className="w-3 h-3 fill-current" />
                              Aktiv
                            </>
                          ) : (
                            <>
                              <Pause className="w-3 h-3 fill-current" />
                              Pausiert
                            </>
                          )}
                        </button>
                      )}
                    </td>

                    {/* Project & Layer & Conflicts */}
                    <td className="py-3 px-3 align-top">
                      <div className="flex items-start gap-2">
                        <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                          {p.key}
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`font-semibold leading-snug ${
                              isPaused
                                ? 'line-through text-slate-500'
                                : isCompleted
                                ? 'text-slate-600'
                                : 'text-slate-900'
                            }`}
                          >
                            {p.title}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                              style={getLayerBadgeStyle(layerCfg.color)}
                            >
                              {layerCfg.shortLabel}
                            </span>
                            {p.issueType && (
                              <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                {p.issueType}
                              </span>
                            )}
                            {p.dependencies.length > 0 && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded"
                                title={`Abhängig von: ${p.dependencies.join(', ')}`}
                              >
                                <GitBranch className="w-2.5 h-2.5" />
                                {p.dependencies.join(', ')}
                              </span>
                            )}
                          </div>

                          {/* Dependency Conflict Warnings */}
                          {conflicts.length > 0 && (
                            <div className="mt-1.5 space-y-1">
                              {conflicts.map((c, idx) => (
                                <div
                                  key={idx}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium mr-1 ${
                                    c.severity === 'error'
                                      ? 'bg-red-50 text-red-700 border border-red-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>{c.reason}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Teams & People */}
                    <td className="py-3 px-3 align-top">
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
                                            ? ` · Vertrag bis ${person.contractEndDate}`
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
                              onClick={() => onOpenAssignModal(p)}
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
                    </td>

                    {/* Priority / Score */}
                    <td className="py-3 px-3 align-top text-right tabular-nums">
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
                            <span className="text-[10px] text-slate-400 pr-0.5">
                              {p.score}
                            </span>
                          </div>
                        );
                      })()}
                    </td>

                    {/* Effort */}
                    <td className="py-3 px-3 align-top text-right tabular-nums">
                      <div className="font-semibold text-slate-900">
                        {p.effortDays} PT
                      </div>
                      {(selectedTeam !== 'ALL' || selectedPersonId !== 'ALL') &&
                        Math.abs(filteredEffort - p.effortDays) > 0.1 && (
                          <div className="text-[10px] text-blue-700 font-medium">
                            Anteil: {filteredEffort} PT
                          </div>
                        )}
                    </td>

                    {/* Mini Timeline Bar */}
                    <td className="py-3 px-3 align-top">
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
                      </div>
                    </td>

                    {/* Dates & Shift Controls */}
                    <td className="py-3 px-4 align-top">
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

                          {!isOriginalView && !isCompleted && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditDates(p)}
                                className="p-1 rounded border border-slate-200 bg-white hover:bg-blue-50 text-slate-500 hover:text-blue-700"
                                title="Start- und Enddatum exakt bearbeiten"
                              >
                                <Calendar className="w-3 h-3" />
                              </button>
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
                              {modified && (
                                <button
                                  type="button"
                                  onClick={() => onRevertProject(p.id)}
                                  className="p-1 rounded border border-slate-200 bg-white hover:bg-amber-50 text-slate-500 hover:text-amber-700"
                                  title="Auf CSV-Original zurücksetzen"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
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
