import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  GitBranch,
  Layers,
  ListOrdered,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Printer,
  SlidersHorizontal,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import {
  Department,
  DependencyConflict,
  GovernanceWarning,
  LayerConfig,
  LayerMixItem,
  MonthBucket,
  MonthlyCapacityPoint,
  PersonCapacity,
  PortfolioKpis,
  Project,
  ScenarioView,
  TeamCapacity,
  resolveLayerConfig
} from '../types/portfolio';
import {
  aggregateMonthlyLoadsByQuarter,
  getEffectiveTeams,
  getProjectDatesForMode,
  getProjectEffortDaysForMode,
  getProjectLayerForMode,
  getProjectLeadIdForMode,
  getTeamDepartmentId,
  isProjectMandatory,
  round1
} from '../utils/capacityEngine';
import { addDaysISO, formatDateDE, isoToUtcMs } from '../utils/dateUtils';
import { formatPeakPct, formatPt } from '../utils/formatters';
import { CapacityChart } from './CapacityChart';
import { KpiCards } from './KpiCards';
import { ProjectDrawerTab } from './ProjectDetailDrawer';

type GanttGrouping = 'layer' | 'department' | 'team' | 'priority';

interface PresentationViewProps {
  projects: Project[];
  layers: LayerConfig[];
  layerMix?: LayerMixItem[];
  unscheduledCount: number;
  departments: Department[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  months: MonthBucket[];
  chartSeries: MonthlyCapacityPoint[];
  kpis: PortfolioKpis;
  scopeLabel: string;
  datasetName: string;
  scenarioView: ScenarioView;
  hasChanges: boolean;
  conflictsMap: Map<string, DependencyConflict[]>;
  governanceWarningsMap?: Map<string, GovernanceWarning[]>;
  isFocusMode: boolean;
  onToggleFocusMode: () => void;
  onChangeScenarioView: (view: ScenarioView) => void;
  onToggleStatus: (projectId: string) => void;
  onShiftMonths: (projectId: string, delta: number) => void;
  onUpdateDates?: (projectId: string, startDate: string, endDate: string) => void;
  onResolveDependencyConflicts?: () => void;
  compareScenarioLabel?: string | null;
  compareScenarioColor?: string;
  onOpenAutoLevel?: () => void;
  onOpenProjectDrawer?: (project: Project, tab?: ProjectDrawerTab) => void;
  onOpenBacklog?: () => void;
  onOpenPlanningView: () => void;
}

interface GanttGroup {
  id: string;
  label: string;
  color?: string;
  projects: Project[];
  totalEffort: number;
}

export const PresentationView: React.FC<PresentationViewProps> = ({
  projects,
  layers,
  layerMix,
  unscheduledCount,
  departments,
  teamCapacities,
  people,
  months,
  chartSeries,
  kpis,
  scopeLabel,
  datasetName,
  scenarioView,
  hasChanges,
  conflictsMap,
  governanceWarningsMap,
  isFocusMode,
  onToggleFocusMode,
  onChangeScenarioView,
  onToggleStatus,
  onShiftMonths,
  onUpdateDates,
  onResolveDependencyConflicts,
  compareScenarioLabel,
  compareScenarioColor,
  onOpenAutoLevel,
  onOpenProjectDrawer,
  onOpenBacklog,
  onOpenPlanningView
}) => {
  const [grouping, setGrouping] = useState<GanttGrouping>('layer');
  const [timeScale, setTimeScale] = useState<'months' | 'quarters'>('months');
  const [showPaused, setShowPaused] = useState(false);
  const [showOriginalGhosts, setShowOriginalGhosts] = useState(true);
  const [showDependencies, setShowDependencies] = useState(false);
  const [enableLiveSim, setEnableLiveSim] = useState(false);
  const [editingDatesProjectId, setEditingDatesProjectId] = useState<string | null>(null);
  const [draftStartDate, setDraftStartDate] = useState('');
  const [draftEndDate, setDraftEndDate] = useState('');

  // Drag & drop state
  const [dragState, setDragState] = useState<{
    projectId: string;
    startClientX: number;
    trackWidth: number;
    origStart: string;
    origEnd: string;
    deltaDays: number;
    previewStart: string;
    previewEnd: string;
  } | null>(null);
  const dragStateRef = useRef<typeof dragState>(null);
  dragStateRef.current = dragState;

  // Dependency arrow refs & measured segments
  const ganttBodyRef = useRef<HTMLDivElement | null>(null);
  const barRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [arrowSize, setArrowSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0
  });
  const [arrowPaths, setArrowPaths] = useState<
    Array<{
      id: string;
      d: string;
      isConflict: boolean;
      label: string;
    }>
  >([]);

  const startEditDates = (project: Project) => {
    setEditingDatesProjectId(project.id);
    setDraftStartDate(project.startDate || '');
    setDraftEndDate(project.endDate || '');
  };

  const cancelEditDates = () => {
    setEditingDatesProjectId(null);
  };

  const commitEditDates = (projectId: string) => {
    if (!onUpdateDates || !draftStartDate || !draftEndDate || draftEndDate < draftStartDate) {
      return;
    }
    onUpdateDates(projectId, draftStartDate, draftEndDate);
    setEditingDatesProjectId(null);
  };

  const isOriginalView = scenarioView === 'original';

  const peopleById = useMemo(() => {
    const map = new Map<string, PersonCapacity>();
    people.forEach((p) => map.set(p.id, p));
    return map;
  }, [people]);

  const horizonStartMs = months[0] ? isoToUtcMs(months[0].startIso) : 0;
  const horizonEndMs = months[months.length - 1]
    ? isoToUtcMs(months[months.length - 1].endIso)
    : 1;
  const horizonSpanMs = Math.max(1, horizonEndMs - horizonStartMs);

  const todayIso = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  const todayPct = useMemo(() => {
    const tMs = isoToUtcMs(todayIso);
    if (tMs < horizonStartMs || tMs > horizonEndMs) return null;
    return ((tMs - horizonStartMs) / horizonSpanMs) * 100;
  }, [todayIso, horizonStartMs, horizonEndMs, horizonSpanMs]);

  const horizonTotalDays = Math.max(
    1,
    Math.round(horizonSpanMs / (24 * 60 * 60 * 1000))
  );

  // Global pointer tracking for horizontal Gantt bar drag & drop
  useEffect(() => {
    if (!dragState) return;

    const onPointerMove = (e: PointerEvent) => {
      const curr = dragStateRef.current;
      if (!curr) return;
      const dx = e.clientX - curr.startClientX;
      const pxPerDay = curr.trackWidth / horizonTotalDays;
      const deltaDays = pxPerDay > 0 ? Math.round(dx / pxPerDay) : 0;
      if (deltaDays === curr.deltaDays) return;
      setDragState({
        ...curr,
        deltaDays,
        previewStart: addDaysISO(curr.origStart, deltaDays),
        previewEnd: addDaysISO(curr.origEnd, deltaDays)
      });
    };

    const onPointerUp = () => {
      const curr = dragStateRef.current;
      setDragState(null);
      if (curr && curr.deltaDays !== 0 && onUpdateDates) {
        onUpdateDates(curr.projectId, curr.previewStart, curr.previewEnd);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [dragState !== null, horizonTotalDays, onUpdateDates]);

  const quarterLoads = useMemo(
    () =>
      aggregateMonthlyLoadsByQuarter(
        chartSeries.map((pt) => ({
          monthKey: pt.monthKey,
          demand: pt.totalDemand,
          vacationPt: pt.vacationPt,
          netCapacity: pt.netCapacity
        })),
        months
      ),
    [chartSeries, months]
  );

  const visibleProjects = useMemo(() => {
    return projects.filter((p) => {
      const { startDate, endDate, isActive } = getProjectDatesForMode(
        p,
        scenarioView
      );
      const rowStatus = isOriginalView ? p.originalStatus : p.status;
      if (!startDate || !endDate) return false;
      if (rowStatus === 'completed' && !isOriginalView) return false;
      if (!isActive && !showPaused) return false;
      return true;
    });
  }, [projects, scenarioView, showPaused, isOriginalView]);

  const groups: GanttGroup[] = useMemo(() => {
    const effortFor = (p: Project) =>
      getProjectEffortDaysForMode(p, scenarioView);
    const sortByStartThenScore = (a: Project, b: Project) => {
      const da = getProjectDatesForMode(a, scenarioView).startDate || '9999-12-31';
      const db = getProjectDatesForMode(b, scenarioView).startDate || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
      return (b.score ?? 0) - (a.score ?? 0);
    };

    if (grouping === 'priority') {
      const sorted = [...visibleProjects].sort((a, b) => {
        const sa = a.score ?? -1;
        const sb = b.score ?? -1;
        if (sa !== sb) return sb - sa;
        return sortByStartThenScore(a, b);
      });
      return [
        {
          id: 'all',
          label: 'Alle eingeplanten Initiativen (nach Score)',
          projects: sorted,
          totalEffort: round1(sorted.reduce((s, p) => s + effortFor(p), 0))
        }
      ];
    }

    if (grouping === 'layer') {
      const grouped: GanttGroup[] = layers
        .map((layer) => {
          const items = visibleProjects
            .filter((p) => getProjectLayerForMode(p, scenarioView) === layer.id)
            .sort(sortByStartThenScore);
          return {
            id: layer.id,
            label: layer.label,
            color: layer.color,
            projects: items,
            totalEffort: round1(items.reduce((s, p) => s + effortFor(p), 0))
          };
        })
        .filter((g) => g.projects.length > 0);

      const knownIds = new Set(layers.map((l) => l.id));
      const extras = visibleProjects
        .filter((p) => !knownIds.has(getProjectLayerForMode(p, scenarioView)))
        .sort(sortByStartThenScore);
      if (extras.length > 0) {
        grouped.push({
          id: '__other__',
          label: 'Sonstige',
          color: '#64748b',
          projects: extras,
          totalEffort: round1(extras.reduce((s, p) => s + effortFor(p), 0))
        });
      }
      return grouped;
    }

    if (grouping === 'department') {
      const deptById = new Map<string, Department>();
      departments.forEach((d) => deptById.set(d.id, d));
      const map = new Map<string, Project[]>();

      visibleProjects.forEach((p) => {
        const primaryTeam = getEffectiveTeams(p, scenarioView)[0] || 'Allgemein';
        const deptId =
          getTeamDepartmentId(primaryTeam, teamCapacities) || '__NONE__';
        const arr = map.get(deptId) || [];
        arr.push(p);
        map.set(deptId, arr);
      });

      return Array.from(map.entries())
        .sort(([a], [b]) => {
          if (a === '__NONE__') return 1;
          if (b === '__NONE__') return -1;
          const na = deptById.get(a)?.name || a;
          const nb = deptById.get(b)?.name || b;
          return na.localeCompare(nb, 'de');
        })
        .map(([deptId, items]) => {
          const dept = deptById.get(deptId);
          const sorted = [...items].sort(sortByStartThenScore);
          return {
            id: deptId,
            label: dept ? dept.name : 'Ohne Abteilung',
            color: dept?.color || '#64748b',
            projects: sorted,
            totalEffort: round1(sorted.reduce((s, p) => s + effortFor(p), 0))
          };
        });
    }

    // grouping === 'team'
    const map = new Map<string, Project[]>();
    visibleProjects.forEach((p) => {
      const primaryTeam = getEffectiveTeams(p, scenarioView)[0] || 'Allgemein';
      const arr = map.get(primaryTeam) || [];
      arr.push(p);
      map.set(primaryTeam, arr);
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'de'))
      .map(([teamName, items]) => {
        const sorted = [...items].sort(sortByStartThenScore);
        return {
          id: teamName,
          label: teamName,
          projects: sorted,
          totalEffort: round1(sorted.reduce((s, p) => s + effortFor(p), 0))
        };
      });
  }, [visibleProjects, grouping, scenarioView, layers, departments, teamCapacities]);

  const computeBarMetrics = (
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
      2.2,
      ((clampedE - clampedS) / horizonSpanMs) * 100
    );
    return { leftPct, widthPct, visible: true };
  };

  const overloadedCount = chartSeries.filter((m) => m.isOverloaded).length;
  const colWidthPct = months.length > 0 ? 100 / months.length : 100;
  const showSimControls = enableLiveSim && !isOriginalView;
  const canDragBars = showSimControls && Boolean(onUpdateDates);

  const measureDependencyArrows = () => {
    if (!showDependencies || !ganttBodyRef.current) {
      setArrowPaths([]);
      return;
    }
    const container = ganttBodyRef.current;
    const containerRect = container.getBoundingClientRect();
    const labelColWidth = 290;
    const overlayWidth = Math.max(0, containerRect.width - labelColWidth);
    const overlayHeight = containerRect.height;

    const projectByKey = new Map<string, Project>();
    visibleProjects.forEach((p) => projectByKey.set(p.key.toUpperCase(), p));

    const nextPaths: Array<{
      id: string;
      d: string;
      isConflict: boolean;
      label: string;
    }> = [];

    visibleProjects.forEach((target) => {
      if (!target.dependencies || target.dependencies.length === 0) return;
      const targetEl = barRefs.current.get(target.id);
      if (!targetEl) return;
      const targetDates = getProjectDatesForMode(target, scenarioView);
      if (!targetDates.startDate || !targetDates.endDate) return;

      const tRect = targetEl.getBoundingClientRect();
      const x2 = tRect.left - containerRect.left - labelColWidth;
      const y2 = tRect.top - containerRect.top + tRect.height / 2;

      target.dependencies.forEach((depRaw) => {
        const blocker = projectByKey.get(depRaw.toUpperCase());
        if (!blocker || blocker.id === target.id) return;
        const blockerEl = barRefs.current.get(blocker.id);
        if (!blockerEl) return;
        const blockerDates = getProjectDatesForMode(blocker, scenarioView);
        if (!blockerDates.startDate || !blockerDates.endDate) return;

        const bRect = blockerEl.getBoundingClientRect();
        const x1 = bRect.right - containerRect.left - labelColWidth;
        const y1 = bRect.top - containerRect.top + bRect.height / 2;

        const isConflict =
          targetDates.isActive &&
          (!blockerDates.isActive ||
            targetDates.startDate! < blockerDates.endDate!);
        let d: string;
        if (x2 >= x1 + 14) {
          const midX = (x1 + x2) / 2;
          d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
        } else {
          const loopOut = Math.min(overlayWidth - 4, Math.max(x1, x2) + 14);
          const loopIn = Math.max(2, x2 - 14);
          const midY = (y1 + y2) / 2;
          d = `M ${x1} ${y1} L ${loopOut} ${y1} L ${loopOut} ${midY} L ${loopIn} ${midY} L ${loopIn} ${y2} L ${x2} ${y2}`;
        }

        nextPaths.push({
          id: `${blocker.id}->${target.id}`,
          d,
          isConflict,
          label: `${blocker.key} → ${target.key}${isConflict ? ' (Konflikt)' : ''}`
        });
      });
    });

    setArrowSize({ width: overlayWidth, height: overlayHeight });
    setArrowPaths(nextPaths);
  };

  useLayoutEffect(() => {
    measureDependencyArrows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    showDependencies,
    visibleProjects,
    grouping,
    timeScale,
    showPaused,
    dragState,
    scenarioView
  ]);

  useEffect(() => {
    if (!showDependencies) return;
    const onResize = () => measureDependencyArrows();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showDependencies, visibleProjects, grouping, timeScale, showPaused]);

  return (
    <div className="space-y-5">
      {/* Compact Print Header (only visible when printing / PDF export) */}
      <div className="hidden print:flex items-center justify-between border-b border-slate-300 pb-2 mb-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Portfolio Roadmap &amp; Kapazitätsauslastung
          </h1>
          <p className="text-xs text-slate-600">
            {datasetName} · Fokus: {scopeLabel} ·{' '}
            {isOriginalView ? 'Original (CSV-Stand)' : 'Simuliertes Szenario'}
          </p>
        </div>
        <span className="text-xs text-slate-500">
          Stand: {new Date().toLocaleDateString('de-DE')}
        </span>
      </div>

      {/* Executive Toolbar */}
      <section className="no-print bg-white rounded-xl border border-slate-200 shadow-sm px-5 py-3.5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {isFocusMode ? (
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
                PCS
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-slate-900">
                    Portfolio Roadmap &amp; Kapazität
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                    {scopeLabel}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">{datasetName}</p>
              </div>
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs ml-1">
                <button
                  type="button"
                  onClick={() => onChangeScenarioView('original')}
                  className={`px-2.5 py-1 rounded-md font-semibold ${
                    isOriginalView
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => onChangeScenarioView('simulated')}
                  className={`px-2.5 py-1 rounded-md font-semibold ${
                    !isOriginalView
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Simuliert
                </button>
              </div>
            </div>
          ) : (
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Executive Präsentation — Gantt &amp; Kapazitätsauslastung
              </h2>
              <p className="text-xs text-slate-500">
                {scopeLabel} · {visibleProjects.length} dargestellte Initiativen ·{' '}
                {overloadedCount > 0 ? (
                  <span className="text-red-600 font-semibold">
                    {overloadedCount}{' '}
                    {overloadedCount === 1
                      ? 'überlasteter Monat'
                      : 'überlastete Monate'}
                  </span>
                ) : (
                  <span className="text-emerald-700 font-semibold">
                    Keine Engpässe im Horizont
                  </span>
                )}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Grouping Toggle */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTimeScale('months')}
              className={`px-2 py-1 rounded-md font-semibold transition-all ${
                timeScale === 'months'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monate
            </button>
            <button
              type="button"
              onClick={() => setTimeScale('quarters')}
              className={`px-2 py-1 rounded-md font-semibold transition-all ${
                timeScale === 'quarters'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Quartale
            </button>
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setGrouping('layer')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-all ${
                grouping === 'layer'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3 h-3" />
              Layer
            </button>
            <button
              type="button"
              onClick={() => setGrouping('department')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-all ${
                grouping === 'department'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3 h-3" />
              Abteilung
            </button>
            <button
              type="button"
              onClick={() => setGrouping('team')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-all ${
                grouping === 'team'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3 h-3" />
              Team
            </button>
            <button
              type="button"
              onClick={() => setGrouping('priority')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-all ${
                grouping === 'priority'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListOrdered className="w-3 h-3" />
              Priorität
            </button>
          </div>

          {/* Toggle Pills */}
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showPaused}
              onChange={(e) => setShowPaused(e.target.checked)}
              className="rounded border-slate-300 text-slate-800"
            />
            Pausierte / Gestoppte
          </label>

          {!isOriginalView && hasChanges && (
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showOriginalGhosts}
                onChange={(e) => setShowOriginalGhosts(e.target.checked)}
                className="rounded border-slate-300 text-slate-800"
              />
              Original-Balken
            </label>
          )}

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showDependencies}
              onChange={(e) => setShowDependencies(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <GitBranch className="w-3 h-3 text-slate-500" />
            Abhängigkeitspfeile
          </label>

          {!isOriginalView && (
            <button
              type="button"
              onClick={() => setEnableLiveSim((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                enableLiveSim
                  ? 'border-blue-300 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
              title="Dezente -1M/+1M und Pause-Steuerung direkt an den Gantt-Balken einblenden"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Live-Simulation
            </button>
          )}

          {showSimControls &&
            onResolveDependencyConflicts &&
            conflictsMap.size > 0 && (
              <button
                type="button"
                onClick={onResolveDependencyConflicts}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold transition-colors"
                title="Abhängigkeits-Kaskade mit Vorschau auflösen"
              >
                <GitBranch className="w-3.5 h-3.5" />
                Konflikte auflösen
              </button>
            )}

          <button
            type="button"
            onClick={onToggleFocusMode}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
            title={
              isFocusMode
                ? 'Navigationsleiste wieder einblenden'
                : 'Kopfzeile ausblenden für Beamer / Screen-Sharing'
            }
          >
            {isFocusMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                Fokus beenden
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                Fokus-Modus
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
            title="Präsentationsansicht im Querformat drucken oder als PDF speichern"
          >
            <Printer className="w-3.5 h-3.5" />
            Drucken / PDF
          </button>
        </div>
      </section>

      {/* KPI Summary Strip */}
      <KpiCards kpis={kpis} scenarioView={scenarioView} />

      {/* Synchronized Gantt & Monthly Capacity Matrix */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <div className="min-w-[980px]">
            {/* Sticky Month & Capacity Header Row */}
            <div className="flex border-b border-slate-200 bg-slate-50">
              <div className="w-[290px] min-w-[290px] shrink-0 px-4 py-3 border-r border-slate-200 flex flex-col justify-end sticky left-0 bg-slate-50 z-20">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Initiative / Roadmap
                </span>
                <span className="text-[10px] text-slate-400">
                  Key · Titel · PL · Aufwand
                </span>
              </div>

              {timeScale === 'quarters' ? (
                <div className="flex-1 flex relative">
                  {todayPct !== null && (
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-blue-500/80 z-20 pointer-events-none"
                      style={{ left: `${todayPct}%` }}
                    >
                      <span
                        className={`absolute top-0 px-1.5 py-0.5 rounded-b bg-blue-600 text-white text-[9px] font-bold shadow-sm whitespace-nowrap ${
                          todayPct < 5
                            ? 'left-0'
                            : todayPct > 95
                            ? 'right-0'
                            : 'left-1/2 -translate-x-1/2'
                        }`}
                      >
                        Heute
                      </span>
                    </div>
                  )}
                  {quarterLoads.map((q) => {
                    const barFillPct = Math.min(100, q.utilizationPct);
                    const widthPct =
                      months.length > 0
                        ? (q.monthKeys.length / months.length) * 100
                        : 0;
                    return (
                      <div
                        key={q.quarterKey}
                        style={{ width: `${widthPct}%` }}
                        className={`px-2 ${
                          todayPct !== null ? 'pt-5 pb-2' : 'py-2'
                        } border-r last:border-r-0 border-slate-200/80 text-center flex flex-col justify-between gap-1 ${
                          q.isOverloaded ? 'bg-red-50' : ''
                        }`}
                        title={`${q.label}: ${q.demand} / ${q.netCapacity} PT (${q.utilizationPct}%)`}
                      >
                        <span
                          className={`text-[11px] font-bold ${
                            q.isOverloaded ? 'text-red-700' : 'text-slate-700'
                          }`}
                        >
                          {q.label}
                        </span>
                        <div className="h-1.5 w-full bg-slate-200/80 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              q.isOverloaded
                                ? 'bg-red-600'
                                : q.utilizationPct >= 80
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${barFillPct}%` }}
                          />
                        </div>
                        <div className="tabular-nums leading-tight">
                          <div
                            className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                              q.isOverloaded
                                ? 'bg-red-600 text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            {formatPeakPct(q.utilizationPct)}
                          </div>
                          <div className="text-[9px] text-slate-500 mt-0.5 truncate">
                            {Math.round(q.demand)}/{Math.round(q.netCapacity)} PT
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex-1 grid relative" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
                  {todayPct !== null && (
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-blue-500/80 z-20 pointer-events-none"
                      style={{ left: `${todayPct}%` }}
                    >
                      <span
                        className={`absolute top-0 px-1.5 py-0.5 rounded-b bg-blue-600 text-white text-[9px] font-bold shadow-sm whitespace-nowrap ${
                          todayPct < 5
                            ? 'left-0'
                            : todayPct > 95
                            ? 'right-0'
                            : 'left-1/2 -translate-x-1/2'
                        }`}
                      >
                        Heute
                      </span>
                    </div>
                  )}
                  {chartSeries.map((pt) => {
                    const barFillPct = Math.min(100, pt.utilizationPct);
                    return (
                      <div
                        key={pt.monthKey}
                        className={`px-1 ${
                          todayPct !== null ? 'pt-5 pb-2' : 'py-2'
                        } border-r last:border-r-0 border-slate-200/80 text-center flex flex-col justify-between gap-1 ${
                          pt.isOverloaded ? 'bg-red-50' : ''
                        }`}
                        title={`${pt.label}: ${pt.totalDemand} / ${pt.netCapacity} PT (${pt.utilizationPct}%)`}
                      >
                        <span
                          className={`text-[11px] font-bold ${
                            pt.isOverloaded ? 'text-red-700' : 'text-slate-700'
                          }`}
                        >
                          {pt.label}
                        </span>

                        <div className="h-1.5 w-full bg-slate-200/80 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pt.isOverloaded
                                ? 'bg-red-600'
                                : pt.utilizationPct >= 80
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${barFillPct}%` }}
                          />
                        </div>

                        <div className="tabular-nums leading-tight">
                          <div
                            className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                              pt.isOverloaded
                                ? 'bg-red-600 text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            {pt.utilizationPct >= 999
                              ? '>999%'
                              : `${pt.utilizationPct}%`}
                          </div>
                          <div className="text-[9px] text-slate-500 mt-0.5 truncate">
                            {Math.round(pt.totalDemand)}/{Math.round(pt.netCapacity)} PT
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Gantt Body */}
            <div ref={ganttBodyRef} className="relative">
            {showDependencies && arrowPaths.length > 0 && arrowSize.width > 0 && (
              <svg
                width={arrowSize.width}
                height={arrowSize.height}
                className="absolute top-0 left-[290px] pointer-events-none z-20 overflow-visible"
              >
                <defs>
                  <marker
                    id="gantt-arrow-normal"
                    markerWidth="6"
                    markerHeight="6"
                    refX="5"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L6,3 L0,6 Z" fill="#64748b" />
                  </marker>
                  <marker
                    id="gantt-arrow-conflict"
                    markerWidth="6"
                    markerHeight="6"
                    refX="5"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L6,3 L0,6 Z" fill="#dc2626" />
                  </marker>
                </defs>
                {arrowPaths.map((ap) => (
                  <path
                    key={ap.id}
                    d={ap.d}
                    fill="none"
                    stroke={ap.isConflict ? '#dc2626' : '#64748b'}
                    strokeWidth={ap.isConflict ? 1.8 : 1.3}
                    strokeOpacity={ap.isConflict ? 0.9 : 0.65}
                    strokeDasharray={ap.isConflict ? '4 2' : undefined}
                    markerEnd={
                      ap.isConflict
                        ? 'url(#gantt-arrow-conflict)'
                        : 'url(#gantt-arrow-normal)'
                    }
                  >
                    <title>{ap.label}</title>
                  </path>
                ))}
              </svg>
            )}
            {visibleProjects.length === 0 ? (
              <div className="py-12 px-6 text-center text-xs text-slate-500">
                Keine einzuplanenden Projekte für die aktuelle Filterauswahl
                gefunden.
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.id}>
                  {/* Group Header */}
                  <div className="flex border-b border-slate-200 bg-slate-100/80">
                    <div className="w-[290px] min-w-[290px] shrink-0 px-4 py-1.5 border-r border-slate-200 flex items-center justify-between gap-2 sticky left-0 bg-slate-100 z-10">
                      <div className="flex items-center gap-2 min-w-0">
                        {group.color && (
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: group.color }}
                          />
                        )}
                        <span className="text-[11px] font-bold text-slate-800 truncate">
                          {group.label}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500 tabular-nums shrink-0">
                        {group.projects.length} · {formatPt(group.totalEffort)}
                      </span>
                    </div>

                    <div className="flex-1 flex relative">
                      {todayPct !== null && (
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-blue-500/70 z-10 pointer-events-none"
                          style={{ left: `${todayPct}%` }}
                        />
                      )}
                      {timeScale === 'quarters'
                        ? quarterLoads.map((q) => (
                            <div
                              key={`grp-${group.id}-${q.quarterKey}`}
                              className={`border-r last:border-r-0 border-slate-200/60 ${
                                q.isOverloaded ? 'bg-red-100/50' : ''
                              }`}
                              style={{
                                width: `${
                                  months.length > 0
                                    ? (q.monthKeys.length / months.length) * 100
                                    : 0
                                }%`
                              }}
                            />
                          ))
                        : chartSeries.map((pt) => (
                            <div
                              key={`grp-${group.id}-${pt.monthKey}`}
                              className={`border-r last:border-r-0 border-slate-200/60 ${
                                pt.isOverloaded ? 'bg-red-100/50' : ''
                              }`}
                              style={{ width: `${colWidthPct}%` }}
                            />
                          ))}
                    </div>
                  </div>

                  {/* Project Rows */}
                  {group.projects.map((p) => {
                    const layerCfg = resolveLayerConfig(
                      getProjectLayerForMode(p, scenarioView),
                      layers
                    );
                    const { startDate, endDate, isActive } =
                      getProjectDatesForMode(p, scenarioView);
                    const isDraggingThis = dragState?.projectId === p.id;
                    const displayStart = isDraggingThis
                      ? dragState.previewStart
                      : startDate;
                    const displayEnd = isDraggingThis
                      ? dragState.previewEnd
                      : endDate;
                    const activeBar = computeBarMetrics(displayStart, displayEnd);
                    const rowCanDrag =
                      canDragBars &&
                      p.status !== 'completed' &&
                      Boolean(startDate && endDate);
                    const origBar = computeBarMetrics(
                      p.originalStartDate,
                      p.originalEndDate
                    );
                    const leadId = getProjectLeadIdForMode(p, scenarioView);
                    const leadPerson = leadId
                      ? peopleById.get(leadId)
                      : undefined;
                    const conflicts = conflictsMap.get(p.id) || [];
                    const govWarnings = governanceWarningsMap?.get(p.id) || [];
                    const isMandatory = isProjectMandatory(
                      p,
                      layers,
                      scenarioView
                    );
                    const rowStatus = isOriginalView
                      ? p.originalStatus
                      : p.status;
                    const deadlineMarkerPct = p.hardDeadline
                      ? (() => {
                          const dMs = isoToUtcMs(p.hardDeadline);
                          if (dMs < horizonStartMs || dMs > horizonEndMs) {
                            return null;
                          }
                          return ((dMs - horizonStartMs) / horizonSpanMs) * 100;
                        })()
                      : null;
                    const datesChanged =
                      p.startDate !== p.originalStartDate ||
                      p.endDate !== p.originalEndDate;

                    const tooltipText = [
                      `${p.key} — ${p.title}`,
                      `Layer: ${layerCfg.label}${isMandatory ? ' (Pflicht)' : ''}`,
                      `Zeitraum: ${formatDateDE(startDate)} – ${formatDateDE(endDate)}`,
                      p.hardDeadline
                        ? `Harte Frist${
                            p.deadlineLabel ? ` (${p.deadlineLabel})` : ''
                          }: ${formatDateDE(p.hardDeadline)}`
                        : null,
                      `Aufwand: ${formatPt(getProjectEffortDaysForMode(p, scenarioView))}`,
                      p.effortProfile && p.effortProfile !== 'linear'
                        ? `Profil: ${
                            p.effortProfile === 'frontloaded'
                              ? 'Frontloaded'
                              : p.effortProfile === 'backloaded'
                              ? 'Backloaded'
                              : 'Glockenkurve'
                          }`
                        : null,
                      `Teams: ${getEffectiveTeams(p, scenarioView).join(', ')}`,
                      leadPerson ? `Projektleiter: ${leadPerson.name}` : null,
                      p.cabDecisionReason?.trim()
                        ? `CAB-Begründung: ${p.cabDecisionReason.trim()}`
                        : null,
                      conflicts.length > 0
                        ? `Konflikte: ${conflicts.map((c) => c.reason).join('; ')}`
                        : null,
                      govWarnings.length > 0
                        ? `Governance: ${govWarnings.map((w) => w.message).join('; ')}`
                        : null
                    ]
                      .filter(Boolean)
                      .join('\n');

                    return (
                      <div
                        key={`${group.id}-${p.id}`}
                        className={`flex border-b border-slate-100 last:border-b-0 transition-colors ${
                          !isActive
                            ? 'bg-slate-50/70 opacity-75'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        {/* Sticky Left Project Cell */}
                        <div className="w-[290px] min-w-[290px] shrink-0 px-4 py-2 border-r border-slate-200 sticky left-0 bg-white z-10 flex flex-col justify-center">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: layerCfg.color }}
                            />
                            <span className="font-mono text-[10px] font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                              {p.key}
                            </span>
                            {p.isWhatIf && (
                              <span className="px-1 py-0.5 rounded bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200 text-[9px] font-bold shrink-0">
                                What-If
                              </span>
                            )}
                            {onOpenProjectDrawer ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenProjectDrawer(p, 'resources')
                                }
                                className={`text-xs font-semibold truncate text-left hover:text-blue-700 hover:underline underline-offset-2 transition-colors ${
                                  !isActive
                                    ? 'line-through text-slate-500'
                                    : 'text-slate-900'
                                }`}
                                title={`${p.title} — Klicken für Details`}
                              >
                                {p.title}
                              </button>
                            ) : (
                              <span
                                className={`text-xs font-semibold truncate ${
                                  !isActive
                                    ? 'line-through text-slate-500'
                                    : 'text-slate-900'
                                }`}
                                title={p.title}
                              >
                                {p.title}
                              </span>
                            )}
                            {isMandatory && (
                              <span
                                className="shrink-0 text-slate-600"
                                title="Pflichtvorhaben (CAB-Schutz)"
                              >
                                <Lock className="w-3 h-3" />
                              </span>
                            )}
                            {(conflicts.length > 0 || govWarnings.length > 0) && (
                              <span
                                className={`shrink-0 ${
                                  govWarnings.some((w) => w.severity === 'error')
                                    ? 'text-red-600'
                                    : 'text-amber-600'
                                }`}
                                title={[
                                  ...conflicts.map((c) => c.reason),
                                  ...govWarnings.map((w) => w.message)
                                ].join(' | ')}
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>

                          <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                            <div className="flex items-center gap-1.5 min-w-0 truncate">
                              {leadPerson && (
                                <span className="inline-flex items-center gap-0.5 text-sky-700 font-semibold truncate">
                                  <UserCheck className="w-2.5 h-2.5 shrink-0" />
                                  {leadPerson.name}
                                </span>
                              )}
                              <span className="tabular-nums shrink-0">
                                {formatPt(getProjectEffortDaysForMode(p, scenarioView))}
                              </span>
                              {!isOriginalView && p.shiftMonths !== 0 && (
                                <span
                                  className={`px-1 rounded font-bold tabular-nums shrink-0 ${
                                    p.shiftMonths > 0
                                      ? 'bg-blue-100 text-blue-700'
                                      : 'bg-violet-100 text-violet-700'
                                  }`}
                                >
                                  {p.shiftMonths > 0
                                    ? `+${p.shiftMonths}M`
                                    : `${p.shiftMonths}M`}
                                </span>
                              )}
                              {!isOriginalView &&
                                !p.wasUnscheduled &&
                                p.shiftMonths === 0 &&
                                datesChanged && (
                                  <span
                                    className="px-1 rounded font-bold shrink-0 bg-indigo-100 text-indigo-700"
                                    title={`Original: ${formatDateDE(
                                      p.originalStartDate
                                    )} – ${formatDateDE(p.originalEndDate)}`}
                                  >
                                    Datum
                                  </span>
                                )}
                              {!isActive && (
                                <span
                                  className={`px-1 rounded font-bold shrink-0 ${
                                    rowStatus === 'stopped'
                                      ? 'bg-rose-100 text-rose-800'
                                      : rowStatus === 'completed'
                                      ? 'bg-slate-200 text-slate-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {rowStatus === 'stopped'
                                    ? 'Gestoppt'
                                    : rowStatus === 'completed'
                                    ? 'Abgeschlossen'
                                    : 'Pausiert'}
                                </span>
                              )}
                            </div>

                            {showSimControls && (
                              <div className="no-print flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onShiftMonths(p.id, -1)}
                                  className="p-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                                  title="1 Monat vorziehen"
                                  aria-label={`${p.key} 1 Monat vorziehen`}
                                >
                                  <ChevronLeft className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onShiftMonths(p.id, 1)}
                                  className="p-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                                  title="1 Monat nach hinten schieben"
                                  aria-label={`${p.key} 1 Monat nach hinten schieben`}
                                >
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                                {onUpdateDates && p.status !== 'completed' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      editingDatesProjectId === p.id
                                        ? cancelEditDates()
                                        : startEditDates(p)
                                    }
                                    className={`p-0.5 rounded border ${
                                      editingDatesProjectId === p.id
                                        ? 'border-blue-400 bg-blue-50 text-blue-700'
                                        : 'border-slate-200 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700'
                                    }`}
                                    title="Start- und Enddatum exakt bearbeiten"
                                  >
                                    <Calendar className="w-3 h-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onToggleStatus(p.id)}
                                  className="p-0.5 rounded border border-slate-200 bg-white hover:bg-amber-50 text-slate-600 hover:text-amber-700"
                                  title={isActive ? 'Pausieren' : 'Aktivieren'}
                                >
                                  {isActive ? (
                                    <Pause className="w-3 h-3" />
                                  ) : (
                                    <Play className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            )}
                          </div>

                          {showSimControls &&
                            onUpdateDates &&
                            p.status !== 'completed' &&
                            editingDatesProjectId === p.id && (
                              <div className="no-print mt-1.5 p-1.5 rounded-md border border-blue-200 bg-blue-50/70 space-y-1">
                                <div className="flex items-center gap-1">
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
                                    className="flex-1 min-w-0 px-1 py-0.5 rounded border border-slate-300 bg-white text-[10px] text-slate-800"
                                    aria-label="Startdatum"
                                  />
                                  <span className="text-[10px] text-slate-400">
                                    –
                                  </span>
                                  <input
                                    type="date"
                                    value={draftEndDate}
                                    onChange={(e) =>
                                      setDraftEndDate(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        commitEditDates(p.id);
                                      } else if (e.key === 'Escape') {
                                        cancelEditDates();
                                      }
                                    }}
                                    className="flex-1 min-w-0 px-1 py-0.5 rounded border border-slate-300 bg-white text-[10px] text-slate-800"
                                    aria-label="Enddatum"
                                  />
                                </div>
                                <div className="flex items-center justify-between gap-1">
                                  {draftStartDate &&
                                  draftEndDate &&
                                  draftEndDate < draftStartDate ? (
                                    <span className="text-[10px] font-semibold text-red-600">
                                      Ende &lt; Start
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-500">
                                      Start &amp; Ende exakt
                                    </span>
                                  )}
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={
                                        !draftStartDate ||
                                        !draftEndDate ||
                                        draftEndDate < draftStartDate
                                      }
                                      onClick={() => commitEditDates(p.id)}
                                      className="p-0.5 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white"
                                      title="Speichern"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={cancelEditDates}
                                      className="p-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-600"
                                      title="Abbrechen"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                        </div>

                        {/* Timeline Track with Vertical Overload Bands */}
                        <div className="flex-1 relative min-h-[44px]">
                          {/* Background Month / Quarter Columns */}
                          <div className="absolute inset-0 flex pointer-events-none">
                            {timeScale === 'quarters'
                              ? quarterLoads.map((q) => (
                                  <div
                                    key={`bg-${p.id}-${q.quarterKey}`}
                                    className={`h-full border-r last:border-r-0 border-slate-100 ${
                                      q.isOverloaded ? 'bg-red-50/60' : ''
                                    }`}
                                    style={{
                                      width: `${
                                        months.length > 0
                                          ? (q.monthKeys.length / months.length) *
                                            100
                                          : 0
                                      }%`
                                    }}
                                  />
                                ))
                              : chartSeries.map((pt) => (
                                  <div
                                    key={`bg-${p.id}-${pt.monthKey}`}
                                    className={`h-full border-r last:border-r-0 border-slate-100 ${
                                      pt.isOverloaded ? 'bg-red-50/60' : ''
                                    }`}
                                    style={{ width: `${colWidthPct}%` }}
                                  />
                                ))}
                          </div>

                          {/* Today vertical line */}
                          {todayPct !== null && (
                            <div
                              className="absolute top-0 bottom-0 w-0.5 bg-blue-500/70 z-10 pointer-events-none"
                              style={{ left: `${todayPct}%` }}
                              title={`Heute (${formatDateDE(todayIso)})`}
                            />
                          )}

                          {/* Original Ghost Bar when shifted */}
                          {!isOriginalView &&
                            showOriginalGhosts &&
                            datesChanged &&
                            origBar.visible && (
                              <div
                                className="absolute top-2.5 h-6 rounded-md border border-dashed border-slate-400 bg-slate-300/30 pointer-events-none"
                                style={{
                                  left: `${origBar.leftPct}%`,
                                  width: `${origBar.widthPct}%`
                                }}
                                title={`Original: ${formatDateDE(
                                  p.originalStartDate
                                )} – ${formatDateDE(p.originalEndDate)}`}
                              />
                            )}

                          {/* Active Gantt Bar */}
                          {activeBar.visible && (
                            <div
                              ref={(el) => {
                                if (el) barRefs.current.set(p.id, el);
                                else barRefs.current.delete(p.id);
                              }}
                              onPointerDown={(e) => {
                                if (!rowCanDrag || e.button !== 0 || !startDate || !endDate) {
                                  return;
                                }
                                const trackEl = e.currentTarget.parentElement;
                                if (!trackEl) return;
                                e.preventDefault();
                                setDragState({
                                  projectId: p.id,
                                  startClientX: e.clientX,
                                  trackWidth: Math.max(1, trackEl.getBoundingClientRect().width),
                                  origStart: startDate,
                                  origEnd: endDate,
                                  deltaDays: 0,
                                  previewStart: startDate,
                                  previewEnd: endDate
                                });
                              }}
                              className={`absolute top-2.5 h-6 rounded-md px-2 flex items-center gap-1.5 text-[10px] font-semibold text-white shadow-sm overflow-hidden select-none ${
                                isDraggingThis
                                  ? 'ring-2 ring-blue-500 opacity-90 z-30 cursor-grabbing'
                                  : rowCanDrag
                                  ? 'cursor-grab active:cursor-grabbing transition-all'
                                  : 'transition-all'
                              } ${
                                !isActive
                                  ? 'opacity-45 border border-dashed border-white/70'
                                  : ''
                              } ${
                                !isDraggingThis && (conflicts.length > 0 || govWarnings.length > 0)
                                  ? govWarnings.some((w) => w.severity === 'error')
                                    ? 'ring-2 ring-red-500 ring-offset-0'
                                    : 'ring-2 ring-amber-400 ring-offset-0'
                                  : ''
                              }`}
                              style={{
                                left: `${activeBar.leftPct}%`,
                                width: `${activeBar.widthPct}%`,
                                backgroundColor: layerCfg.color
                              }}
                              title={
                                rowCanDrag
                                  ? `${tooltipText}\n(Ziehen zum Verschieben)`
                                  : tooltipText
                              }
                            >
                              {activeBar.widthPct >= 9 && (
                                <span className="truncate">
                                  {p.key} · {p.effortDays} PT
                                </span>
                              )}
                            </div>
                          )}

                          {isDraggingThis && (
                            <div
                              className="absolute -top-4 z-40 px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-md pointer-events-none tabular-nums"
                              style={{ left: `${Math.min(78, Math.max(0, activeBar.leftPct))}%` }}
                            >
                              {formatDateDE(dragState.previewStart)} –{' '}
                              {formatDateDE(dragState.previewEnd)}
                              {dragState.deltaDays !== 0 && (
                                <span className="ml-1 text-blue-300">
                                  ({dragState.deltaDays > 0 ? '+' : ''}
                                  {dragState.deltaDays} T.)
                                </span>
                              )}
                            </div>
                          )}

                          {/* Hard Deadline Marker */}
                          {deadlineMarkerPct !== null && (
                            <div
                              className="absolute top-0 bottom-0 w-0.5 bg-red-600 z-10 pointer-events-none"
                              style={{ left: `${deadlineMarkerPct}%` }}
                              title={`Harte Frist${
                                p.deadlineLabel ? ` (${p.deadlineLabel})` : ''
                              }: ${formatDateDE(p.hardDeadline)}`}
                            >
                              <div className="w-2.5 h-2.5 bg-red-600 rotate-45 -ml-[4px] -mt-0.5 rounded-[1px]" />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
            </div>
          </div>
        </div>

        {/* Legend Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-3.5">
            {layers.map((layer) => (
              <span key={layer.id} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm inline-block"
                  style={{ backgroundColor: layer.color }}
                />
                {layer.shortLabel}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-2.5 rounded-sm border border-dashed border-slate-400 bg-slate-200/70 inline-block" />
              Original-Zeitraum
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2.5 rounded-sm bg-red-100 border border-red-300 inline-block" />
              Monat &gt; 100 % ausgelastet
            </span>
            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
              <AlertTriangle className="w-3 h-3" />
              Abhängigkeitskonflikt
            </span>
            <span className="inline-flex items-center gap-1 text-red-700 font-medium">
              <Flag className="w-3 h-3" />
              Harte Frist
            </span>
            {todayPct !== null && (
              <span className="inline-flex items-center gap-1.5 text-blue-700 font-medium">
                <span className="w-0.5 h-3 bg-blue-600 inline-block" />
                Heute ({formatDateDE(todayIso)})
              </span>
            )}
            {canDragBars ? (
              <span className="no-print inline-flex items-center gap-1 text-slate-500">
                ↔ Balken ziehen zum Verschieben
              </span>
            ) : (
              !isOriginalView &&
              Boolean(onUpdateDates) && (
                <span className="no-print inline-flex items-center gap-1 text-slate-400">
                  Für Drag &amp; Drop „Live-Simulation“ aktivieren
                </span>
              )
            )}
          </div>

          {unscheduledCount > 0 && (
            <button
              type="button"
              onClick={onOpenBacklog || onOpenPlanningView}
              className="no-print text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              +{unscheduledCount} ungeplante Backlog-Projekte →
            </button>
          )}
        </div>
      </section>

      {/* Stacked Capacity Chart */}
      <CapacityChart
        data={chartSeries}
        layers={layers}
        layerMix={layerMix}
        scenarioView={scenarioView}
        scopeLabel={scopeLabel}
        hasChanges={hasChanges}
        compareScenarioLabel={compareScenarioLabel}
        compareScenarioColor={compareScenarioColor}
        onOpenAutoLevel={onOpenAutoLevel}
      />
    </div>
  );
};
