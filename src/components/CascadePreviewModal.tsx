import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Flag,
  GitBranch,
  Lock,
  ShieldAlert,
  X
} from 'lucide-react';
import { Project } from '../types/portfolio';
import {
  CascadePreviewResult,
  CascadeShiftMode
} from '../utils/dependencyEngine';
import { formatDateShortDE } from '../utils/dateUtils';

interface CascadePreviewModalProps {
  isOpen: boolean;
  rootProject: Project | null;
  rootActionLabel?: string;
  rootRequiresOverride?: boolean;
  rootWarningText?: string | null;
  preview: CascadePreviewResult | null;
  mode: CascadeShiftMode;
  onChangeMode: (mode: CascadeShiftMode) => void;
  onApplyAll: (overrideReason?: string) => void;
  onApplyRootOnly?: (overrideReason?: string) => void;
  onCancel: () => void;
}

const CASCADE_REASON_PRESETS = [
  'Kaskaden-Verschiebung nach Blocker-Änderung',
  'CAB-Beschluss: Priorisierung',
  'Abhängigkeit / Zulieferung verzögert'
];

export const CascadePreviewModal: React.FC<CascadePreviewModalProps> = ({
  isOpen,
  rootProject,
  rootActionLabel,
  rootRequiresOverride = false,
  rootWarningText,
  preview,
  mode,
  onChangeMode,
  onApplyAll,
  onApplyRootOnly,
  onCancel
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (isOpen) {
      setReason(rootProject?.cabDecisionReason || '');
    }
  }, [isOpen, rootProject?.id, rootProject?.cabDecisionReason]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen || !preview) return null;

  const requiresAllReason = rootRequiresOverride || preview.requiresOverride;
  const requiresRootReason = rootRequiresOverride;
  const trimmed = reason.trim();
  const canApplyAll = !requiresAllReason || trimmed.length > 0;
  const canApplyRoot = !requiresRootReason || trimmed.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cascade-preview-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
              <GitBranch className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="cascade-preview-modal-title"
                className="text-base font-bold text-slate-900"
              >
                Abhängigkeits-Kaskade prüfen
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {rootActionLabel ||
                  (rootProject
                    ? `Auslöser: ${rootProject.key} — ${rootProject.title}`
                    : 'Alle Terminkonflikte im Portfolio auflösen')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Dialog schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* Mode Switch */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="font-semibold text-slate-700">
              Verschiebe-Raster für Nachfolger:
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => onChangeMode('months')}
                className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                  mode === 'months'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monatsraster (+1M, +2M)
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('days')}
                className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                  mode === 'days'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Taggenau (Ende + 1 Tag)
              </button>
            </div>
          </div>

          {rootWarningText && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-800 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-medium leading-relaxed">{rootWarningText}</span>
            </div>
          )}

          {preview.cycles.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-amber-900 space-y-1">
              <div className="inline-flex items-center gap-1.5 font-bold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Zyklische Abhängigkeit erkannt (Endlosschleife automatisch gestoppt)
              </div>
              <div className="text-[11px] font-mono">
                {preview.cycles.map((c) => c.join(' → ')).join(' | ')}
              </div>
            </div>
          )}

          {/* Changes List */}
          {preview.changes.length === 0 ? (
            <div className="py-8 text-center text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Keine weiteren abhängigen Projekte müssen verschoben werden.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Betroffene Nachfolger ({preview.changes.length})</span>
                <span>Alter Zeitraum → Neuer Zeitraum</span>
              </div>
              <div className="divide-y divide-slate-100">
                {preview.changes.map((c) => (
                  <div
                    key={c.projectId}
                    className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                      c.exceedsHardDeadline || c.isMandatory
                        ? 'bg-rose-50/35'
                        : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                          {c.key}
                        </span>
                        <span className="font-semibold text-slate-900 truncate">
                          {c.title}
                        </span>
                        {c.isMandatory && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-800 text-[10px] font-semibold">
                            <Lock className="w-2.5 h-2.5" />
                            Pflicht
                          </span>
                        )}
                        {c.exceedsHardDeadline && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-red-100 border border-red-300 text-red-700 text-[10px] font-bold">
                            <Flag className="w-2.5 h-2.5" />
                            Frist überschritten ({formatDateShortDE(c.hardDeadline)})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Ausgelöst durch: {c.triggeredByKeys.join(', ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 tabular-nums shrink-0">
                      <span className="text-slate-500 line-through">
                        {formatDateShortDE(c.oldStartDate)} –{' '}
                        {formatDateShortDE(c.oldEndDate)}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-bold text-slate-900">
                        {formatDateShortDE(c.newStartDate)} –{' '}
                        {formatDateShortDE(c.newEndDate)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Optional/Required Override Reason */}
          {(requiresAllReason || requiresRootReason) && (
            <div className="space-y-2 pt-1">
              <label
                htmlFor="cascade-override-reason"
                className="block font-semibold text-slate-800"
              >
                CAB-Override-Begründung (Pflichtfeld, da Pflichtvorhaben / harte Frist betroffen)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CASCADE_REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setReason((prev) =>
                        prev.trim() ? `${prev.trim()} · ${preset}` : preset
                      )
                    }
                    className="px-2 py-1 rounded-full border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-800 text-[11px] font-medium text-slate-600 transition-colors"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
              <textarea
                id="cascade-override-reason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Kurz begründen, warum diese Verschiebung / Kaskade durchgeführt wird..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
          >
            Abbrechen
          </button>
          {onApplyRootOnly && rootProject && (
            <button
              type="button"
              disabled={!canApplyRoot}
              onClick={() => onApplyRootOnly(trimmed || undefined)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-xs font-semibold text-slate-800"
            >
              Nur {rootProject.key} verschieben
            </button>
          )}
          <button
            type="button"
            disabled={!canApplyAll || preview.changes.length === 0}
            onClick={() => onApplyAll(trimmed || undefined)}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-xs font-semibold text-white shadow-sm"
          >
            {preview.changes.length === 1
              ? '1 Nachfolger mitverschieben'
              : `Alle ${preview.changes.length} Nachfolger mitverschieben`}
          </button>
        </div>
      </div>
    </div>
  );
};
