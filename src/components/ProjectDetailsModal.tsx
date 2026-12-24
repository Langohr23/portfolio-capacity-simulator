import React, { useEffect, useState } from 'react';
import { Flag, Info, Layers, Lock, MessageSquare, RotateCcw, Sliders, X } from 'lucide-react';
import {
  LayerConfig,
  PortfolioLayer,
  Project,
  getLayerBadgeStyle,
  resolveLayerConfig
} from '../types/portfolio';
import { formatDateDE } from '../utils/dateUtils';

export interface ProjectDetailsPatch {
  layer: PortfolioLayer;
  isMandatoryOverride: boolean | null;
  hardDeadline: string | null;
  deadlineLabel: string;
  exclusiveGroup: string | null;
  cabDecisionReason: string;
}

interface ProjectDetailsModalProps {
  isOpen: boolean;
  project: Project | null;
  layers: LayerConfig[];
  existingExclusiveGroups?: string[];
  onClose: () => void;
  onSave: (projectId: string, patch: ProjectDetailsPatch) => void;
}

export const ProjectDetailsModal: React.FC<ProjectDetailsModalProps> = ({
  isOpen,
  project,
  layers,
  existingExclusiveGroups = [],
  onClose,
  onSave
}) => {
  const [draftLayer, setDraftLayer] = useState<PortfolioLayer>('');
  const [draftMandatoryOverride, setDraftMandatoryOverride] = useState<
    'inherit' | 'mandatory' | 'free'
  >('inherit');
  const [draftHardDeadline, setDraftHardDeadline] = useState('');
  const [draftDeadlineLabel, setDraftDeadlineLabel] = useState('');
  const [draftExclusiveGroup, setDraftExclusiveGroup] = useState('');
  const [draftCabReason, setDraftCabReason] = useState('');

  useEffect(() => {
    if (isOpen && project) {
      setDraftLayer(project.layer);
      setDraftMandatoryOverride(
        project.isMandatoryOverride === true
          ? 'mandatory'
          : project.isMandatoryOverride === false
          ? 'free'
          : 'inherit'
      );
      setDraftHardDeadline(project.hardDeadline || '');
      setDraftDeadlineLabel(project.deadlineLabel || '');
      setDraftExclusiveGroup(project.exclusiveGroup || '');
      setDraftCabReason(project.cabDecisionReason || '');
    }
  }, [isOpen, project]);

  if (!isOpen || !project) return null;

  const activeLayerCfg = resolveLayerConfig(draftLayer || project.layer, layers);
  const origLayerCfg = resolveLayerConfig(project.originalLayer, layers);
  const layerDiffers = (draftLayer || project.layer) !== project.originalLayer;

  const handleRestoreOriginalLayer = () => {
    setDraftLayer(project.originalLayer);
  };

  const handleSave = () => {
    onSave(project.id, {
      layer: draftLayer || project.layer,
      isMandatoryOverride:
        draftMandatoryOverride === 'mandatory'
          ? true
          : draftMandatoryOverride === 'free'
          ? false
          : null,
      hardDeadline: draftHardDeadline.trim() || null,
      deadlineLabel: draftDeadlineLabel.trim(),
      exclusiveGroup: draftExclusiveGroup.trim() || null,
      cabDecisionReason: draftCabReason.trim()
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  {project.key}
                </span>
                <span
                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                  style={getLayerBadgeStyle(activeLayerCfg.color)}
                >
                  {activeLayerCfg.shortLabel}
                </span>
              </div>
              <h2 className="text-base font-bold text-slate-900 mt-1">
                {project.title}
              </h2>
              <p className="text-xs text-slate-500">
                Portfolio-Layer, Pflicht-Schutz &amp; CAB-Details pflegen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Dialog schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {/* Layer & Mandatory Protection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="details-layer-select"
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600"
                >
                  <Layers className="w-3.5 h-3.5 text-slate-500" />
                  Portfolio-Layer
                </label>
                {layerDiffers && (
                  <button
                    type="button"
                    onClick={handleRestoreOriginalLayer}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 hover:text-blue-700"
                    title={`Zurücksetzen auf Original-Layer „${origLayerCfg.label}“`}
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    Original ({origLayerCfg.shortLabel})
                  </button>
                )}
              </div>
              <select
                id="details-layer-select"
                value={draftLayer}
                onChange={(e) => setDraftLayer(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
              >
                {layers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="details-mandatory-select"
                className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600"
              >
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                Pflicht-Schutz (CAB)
              </label>
              <select
                id="details-mandatory-select"
                value={draftMandatoryOverride}
                onChange={(e) =>
                  setDraftMandatoryOverride(
                    e.target.value as 'inherit' | 'mandatory' | 'free'
                  )
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
              >
                <option value="inherit">
                  Vom Layer erben ({activeLayerCfg.isMandatory ? 'Pflicht' : 'Frei'})
                </option>
                <option value="mandatory">Immer Pflicht (geschützt)</option>
                <option value="free">Nicht geschützt (frei)</option>
              </select>
            </div>
          </div>

          {/* Hard Deadline & Exclusive Group */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <Flag className="w-3.5 h-3.5 text-slate-500" />
              Harte Frist &amp; Entweder-oder-Gruppe
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="details-deadline-date"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Harte Frist (optional)
                </label>
                <input
                  id="details-deadline-date"
                  type="date"
                  value={draftHardDeadline}
                  onChange={(e) => setDraftHardDeadline(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
                {draftHardDeadline && (
                  <p className="mt-1 text-[10px] text-slate-500">
                    Stichtag: {formatDateDE(draftHardDeadline)}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="details-deadline-label"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Frist-Label
                </label>
                <input
                  id="details-deadline-label"
                  type="text"
                  value={draftDeadlineLabel}
                  onChange={(e) => setDraftDeadlineLabel(e.target.value)}
                  placeholder="z.B. NIS2-Frist, EOS"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label
                  htmlFor="details-exclusive-group"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 mb-1"
                  title="Mutually Exclusive: Projekte mit demselben Gruppennamen schließen sich gegenseitig aus. Sobald zwei Projekte derselben Gruppe gleichzeitig aktiv sind, warnt der Simulator automatisch (z. B. Make vs. Buy oder Tool A vs. Tool B)."
                >
                  Entweder-oder-Gruppe
                  <Info className="w-3.5 h-3.5 text-slate-400 cursor-help" />
                </label>
                <input
                  id="details-exclusive-group"
                  type="text"
                  list="details-exclusive-groups-datalist"
                  value={draftExclusiveGroup}
                  onChange={(e) => setDraftExclusiveGroup(e.target.value)}
                  placeholder="z.B. KI-Fokus"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
                <p className="mt-1 text-[10px] text-slate-500">
                  Nur 1 Projekt je Gruppe aktiv (z. B. Make vs. Buy).
                </p>
                <datalist id="details-exclusive-groups-datalist">
                  {existingExclusiveGroups.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </div>
            </div>
          </div>

          {/* CAB Decision Reason */}
          <div className="space-y-1.5">
            <label
              htmlFor="details-cab-reason"
              className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600"
            >
              <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
              CAB-Begründung / Notiz
            </label>
            <textarea
              id="details-cab-reason"
              rows={3}
              value={draftCabReason}
              onChange={(e) => setDraftCabReason(e.target.value)}
              placeholder="Optionale Begründung für CAB-Protokoll & Jira-Übergabe..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            Speichern
          </button>
        </div>
      </div>
    </div>
  );
};
