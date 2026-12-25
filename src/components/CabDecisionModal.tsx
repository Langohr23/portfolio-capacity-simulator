import React, { useEffect, useState } from 'react';
import { MessageSquare, ShieldAlert, X } from 'lucide-react';
import { Project } from '../types/portfolio';

interface CabDecisionModalProps {
  isOpen: boolean;
  project: Project | null;
  actionSummary: string;
  warningText?: string | null;
  requireReason: boolean;
  initialReason: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

const REASON_PRESETS = [
  'CAB-Beschluss: Priorisierung',
  'Spezialisten-Engpass',
  'Abhängigkeit / Zulieferung verzögert',
  'Vertrags-/Budgetfreigabe offen'
];

export const CabDecisionModal: React.FC<CabDecisionModalProps> = ({
  isOpen,
  project,
  actionSummary,
  warningText,
  requireReason,
  initialReason,
  onConfirm,
  onCancel
}) => {
  const [reason, setReason] = useState(initialReason);

  useEffect(() => {
    if (isOpen) {
      setReason(initialReason || '');
    }
  }, [isOpen, initialReason, project?.id]);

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

  if (!isOpen || !project) return null;

  const trimmed = reason.trim();
  const canConfirm = !requireReason || trimmed.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cab-decision-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                requireReason
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-blue-50 text-blue-600'
              }`}
            >
              {requireReason ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <MessageSquare className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                  {project.key}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  {requireReason
                    ? 'CAB-Override-Begründung erforderlich'
                    : 'CAB-Entscheidung / Begründung'}
                </span>
              </div>
              <h3
                id="cab-decision-modal-title"
                className="text-sm font-bold text-slate-900 mt-1"
              >
                {project.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Dialog schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">
            <span className="font-semibold text-slate-900">Aktion: </span>
            {actionSummary}
          </div>

          {warningText && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-rose-800 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed font-medium">{warningText}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="cab-decision-reason"
              className="block font-semibold text-slate-700 mb-1.5"
            >
              Begründung {requireReason ? '(Pflichtfeld)' : '(optional)'}
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {REASON_PRESETS.map((preset) => (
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
              id="cab-decision-reason"
              rows={3}
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                requireReason
                  ? 'Kurz begründen, warum dieses geschützte Vorhaben / diese Frist angepasst wird...'
                  : 'Optionale Notiz für CAB-Protokoll & Jira-Kommentar...'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
          >
            Abbrechen
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => onConfirm(trimmed)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold text-white shadow-sm disabled:opacity-40 disabled:cursor-not-allowed ${
              requireReason
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {requireReason ? 'Override bestätigen' : 'Speichern'}
          </button>
        </div>
      </div>
    </div>
  );
};
