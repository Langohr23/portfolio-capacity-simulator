import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCheck,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Link2,
  ListChecks,
  MessageSquare,
  RotateCcw,
  Search,
  ShieldAlert,
  UserCheck,
  Users
} from 'lucide-react';
import {
  DependencyConflict,
  GovernanceWarning,
  LayerConfig,
  PersonCapacity,
  PortfolioKpis,
  Project,
  ProjectAssignment,
  ProjectStatus,
  getLayerBadgeStyle,
  resolveLayerConfig
} from '../types/portfolio';
import {
  areAssignmentsEqual,
  areTeamsEqual,
  getEffectiveTeams,
  isProjectModified,
  round1
} from '../utils/capacityEngine';
import {
  buildCabSummaryMarkdown,
  buildDecisionAction
} from '../utils/csvExporter';
import { formatDateDE } from '../utils/dateUtils';

type ChangeFilter = 'all' | 'open' | 'done' | 'conflicts';

interface ChangesChecklistViewProps {
  projects: Project[];
  layers: LayerConfig[];
  people: PersonCapacity[];
  datasetName: string;
  scenarioName?: string;
  kpis?: PortfolioKpis;
  conflictsMap: Map<string, DependencyConflict[]>;
  governanceWarningsMap?: Map<string, GovernanceWarning[]>;
  appliedChangeIds: string[];
  jiraBaseUrl: string;
  onChangeJiraBaseUrl: (url: string) => void;
  onToggleApplied: (projectId: string) => void;
  onMarkAllApplied: (projectIds: string[]) => void;
  onClearApplied: () => void;
  onRevertProject: (projectId: string) => void;
  onDeleteWhatIfProject?: (projectId: string) => void;
  onEditCabNote: (project: Project) => void;
  onExportCsv: () => void;
  onBackToProjects: () => void;
}

function formatStatusLabel(status: ProjectStatus): string {
  if (status === 'completed') return 'Abgeschlossen';
  if (status === 'stopped') return 'Gestoppt';
  return status === 'active' ? 'Aktiv' : 'Pausiert';
}

function formatAssignments(
  assignments: ProjectAssignment[] | undefined,
  peopleMap: Map<string, PersonCapacity>
): string {
  if (!Array.isArray(assignments) || assignments.length === 0) {
    return 'Nicht zugewiesen';
  }
  const parts = assignments
    .filter((a) => a.effortDays > 0)
    .map((a) => {
      const name = peopleMap.get(a.personId)?.name || a.personId;
      return `${name} (${round1(a.effortDays)} PT)`;
    });
  return parts.length > 0 ? parts.join(', ') : 'Nicht zugewiesen';
}

function buildJiraBrowseUrl(baseUrl: string, key: string): string | null {
  const trimmed = baseUrl.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  const normalized = trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
  return `${normalized}${encodeURIComponent(key)}`;
}

function buildJiraComment(
  project: Project,
  peopleMap: Map<string, PersonCapacity>,
  layers: LayerConfig[]
): string {
  const lines: string[] = [
    project.isWhatIf
      ? `Neues What-If-Vorhaben aus der Portfolio-Kapazitätsplanung (${project.key}):`
      : `Aktualisierung aus der Portfolio-Kapazitätsplanung (${project.key}):`
  ];
  if (project.isWhatIf) {
    lines.push('- Aktion: Neu in Jira anlegen (What-If-Simulation)');
    const layerLabel = resolveLayerConfig(project.layer, layers).label;
    lines.push(`- Layer: ${layerLabel}`);
    if (project.startDate && project.endDate) {
      lines.push(
        `- Zeitraum: ${formatDateDE(project.startDate)} – ${formatDateDE(
          project.endDate
        )}`
      );
    } else {
      lines.push('- Zeitraum: Backlog (noch ungeplant)');
    }
    lines.push(`- Aufwand: ${round1(project.effortDays)} PT`);
    lines.push(`- Teams: ${project.teams.join(', ')}`);
    if (project.projectLeadId) {
      lines.push(
        `- Projektleiter: ${
          peopleMap.get(project.projectLeadId)?.name || project.projectLeadId
        }`
      );
    }
    if ((project.assignments || []).some((a) => a.effortDays > 0)) {
      lines.push(
        `- Personen: ${formatAssignments(project.assignments, peopleMap)}`
      );
    }
  }

  const datesChanged =
    project.startDate !== project.originalStartDate ||
    project.endDate !== project.originalEndDate;

  if (datesChanged) {
    const shiftSuffix = project.wasUnscheduled
      ? ' (neu eingeplant)'
      : project.shiftMonths > 0
      ? ` (+${project.shiftMonths} Mon. verschoben)`
      : project.shiftMonths < 0
      ? ` (${project.shiftMonths} Mon. vorgezogen)`
      : ' (Zeitraum angepasst)';
    lines.push(
      `- Zeitraum: ${formatDateDE(project.originalStartDate)} – ${formatDateDE(
        project.originalEndDate
      )} → ${formatDateDE(project.startDate)} – ${formatDateDE(
        project.endDate
      )}${shiftSuffix}`
    );
  }

  if (project.status !== project.originalStatus) {
    lines.push(
      `- Status: ${formatStatusLabel(
        project.originalStatus
      )} → ${formatStatusLabel(project.status)}`
    );
  }

  if (!areAssignmentsEqual(project.assignments, project.originalAssignments)) {
    lines.push(
      `- Personen: ${formatAssignments(
        project.originalAssignments,
        peopleMap
      )} → ${formatAssignments(project.assignments, peopleMap)}`
    );
  }

  const origLead = project.originalProjectLeadId ?? null;
  const currLead = project.projectLeadId ?? null;
  if (currLead !== origLead) {
    const oldName = origLead
      ? peopleMap.get(origLead)?.name || origLead
      : 'Keiner';
    const newName = currLead
      ? peopleMap.get(currLead)?.name || currLead
      : 'Keiner';
    lines.push(`- Projektleiter: ${oldName} → ${newName}`);
  }

  if (project.multiTeamMode === 'single' && project.pinnedTeam) {
    lines.push(`- Team-Fokus: ${project.pinnedTeam}`);
  }

  if (project.layer !== project.originalLayer) {
    lines.push(
      `- Layer: ${resolveLayerConfig(project.originalLayer, layers).label} → ${
        resolveLayerConfig(project.layer, layers).label
      }`
    );
  }

  if (
    project.originalEffortDays !== undefined &&
    Math.abs(project.effortDays - project.originalEffortDays) > 0.05
  ) {
    lines.push(
      `- Aufwand: ${project.originalEffortDays} PT → ${project.effortDays} PT`
    );
  }

  if (
    project.originalTeams !== undefined &&
    !areTeamsEqual(project.teams, project.originalTeams)
  ) {
    lines.push(
      `- Teams: ${project.originalTeams.join(', ')} → ${project.teams.join(', ')}`
    );
  }

  if (project.isOverrideDecision) {
    lines.push(`- Hinweis: CAB-Override auf geschütztes Vorhaben / harte Frist`);
  }

  if (project.cabDecisionReason?.trim()) {
    lines.push(`- CAB-Begründung: ${project.cabDecisionReason.trim()}`);
  }

  return lines.join('\n');
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      navigator.clipboard.writeText
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below (important for file:// contexts)
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const ChangesChecklistView: React.FC<ChangesChecklistViewProps> = ({
  projects,
  layers,
  people,
  datasetName,
  scenarioName,
  kpis,
  conflictsMap,
  governanceWarningsMap,
  appliedChangeIds,
  jiraBaseUrl,
  onChangeJiraBaseUrl,
  onToggleApplied,
  onMarkAllApplied,
  onClearApplied,
  onRevertProject,
  onDeleteWhatIfProject,
  onEditCabNote,
  onExportCsv,
  onBackToProjects
}) => {
  const [filter, setFilter] = useState<ChangeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [copiedCommentId, setCopiedCommentId] = useState<string | null>(null);
  const [copiedProtocol, setCopiedProtocol] = useState(false);

  const peopleMap = useMemo(() => {
    const map = new Map<string, PersonCapacity>();
    people.forEach((p) => map.set(p.id, p));
    return map;
  }, [people]);

  const appliedSet = useMemo(
    () => new Set(appliedChangeIds),
    [appliedChangeIds]
  );

  const modifiedProjects = useMemo(
    () => projects.filter(isProjectModified),
    [projects]
  );

  const stats = useMemo(() => {
    let done = 0;
    let conflicts = 0;
    modifiedProjects.forEach((p) => {
      if (appliedSet.has(p.id)) done++;
      if (conflictsMap.has(p.id) || governanceWarningsMap?.has(p.id)) {
        conflicts++;
      }
    });
    const total = modifiedProjects.length;
    const open = total - done;
    const progressPct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, open, conflicts, progressPct };
  }, [modifiedProjects, appliedSet, conflictsMap, governanceWarningsMap]);

  const visibleChanges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = modifiedProjects.filter((p) => {
      const isDone = appliedSet.has(p.id);
      if (filter === 'open' && isDone) return false;
      if (filter === 'done' && !isDone) return false;
      if (
        filter === 'conflicts' &&
        !conflictsMap.has(p.id) &&
        !governanceWarningsMap?.has(p.id)
      ) {
        return false;
      }

      if (q) {
        const peopleNames = [
          ...(p.originalAssignments || []),
          ...(p.assignments || [])
        ]
          .map((a) => peopleMap.get(a.personId)?.name || '')
          .join(' ');
        const leadNames = [p.originalProjectLeadId, p.projectLeadId]
          .map((id) => (id ? peopleMap.get(id)?.name || '' : ''))
          .join(' ');
        const hay = `${p.key} ${p.title} ${p.teams.join(
          ' '
        )} ${peopleNames} ${leadNames} ${p.layer}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      const aDone = appliedSet.has(a.id) ? 1 : 0;
      const bDone = appliedSet.has(b.id) ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const sa = a.score ?? -1;
      const sb = b.score ?? -1;
      if (sa !== sb) return sb - sa;
      return a.key.localeCompare(b.key);
    });
  }, [
    modifiedProjects,
    appliedSet,
    conflictsMap,
    governanceWarningsMap,
    filter,
    searchQuery,
    peopleMap
  ]);

  const hasValidJiraUrl =
    jiraBaseUrl.trim().length === 0 ||
    /^https?:\/\//i.test(jiraBaseUrl.trim());

  const handleCopyKey = async (project: Project) => {
    const ok = await copyTextSafe(project.key);
    if (ok) {
      setCopiedKeyId(project.id);
      window.setTimeout(() => {
        setCopiedKeyId((prev) => (prev === project.id ? null : prev));
      }, 1800);
    }
  };

  const handleCopyComment = async (project: Project) => {
    const text = buildJiraComment(project, peopleMap, layers);
    const ok = await copyTextSafe(text);
    if (ok) {
      setCopiedCommentId(project.id);
      window.setTimeout(() => {
        setCopiedCommentId((prev) => (prev === project.id ? null : prev));
      }, 2000);
    }
  };

  const handleCopyCabProtocol = async () => {
    const md = buildCabSummaryMarkdown({
      datasetName,
      scenarioName,
      projects,
      layers,
      people,
      kpis,
      conflictsMap,
      governanceWarningsMap
    });
    const ok = await copyTextSafe(md);
    if (ok) {
      setCopiedProtocol(true);
      window.setTimeout(() => setCopiedProtocol(false), 2000);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Progress Card */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ListChecks className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Änderungen für Jira übertragen
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Vorher/Nachher-Übersicht aller simulierten Anpassungen
                {scenarioName ? ` im Szenario „${scenarioName}“` : ''} —
                unabhängig von den Filtern in der Projekt-Ansicht.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackToProjects}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Zurück zu Projekten
            </button>
            <button
              type="button"
              disabled={stats.open === 0}
              onClick={() =>
                onMarkAllApplied(modifiedProjects.map((p) => p.id))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed text-emerald-800 text-xs font-semibold transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Alle abhaken
            </button>
            <button
              type="button"
              disabled={stats.done === 0}
              onClick={onClearApplied}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 text-xs font-semibold transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Haken zurücksetzen
            </button>
            <button
              type="button"
              onClick={handleCopyCabProtocol}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold transition-colors"
              title="Kompaktes CAB-Protokoll als Markdown kopieren"
            >
              {copiedProtocol ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Protokoll kopiert
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  CAB-Protokoll (MD)
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Entscheidungsliste (CSV)
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        {stats.total > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-slate-700 tabular-nums">
                {stats.done} von {stats.total} in Jira erledigt
              </span>
              <span
                className={`font-bold tabular-nums ${
                  stats.open === 0 ? 'text-emerald-600' : 'text-slate-600'
                }`}
              >
                {stats.progressPct}%
              </span>
            </div>
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  stats.open === 0 ? 'bg-emerald-500' : 'bg-blue-600'
                }`}
                style={{ width: `${stats.progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Optional Jira Base URL */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 shrink-0">
            <Link2 className="w-3.5 h-3.5 text-slate-500" />
            <label htmlFor="jira-base-url">Jira-Basis-URL (optional):</label>
          </div>
          <input
            id="jira-base-url"
            type="url"
            value={jiraBaseUrl}
            onChange={(e) => onChangeJiraBaseUrl(e.target.value)}
            placeholder="https://ihre-firma.atlassian.net/browse/"
            className={`flex-1 max-w-lg px-3 py-1.5 rounded-lg border text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none ${
              hasValidJiraUrl
                ? 'border-slate-200 focus:border-blue-400'
                : 'border-rose-300 bg-rose-50/40 focus:border-rose-500'
            }`}
          />
          <span className="text-[11px] text-slate-500">
            {!hasValidJiraUrl ? (
              <span className="text-rose-600 font-medium">
                Bitte mit https:// oder http:// beginnen.
              </span>
            ) : jiraBaseUrl.trim() ? (
              'Keys werden als Direktlink ins Jira-Ticket angezeigt.'
            ) : (
              'Macht jeden Projekt-Key automatisch anklickbar.'
            )}
          </span>
        </div>
      </section>

      {/* Filter & Search Bar */}
      {stats.total > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="inline-flex flex-wrap items-center rounded-lg border border-slate-200 bg-slate-100 p-1 gap-1 text-xs w-fit">
            {(
              [
                { id: 'all', label: `Alle (${stats.total})` },
                { id: 'open', label: `Offen (${stats.open})` },
                { id: 'done', label: `Erledigt (${stats.done})` },
                { id: 'conflicts', label: `Konflikte (${stats.conflicts})` }
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-3 py-1 rounded-md font-semibold transition-all ${
                  filter === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Key, Titel, Team oder Person..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-400 w-64 shadow-sm"
            />
          </div>
        </div>
      )}

      {/* Empty State: No changes at all */}
      {stats.total === 0 ? (
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
            <ListChecks className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Noch keine simulierten Änderungen vorhanden
          </h3>
          <p className="text-xs text-slate-500 mt-1.5 max-w-md mx-auto">
            Verschieben, pausieren oder besetzen Sie Projekte in den Ansichten
            „Projekte“ oder „Präsentation“. Alle Anpassungen erscheinen hier
            automatisch als abhakbare Checkliste für Jira.
          </p>
          <button
            type="button"
            onClick={onBackToProjects}
            className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Zu den Projekten wechseln
          </button>
        </section>
      ) : visibleChanges.length === 0 ? (
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-10 text-center text-xs text-slate-500">
          Keine Änderungen passen zum aktuellen Filter oder Suchbegriff.
        </section>
      ) : (
        <div className="space-y-3">
          {visibleChanges.map((p) => {
            const isDone = appliedSet.has(p.id);
            const layerCfg = resolveLayerConfig(p.layer, layers);
            const origLayerCfg = resolveLayerConfig(p.originalLayer, layers);
            const layerChanged = p.layer !== p.originalLayer;
            const conflicts = conflictsMap.get(p.id) || [];
            const govWarnings = governanceWarningsMap?.get(p.id) || [];
            const browseUrl = buildJiraBrowseUrl(jiraBaseUrl, p.key);

            const datesChanged =
              p.startDate !== p.originalStartDate ||
              p.endDate !== p.originalEndDate;
            const movedBackToBacklog =
              p.status === 'active' &&
              !p.startDate &&
              Boolean(p.originalStartDate);
            const statusChanged = p.status !== p.originalStatus;
            const assignmentsChanged = !areAssignmentsEqual(
              p.assignments,
              p.originalAssignments
            );
            const effortChanged =
              p.originalEffortDays !== undefined &&
              Math.abs(p.effortDays - p.originalEffortDays) > 0.05;
            const teamsChanged =
              p.originalTeams !== undefined &&
              !areTeamsEqual(p.teams, p.originalTeams);
            const leadChanged =
              (p.projectLeadId ?? null) !== (p.originalProjectLeadId ?? null);
            const teamPinned = p.multiTeamMode === 'single' && p.pinnedTeam;

            const actionSummary = buildDecisionAction(p, peopleMap, layers);

            return (
              <article
                key={p.id}
                className={`rounded-xl border transition-all shadow-sm overflow-hidden ${
                  isDone
                    ? 'bg-emerald-50/35 border-emerald-200'
                    : conflicts.length > 0 || govWarnings.length > 0
                    ? 'bg-white border-amber-300'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="p-4 sm:p-5">
                  {/* Top Row: Checkbox, Meta, Action Buttons */}
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <label
                        className="mt-0.5 inline-flex items-center cursor-pointer shrink-0"
                        title={
                          isDone
                            ? 'Als noch offen markieren'
                            : 'Als in Jira eingetragen abhaken'
                        }
                      >
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => onToggleApplied(p.id)}
                          className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                        <span className="sr-only">In Jira eingetragen</span>
                      </label>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {browseUrl ? (
                            <a
                              href={browseUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
                              title={`In Jira öffnen: ${browseUrl}`}
                            >
                              {p.key}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                              {p.key}
                            </span>
                          )}

                          {p.isWhatIf && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200">
                              What-If · Neu anlegen
                            </span>
                          )}

                          <h3
                            className={`text-sm font-bold leading-snug ${
                              isDone
                                ? 'line-through text-slate-500'
                                : 'text-slate-900'
                            }`}
                          >
                            {p.title}
                          </h3>

                          <span
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full border"
                            style={getLayerBadgeStyle(layerCfg.color)}
                          >
                            {layerCfg.shortLabel}
                          </span>

                          {p.score !== null && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 tabular-nums">
                              Score {p.score}
                            </span>
                          )}

                          {p.isOverrideDecision && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                              <ShieldAlert className="w-3 h-3" />
                              CAB-Override
                            </span>
                          )}

                          {isDone && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                              <Check className="w-3 h-3" />
                              In Jira eingetragen
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="font-medium text-slate-700">
                            {actionSummary}
                          </span>
                          <span>·</span>
                          <span>Teams: {getEffectiveTeams(p).join(', ')}</span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {p.effortDays} PT
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 1-Click Action Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-7 lg:pl-0">
                      <button
                        type="button"
                        onClick={() => handleCopyKey(p)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                      >
                        {copiedKeyId === p.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Kopiert
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-slate-500" />
                            Key kopieren
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyComment(p)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors"
                      >
                        {copiedCommentId === p.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Kopiert
                          </>
                        ) : (
                          <>
                            <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                            Kommentar kopieren
                          </>
                        )}
                      </button>

                      {p.isWhatIf ? (
                        onDeleteWhatIfProject && (
                          <button
                            type="button"
                            onClick={() => onDeleteWhatIfProject(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold transition-colors"
                            title="What-If-Projekt entfernen"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Entfernen
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRevertProject(p.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-200 text-slate-600 hover:text-amber-800 text-xs font-semibold transition-colors"
                          title="Änderungen an diesem Projekt verwerfen"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Verwerfen
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Before -> After Diff Grid */}
                  <div className="mt-4 pl-7 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 text-xs">
                    {p.isWhatIf && (
                      <div className="md:col-span-2 xl:col-span-3 rounded-lg border border-fuchsia-200 bg-fuchsia-50/60 p-3 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-fuchsia-200/80 text-fuchsia-900 text-[10px] font-bold">
                            Neu in Simulation
                          </span>
                          <span className="font-semibold text-fuchsia-950">
                            Hypothetisches What-If-Projekt zum Anlegen in Jira
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                          <span>
                            <strong>Layer:</strong>{' '}
                            {resolveLayerConfig(p.layer, layers).label}
                          </span>
                          <span>
                            <strong>Zeitraum:</strong>{' '}
                            {p.startDate && p.endDate
                              ? `${formatDateDE(p.startDate)} – ${formatDateDE(
                                  p.endDate
                                )}`
                              : 'Backlog (ungeplant)'}
                          </span>
                          <span>
                            <strong>Aufwand:</strong> {round1(p.effortDays)} PT
                          </span>
                          <span>
                            <strong>Teams:</strong> {p.teams.join(', ')}
                          </span>
                          <span>
                            <strong>Personen:</strong>{' '}
                            {formatAssignments(p.assignments, peopleMap)}
                          </span>
                        </div>
                      </div>
                    )}
                    {datesChanged && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                            <Calendar className="w-3.5 h-3.5" />
                            Zeitraum
                          </span>
                          {p.wasUnscheduled ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              Neu eingeplant
                            </span>
                          ) : movedBackToBacklog ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Zurück ins Backlog
                            </span>
                          ) : p.shiftMonths !== 0 ? (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                                p.shiftMonths > 0
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-violet-100 text-violet-800'
                              }`}
                            >
                              {p.shiftMonths > 0
                                ? `+${p.shiftMonths} Mon.`
                                : `${p.shiftMonths} Mon.`}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                              Zeitraum angepasst
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                          <span className="text-slate-500 line-through">
                            {formatDateDE(p.originalStartDate)} –{' '}
                            {formatDateDE(p.originalEndDate)}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-900">
                            {formatDateDE(p.startDate)} –{' '}
                            {formatDateDE(p.endDate)}
                          </span>
                        </div>
                      </div>
                    )}

                    {statusChanged && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                          Status
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-slate-500 line-through">
                            {formatStatusLabel(p.originalStatus)}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                              p.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : p.status === 'paused'
                                ? 'bg-amber-100 text-amber-800'
                                : p.status === 'stopped'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            {formatStatusLabel(p.status)}
                          </span>
                        </div>
                      </div>
                    )}

                    {assignmentsChanged && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 md:col-span-2 xl:col-span-1">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                          <Users className="w-3.5 h-3.5" />
                          Personen / Zuweisung
                        </div>
                        <div className="space-y-1">
                          <div className="text-slate-500 line-through">
                            {formatAssignments(p.originalAssignments, peopleMap)}
                          </div>
                          <div className="flex items-start gap-1.5">
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span className="font-bold text-slate-900">
                              {formatAssignments(p.assignments, peopleMap)}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {leadChanged && (
                      <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-sky-800 mb-1.5">
                          <UserCheck className="w-3.5 h-3.5" />
                          Projektleiter
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-slate-500 line-through">
                            {p.originalProjectLeadId
                              ? peopleMap.get(p.originalProjectLeadId)?.name ||
                                p.originalProjectLeadId
                              : 'Keiner'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-900">
                            {p.projectLeadId
                              ? peopleMap.get(p.projectLeadId)?.name ||
                                p.projectLeadId
                              : 'Keiner'}
                          </span>
                        </div>
                      </div>
                    )}

                    {layerChanged && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                          Portfolio-Layer
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-500 line-through">
                            {origLayerCfg.label}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                            style={getLayerBadgeStyle(layerCfg.color)}
                          >
                            {layerCfg.label}
                          </span>
                        </div>
                      </div>
                    )}

                    {effortChanged && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                          Aufwand (PT)
                        </div>
                        <div className="flex flex-wrap items-center gap-2 tabular-nums">
                          <span className="text-slate-500 line-through">
                            {p.originalEffortDays} PT
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-900">
                            {p.effortDays} PT
                          </span>
                        </div>
                      </div>
                    )}

                    {teamsChanged && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                          Teams
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-500 line-through">
                            {(p.originalTeams || []).join(', ')}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-900">
                            {p.teams.join(', ')}
                          </span>
                        </div>
                      </div>
                    )}

                    {teamPinned && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                          Team-Fokus
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-500 line-through">
                            Aufgeteilt ({p.teams.join(', ')})
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-900">
                            Nur {p.pinnedTeam}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* CAB Decision Reason */}
                  {(p.cabDecisionReason?.trim() || p.isOverrideDecision) && (
                    <div className="mt-3 pl-7">
                      <div
                        className={`rounded-lg border px-3 py-2 text-xs flex items-start justify-between gap-3 ${
                          p.isOverrideDecision
                            ? 'bg-rose-50/60 border-rose-200 text-rose-900'
                            : 'bg-blue-50/60 border-blue-200 text-blue-900'
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">CAB-Begründung: </span>
                            <span>
                              {p.cabDecisionReason?.trim() ||
                                'Keine Begründung hinterlegt.'}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onEditCabNote(p)}
                          className="text-[11px] font-semibold underline shrink-0 hover:opacity-80"
                        >
                          Bearbeiten
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Dependency & Governance Warnings */}
                  {(conflicts.length > 0 || govWarnings.length > 0) && (
                    <div className="mt-3 pl-7 flex flex-wrap gap-1.5">
                      {conflicts.map((c, idx) => (
                        <div
                          key={`dep-${idx}`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                            c.severity === 'error'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{c.reason}</span>
                        </div>
                      ))}
                      {govWarnings.map((w, idx) => (
                        <div
                          key={`gov-${idx}`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                            w.severity === 'error'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-violet-50 text-violet-800 border-violet-200'
                          }`}
                        >
                          {w.kind === 'deadline' ? (
                            <Flag className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{w.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
