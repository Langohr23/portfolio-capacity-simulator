import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Inbox,
  Plus,
  Sliders,
  Trash2,
  User,
  UserCheck
} from 'lucide-react';
import {
  LayerConfig,
  MonthBucket,
  PersonCapacity,
  PortfolioLayer,
  Project,
  getLayerBadgeStyle,
  resolveLayerConfig
} from '../types/portfolio';
import { round1 } from '../utils/capacityEngine';
import { addMonthsISO, daysInMonth, diffDaysInclusive } from '../utils/dateUtils';
import { ProjectDrawerTab } from './ProjectDetailDrawer';

interface UnscheduledBacklogProps {
  projects: Project[];
  layers: LayerConfig[];
  people: PersonCapacity[];
  months: MonthBucket[];
  onScheduleProject: (projectId: string, startIso: string, endIso: string) => void;
  onOpenProjectDrawer: (project: Project, tab?: ProjectDrawerTab) => void;
  onChangeLayer?: (projectId: string, layer: PortfolioLayer) => void;
  onOpenCreateProject?: () => void;
  onDeleteWhatIfProject?: (projectId: string) => void;
  embedded?: boolean;
}

export const UnscheduledBacklog: React.FC<UnscheduledBacklogProps> = ({
  projects,
  layers,
  people,
  months,
  onScheduleProject,
  onOpenProjectDrawer,
  onChangeLayer,
  onOpenCreateProject,
  onDeleteWhatIfProject,
  embedded = false
}) => {
  const [expanded, setExpanded] = useState(true);
  const isExpanded = embedded || expanded;
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [selectedStartKey, setSelectedStartKey] = useState<string>(
    months[0]?.key || ''
  );
  const [durationMonths, setDurationMonths] = useState<number>(3);
  const [draftStartIso, setDraftStartIso] = useState<string>('');
  const [draftEndIso, setDraftEndIso] = useState<string>('');

  const peopleById = useMemo(() => {
    const map = new Map<string, PersonCapacity>();
    people.forEach((p) => map.set(p.id, p));
    return map;
  }, [people]);

  if (projects.length === 0) {
    if (!embedded) return null;
    return (
      <div className="px-5 py-10 text-center bg-slate-50/50">
        <Inbox className="w-7 h-7 text-slate-300 mx-auto mb-2" />
        <p className="text-sm font-medium text-slate-700">
          Aktuell keine ungeplanten Projekte im Backlog.
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Projekte ohne Start-/Enddatum oder über „Ins Backlog“ verschobene Themen erscheinen hier zum Einplanen.
        </p>
        {onOpenCreateProject && (
          <button
            type="button"
            onClick={onOpenCreateProject}
            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-fuchsia-700 hover:bg-fuchsia-800 text-white text-xs font-semibold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            What-If-Projekt anlegen
          </button>
        )}
      </div>
    );
  }

  const computeRangeFromMonthAndDuration = (
    monthKey: string,
    duration: number
  ): { startIso: string; endIso: string } => {
    const startBucket =
      months.find((m) => m.key === monthKey) || months[0];
    if (!startBucket) return { startIso: '', endIso: '' };
    const endMonthStart = addMonthsISO(startBucket.startIso, duration - 1);
    const [ey, em] = endMonthStart.split('-').map(Number);
    const endIso = `${String(ey).padStart(4, '0')}-${String(em).padStart(
      2,
      '0'
    )}-${String(daysInMonth(ey, em)).padStart(2, '0')}`;
    return { startIso: startBucket.startIso, endIso };
  };

  const openScheduler = (project: Project) => {
    const startKey =
      months[Math.min(2, months.length - 1)]?.key || months[0]?.key || '';
    const suggestedDuration = Math.min(
      6,
      Math.max(1, Math.round(project.effortDays / 35))
    );
    const range = computeRangeFromMonthAndDuration(startKey, suggestedDuration);
    setActiveProjectId(project.id);
    setSelectedStartKey(startKey);
    setDurationMonths(suggestedDuration);
    setDraftStartIso(range.startIso);
    setDraftEndIso(range.endIso);
  };

  const handleStartMonthChange = (nextKey: string) => {
    setSelectedStartKey(nextKey);
    const range = computeRangeFromMonthAndDuration(nextKey, durationMonths);
    setDraftStartIso(range.startIso);
    setDraftEndIso(range.endIso);
  };

  const handleDurationChange = (nextDuration: number) => {
    setDurationMonths(nextDuration);
    const range = computeRangeFromMonthAndDuration(selectedStartKey, nextDuration);
    setDraftStartIso(range.startIso);
    setDraftEndIso(range.endIso);
  };

  const isDateRangeValid =
    Boolean(draftStartIso) &&
    Boolean(draftEndIso) &&
    draftEndIso >= draftStartIso;

  const confirmSchedule = (projectId: string) => {
    if (!isDateRangeValid) return;
    onScheduleProject(projectId, draftStartIso, draftEndIso);
    setActiveProjectId(null);
  };

  return (
    <section
      className={
        embedded
          ? ''
          : 'bg-white rounded-xl border border-amber-200 shadow-sm overflow-hidden'
      }
    >
      {embedded ? (
        <div className="px-5 py-3.5 bg-amber-50/50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Inbox className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Unscheduled / Backlog ({projects.length})
              </h3>
              <p className="text-xs text-slate-600">
                Projekte ohne gültiges Start-/Enddatum — per Klick direkt in den
                Simulations-Horizont einplanen.
              </p>
            </div>
          </div>
          {onOpenCreateProject && (
            <button
              type="button"
              onClick={onOpenCreateProject}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-fuchsia-700 hover:bg-fuchsia-800 text-white text-xs font-semibold shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              What-If-Projekt
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full px-5 py-3.5 bg-amber-50/70 hover:bg-amber-50 flex items-center justify-between gap-3 text-left transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
              <Inbox className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Unscheduled / Backlog ({projects.length})
              </h3>
              <p className="text-xs text-slate-600">
                Projekte ohne gültiges Start-/Enddatum — per Klick direkt in den
                Simulations-Horizont einplanen.
              </p>
            </div>
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>
      )}

      {isExpanded && (
        <div className="divide-y divide-slate-100">
          {projects.map((p) => {
            const layerCfg = resolveLayerConfig(p.layer, layers);
            const isScheduling = activeProjectId === p.id;
            const customDays =
              isScheduling && isDateRangeValid
                ? diffDaysInclusive(draftStartIso, draftEndIso)
                : 0;
            const monthlyPt =
              customDays > 0
                ? round1(p.effortDays / Math.max(0.25, customDays / 30.4375))
                : durationMonths > 0
                ? Math.round((p.effortDays / durationMonths) * 10) / 10
                : p.effortDays;

            return (
              <div
                key={p.id}
                className="px-5 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                    {p.key}
                  </span>
                  {p.isWhatIf && (
                    <span className="px-1.5 py-0.5 rounded bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200 text-[10px] font-bold">
                      What-If
                    </span>
                  )}
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {p.title}
                  </span>
                  {onChangeLayer ? (
                    <select
                      aria-label={`Portfolio-Layer für ${p.key}`}
                      value={layerCfg.id}
                      onChange={(e) => onChangeLayer(p.id, e.target.value)}
                      className="text-[11px] font-medium px-1.5 py-0.5 rounded-full border cursor-pointer focus:outline-none"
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
                  ) : (
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full border"
                      style={getLayerBadgeStyle(layerCfg.color)}
                    >
                      {layerCfg.shortLabel}
                    </span>
                  )}
                  <span className="text-xs text-slate-500">
                    {p.teams.join(', ')}
                  </span>
                  <span className="text-xs font-semibold text-slate-700 tabular-nums">
                    {p.effortDays} PT
                  </span>
                  {p.score !== null && (
                    <span className="text-xs text-slate-500 tabular-nums">
                      Score {p.score}
                    </span>
                  )}
                  {p.projectLeadId && (
                    <span className="inline-flex items-center gap-1 text-[11px] bg-sky-50 text-sky-800 border border-sky-200 px-2 py-0.5 rounded-md font-semibold">
                      <UserCheck className="w-3 h-3" />
                      PL: {peopleById.get(p.projectLeadId)?.name || p.projectLeadId}
                    </span>
                  )}
                  {(p.assignments || []).filter((a) => a.effortDays > 0).length > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-md font-medium">
                      <User className="w-3 h-3" />
                      {(p.assignments || [])
                        .filter((a) => a.effortDays > 0)
                        .map((a) => {
                          const name = peopleById.get(a.personId)?.name || a.personId;
                          return `${name} (${round1(a.effortDays)} PT)`;
                        })
                        .join(', ')}
                    </span>
                  ) : (
                    <span className="text-[11px] bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md font-medium">
                      Nicht zugewiesen
                    </span>
                  )}
                </div>

                {!isScheduling ? (
                  <div className="flex items-center gap-2 self-start lg:self-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenProjectDrawer(p, 'resources')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                      title="Ressourcen, Governance/CAB & Termine im Seitenpanel bearbeiten"
                    >
                      <Sliders className="w-3.5 h-3.5 text-slate-500" />
                      Details &amp; Personen
                    </button>
                    <button
                      type="button"
                      onClick={() => openScheduler(p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      Einplanen
                    </button>
                    {p.isWhatIf && onDeleteWhatIfProject && (
                      <button
                        type="button"
                        onClick={() => onDeleteWhatIfProject(p.id)}
                        className="p-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 transition-colors"
                        title="What-If-Projekt löschen"
                        aria-label={`What-If-Projekt ${p.key} löschen`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2">
                    <label className="text-xs text-slate-600 font-medium">
                      Start:
                      <select
                        value={selectedStartKey}
                        onChange={(e) => handleStartMonthChange(e.target.value)}
                        className="ml-1.5 px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                      >
                        {months.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-slate-600 font-medium">
                      Dauer:
                      <select
                        value={durationMonths}
                        onChange={(e) =>
                          handleDurationChange(Number(e.target.value))
                        }
                        className="ml-1.5 px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                      >
                        {[1, 2, 3, 4, 5, 6, 9, 12].map((d) => (
                          <option key={d} value={d}>
                            {d} {d === 1 ? 'Monat' : 'Monate'}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-slate-600 font-medium">
                      Von:
                      <input
                        type="date"
                        value={draftStartIso}
                        onChange={(e) => setDraftStartIso(e.target.value)}
                        className="ml-1.5 px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                      />
                    </label>
                    <label className="text-xs text-slate-600 font-medium">
                      Bis:
                      <input
                        type="date"
                        value={draftEndIso}
                        onChange={(e) => setDraftEndIso(e.target.value)}
                        className="ml-1.5 px-2 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                      />
                    </label>
                    {!isDateRangeValid ? (
                      <span className="text-xs font-semibold text-red-600 px-1">
                        Enddatum ≥ Startdatum erforderlich
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500 tabular-nums px-1">
                        {customDays} Tg. · ≈ {monthlyPt} PT/Mon.
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={!isDateRangeValid}
                      onClick={() => confirmSchedule(p.id)}
                      className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold"
                    >
                      Übernehmen
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveProjectId(null)}
                      className="px-2 py-1 rounded text-slate-600 hover:bg-slate-200 text-xs"
                    >
                      Abbrechen
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
