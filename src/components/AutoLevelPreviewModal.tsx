import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  GitFork,
  Shield,
  Wand2,
  X
} from 'lucide-react';
import {
  LayerConfig,
  MonthBucket,
  PersonCapacity,
  PortfolioLayer,
  Project,
  ResourceTypeFilter,
  TeamCapacity
} from '../types/portfolio';
import {
  EffortCalcOptions,
  calculateMonthlySeries,
  computeKpis,
  detectDependencyConflicts,
  detectGovernanceWarnings
} from '../utils/capacityEngine';
import { formatDateDE } from '../utils/dateUtils';
import {
  LevelingProposal,
  applyLevelingProposals,
  computeAutoLevelingProposals
} from '../utils/levelingEngine';

interface AutoLevelPreviewModalProps {
  isOpen: boolean;
  projects: Project[];
  layers: LayerConfig[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  months: MonthBucket[];
  teamFilter: string;
  layerFilter: PortfolioLayer | 'ALL';
  personFilter: string;
  resourceTypeFilter: ResourceTypeFilter;
  departmentFilter: string;
  calcOptions?: EffortCalcOptions;
  scenariosCount: number;
  maxScenarios: number;
  activeScenarioName?: string;
  onClose: () => void;
  onApply: (
    proposals: LevelingProposal[],
    target: 'active' | 'new-variant',
    variantName?: string
  ) => void;
}

export const AutoLevelPreviewModal: React.FC<AutoLevelPreviewModalProps> = ({
  isOpen,
  projects,
  layers,
  teamCapacities,
  people,
  months,
  teamFilter,
  layerFilter,
  personFilter,
  resourceTypeFilter,
  departmentFilter,
  calcOptions,
  scenariosCount,
  maxScenarios,
  activeScenarioName,
  onClose,
  onApply
}) => {
  const [maxShiftMonths, setMaxShiftMonths] = useState<3 | 6 | 9 | 12>(6);
  const [maxUtilizationPct, setMaxUtilizationPct] = useState<100 | 90>(100);
  const [allowPauseFallback, setAllowPauseFallback] = useState(true);
  const [variantName, setVariantName] = useState('Entzerrung');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const result = useMemo(() => {
    if (!isOpen) return null;
    return computeAutoLevelingProposals({
      projects,
      teamCapacities,
      people,
      months,
      layers,
      teamFilter,
      layerFilter,
      personFilter,
      resourceTypeFilter,
      departmentFilter,
      calcOptions,
      options: {
        maxShiftMonths,
        maxUtilizationPct,
        allowPauseFallback
      }
    });
  }, [
    isOpen,
    projects,
    teamCapacities,
    people,
    months,
    layers,
    teamFilter,
    layerFilter,
    personFilter,
    resourceTypeFilter,
    departmentFilter,
    calcOptions,
    maxShiftMonths,
    maxUtilizationPct,
    allowPauseFallback
  ]);

  useEffect(() => {
    if (!isOpen || !result) return;
    setSelectedIds(new Set(result.proposals.map((p) => p.projectId)));
  }, [isOpen, result]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const selectedProposals = useMemo(() => {
    if (!result) return [];
    return result.proposals.filter((p) => selectedIds.has(p.projectId));
  }, [result, selectedIds]);

  const kpiComparison = useMemo(() => {
    if (!isOpen || !result) return null;

    const beforeSeries = calculateMonthlySeries(
      projects,
      teamCapacities,
      months,
      teamFilter,
      layerFilter,
      'simulated',
      people,
      personFilter,
      resourceTypeFilter,
      departmentFilter,
      layers,
      calcOptions
    );
    const originalSeries = calculateMonthlySeries(
      projects,
      teamCapacities,
      months,
      teamFilter,
      layerFilter,
      'original',
      people,
      personFilter,
      resourceTypeFilter,
      departmentFilter,
      layers,
      calcOptions
    );
    const beforeKpis = computeKpis(
      beforeSeries,
      originalSeries,
      projects,
      detectDependencyConflicts(projects, 'simulated'),
      months,
      people,
      teamFilter,
      personFilter,
      resourceTypeFilter,
      departmentFilter,
      teamCapacities,
      detectGovernanceWarnings(projects, 'simulated')
    );

    const afterProjects = applyLevelingProposals(projects, selectedProposals);
    const afterSeries = calculateMonthlySeries(
      afterProjects,
      teamCapacities,
      months,
      teamFilter,
      layerFilter,
      'simulated',
      people,
      personFilter,
      resourceTypeFilter,
      departmentFilter,
      layers,
      calcOptions
    );
    const afterKpis = computeKpis(
      afterSeries,
      originalSeries,
      afterProjects,
      detectDependencyConflicts(afterProjects, 'simulated'),
      months,
      people,
      teamFilter,
      personFilter,
      resourceTypeFilter,
      departmentFilter,
      teamCapacities,
      detectGovernanceWarnings(afterProjects, 'simulated')
    );

    return { beforeKpis, afterKpis };
  }, [
    isOpen,
    result,
    projects,
    selectedProposals,
    teamCapacities,
    months,
    teamFilter,
    layerFilter,
    people,
    personFilter,
    resourceTypeFilter,
    departmentFilter,
    layers,
    calcOptions
  ]);

  if (!isOpen || !result || !kpiComparison) return null;

  const canCreateVariant =
    scenariosCount < maxScenarios && selectedProposals.length > 0;

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const { beforeKpis, afterKpis } = kpiComparison;
  const overloadDiff =
    afterKpis.overloadedMonthsCount - beforeKpis.overloadedMonthsCount;
  const peakDiff = afterKpis.maxUtilizationPct - beforeKpis.maxUtilizationPct;
  const freeDiff =
    Math.round(
      (afterKpis.freeQuarterCapacityPt - beforeKpis.freeQuarterCapacityPt) * 10
    ) / 10;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <Wand2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Regelbasierter Engpass-Assistent
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Deterministische Entlastungsvorschläge nach niedrigstem Score — schützt Pflichtprojekte, harte Fristen und Abhängigkeiten.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
            title="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                Max. Verschiebung:
                <select
                  value={maxShiftMonths}
                  onChange={(e) =>
                    setMaxShiftMonths(Number(e.target.value) as 3 | 6 | 9 | 12)
                  }
                  className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                >
                  <option value={3}>3 Mon.</option>
                  <option value={6}>6 Mon.</option>
                  <option value={9}>9 Mon.</option>
                  <option value={12}>12 Mon.</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                Ziel-Auslastung:
                <select
                  value={maxUtilizationPct}
                  onChange={(e) =>
                    setMaxUtilizationPct(Number(e.target.value) as 100 | 90)
                  }
                  className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                >
                  <option value={100}>≤ 100 %</option>
                  <option value={90}>≤ 90 % (Puffer)</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allowPauseFallback}
                  onChange={(e) => setAllowPauseFallback(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Pausieren als Fallback erlauben
              </label>
            </div>

            {result.skippedProtectedCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-200/70 text-slate-700 text-[11px] font-semibold">
                <Shield className="w-3.5 h-3.5 text-slate-600" />
                {result.skippedProtectedCount} Pflichtprojekt
                {result.skippedProtectedCount === 1 ? '' : 'e'} geschützt
              </span>
            )}
          </div>

          {/* KPI Before / After Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Überlastete Monate (&gt;100%)
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                <span className="text-sm text-slate-400 line-through">
                  {beforeKpis.overloadedMonthsCount}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span
                  className={`text-xl font-bold ${
                    afterKpis.overloadedMonthsCount > 0
                      ? 'text-red-600'
                      : 'text-emerald-600'
                  }`}
                >
                  {afterKpis.overloadedMonthsCount}
                </span>
                {overloadDiff !== 0 && (
                  <span
                    className={`text-[11px] font-bold ${
                      overloadDiff < 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    ({overloadDiff > 0 ? `+${overloadDiff}` : overloadDiff})
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Peak-Auslastung
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                <span className="text-sm text-slate-400 line-through">
                  {beforeKpis.maxUtilizationPct}%
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span
                  className={`text-xl font-bold ${
                    afterKpis.maxUtilizationPct > 100
                      ? 'text-red-600'
                      : 'text-emerald-600'
                  }`}
                >
                  {afterKpis.maxUtilizationPct}%
                </span>
                {peakDiff !== 0 && (
                  <span
                    className={`text-[11px] font-bold ${
                      peakDiff < 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    ({peakDiff > 0 ? `+${peakDiff}` : peakDiff}%)
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Freie Kapazität {beforeKpis.quarterLabel}
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                <span className="text-sm text-slate-400 line-through">
                  {beforeKpis.freeQuarterCapacityPt} PT
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span
                  className={`text-xl font-bold ${
                    afterKpis.freeQuarterCapacityPt < 0
                      ? 'text-red-600'
                      : 'text-slate-900'
                  }`}
                >
                  {afterKpis.freeQuarterCapacityPt > 0
                    ? `+${afterKpis.freeQuarterCapacityPt}`
                    : afterKpis.freeQuarterCapacityPt}{' '}
                  PT
                </span>
                {freeDiff !== 0 && (
                  <span
                    className={`text-[11px] font-bold ${
                      freeDiff > 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    ({freeDiff > 0 ? `+${freeDiff}` : freeDiff})
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Proposals List */}
          {result.proposals.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-8 text-center space-y-2">
              {result.initialOverloadPt <= 0.1 ? (
                <>
                  <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                  <p className="font-semibold text-slate-800 text-sm">
                    Keine Überlast im gewählten Zielbereich (≤ {maxUtilizationPct} %).
                  </p>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-7 h-7 text-amber-500 mx-auto" />
                  <p className="font-semibold text-slate-800 text-sm">
                    Keine regelkonformen Maßnahmen gefunden.
                  </p>
                  <p className="text-slate-500">
                    Mögliche Gründe: Alle beteiligten Projekte sind Pflichtvorhaben, durch harte Fristen gesperrt oder als Blocker gebunden. Erhöhen Sie ggf. die maximale Verschiebung oder erlauben Sie das Pausieren.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Vorschläge ({selectedProposals.length} von{' '}
                  {result.proposals.length} ausgewählt)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        new Set(result.proposals.map((p) => p.projectId))
                      )
                    }
                    className="text-[11px] font-semibold text-indigo-700 hover:underline"
                  >
                    Alle auswählen
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="text-[11px] font-semibold text-slate-500 hover:underline"
                  >
                    Keine
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {result.proposals.map((prop) => {
                  const checked = selectedIds.has(prop.projectId);
                  return (
                    <label
                      key={prop.projectId}
                      className={`block rounded-xl border p-3.5 cursor-pointer transition-colors ${
                        checked
                          ? 'border-indigo-300 bg-indigo-50/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleId(prop.projectId)}
                          className="mt-0.5 rounded border-slate-300 text-indigo-600"
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                              {prop.key}
                            </span>
                            <span className="font-bold text-slate-900 truncate">
                              {prop.title}
                            </span>
                            <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold tabular-nums">
                              Score {prop.score ?? 0}
                            </span>
                            {prop.action === 'shift' ? (
                              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold tabular-nums">
                                +{prop.shiftDeltaMonths}M
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Pausieren
                              </span>
                            )}
                            <span className="ml-auto px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold tabular-nums">
                              −{prop.overloadReductionPt} PT Überlast
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 tabular-nums">
                            {prop.action === 'shift' &&
                            prop.newStartDate &&
                            prop.newEndDate ? (
                              <span>
                                {formatDateDE(prop.oldStartDate)} –{' '}
                                {formatDateDE(prop.oldEndDate)}{' '}
                                <ArrowRight className="w-3 h-3 inline mx-0.5 text-slate-400" />
                                <strong className="text-slate-900">
                                  {formatDateDE(prop.newStartDate)} –{' '}
                                  {formatDateDE(prop.newEndDate)}
                                </strong>
                              </span>
                            ) : (
                              <span>
                                Aktiv ({formatDateDE(prop.oldStartDate)} –{' '}
                                {formatDateDE(prop.oldEndDate)}) →{' '}
                                <strong className="text-amber-800">
                                  Pausiert
                                </strong>
                              </span>
                            )}
                            {prop.cascadedKeys.length > 0 && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-semibold">
                                <GitBranch className="w-3 h-3" />
                                Kaskade: {prop.cascadedKeys.join(', ')}
                              </span>
                            )}
                          </div>

                          <p className="text-[11px] text-slate-500">
                            {prop.reason}
                          </p>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              {result.projectedOverloadPt > 0.1 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Verbleibende Rest-Überlast: <strong>{result.projectedOverloadPt} PT</strong> (durch geschützte Pflichtprojekte, Fristen oder fehlende Ausweichmonate).
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <label
              htmlFor="auto-level-variant-name"
              className="text-[11px] font-semibold text-slate-600"
            >
              Varianten-Name:
            </label>
            <input
              id="auto-level-variant-name"
              type="text"
              value={variantName}
              onChange={(e) => setVariantName(e.target.value)}
              placeholder="Entzerrung"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 w-40"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold"
            >
              Abbrechen
            </button>
            <button
              type="button"
              disabled={selectedProposals.length === 0}
              onClick={() => onApply(selectedProposals, 'active')}
              className="px-3.5 py-2 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-40 disabled:cursor-not-allowed text-indigo-800 font-semibold"
              title={`Änderungen direkt in „${activeScenarioName || 'Simuliert'}“ übernehmen (mit Strg+Z rückgängig)`}
            >
              In aktives Szenario übernehmen
            </button>
            <button
              type="button"
              disabled={!canCreateVariant}
              onClick={() =>
                onApply(
                  selectedProposals,
                  'new-variant',
                  variantName.trim() || 'Entzerrung'
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold shadow-sm"
              title={
                scenariosCount >= maxScenarios
                  ? `Maximal ${maxScenarios} Szenario-Varianten erlaubt`
                  : 'Erzeugt eine neue Vergleichs-Variante ohne das aktive Szenario zu verändern'
              }
            >
              <GitFork className="w-3.5 h-3.5" />
              Als neue Variante anlegen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
