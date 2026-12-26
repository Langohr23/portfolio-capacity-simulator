import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  GitCompare,
  Pencil,
  Trash2
} from 'lucide-react';
import { PortfolioKpis, ScenarioVariant } from '../types/portfolio';
import { MAX_SCENARIOS } from '../utils/scenarioHelpers';
import {
  formatEurDE,
  formatPeakPct,
  formatPt,
  formatSignedPt
} from '../utils/formatters';

export interface ScenarioComparisonRow {
  id: string;
  name: string;
  description?: string;
  color: string;
  isOriginal?: boolean;
  isActive: boolean;
  isCompared: boolean;
  kpis: PortfolioKpis;
  overridesCount: number;
}

interface ScenarioComparisonPanelProps {
  rows: ScenarioComparisonRow[];
  scenarios: ScenarioVariant[];
  onSelectScenario: (scenarioId: string) => void;
  onSelectOriginal: () => void;
  onToggleCompare: (scenarioId: string) => void;
  onCloneScenario: (sourceScenarioId: string) => void;
  onEditScenario: (scenarioId: string) => void;
  onDeleteScenario: (scenarioId: string) => void;
  embedded?: boolean;
}

export const ScenarioComparisonPanel: React.FC<ScenarioComparisonPanelProps> = ({
  rows,
  scenarios,
  onSelectScenario,
  onSelectOriginal,
  onToggleCompare,
  onCloneScenario,
  onEditScenario,
  onDeleteScenario,
  embedded = false
}) => {
  const [expanded, setExpanded] = useState(scenarios.length > 1);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const isExpanded = embedded || expanded;

  const canClone = scenarios.length < MAX_SCENARIOS;
  const showExternalBudget = rows.some((r) => r.kpis.hasExternalDayRates);
  const fmtEur = (val: number) => formatEurDE(val);

  return (
    <section
      className={
        embedded
          ? 'no-print'
          : 'no-print bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden'
      }
    >
      <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/70">
        {embedded ? (
          <div className="inline-flex items-center gap-2 text-left">
            <GitCompare className="w-4 h-4 text-violet-600" />
            <span className="text-sm font-bold text-slate-900">
              What-If-Szenario-Vergleich ({scenarios.length}{' '}
              {scenarios.length === 1 ? 'Variante' : 'Varianten'})
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-2 text-left"
          >
            <GitCompare className="w-4 h-4 text-violet-600" />
            <span className="text-sm font-bold text-slate-900">
              What-If-Szenario-Vergleich ({scenarios.length}{' '}
              {scenarios.length === 1 ? 'Variante' : 'Varianten'})
            </span>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canClone}
            onClick={() => {
              const active = rows.find((r) => !r.isOriginal && r.isActive);
              onCloneScenario(active?.id || scenarios[0]?.id);
              setExpanded(true);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-40 text-blue-700 text-xs font-semibold transition-colors"
            title={
              canClone
                ? 'Aktives Szenario als neue What-If-Variante klonen (z.B. Constrained / Accelerated)'
                : `Maximal ${MAX_SCENARIOS} Szenario-Varianten möglich`
            }
          >
            <Copy className="w-3 h-3" />
            Variante klonen
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2 px-4 min-w-[230px]">Szenario</th>
                <th className="py-2 px-3 text-right">Überlast / Peak</th>
                <th className="py-2 px-3 text-right">Freie Kap. Q+1</th>
                <th className="py-2 px-3 text-right">Paus. / Gestoppt</th>
                <th className="py-2 px-3 text-right">Konflikte / Gov.</th>
                {showExternalBudget && (
                  <th className="py-2 px-3 text-right">Ext. Budget</th>
                )}
                <th className="py-2 px-3 text-right">Änderungen</th>
                <th className="py-2 px-4 text-right min-w-[210px]">Aktionen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const overloaded = row.isOriginal
                  ? row.kpis.originalOverloadedMonthsCount
                  : row.kpis.overloadedMonthsCount;
                const peak = row.isOriginal
                  ? row.kpis.originalMaxUtilizationPct
                  : row.kpis.maxUtilizationPct;
                const freeQ = row.isOriginal
                  ? row.kpis.originalFreeQuarterCapacityPt
                  : row.kpis.freeQuarterCapacityPt;

                return (
                  <tr
                    key={row.id}
                    className={`transition-colors ${
                      row.isActive
                        ? 'bg-blue-50/45'
                        : row.isCompared
                        ? 'bg-violet-50/40'
                        : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="py-2.5 px-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: row.color }}
                          />
                          <span className="font-semibold text-slate-900">
                            {row.name}
                          </span>
                          {row.isActive && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold">
                              Aktiv
                            </span>
                          )}
                          {row.isCompared && (
                            <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 border border-violet-200 text-[10px] font-bold">
                              Chart-Vergleich
                            </span>
                          )}
                        </div>
                        {row.description && (
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-snug max-w-[320px] pl-[18px]">
                            {row.description}
                          </p>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right tabular-nums">
                      <span
                        className={`font-bold ${
                          overloaded > 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {overloaded} Mon.
                      </span>{' '}
                      <span className="text-slate-500">
                        ({formatPeakPct(peak)})
                      </span>
                    </td>

                    <td
                      className={`py-2.5 px-3 text-right tabular-nums font-semibold ${
                        freeQ < 0 ? 'text-red-600' : 'text-slate-800'
                      }`}
                    >
                      {formatSignedPt(freeQ, { unit: true })}
                    </td>

                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                      {row.isOriginal ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <>
                          {row.kpis.pausedProjectsCount} /{' '}
                          {row.kpis.stoppedProjectsCount}{' '}
                          <span className="text-slate-400">
                            ({formatPt(row.kpis.freedEffortPt)})
                          </span>
                        </>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right tabular-nums">
                      <span
                        className={
                          row.kpis.totalConflictsCount +
                            row.kpis.governanceWarningsCount >
                          0
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700'
                        }
                      >
                        {row.kpis.totalConflictsCount} /{' '}
                        {row.kpis.governanceWarningsCount}
                      </span>
                    </td>

                    {showExternalBudget && (
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {(() => {
                          const cost = row.isOriginal
                            ? row.kpis.originalExternalCostEur ?? 0
                            : row.kpis.externalCostEur ?? 0;
                          const delta =
                            (row.kpis.externalCostEur ?? 0) -
                            (row.kpis.originalExternalCostEur ?? 0);
                          return (
                            <div>
                              <span className="font-semibold text-amber-900">
                                {fmtEur(cost)}
                              </span>
                              {!row.isOriginal && delta !== 0 && (
                                <div
                                  className={`text-[10px] font-semibold ${
                                    delta < 0
                                      ? 'text-emerald-700'
                                      : 'text-rose-700'
                                  }`}
                                >
                                  {delta > 0 ? `+${fmtEur(delta)}` : fmtEur(delta)}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                    )}

                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                      {row.isOriginal ? (
                        <span className="text-slate-400">Basis</span>
                      ) : (
                        <>
                          {row.kpis.modifiedProjectsCount}
                          {row.overridesCount > 0 && (
                            <span className="ml-1 text-[10px] font-bold text-rose-600">
                              ({row.overridesCount} Ovr.)
                            </span>
                          )}
                        </>
                      )}
                    </td>

                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {!row.isActive && (
                          <button
                            type="button"
                            onClick={() =>
                              row.isOriginal
                                ? onSelectOriginal()
                                : onSelectScenario(row.id)
                            }
                            className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-blue-50 hover:text-blue-700 text-[11px] font-semibold text-slate-700"
                          >
                            Aktivieren
                          </button>
                        )}
                        {!row.isOriginal && !row.isActive && (
                          <button
                            type="button"
                            onClick={() => onToggleCompare(row.id)}
                            className={`px-2 py-1 rounded border text-[11px] font-semibold ${
                              row.isCompared
                                ? 'border-violet-300 bg-violet-100 text-violet-800'
                                : 'border-slate-200 bg-white hover:bg-violet-50 text-slate-600'
                            }`}
                            title="Bedarfslinie im Kapazitäts-Chart ein-/ausblenden"
                          >
                            {row.isCompared ? 'Ausblenden' : 'Vergleichen'}
                          </button>
                        )}
                        {!row.isOriginal && (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditScenario(row.id)}
                              className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-500"
                              title="Name & Beschreibung bearbeiten"
                              aria-label="Name & Beschreibung bearbeiten"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={!canClone}
                              onClick={() => onCloneScenario(row.id)}
                              className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 text-slate-500"
                              title="Klonen"
                              aria-label={`Variante ${row.name} klonen`}
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            {scenarios.length > 1 && (
                              confirmDeleteId === row.id ? (
                                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-rose-300 bg-rose-50 text-[10px]">
                                  <span className="font-semibold text-rose-800">
                                    Löschen?
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteId(null);
                                      onDeleteScenario(row.id);
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                                  >
                                    Ja
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-1 py-0.5 rounded hover:bg-rose-200 text-rose-800 font-semibold"
                                    aria-label="Löschen abbrechen"
                                  >
                                    ×
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(row.id)}
                                  className="p-1 rounded border border-slate-200 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600"
                                  title="Variante löschen"
                                  aria-label={`Variante ${row.name} löschen`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
