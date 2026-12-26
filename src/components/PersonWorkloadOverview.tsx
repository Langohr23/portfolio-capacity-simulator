import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Palmtree,
  UserCheck,
  UserPlus,
  Users
} from 'lucide-react';
import {
  MonthBucket,
  PersonLoadSummary,
  ScenarioView,
  getPersonResourceType
} from '../types/portfolio';
import { formatDateDE } from '../utils/dateUtils';
import { aggregateMonthlyLoadsByQuarter } from '../utils/capacityEngine';
import { formatNumberDE, formatPeakPct, formatPt } from '../utils/formatters';

function pickPeakMonthKey(
  monthlyLoads: PersonLoadSummary['monthlyLoads'],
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

interface PersonWorkloadOverviewProps {
  summaries: PersonLoadSummary[];
  months: MonthBucket[];
  selectedPersonId: string;
  unassignedProjectsCount: number;
  scenarioView: ScenarioView;
  onSelectPerson: (personId: string) => void;
  onOpenPeopleModal: () => void;
  onEditPersonVacations?: (personId: string) => void;
  onOpenVacationsTab?: () => void;
  onClickMonthCell?: (
    personId: string,
    personName: string,
    monthKey: string
  ) => void;
  timeScale?: 'months' | 'quarters';
  onChangeTimeScale?: (scale: 'months' | 'quarters') => void;
  onScrollToTable?: () => void;
  embedded?: boolean;
}

export const PersonWorkloadOverview: React.FC<PersonWorkloadOverviewProps> = ({
  summaries,
  months,
  selectedPersonId,
  unassignedProjectsCount,
  scenarioView,
  onSelectPerson,
  onOpenPeopleModal,
  onEditPersonVacations,
  onOpenVacationsTab,
  onClickMonthCell,
  timeScale: controlledTimeScale,
  onChangeTimeScale,
  onScrollToTable,
  embedded = false
}) => {
  const [expanded, setExpanded] = useState(true);
  const [internalTimeScale, setInternalTimeScale] = useState<
    'months' | 'quarters'
  >('months');
  const timeScale = controlledTimeScale ?? internalTimeScale;
  const setTimeScale = (next: 'months' | 'quarters') => {
    setInternalTimeScale(next);
    onChangeTimeScale?.(next);
  };
  const isExpanded = embedded || expanded;

  const overloadedPeopleCount = summaries.filter(
    (s) => s.overloadedMonthsCount > 0
  ).length;
  const externalPeopleCount = summaries.filter(
    (s) => getPersonResourceType(s.person) === 'external'
  ).length;
  const contractWarningCount = summaries.filter(
    (s) => (s.afterContractEndMonthsCount ?? 0) > 0
  ).length;
  const peopleWithVacationCount = summaries.filter(
    (s) => (s.totalVacationPtInHorizon ?? 0) > 0
  ).length;
  const totalVacationPt = Math.round(
    summaries.reduce((sum, s) => sum + (s.totalVacationPtInHorizon ?? 0), 0) *
      10
  ) / 10;

  return (
    <section
      className={
        embedded
          ? ''
          : 'bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden'
      }
    >
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 flex-wrap">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-slate-900">
              Personen-Auslastung &amp; Spezialisten-Engpässe
            </h2>
            <span
              className="text-slate-400 hover:text-slate-600 cursor-help"
              title={`Monatliche Auslastung pro Einzelperson (${
                scenarioView === 'original'
                  ? 'Original CSV-Stand'
                  : 'Simuliertes Szenario'
              }) · Zeile anklicken zum Filtern.`}
            >
              <HelpCircle className="w-4 h-4" />
            </span>
            {summaries.length > 0 && (
              overloadedPeopleCount > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold">
                  <AlertTriangle className="w-3 h-3" />
                  {overloadedPeopleCount} von {summaries.length} Personen überlastet
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  Alle {summaries.length} Personen im grünen Bereich
                </span>
              )
            )}
            {externalPeopleCount > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold tabular-nums">
                {summaries.length - externalPeopleCount} Intern ·{' '}
                {externalPeopleCount} Extern
              </span>
            )}
            {contractWarningCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                <AlertTriangle className="w-3 h-3" />
                {contractWarningCount}× Einsatz nach Vertragsende
              </span>
            )}
            {totalVacationPt > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-semibold tabular-nums">
                <Palmtree className="w-3 h-3 text-sky-600" />
                {totalVacationPt} PT Urlaub ({peopleWithVacationCount} Pers.)
              </span>
            )}
            {unassignedProjectsCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onSelectPerson(
                    selectedPersonId === 'UNASSIGNED' ? 'ALL' : 'UNASSIGNED'
                  )
                }
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold transition-colors ${
                  selectedPersonId === 'UNASSIGNED'
                    ? 'bg-amber-600 border-amber-600 text-white'
                    : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                }`}
                title="Auf Projekte mit noch nicht zugewiesenem Aufwand filtern"
              >
                {unassignedProjectsCount} Projekte ohne/mit offener Zuweisung
              </button>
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
          {selectedPersonId !== 'ALL' && (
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
                onClick={() => onSelectPerson('ALL')}
                className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition-colors"
              >
                Personen-Filter aufheben
              </button>
            </>
          )}
          {onOpenVacationsTab && (
            <button
              type="button"
              onClick={onOpenVacationsTab}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold transition-colors"
            >
              <Palmtree className="w-3.5 h-3.5 text-sky-600" />
              Urlaube pflegen
            </button>
          )}
          <button
            type="button"
            onClick={onOpenPeopleModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5 text-slate-500" />
            Personen verwalten
          </button>
          {!embedded && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500"
              title={expanded ? 'Einklappen' : 'Ausklappen'}
              aria-label={expanded ? 'Einklappen' : 'Ausklappen'}
            >
              {expanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      {isExpanded && (
        summaries.length === 0 ? (
          <div className="px-5 py-7 text-center bg-slate-50/50">
            <p className="text-sm font-medium text-slate-700">
              Noch keine Personen für diesen Bereich angelegt.
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-xl mx-auto">
              Legen Sie Einzelpersonen mit individuellen Monats-Kapazitäten und Spezialthemen an, um Wissensmonopole und Engpässe auf Personenebene sichtbar zu machen.
            </p>
            <button
              type="button"
              onClick={onOpenPeopleModal}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Erste Person anlegen
            </button>
          </div>
        ) : (
          <>
            <div className="px-5 py-1.5 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Zeile klicken = Person filtern · Zelle klicken = Engpass-Details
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
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-50 border border-dashed border-rose-500" />
                  Nach Vertragsende
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2 px-4 min-w-[230px]">Person &amp; Spezialthemen</th>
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
                  const { person } = summary;
                  const isSelected = selectedPersonId === person.id;
                  const visibleSkills = person.skills.slice(0, 3);
                  const extraSkillsCount = Math.max(
                    0,
                    person.skills.length - visibleSkills.length
                  );

                  return (
                    <tr
                      key={person.id}
                      onClick={() =>
                        onSelectPerson(isSelected ? 'ALL' : person.id)
                      }
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-indigo-50/70 ring-1 ring-inset ring-indigo-300'
                          : summary.overloadedMonthsCount > 0
                          ? 'bg-red-50/20 hover:bg-red-50/40'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      {/* Person & Skills */}
                      <td className="py-2.5 px-4 align-middle">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-900">
                            {person.name}
                          </span>
                          {getPersonResourceType(person) === 'external' ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                              Extern
                              {person.vendor ? ` · ${person.vendor}` : ''}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                              Intern
                            </span>
                          )}
                          {isSelected && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-semibold">
                              <UserCheck className="w-2.5 h-2.5" />
                              Filter
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{person.teamName}</span>
                          <span>·</span>
                          <span className="tabular-nums font-medium text-slate-700">
                            {formatPt(summary.netCapacity)} Projekt/Mon.
                          </span>
                          {person.startDate &&
                            months[0] &&
                            person.startDate > months[0].startIso && (
                              <>
                                <span>·</span>
                                <span className="tabular-nums font-medium text-indigo-700">
                                  ab {formatDateDE(person.startDate)}
                                </span>
                              </>
                            )}
                          {person.capacityOverrides &&
                            Object.keys(person.capacityOverrides).length > 0 && (
                              <>
                                <span>·</span>
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-semibold tabular-nums"
                                  title="Monatliche Kapazitäts-Overrides gepflegt"
                                >
                                  {Object.keys(person.capacityOverrides).length}{' '}
                                  {Object.keys(person.capacityOverrides).length === 1
                                    ? 'Override'
                                    : 'Overrides'}
                                </span>
                              </>
                            )}
                          {getPersonResourceType(person) === 'external' &&
                            person.contractEndDate && (
                              <>
                                <span>·</span>
                                <span
                                  className={`tabular-nums font-medium ${
                                    (summary.afterContractEndMonthsCount ?? 0) > 0
                                      ? 'text-rose-700 font-semibold'
                                      : 'text-slate-600'
                                  }`}
                                >
                                  Vertrag bis {formatDateDE(person.contractEndDate)}
                                </span>
                              </>
                            )}
                          {(summary.totalVacationPtInHorizon ?? 0) > 0 && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-0.5 text-sky-700 font-semibold tabular-nums">
                                <Palmtree className="w-3 h-3" />
                                {summary.totalVacationPtInHorizon} PT Urlaub
                              </span>
                            </>
                          )}
                          {onEditPersonVacations && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditPersonVacations(person.id);
                              }}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 text-[10px] font-semibold transition-colors"
                              title={`Urlaube / Abwesenheiten für ${person.name} bearbeiten`}
                            >
                              <Palmtree className="w-2.5 h-2.5" />
                              <span className="hidden sm:inline">Urlaub</span>
                            </button>
                          )}
                        </div>
                        {visibleSkills.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {visibleSkills.map((skill) => (
                              <span
                                key={skill}
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium"
                              >
                                {skill}
                              </span>
                            ))}
                            {extraSkillsCount > 0 && (
                              <span className="text-[10px] text-slate-400 px-1">
                                +{extraSkillsCount}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Projects & Peak */}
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
                            Peak{' '}
                            {summary.maxUtilizationPct >= 999
                              ? '>999%'
                              : `${summary.maxUtilizationPct}%`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {summary.activeProjectsCount}{' '}
                          {summary.activeProjectsCount === 1 ? 'Projekt' : 'Projekte'}
                        </div>
                      </td>

                      {/* Monthly / Quarterly Heatmap */}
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
                            const hasAfterContractEnd = ql.monthKeys.some(
                              (mk) =>
                                summary.monthlyLoads.find(
                                  (ml) => ml.monthKey === mk
                                )?.afterContractEnd
                            );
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
                                        person.id,
                                        person.name,
                                        peakMk
                                      );
                                    }
                                  }}
                                  className={`w-full mx-auto rounded px-1 py-1 text-[10px] tabular-nums leading-none transition-transform hover:scale-105 hover:ring-2 hover:ring-indigo-400 ${cellClass} ${
                                    hasAfterContractEnd
                                      ? 'outline outline-2 outline-dashed outline-rose-500 -outline-offset-2'
                                      : hasVacation
                                      ? 'ring-1 ring-sky-300'
                                      : ''
                                  }`}
                                  title={`${person.name} · ${ql.label}: ${formatNumberDE(
                                    ql.demand
                                  )} / ${formatPt(ql.netCapacity)} (${formatPeakPct(
                                    ql.utilizationPct
                                  )})${
                                    hasVacation
                                      ? ` · Urlaub: −${formatPt(ql.vacationPt)}`
                                      : ''
                                  }${
                                    hasAfterContractEnd
                                      ? ` — ACHTUNG: Einsatz nach Vertragsende (${formatDateDE(
                                          person.contractEndDate
                                        )})`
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
                        const monthCap = ml.netCapacity ?? summary.netCapacity;
                        const baseCap = ml.baseNetCapacity ?? summary.netCapacity;
                        const vacPt = ml.vacationPt ?? 0;
                        const hasVacation = vacPt > 0;
                        const contractEndedIdle =
                          baseCap <= 0 &&
                          ml.demand <= 0 &&
                          getPersonResourceType(person) === 'external' &&
                          Boolean(person.contractEndDate);
                        const fullMonthVacationIdle =
                          hasVacation &&
                          monthCap <= 0 &&
                          ml.demand <= 0 &&
                          !contractEndedIdle;
                        let cellClass = contractEndedIdle
                          ? 'bg-slate-100/70 text-slate-300'
                          : fullMonthVacationIdle
                          ? 'bg-sky-50 text-sky-700 border border-sky-200 font-semibold'
                          : 'bg-slate-50 text-slate-400';
                        if (ml.demand > 0) {
                          if (ml.isOverloaded) {
                            cellClass = 'bg-red-100 text-red-800 font-bold';
                          } else if (ml.utilizationPct >= 80) {
                            cellClass = 'bg-amber-100 text-amber-900 font-semibold';
                          } else {
                            cellClass = 'bg-emerald-50 text-emerald-700 font-medium';
                          }
                        }

                        const text = fullMonthVacationIdle
                          ? 'Urlaub'
                          : ml.demand <= 0
                          ? '—'
                          : ml.utilizationPct >= 999
                          ? '>999'
                          : `${ml.utilizationPct}%`;

                        const ringClass = ml.afterContractEnd
                          ? 'outline outline-2 outline-dashed outline-rose-500 -outline-offset-2'
                          : hasVacation && !fullMonthVacationIdle
                          ? 'ring-1 ring-sky-300'
                          : '';

                        const vacTooltip = hasVacation
                          ? ` · Urlaub: −${formatPt(vacPt)} (Normal: ${formatPt(baseCap)} → ${formatPt(monthCap)} frei)`
                          : '';

                        return (
                          <td key={ml.monthKey} className="py-2 px-0.5 text-center align-middle">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onClickMonthCell?.(
                                  person.id,
                                  person.name,
                                  ml.monthKey
                                );
                              }}
                              className={`w-full mx-auto rounded px-1 py-1 text-[10px] tabular-nums leading-none transition-transform hover:scale-105 hover:ring-2 hover:ring-indigo-400 ${cellClass} ${ringClass}`}
                              title={`${person.name} · ${ml.label}: ${formatNumberDE(ml.demand)} / ${formatPt(monthCap)} (${formatPeakPct(ml.utilizationPct)})${vacTooltip}${
                                contractEndedIdle
                                  ? ` — Vertrag beendet (${formatDateDE(
                                      person.contractEndDate
                                    )})`
                                  : ml.afterContractEnd
                                  ? ` — ACHTUNG: Einsatz nach Vertragsende (${formatDateDE(
                                      person.contractEndDate
                                    )})`
                                  : ''
                              } — Klicken für Monats-Details`}
                            >
                              <div>{text}</div>
                              {hasVacation && (
                                <div className="mt-0.5 text-[8px] leading-none text-sky-700 font-semibold flex items-center justify-center gap-0.5">
                                  <Palmtree className="w-2 h-2 shrink-0" />
                                  <span>−{formatNumberDE(vacPt)}</span>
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
        )
      )}
    </section>
  );
};
