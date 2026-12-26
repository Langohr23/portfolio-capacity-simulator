import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Layers,
  Palmtree,
  Sliders
} from 'lucide-react';
import { MonthBucket, ScenarioView, TeamLoadSummary } from '../types/portfolio';
import { aggregateMonthlyLoadsByQuarter } from '../utils/capacityEngine';
import { formatNumberDE, formatPeakPct, formatPt } from '../utils/formatters';

function pickPeakMonthKey(
  monthlyLoads: TeamLoadSummary['monthlyLoads'],
  monthKeys: string[]
): string | undefined {
  let bestKey = monthKeys[0];
  let bestPct = -1;
  monthKeys.forEach((mk) => {
    const ml = monthlyLoads.find((item) => item.monthKey === mk);
    if (ml && ml.utilizationPct > bestPct) {
      bestPct = ml.utilizationPct;
      bestKey = mk;
    }
  });
  return bestKey;
}

interface TeamWorkloadOverviewProps {
  summaries: TeamLoadSummary[];
  months: MonthBucket[];
  selectedTeam: string;
  scenarioView: ScenarioView;
  onSelectTeam: (teamName: string) => void;
  onOpenTeamsConfig: () => void;
  onClickMonthCell?: (teamName: string, monthKey: string) => void;
  timeScale?: 'months' | 'quarters';
  onChangeTimeScale?: (scale: 'months' | 'quarters') => void;
  onScrollToTable?: () => void;
  embedded?: boolean;
}

export const TeamWorkloadOverview: React.FC<TeamWorkloadOverviewProps> = ({
  summaries,
  months,
  selectedTeam,
  scenarioView,
  onSelectTeam,
  onOpenTeamsConfig,
  onClickMonthCell,
  timeScale: controlledTimeScale,
  onChangeTimeScale,
  onScrollToTable,
  embedded = false
}) => {
  const [internalTimeScale, setInternalTimeScale] = useState<
    'months' | 'quarters'
  >('months');
  const timeScale = controlledTimeScale ?? internalTimeScale;
  const setTimeScale = (next: 'months' | 'quarters') => {
    setInternalTimeScale(next);
    onChangeTimeScale?.(next);
  };
  const overloadedCount = summaries.filter(
    (s) => s.overloadedMonthsCount > 0
  ).length;

  return (
    <section
      className={
        embedded
          ? ''
          : 'bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden'
      }
    >
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 flex-wrap">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-slate-900">
              Team-Auslastung &amp; Engpässe
            </h2>
            <span
              className="text-slate-400 hover:text-slate-600 cursor-help"
              title={`Monatliche Auslastung pro Team (${
                scenarioView === 'original'
                  ? 'Original CSV-Stand'
                  : 'Simuliertes Szenario'
              }) · Zeile anklicken zum Filtern, Monatszelle anklicken für Engpass-Details.`}
            >
              <HelpCircle className="w-4 h-4" />
            </span>
            {summaries.length > 0 &&
              (overloadedCount > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold">
                  <AlertTriangle className="w-3 h-3" />
                  {overloadedCount} von {summaries.length} Teams überlastet
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  Alle {summaries.length} Teams im grünen Bereich
                </span>
              ))}
          </div>
        </div>

        <div className="flex items-center gap-2 self-end lg:self-auto flex-wrap">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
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
          {selectedTeam !== 'ALL' && (
            <>
              {onScrollToTable && (
                <button
                  type="button"
                  onClick={onScrollToTable}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                >
                  ↑ Zur Tabelle
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectTeam('ALL')}
                className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors"
              >
                Team-Filter aufheben
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onOpenTeamsConfig}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
          >
            <Sliders className="w-3.5 h-3.5 text-slate-500" />
            Teams verwalten
          </button>
        </div>
      </div>

      {summaries.length === 0 ? (
        <div className="px-5 py-7 text-center bg-slate-50/50 space-y-2">
          <p className="text-xs text-slate-500">
            Keine Teams für die aktuelle Filterauswahl vorhanden.
          </p>
          <button
            type="button"
            onClick={onOpenTeamsConfig}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <Sliders className="w-3.5 h-3.5" />
            Teams verwalten
          </button>
        </div>
      ) : (
        <>
          <div className="px-5 py-1.5 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Zeile klicken = Team filtern · Zelle klicken = Engpass-Details
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-200" />
                &lt;80 %
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-100 border border-amber-200" />
                80–100 %
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-100 border border-red-200" />
                &gt;100 %
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-50 ring-1 ring-sky-300" />
                Urlaub
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2 px-4 min-w-[230px]">Team</th>
                <th className="py-2 px-3 w-28 text-right">Projekte / Peak</th>
                {timeScale === 'quarters'
                  ? aggregateMonthlyLoadsByQuarter(
                      summaries[0]?.monthlyLoads || [],
                      months
                    ).map((q) => (
                      <th
                        key={q.quarterKey}
                        className="py-2 px-1 text-center min-w-[74px]"
                        title={q.label}
                      >
                        {q.label}
                      </th>
                    ))
                  : months.map((m, idx) => (
                      <th
                        key={m.key}
                        className="py-2 px-1 text-center min-w-[46px]"
                        title={m.label}
                      >
                        {idx === 0 || m.month === 1 ? m.label : m.shortLabel}
                      </th>
                    ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summaries.map((summary) => {
                const isSelected = selectedTeam === summary.teamName;
                return (
                  <tr
                    key={summary.teamName}
                    onClick={() =>
                      onSelectTeam(isSelected ? 'ALL' : summary.teamName)
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 ring-1 ring-inset ring-blue-300'
                        : summary.overloadedMonthsCount > 0
                        ? 'bg-red-50/20 hover:bg-red-50/40'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 align-middle">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: summary.departmentColor }}
                          title={summary.departmentName || 'Ohne Abteilung'}
                        />
                        <span className="font-semibold text-slate-900">
                          {summary.teamName}
                        </span>
                        {isSelected && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-semibold">
                            Filter
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5 tabular-nums">
                        {summary.departmentName && (
                          <>
                            <span>{summary.departmentName}</span>
                            <span>·</span>
                          </>
                        )}
                        <span>{summary.peopleCount} Pers.</span>
                        <span>·</span>
                        <span className="font-medium text-slate-700">
                          {formatPt(summary.netCapacity)} Projekt/Mon.
                        </span>
                        {summary.totalVacationPtInHorizon > 0 && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5 text-sky-700 font-semibold tabular-nums">
                              <Palmtree className="w-3 h-3" />
                              {formatPt(summary.totalVacationPtInHorizon)} Urlaub
                            </span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right align-middle tabular-nums">
                      <div>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            summary.maxUtilizationPct > 100
                              ? 'bg-red-100 text-red-700'
                              : summary.maxUtilizationPct >= 80
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          Peak {formatPeakPct(summary.maxUtilizationPct)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {summary.activeProjectsCount}{' '}
                        {summary.activeProjectsCount === 1
                          ? 'Projekt'
                          : 'Projekte'}
                      </div>
                    </td>

                    {timeScale === 'quarters'
                      ? aggregateMonthlyLoadsByQuarter(
                          summary.monthlyLoads,
                          months
                        ).map((ql) => {
                          const hasVacation = ql.vacationPt > 0;
                          let cellClass = 'bg-slate-50 text-slate-400';
                          if (ql.demand > 0) {
                            if (ql.isOverloaded) {
                              cellClass = 'bg-red-100 text-red-800 font-bold';
                            } else if (ql.utilizationPct >= 80) {
                              cellClass =
                                'bg-amber-100 text-amber-900 font-semibold';
                            } else {
                              cellClass =
                                'bg-emerald-50 text-emerald-700 font-medium';
                            }
                          }
                          const text =
                            ql.demand <= 0
                              ? '—'
                              : ql.utilizationPct >= 999
                              ? '>999'
                              : `${ql.utilizationPct}%`;
                          const peakMk = pickPeakMonthKey(
                            summary.monthlyLoads,
                            ql.monthKeys
                          );
                          const peakMonthLabel = peakMk
                            ? months.find((m) => m.key === peakMk)?.label ||
                              peakMk
                            : '';
                          return (
                            <td
                              key={ql.quarterKey}
                              className="py-2 px-0.5 text-center align-middle"
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (peakMk) {
                                    onClickMonthCell?.(
                                      summary.teamName,
                                      peakMk
                                    );
                                  }
                                }}
                                className={`w-full mx-auto rounded px-1 py-1 text-[10px] tabular-nums leading-none transition-transform hover:scale-105 hover:ring-2 hover:ring-blue-400 ${cellClass} ${
                                  hasVacation ? 'ring-1 ring-sky-300' : ''
                                }`}
                                title={`${summary.teamName} · ${ql.label}: ${formatNumberDE(
                                  ql.demand
                                )} / ${formatPt(ql.netCapacity)} (${formatPeakPct(
                                  ql.utilizationPct
                                )})${
                                  hasVacation
                                    ? ` · Urlaub: −${formatPt(ql.vacationPt)}`
                                    : ''
                                }${
                                  peakMonthLabel
                                    ? ` · Klick: Engpass-Details für ${peakMonthLabel}`
                                    : ''
                                }`}
                              >
                                <div>{text}</div>
                                <div className="mt-0.5 text-[8px] text-slate-500">
                                  {formatNumberDE(ql.demand)}/{formatNumberDE(ql.netCapacity)}
                                </div>
                                {hasVacation && (
                                  <div className="mt-0.5 text-[8px] leading-none text-sky-700 font-semibold flex items-center justify-center gap-0.5">
                                    <Palmtree className="w-2 h-2 shrink-0" />
                                    <span>−{formatNumberDE(ql.vacationPt)}</span>
                                  </div>
                                )}
                              </button>
                            </td>
                          );
                        })
                      : summary.monthlyLoads.map((ml) => {
                      const hasVacation = ml.vacationPt > 0;
                      const fullMonthVacationIdle =
                        hasVacation && ml.netCapacity <= 0 && ml.demand <= 0;
                      let cellClass = fullMonthVacationIdle
                        ? 'bg-sky-50 text-sky-700 border border-sky-200 font-semibold'
                        : 'bg-slate-50 text-slate-400';
                      if (ml.demand > 0) {
                        if (ml.isOverloaded) {
                          cellClass = 'bg-red-100 text-red-800 font-bold';
                        } else if (ml.utilizationPct >= 80) {
                          cellClass =
                            'bg-amber-100 text-amber-900 font-semibold';
                        } else {
                          cellClass =
                            'bg-emerald-50 text-emerald-700 font-medium';
                        }
                      }

                      const text = fullMonthVacationIdle
                        ? 'Urlaub'
                        : ml.demand <= 0
                        ? '—'
                        : ml.utilizationPct >= 999
                        ? '>999'
                        : `${ml.utilizationPct}%`;

                      const ringClass =
                        hasVacation && !fullMonthVacationIdle
                          ? 'ring-1 ring-sky-300'
                          : '';
                      const vacTooltip = hasVacation
                        ? ` · Urlaub: −${formatPt(ml.vacationPt)} (Normal: ${formatPt(ml.baseNetCapacity)} → ${formatPt(ml.netCapacity)} frei)`
                        : '';

                      return (
                        <td
                          key={ml.monthKey}
                          className="py-2 px-0.5 text-center align-middle"
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onClickMonthCell?.(summary.teamName, ml.monthKey);
                            }}
                            className={`w-full mx-auto rounded px-1 py-1 text-[10px] tabular-nums leading-none transition-transform hover:scale-105 hover:ring-2 hover:ring-blue-400 ${cellClass} ${ringClass}`}
                            title={`${summary.teamName} · ${ml.label}: ${formatNumberDE(ml.demand)} / ${formatPt(ml.netCapacity)} (${formatPeakPct(ml.utilizationPct)})${vacTooltip} — Klicken für Monats-Details`}
                          >
                            <div>{text}</div>
                            {hasVacation && (
                              <div className="mt-0.5 text-[8px] leading-none text-sky-700 font-semibold flex items-center justify-center gap-0.5">
                                <Palmtree className="w-2 h-2 shrink-0" />
                                <span>−{formatNumberDE(ml.vacationPt)}</span>
                              </div>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </>
      )}
    </section>
  );
};
