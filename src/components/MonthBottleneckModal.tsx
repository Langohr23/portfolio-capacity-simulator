import React, { useEffect } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Palmtree,
  Pause,
  Sliders,
  X
} from 'lucide-react';
import {
  LayerConfig,
  MonthProjectBreakdown,
  Project,
  ScenarioView,
  getLayerBadgeStyle,
  resolveLayerConfig
} from '../types/portfolio';
import { round1 } from '../utils/capacityEngine';
import { formatDateShortDE } from '../utils/dateUtils';
import { formatPeakPct, formatPt } from '../utils/formatters';
import { ProjectDrawerTab } from './ProjectDetailDrawer';

interface MonthBottleneckModalProps {
  isOpen: boolean;
  breakdown: MonthProjectBreakdown | null;
  layers: LayerConfig[];
  scenarioView: ScenarioView;
  onClose: () => void;
  onShiftMonths: (projectId: string, delta: number) => void;
  onPauseProject: (projectId: string) => void;
  onOpenProjectDrawer: (project: Project, tab?: ProjectDrawerTab) => void;
}

export const MonthBottleneckModal: React.FC<MonthBottleneckModalProps> = ({
  isOpen,
  breakdown,
  layers,
  scenarioView,
  onClose,
  onShiftMonths,
  onPauseProject,
  onOpenProjectDrawer
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !breakdown) return null;

  const isOriginal = scenarioView === 'original';
  const freePt = round1(breakdown.netCapacity - breakdown.totalDemand);

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bottleneck-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
              <h2
                id="bottleneck-modal-title"
                className="text-sm sm:text-base font-bold text-slate-900"
              >
                {breakdown.scopeLabel} · {breakdown.monthBucket.label}
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                  breakdown.isOverloaded
                    ? 'bg-red-100 text-red-700'
                    : breakdown.utilizationPct >= 80
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {breakdown.isOverloaded && (
                  <AlertTriangle className="w-3 h-3" />
                )}
                {formatPeakPct(breakdown.utilizationPct)}{' '}
                Auslastung
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Beitragende aktive Projekte sortiert nach Monatsaufwand (
              {isOriginal ? 'Original' : 'Simuliertes Szenario'}).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Dialog schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-[11px] text-slate-500">Gesamtbedarf</div>
            <div className="text-sm font-bold text-slate-900">
              {formatPt(breakdown.totalDemand)}
            </div>
          </div>
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-[11px] text-slate-500">Projekt-Kapazität</div>
            <div className="text-sm font-bold text-slate-900">
              {formatPt(breakdown.netCapacity)}
            </div>
            {breakdown.vacationPt > 0 && (
              <div className="text-[10px] text-sky-700 font-semibold">
                Normal: {formatPt(breakdown.baseNetCapacity)}
              </div>
            )}
          </div>
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-[11px] text-slate-500 flex items-center gap-1">
              <Palmtree className="w-3 h-3 text-sky-600" />
              Urlaube
            </div>
            <div
              className={`text-sm font-bold ${
                breakdown.vacationPt > 0 ? 'text-sky-700' : 'text-slate-400'
              }`}
            >
              {breakdown.vacationPt > 0
                ? `−${formatPt(breakdown.vacationPt)}`
                : '0 PT'}
            </div>
          </div>
          <div
            className={`rounded-lg border px-3 py-2 ${
              breakdown.isOverloaded
                ? 'bg-red-50 border-red-200'
                : 'bg-emerald-50 border-emerald-200'
            }`}
          >
            <div
              className={`text-[11px] ${
                breakdown.isOverloaded ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {breakdown.isOverloaded ? 'Überlastung' : 'Freie Kapazität'}
            </div>
            <div
              className={`text-sm font-bold ${
                breakdown.isOverloaded ? 'text-red-700' : 'text-emerald-800'
              }`}
            >
              {breakdown.isOverloaded
                ? `+${breakdown.overloadDelta} PT`
                : `+${Math.max(0, freePt)} PT`}
            </div>
          </div>
        </div>

        {/* Project List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {breakdown.items.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-500">
              Keine aktiven Projekte tragen in {breakdown.monthBucket.label} zu diesem Scope bei.
            </div>
          ) : (
            breakdown.items.map((item) => {
              const p = item.project;
              const layerCfg = resolveLayerConfig(
                isOriginal ? p.originalLayer : p.layer,
                layers
              );
              const startD = isOriginal ? p.originalStartDate : p.startDate;
              const endD = isOriginal ? p.originalEndDate : p.endDate;
              const canEdit = !isOriginal && p.status !== 'completed';

              return (
                <div
                  key={p.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-bold text-slate-700">
                        {p.key}
                      </span>
                      {p.isWhatIf && (
                        <span className="px-1.5 py-0.5 rounded bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200 text-[10px] font-bold">
                          What-If
                        </span>
                      )}
                      <span
                        className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold border"
                        style={getLayerBadgeStyle(layerCfg.color)}
                      >
                        {layerCfg.shortLabel}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateShortDE(startD)} – {formatDateShortDE(endD)}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {p.title}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 max-w-[200px] rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, item.shareOfDemandPct)}%`,
                            backgroundColor: layerCfg.color
                          }}
                        />
                      </div>
                      <span className="text-[10px] text-slate-500 tabular-nums">
                        {item.shareOfDemandPct}% des Monatsbedarfs
                        {breakdown.netCapacity > 0
                          ? ` (${item.shareOfCapacityPct}% der Kapazität)`
                          : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right tabular-nums mr-1">
                      <div className="text-xs font-bold text-slate-900">
                        {item.monthEffortPt} PT
                      </div>
                      <div className="text-[10px] text-slate-400">
                        von {item.totalApplicableEffortPt} PT
                      </div>
                    </div>

                    {canEdit && (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onShiftMonths(p.id, -1)}
                          className="inline-flex items-center px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10px] font-semibold text-slate-700"
                          title="1 Monat vorziehen"
                        >
                          <ChevronLeft className="w-3 h-3" />
                          1M
                        </button>
                        <button
                          type="button"
                          onClick={() => onShiftMonths(p.id, 1)}
                          className="inline-flex items-center px-1.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[10px] font-semibold text-slate-700"
                          title="1 Monat nach hinten schieben"
                        >
                          1M
                          <ChevronRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPauseProject(p.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 text-[10px] font-semibold text-amber-800"
                          title="Projekt pausieren"
                        >
                          <Pause className="w-3 h-3" />
                          Pause
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProjectDrawer(p, 'resources');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-blue-50 hover:text-blue-700 text-[10px] font-semibold text-slate-600"
                      title="Projekt-Details öffnen"
                    >
                      <Sliders className="w-3 h-3" />
                      Details
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>
            {breakdown.items.length}{' '}
            {breakdown.items.length === 1 ? 'Projekt' : 'Projekte'} aktiv in{' '}
            {breakdown.monthBucket.label}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold"
          >
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
};
