import React from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Coins,
  GitBranch,
  PauseCircle
} from 'lucide-react';
import { PortfolioKpis, ScenarioView } from '../types/portfolio';
import {
  formatEurDE,
  formatNumberDE,
  formatPeakPct,
  formatPt,
  formatSignedPt
} from '../utils/formatters';

interface KpiCardsProps {
  kpis: PortfolioKpis;
  scenarioView: ScenarioView;
  compact?: boolean;
  onClickOverloaded?: () => void;
  onClickPaused?: () => void;
  onClickChanges?: () => void;
}

export const KpiCards: React.FC<KpiCardsProps> = ({
  kpis,
  scenarioView,
  compact = false,
  onClickOverloaded,
  onClickPaused,
  onClickChanges
}) => {
  const isOriginalView = scenarioView === 'original';
  const displayedOverload = isOriginalView
    ? kpis.originalOverloadedMonthsCount
    : kpis.overloadedMonthsCount;

  const overloadDelta =
    kpis.overloadedMonthsCount - kpis.originalOverloadedMonthsCount;

  const displayedFreeQuarter = isOriginalView
    ? kpis.originalFreeQuarterCapacityPt
    : kpis.freeQuarterCapacityPt;

  const quarterDelta =
    Math.round(
      (kpis.freeQuarterCapacityPt - kpis.originalFreeQuarterCapacityPt) * 10
    ) / 10;

  const showExternalBudget = Boolean(kpis.hasExternalDayRates);
  const displayedExtCost = isOriginalView
    ? kpis.originalExternalCostEur ?? 0
    : kpis.externalCostEur ?? 0;
  const extCostDelta =
    Math.round(
      ((kpis.externalCostEur ?? 0) - (kpis.originalExternalCostEur ?? 0))
    );
  const fmtEur = (val: number) => formatEurDE(val);
  const displayedPaused = isOriginalView
    ? kpis.originalPausedProjectsCount ?? 0
    : kpis.pausedProjectsCount;
  const displayedStopped = isOriginalView
    ? kpis.originalStoppedProjectsCount ?? 0
    : kpis.stoppedProjectsCount;
  const displayedModified = isOriginalView ? 0 : kpis.modifiedProjectsCount;

  const cardPad = compact ? 'p-3' : 'p-4';
  const iconSize = compact ? 'w-7 h-7' : 'w-8 h-8';
  const valSize = compact ? 'text-xl' : 'text-2xl';
  const mbHead = compact ? 'mb-1' : 'mb-2';
  const mtSub = compact ? 'mt-1 leading-snug' : 'mt-1.5 leading-snug';
  const interactiveCls =
    'cursor-pointer hover:shadow-md hover:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-400/50 transition-all text-left';

  const makeInteractiveProps = (handler?: () => void, title?: string) =>
    handler
      ? {
          role: 'button' as const,
          tabIndex: 0,
          title,
          onClick: handler,
          onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handler();
            }
          }
        }
      : {};

  const conflictsTooltipParts: string[] = [];
  if (kpis.totalConflictsCount > 0) {
    conflictsTooltipParts.push(
      `${kpis.totalConflictsCount} Abhängigkeits-Konflikt${
        kpis.totalConflictsCount > 1 ? 'e' : ''
      }`
    );
  }
  if (kpis.governanceWarningsCount > 0) {
    conflictsTooltipParts.push(
      `${kpis.governanceWarningsCount} Governance-Hinweis${
        kpis.governanceWarningsCount > 1 ? 'e' : ''
      }`
    );
  }
  const conflictsTooltip = conflictsTooltipParts.join(' · ');

  return (
    <div
      className={`grid grid-cols-1 sm:grid-cols-2 ${
        showExternalBudget ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
      } ${compact ? 'gap-3' : 'gap-4'}`}
    >
      {/* KPI 1: Überlastete Monate */}
      <div
        {...makeInteractiveProps(
          onClickOverloaded,
          'Klicken, um zum Kapazitäts-Chart zu springen'
        )}
        className={`rounded-xl border ${cardPad} bg-white shadow-sm ${
          displayedOverload > 0 ? 'border-red-200' : 'border-emerald-200'
        } ${onClickOverloaded ? interactiveCls : ''}`}
      >
        <div className={`flex items-center justify-between ${mbHead}`}>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Überlastete Monate
          </span>
          <div
            className={`${iconSize} rounded-lg flex items-center justify-center ${
              displayedOverload > 0
                ? 'bg-red-50 text-red-600'
                : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2.5">
          <span
            className={`${valSize} font-bold tabular-nums ${
              displayedOverload > 0 ? 'text-red-600' : 'text-emerald-600'
            }`}
          >
            {displayedOverload}
          </span>
          <span className="text-xs text-slate-500 tabular-nums">
            Peak{' '}
            {formatPeakPct(
              isOriginalView
                ? kpis.originalMaxUtilizationPct
                : kpis.maxUtilizationPct
            )}
          </span>
        </div>
        <p className={`${mtSub} text-xs text-slate-500 tabular-nums`}>
          {isOriginalView ? (
            'CSV-Ausgangsstand'
          ) : overloadDelta === 0 ? (
            `Unverändert ggü. Original (${kpis.originalOverloadedMonthsCount})`
          ) : overloadDelta < 0 ? (
            <span className="text-emerald-700 font-medium">
              {overloadDelta} Mon. weniger als Original (
              {kpis.originalOverloadedMonthsCount})
            </span>
          ) : (
            <span className="text-red-600 font-medium">
              +{overloadDelta} Mon. mehr als Original (
              {kpis.originalOverloadedMonthsCount})
            </span>
          )}
        </p>
      </div>

      {/* KPI 2: Freie Kapazität nächstes Quartal */}
      <div className={`rounded-xl border border-slate-200 ${cardPad} bg-white shadow-sm`}>
        <div className={`flex items-center justify-between ${mbHead}`}>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Freie Kapazität {kpis.quarterLabel}
          </span>
          <div className={`${iconSize} rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center`}>
            <BatteryCharging className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span
            className={`${valSize} font-bold tabular-nums ${
              displayedFreeQuarter < 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatSignedPt(displayedFreeQuarter, { unit: true })}
          </span>
          <span className="text-xs text-slate-500">{kpis.quarterRangeText}</span>
        </div>
        <p className={`${mtSub} text-xs text-slate-500 tabular-nums`}>
          {isOriginalView
            ? 'Verfügbarer Netto-Puffer im Quartal'
            : quarterDelta === 0
            ? `Original: ${formatPt(kpis.originalFreeQuarterCapacityPt)}`
            : quarterDelta > 0
            ? `${formatSignedPt(quarterDelta, { unit: true })} Entlastung ggü. Original`
            : `${formatSignedPt(quarterDelta, { unit: true })} Mehrbelastung ggü. Original`}
        </p>
      </div>

      {/* KPI 3: Pausierte / Gestoppte Projekte */}
      <div
        {...makeInteractiveProps(
          onClickPaused,
          'Klicken, um pausierte/gestoppte Projekte in der Tabelle zu filtern'
        )}
        className={`rounded-xl border border-slate-200 ${cardPad} bg-white shadow-sm ${
          onClickPaused ? interactiveCls : ''
        }`}
      >
        <div className={`flex items-center justify-between ${mbHead}`}>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Pausiert / Gestoppt
          </span>
          <div className={`${iconSize} rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center`}>
            <PauseCircle className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className={`${valSize} font-bold text-slate-900 tabular-nums`}>
            {displayedPaused}
          </span>
          {displayedStopped > 0 && (
            <span className="text-xs font-semibold text-rose-600 tabular-nums">
              · {displayedStopped} gestoppt
            </span>
          )}
          {!isOriginalView && (
            <span className="text-xs text-slate-500 tabular-nums">
              {formatNumberDE(kpis.freedEffortPt)} PT freigesetzt
            </span>
          )}
        </div>
        <p className={`${mtSub} text-xs text-slate-500`}>
          {isOriginalView
            ? displayedPaused === 0 && displayedStopped === 0
              ? 'Alle Initiativen im Ausgangsstand aktiv'
              : 'Status im CSV-Ausgangsstand'
            : kpis.pausedProjectsCount === 0 &&
              kpis.stoppedProjectsCount === 0 &&
              kpis.freedEffortPt === 0
            ? 'Alle eingeplanten Initiativen aktiv'
            : 'Entlastet Kapazität direkt im Chart'}
        </p>
      </div>

      {/* KPI 4: Änderungen & Abhängigkeitskonflikte */}
      <div
        {...makeInteractiveProps(
          onClickChanges,
          kpis.totalConflictsCount > 0 || kpis.governanceWarningsCount > 0
            ? 'Klicken, um Konflikte in der Tabelle zu filtern'
            : displayedModified > 0
            ? 'Klicken, um die Änderungs-Checkliste für Jira zu öffnen'
            : 'Keine offenen Änderungen oder Konflikte'
        )}
        className={`rounded-xl border ${cardPad} bg-white shadow-sm ${
          kpis.totalConflictsCount > 0 || kpis.governanceWarningsCount > 0
            ? 'border-amber-300'
            : 'border-slate-200'
        } ${onClickChanges ? interactiveCls : ''}`}
      >
        <div className={`flex items-center justify-between ${mbHead}`}>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Änderungen &amp; Konflikte
          </span>
          <div
            className={`${iconSize} rounded-lg flex items-center justify-center ${
              kpis.totalConflictsCount > 0 || kpis.governanceWarningsCount > 0
                ? 'bg-amber-50 text-amber-600'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            <GitBranch className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className={`${valSize} font-bold text-slate-900 tabular-nums`}>
            {displayedModified}
          </span>
          <span className="text-xs text-slate-500">
            {isOriginalView ? 'Im Ausgangsstand' : 'Simulierte Anpassungen'}
          </span>
        </div>
        <p
          className={`${mtSub} text-xs tabular-nums`}
          title={conflictsTooltip || undefined}
        >
          {kpis.totalConflictsCount === 0 &&
          kpis.governanceWarningsCount === 0 ? (
            <span className="text-emerald-700 font-medium">
              Keine Konflikte oder Fristverletzungen
            </span>
          ) : (
            <span className="text-amber-700 font-semibold">
              {kpis.totalConflictsCount > 0 &&
                (compact
                  ? `${kpis.totalConflictsCount} Abh.-Konflikt${
                      kpis.totalConflictsCount > 1 ? 'e' : ''
                    }`
                  : `${kpis.totalConflictsCount} Abhängigkeits-Konflikt${
                      kpis.totalConflictsCount > 1 ? 'e' : ''
                    }`)}
              {kpis.totalConflictsCount > 0 &&
                kpis.governanceWarningsCount > 0 &&
                ' · '}
              {kpis.governanceWarningsCount > 0 &&
                (compact
                  ? `${kpis.governanceWarningsCount} Gov.-Hinweis${
                      kpis.governanceWarningsCount > 1 ? 'e' : ''
                    }`
                  : `${kpis.governanceWarningsCount} Governance-Hinweis${
                      kpis.governanceWarningsCount > 1 ? 'e' : ''
                    }`)}
            </span>
          )}
        </p>
      </div>

      {/* KPI 5 (optional): Externes Budget */}
      {showExternalBudget && (
        <div className={`rounded-xl border border-amber-200 ${cardPad} bg-white shadow-sm`}>
          <div className={`flex items-center justify-between ${mbHead}`}>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Ext. Budget (Horizont)
            </span>
            <div className={`${iconSize} rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center`}>
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className={`${valSize} font-bold text-slate-900 tabular-nums`}>
              {fmtEur(displayedExtCost)}
            </span>
          </div>
          <p className={`${mtSub} text-xs text-slate-500 tabular-nums`}>
            {isOriginalView ? (
              'Aus Tagessätzen externer Personen'
            ) : extCostDelta === 0 ? (
              `Unverändert ggü. Original (${fmtEur(kpis.originalExternalCostEur ?? 0)})`
            ) : extCostDelta < 0 ? (
              <span className="text-emerald-700 font-medium">
                {fmtEur(extCostDelta)} ggü. Original
              </span>
            ) : (
              <span className="text-amber-700 font-medium">
                +{fmtEur(extCostDelta)} ggü. Original
              </span>
            )}
          </p>
        </div>
      )}
    </div>
  );
};
