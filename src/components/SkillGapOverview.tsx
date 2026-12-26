import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  UserX
} from 'lucide-react';
import { MonthBucket, SkillGapSummary } from '../types/portfolio';
import { aggregateMonthlyLoadsByQuarter } from '../utils/capacityEngine';
import { formatNumberDE, formatPeakPct, formatPt } from '../utils/formatters';

interface SkillGapOverviewProps {
  summaries: SkillGapSummary[];
  months: MonthBucket[];
  timeScale?: 'months' | 'quarters';
  onChangeTimeScale?: (scale: 'months' | 'quarters') => void;
  activeSkillQuery?: string;
  onSelectSkill?: (skill: string) => void;
  embedded?: boolean;
}

export const SkillGapOverview: React.FC<SkillGapOverviewProps> = ({
  summaries,
  months,
  timeScale: controlledTimeScale,
  onChangeTimeScale,
  activeSkillQuery = '',
  onSelectSkill,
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
  const [onlyRisks, setOnlyRisks] = useState(false);

  const visibleSummaries = onlyRisks
    ? summaries.filter(
        (s) =>
          s.isMissingSkill ||
          s.isSinglePointOfFailure ||
          s.overloadedMonthsCount > 0
      )
    : summaries;

  const missingCount = summaries.filter((s) => s.isMissingSkill).length;
  const spofCount = summaries.filter((s) => s.isSinglePointOfFailure).length;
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
          <div className="w-8 h-8 rounded-lg bg-fuchsia-50 text-fuchsia-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-slate-900">
              Skill-Pools &amp; Engpass-/SPOF-Analyse
            </h2>
            <span
              className="text-slate-400 hover:text-slate-600 cursor-help"
              title="Vergleicht den monatlichen Skill-Bedarf aus Projekten mit der verfügbaren Projekt-Kapazität der Mitarbeitenden mit diesem Skill. Markiert fehlende Skills (0 Pers.) und Single Points of Failure (1 Pers.)."
            >
              <HelpCircle className="w-4 h-4" />
            </span>
            {missingCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 border border-rose-200 text-rose-800 text-[11px] font-bold">
                <UserX className="w-3 h-3" />
                {missingCount} fehlend
              </span>
            )}
            {overloadedCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold">
                <AlertTriangle className="w-3 h-3" />
                {overloadedCount} überlastet
              </span>
            )}
            {spofCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                {spofCount} SPOF (1 Pers.)
              </span>
            )}
            {summaries.length > 0 &&
              missingCount === 0 &&
              overloadedCount === 0 &&
              spofCount === 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  Alle Skill-Pools breit aufgestellt
                </span>
              )}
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
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50">
            <input
              type="checkbox"
              checked={onlyRisks}
              onChange={(e) => setOnlyRisks(e.target.checked)}
              className="rounded border-slate-300 text-fuchsia-600"
            />
            Nur Risiken / SPOF
          </label>
        </div>
      </div>

      {visibleSummaries.length === 0 ? (
        <div className="px-5 py-8 text-center bg-slate-50/50 text-xs text-slate-500">
          {summaries.length === 0
            ? 'Noch keine Skills bei Personen oder Projekten gepflegt.'
            : 'Keine Skill-Risiken oder Single Points of Failure gefunden.'}
        </div>
      ) : (
        <>
          <div className="px-5 py-1.5 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              {onSelectSkill
                ? 'Zeile klicken = Projekte mit diesem Skill in der Tabelle filtern'
                : 'Auslastung pro Skill-Pool im gewählten Bereich'}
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
            </div>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2 px-4 min-w-[230px]">Skill / Risiko</th>
                <th className="py-2 px-3 w-28 text-right">Projekte / Peak</th>
                {timeScale === 'quarters'
                  ? aggregateMonthlyLoadsByQuarter(
                      visibleSummaries[0]?.monthlyLoads || [],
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
              {visibleSummaries.map((s) => {
                const isSelectedSkill =
                  Boolean(activeSkillQuery.trim()) &&
                  activeSkillQuery.trim().toLowerCase() ===
                    s.skill.trim().toLowerCase();
                return (
                <tr
                  key={s.skill}
                  onClick={
                    onSelectSkill ? () => onSelectSkill(s.skill) : undefined
                  }
                  title={
                    onSelectSkill
                      ? isSelectedSkill
                        ? `Skill-Filter „${s.skill}“ aufheben`
                        : `Projekte mit Skill „${s.skill}“ in der Tabelle filtern`
                      : undefined
                  }
                  className={`transition-colors ${
                    onSelectSkill ? 'cursor-pointer ' : ''
                  }${
                    isSelectedSkill
                      ? 'bg-fuchsia-50/80 ring-1 ring-inset ring-fuchsia-300'
                      : s.isMissingSkill
                      ? 'bg-rose-50/40 hover:bg-rose-50/70'
                      : s.overloadedMonthsCount > 0
                      ? 'bg-red-50/20 hover:bg-red-50/45'
                      : s.isSinglePointOfFailure
                      ? 'bg-amber-50/25 hover:bg-amber-50/55'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2.5 px-4 align-middle">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-slate-900">
                        {s.skill}
                      </span>
                      {isSelectedSkill && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-fuchsia-700 text-white text-[10px] font-semibold">
                          Filter
                        </span>
                      )}
                      {s.isMissingSkill && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold">
                          Fehlt (0 Pers.)
                        </span>
                      )}
                      {s.isSinglePointOfFailure && (
                        <span
                          className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold"
                          title="Nur 1 Person verfügt über diesen Skill"
                        >
                          SPOF
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {s.headcount} Pers. ({s.internalCount} Int. / {s.externalCount}{' '}
                      Ext.) · {formatPt(s.netCapacityPerMonth)}/Mon.
                      {s.peopleNames.length > 0 && (
                        <span className="text-slate-400">
                          {' '}
                          · {s.peopleNames.slice(0, 3).join(', ')}
                          {s.peopleNames.length > 3
                            ? ` +${s.peopleNames.length - 3}`
                            : ''}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right align-middle tabular-nums">
                    <div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          s.isMissingSkill || s.maxUtilizationPct > 100
                            ? 'bg-red-100 text-red-700'
                            : s.maxUtilizationPct >= 80
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        Peak {formatPeakPct(s.maxUtilizationPct)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {s.activeProjectsCount}{' '}
                      {s.activeProjectsCount === 1 ? 'Projekt' : 'Projekte'}
                    </div>
                  </td>
                  {timeScale === 'quarters'
                    ? aggregateMonthlyLoadsByQuarter(
                        s.monthlyLoads,
                        months
                      ).map((ql) => {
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
                        return (
                          <td
                            key={ql.quarterKey}
                            className="py-2 px-0.5 text-center align-middle"
                          >
                            <div
                              className={`mx-auto rounded px-1 py-1 text-[10px] tabular-nums leading-none ${cellClass}`}
                              title={`${s.skill} · ${ql.label}: ${formatNumberDE(ql.demand)} / ${formatPt(ql.netCapacity)} (${formatPeakPct(ql.utilizationPct)})`}
                            >
                              <div>{text}</div>
                              <div className="mt-0.5 text-[8px] text-slate-500">
                                {formatNumberDE(ql.demand)}/{formatNumberDE(ql.netCapacity)}
                              </div>
                            </div>
                          </td>
                        );
                      })
                    : s.monthlyLoads.map((ml) => {
                        let cellClass = 'bg-slate-50 text-slate-400';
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
                        const text =
                          ml.demand <= 0
                            ? '—'
                            : ml.utilizationPct >= 999
                            ? '>999'
                            : `${ml.utilizationPct}%`;
                        return (
                          <td
                            key={ml.monthKey}
                            className="py-2 px-0.5 text-center align-middle"
                          >
                            <div
                              className={`mx-auto rounded px-1 py-1 text-[10px] tabular-nums leading-none ${cellClass}`}
                              title={`${s.skill} · ${ml.label}: ${formatNumberDE(ml.demand)} / ${formatPt(ml.netCapacity)} (${formatPeakPct(ml.utilizationPct)})`}
                            >
                              {text}
                            </div>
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
