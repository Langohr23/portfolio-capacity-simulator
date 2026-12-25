import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  GitFork,
  Sparkles,
  Upload
} from 'lucide-react';
import {
  LayerConfig,
  MonthBucket,
  PersonCapacity,
  Project,
  TeamCapacity
} from '../types/portfolio';
import {
  ValidatedAiPatchItem,
  applyAiPatchItems,
  parseAiPatchJson
} from '../utils/aiPatchImporter';
import {
  EffortCalcOptions,
  calculateMonthlySeries,
  computeKpis,
  detectDependencyConflicts,
  detectGovernanceWarnings
} from '../utils/capacityEngine';
import { formatDateDE } from '../utils/dateUtils';

interface AiPatchImportCardProps {
  projects: Project[];
  layers: LayerConfig[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  months: MonthBucket[];
  calcOptions?: EffortCalcOptions;
  scenariosCount: number;
  maxScenarios: number;
  onApply: (
    items: ValidatedAiPatchItem[],
    target: 'active' | 'new-variant',
    variantName?: string
  ) => void;
}

const STATUS_LABELS: Record<string, string> = {
  active: 'Aktiv',
  paused: 'Pausiert',
  stopped: 'Gestoppt',
  completed: 'Abgeschlossen'
};

export const AiPatchImportCard: React.FC<AiPatchImportCardProps> = ({
  projects,
  layers,
  teamCapacities,
  people,
  months,
  calcOptions,
  scenariosCount,
  maxScenarios,
  onApply
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawText, setRawText] = useState('');
  const [debouncedRawText, setDebouncedRawText] = useState('');
  const [variantName, setVariantName] = useState('KI-Vorschlag');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [parseTriggered, setParseTriggered] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedRawText(rawText);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [rawText]);

  const parseResult = useMemo(() => {
    if (!debouncedRawText.trim()) return null;
    return parseAiPatchJson(debouncedRawText, projects, layers);
  }, [debouncedRawText, projects, layers]);

  useEffect(() => {
    if (!parseResult) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(parseResult.items.map((item) => item.id)));
  }, [parseResult]);

  const selectedItems = useMemo(() => {
    if (!parseResult) return [];
    return parseResult.items.filter((item) => selectedIds.has(item.id));
  }, [parseResult, selectedIds]);

  const kpiComparison = useMemo(() => {
    if (!parseResult || parseResult.items.length === 0) return null;
    const beforeSeries = calculateMonthlySeries(
      projects,
      teamCapacities,
      months,
      'ALL',
      'ALL',
      'simulated',
      people,
      'ALL',
      'ALL',
      'ALL',
      layers,
      calcOptions
    );
    const originalSeries = calculateMonthlySeries(
      projects,
      teamCapacities,
      months,
      'ALL',
      'ALL',
      'original',
      people,
      'ALL',
      'ALL',
      'ALL',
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
      'ALL',
      'ALL',
      'ALL',
      'ALL',
      teamCapacities,
      detectGovernanceWarnings(projects, 'simulated')
    );

    const afterProjects = applyAiPatchItems(projects, selectedItems);
    const afterSeries = calculateMonthlySeries(
      afterProjects,
      teamCapacities,
      months,
      'ALL',
      'ALL',
      'simulated',
      people,
      'ALL',
      'ALL',
      'ALL',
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
      'ALL',
      'ALL',
      'ALL',
      'ALL',
      teamCapacities,
      detectGovernanceWarnings(afterProjects, 'simulated')
    );

    return { beforeKpis, afterKpis };
  }, [
    parseResult,
    selectedItems,
    projects,
    teamCapacities,
    months,
    people,
    layers,
    calcOptions
  ]);

  const handleFileChange = async (file: File) => {
    try {
      const text = await file.text();
      setRawText(text);
      setDebouncedRawText(text);
      setParseTriggered(true);
    } catch {
      // Ignore unreadable file
    }
  };

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApplyAndClear = (target: 'active' | 'new-variant') => {
    if (selectedItems.length === 0) return;
    onApply(
      selectedItems,
      target,
      target === 'new-variant' ? variantName.trim() || 'KI-Vorschlag' : undefined
    );
    setRawText('');
    setDebouncedRawText('');
    setParseTriggered(false);
  };

  const canCreateVariant =
    scenariosCount < maxScenarios && selectedItems.length > 0;

  return (
    <div className="lg:col-span-2 rounded-xl border border-indigo-200 bg-indigo-50/30 p-5 space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.txt,application/json,text/plain"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFileChange(file);
          e.target.value = '';
        }}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                KI-Vorschlag importieren (Round-Trip)
              </h3>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-indigo-100 text-indigo-800 border-indigo-200">
                JSON · Diff-Vorschau
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Fügen Sie den JSON-Vorschlag (oder die komplette Markdown-Antwort mit <code className="font-mono text-[11px]">```json</code>-Block) ein, um Änderungen gegen Pflichtprojekte und Fristen zu prüfen und als neue Szenario-Variante zu testen.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 text-xs font-semibold shrink-0 self-start"
        >
          <Upload className="w-3.5 h-3.5" />
          Datei laden (.json / .txt)
        </button>
      </div>

      {/* Input */}
      <textarea
        rows={5}
        value={rawText}
        onChange={(e) => {
          setRawText(e.target.value);
          setParseTriggered(true);
        }}
        placeholder={'[{ "key": "IT-104", "startDate": "2027-04-01", "endDate": "2027-06-30", "status": "active", "reason": "Entlastung Q1" }]'}
        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-[11px] text-slate-800 focus:outline-none focus:border-indigo-500"
      />

      {/* Validation & Preview */}
      {parseTriggered && parseResult && (
        <div className="space-y-3 text-xs">
          {parseResult.errors.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-1 text-red-800">
              {parseResult.errors.map((err, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          {parseResult.unknownKeys.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Unbekannte Ticket-Keys (übersprungen):{' '}
                <strong>{parseResult.unknownKeys.join(', ')}</strong>
              </span>
            </div>
          )}

          {parseResult.items.length === 0 && parseResult.errors.length === 0 && (
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-slate-600 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Keine wirksamen Änderungen im Vergleich zum aktuellen Stand erkannt.</span>
            </div>
          )}

          {parseResult.items.length > 0 && kpiComparison && (
            <>
              {/* KPI Diff Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    label: 'Überlast-Monate',
                    before: `${kpiComparison.beforeKpis.overloadedMonthsCount}`,
                    after: `${kpiComparison.afterKpis.overloadedMonthsCount}`,
                    better:
                      kpiComparison.afterKpis.overloadedMonthsCount <
                      kpiComparison.beforeKpis.overloadedMonthsCount
                  },
                  {
                    label: 'Peak-Auslastung',
                    before: `${kpiComparison.beforeKpis.maxUtilizationPct}%`,
                    after: `${kpiComparison.afterKpis.maxUtilizationPct}%`,
                    better:
                      kpiComparison.afterKpis.maxUtilizationPct <
                      kpiComparison.beforeKpis.maxUtilizationPct
                  },
                  {
                    label: `Freie Kap. ${kpiComparison.beforeKpis.quarterLabel}`,
                    before: `${kpiComparison.beforeKpis.freeQuarterCapacityPt} PT`,
                    after: `${kpiComparison.afterKpis.freeQuarterCapacityPt} PT`,
                    better:
                      kpiComparison.afterKpis.freeQuarterCapacityPt >
                      kpiComparison.beforeKpis.freeQuarterCapacityPt
                  },
                  {
                    label: 'Konflikte',
                    before: `${kpiComparison.beforeKpis.totalConflictsCount}`,
                    after: `${kpiComparison.afterKpis.totalConflictsCount}`,
                    better:
                      kpiComparison.afterKpis.totalConflictsCount <
                      kpiComparison.beforeKpis.totalConflictsCount
                  }
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {m.label}
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5 tabular-nums text-xs">
                      <span className="text-slate-400 line-through">
                        {m.before}
                      </span>
                      <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                      <span
                        className={`font-bold ${
                          m.better ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {m.after}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Diff Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2 px-3 w-8"></th>
                      <th className="py-2 px-3">Projekt</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Zeitraum (Alt → Neu)</th>
                      <th className="py-2 px-3">Begründung / Hinweise</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parseResult.items.map((item) => {
                      const checked = selectedIds.has(item.id);
                      return (
                        <tr
                          key={item.id}
                          className={checked ? 'bg-indigo-50/30' : 'opacity-60'}
                        >
                          <td className="py-2 px-3 align-top">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleItem(item.id)}
                              className="rounded border-slate-300 text-indigo-600 mt-0.5"
                            />
                          </td>
                          <td className="py-2 px-3 align-top">
                            <div className="font-mono text-[11px] font-bold text-slate-800">
                              {item.key}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                              {item.title}
                            </div>
                          </td>
                          <td className="py-2 px-3 align-top whitespace-nowrap">
                            {item.oldStatus === item.newStatus ? (
                              <span className="text-slate-600">
                                {STATUS_LABELS[item.newStatus] || item.newStatus}
                              </span>
                            ) : (
                              <span>
                                <span className="text-slate-400 line-through">
                                  {STATUS_LABELS[item.oldStatus] || item.oldStatus}
                                </span>{' '}
                                →{' '}
                                <strong className="text-slate-900">
                                  {STATUS_LABELS[item.newStatus] || item.newStatus}
                                </strong>
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 align-top whitespace-nowrap tabular-nums">
                            {item.oldStartDate === item.newStartDate &&
                            item.oldEndDate === item.newEndDate ? (
                              <span className="text-slate-600">
                                {item.newStartDate
                                  ? `${formatDateDE(item.newStartDate)} – ${formatDateDE(item.newEndDate)}`
                                  : 'Ungeplant'}
                              </span>
                            ) : (
                              <div className="space-y-0.5">
                                <div className="text-[11px] text-slate-400 line-through">
                                  {item.oldStartDate
                                    ? `${formatDateDE(item.oldStartDate)} – ${formatDateDE(item.oldEndDate)}`
                                    : 'Ungeplant'}
                                </div>
                                <div className="font-semibold text-slate-900">
                                  {item.newStartDate
                                    ? `${formatDateDE(item.newStartDate)} – ${formatDateDE(item.newEndDate)}`
                                    : 'Ungeplant'}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 align-top space-y-1">
                            {item.reason && (
                              <div className="text-[11px] text-slate-700">
                                {item.reason}
                              </div>
                            )}
                            {item.warnings.map((w, wi) => (
                              <div
                                key={wi}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold mr-1 ${
                                  item.exceedsHardDeadline
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                {w}
                              </div>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="ai-patch-variant-name"
                    className="text-[11px] font-semibold text-slate-600"
                  >
                    Varianten-Name:
                  </label>
                  <input
                    id="ai-patch-variant-name"
                    type="text"
                    value={variantName}
                    onChange={(e) => setVariantName(e.target.value)}
                    placeholder="KI-Vorschlag"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 w-40"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedItems.length === 0}
                    onClick={() => handleApplyAndClear('active')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-300 bg-white hover:bg-indigo-50 disabled:opacity-40 text-indigo-800 font-semibold"
                  >
                    <Check className="w-3.5 h-3.5" />
                    In aktives Szenario übernehmen ({selectedItems.length})
                  </button>
                  <button
                    type="button"
                    disabled={!canCreateVariant}
                    onClick={() => handleApplyAndClear('new-variant')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-semibold shadow-sm"
                  >
                    <GitFork className="w-3.5 h-3.5" />
                    Als neue Variante anlegen
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
