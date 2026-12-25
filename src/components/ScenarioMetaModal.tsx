import React, { useEffect, useRef, useState } from 'react';
import { Copy, Pencil, X } from 'lucide-react';
import { ScenarioVariant } from '../types/portfolio';

const PRESET_VARIANT_NAMES = [
  'Constrained',
  'Accelerated',
  'Option B',
  'Option C'
];
const MAX_DESCRIPTION_LENGTH = 240;

interface ScenarioMetaModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  scenarios: ScenarioVariant[];
  initialSourceScenarioId?: string;
  editingScenario?: ScenarioVariant | null;
  onClose: () => void;
  onSubmitCreate: (
    sourceScenarioId: string,
    name: string,
    description: string
  ) => void;
  onSubmitEdit: (scenarioId: string, name: string, description: string) => void;
}

export const ScenarioMetaModal: React.FC<ScenarioMetaModalProps> = ({
  isOpen,
  mode,
  scenarios,
  initialSourceScenarioId,
  editingScenario,
  onClose,
  onSubmitCreate,
  onSubmitEdit
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sourceScenarioId, setSourceScenarioId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);

    if (mode === 'create') {
      const suggestedName =
        PRESET_VARIANT_NAMES.find(
          (candidate) =>
            !scenarios.some(
              (s) => s.name.trim().toLowerCase() === candidate.toLowerCase()
            )
        ) || `Variante ${scenarios.length + 1}`;
      setName(suggestedName);
      setDescription('');
      const fallbackSource =
        (initialSourceScenarioId &&
          scenarios.some((s) => s.id === initialSourceScenarioId) &&
          initialSourceScenarioId) ||
        scenarios[0]?.id ||
        '';
      setSourceScenarioId(fallbackSource);
    } else if (editingScenario) {
      setName(editingScenario.name);
      setDescription(editingScenario.description || '');
      setSourceScenarioId(editingScenario.id);
    }

    const raf = window.requestAnimationFrame(() => {
      nameInputRef.current?.focus();
      if (mode === 'create') {
        nameInputRef.current?.select();
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, mode, initialSourceScenarioId, editingScenario, scenarios]);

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

  if (!isOpen) return null;
  if (mode === 'edit' && !editingScenario) return null;

  const sourceScenario = scenarios.find((s) => s.id === sourceScenarioId);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Bitte einen Namen für die Variante eingeben.');
      nameInputRef.current?.focus();
      return;
    }

    const duplicate = scenarios.find(
      (s) =>
        s.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
        (mode === 'create' || s.id !== editingScenario?.id)
    );
    if (duplicate) {
      setError(`Eine Variante mit dem Namen „${trimmedName}“ existiert bereits.`);
      nameInputRef.current?.focus();
      return;
    }

    const trimmedDesc = description.trim();
    if (mode === 'create') {
      const targetSourceId = sourceScenarioId || scenarios[0]?.id;
      if (!targetSourceId) return;
      onSubmitCreate(targetSourceId, trimmedName, trimmedDesc);
    } else if (editingScenario) {
      onSubmitEdit(editingScenario.id, trimmedName, trimmedDesc);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scenario-meta-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                mode === 'create'
                  ? 'bg-blue-50 text-blue-600'
                  : 'bg-violet-50 text-violet-600'
              }`}
            >
              {mode === 'create' ? (
                <Copy className="w-4 h-4" />
              ) : (
                <Pencil className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2
                id="scenario-meta-modal-title"
                className="text-sm font-bold text-slate-900"
              >
                {mode === 'create'
                  ? 'Neue Szenario-Variante anlegen'
                  : 'Variante bearbeiten'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {mode === 'create'
                  ? 'Klont die Planungsänderungen der gewählten Basis-Variante.'
                  : 'Name und Kurzbeschreibung anpassen.'}
              </p>
            </div>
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

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto flex-1 space-y-4">
          {mode === 'create' && (
            <div>
              <label
                htmlFor="scenario-source-select"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Klonen von Basis-Variante
              </label>
              {scenarios.length > 1 ? (
                <select
                  id="scenario-source-select"
                  value={sourceScenarioId}
                  onChange={(e) => setSourceScenarioId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                >
                  {scenarios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: sourceScenario?.color || '#2563eb' }}
                  />
                  <span>
                    Basis: <strong>{sourceScenario?.name || 'Base Case'}</strong>
                  </span>
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="scenario-name-input"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Name <span className="text-rose-500">*</span>
            </label>
            <input
              ref={nameInputRef}
              id="scenario-name-input"
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="z. B. Fokus Compliance Q2"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="scenario-description-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Kurzbeschreibung{' '}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {description.length}/{MAX_DESCRIPTION_LENGTH}
              </span>
            </div>
            <textarea
              id="scenario-description-input"
              rows={3}
              maxLength={MAX_DESCRIPTION_LENGTH}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="z. B. Fokus auf Compliance & TechDebt ohne zusätzliche Externe"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500 resize-none"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Wird in der Vergleichstabelle und als Tooltip in der Kopfzeile angezeigt.
            </p>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
            >
              {mode === 'create' ? 'Variante anlegen' : 'Speichern'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
