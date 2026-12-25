import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Plus,
  RotateCcw,
  Trash2
} from 'lucide-react';
import {
  LAYER_COLORS,
  LayerConfig,
  getLayerBadgeStyle
} from '../../types/portfolio';

interface LayersTabProps {
  draftLayers: LayerConfig[];
  projectCountByLayer: Record<string, number>;
  newLayerLabel: string;
  newLayerShortLabel: string;
  newLayerColor: string;
  onChangeNewLayerLabel: (value: string) => void;
  onChangeNewLayerShortLabel: (value: string) => void;
  onChangeNewLayerColor: (value: string) => void;
  onMoveLayer: (index: number, direction: -1 | 1) => void;
  onUpdateLayer: (layerId: string, patch: Partial<LayerConfig>) => void;
  onDeleteLayer: (layerId: string) => void;
  onAddLayer: () => void;
  onRestoreDefaultLayers: () => void;
}

export const LayersTab: React.FC<LayersTabProps> = ({
  draftLayers,
  projectCountByLayer,
  newLayerLabel,
  newLayerShortLabel,
  newLayerColor,
  onChangeNewLayerLabel,
  onChangeNewLayerShortLabel,
  onChangeNewLayerColor,
  onMoveLayer,
  onUpdateLayer,
  onDeleteLayer,
  onAddLayer,
  onRestoreDefaultLayers
}) => {
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
        <span>
          Die Reihenfolge steuert die <strong className="text-slate-800">Stapelreihenfolge im Kapazitäts-Chart</strong>, die Filter-Auswahl und die Gruppierung in der Präsentations-Gantt-Ansicht.
        </span>
        <button
          type="button"
          onClick={onRestoreDefaultLayers}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold shrink-0 transition-colors"
          title="Setzt Mandatory / Compliance, TechDebt, Grow, Transform und Run als Standard-Layer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
          Standard-Layer wiederherstellen
        </button>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-3 w-20">Reihenf.</th>
              <th className="py-2.5 px-3 min-w-[200px]">Layer-Name</th>
              <th className="py-2.5 px-3 min-w-[140px]">Kurzname</th>
              <th className="py-2.5 px-3 min-w-[175px]">Farbe</th>
              <th className="py-2.5 px-3 min-w-[140px]">Vorschau</th>
              <th className="py-2.5 px-3 w-28 text-center">Pflicht / Schutz</th>
              <th className="py-2.5 px-3 w-24 text-right">Projekte</th>
              <th className="py-2.5 px-3 w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {draftLayers.map((layer, idx) => {
              const count = projectCountByLayer[layer.id] || 0;
              const disableDelete = draftLayers.length <= 1;
              return (
                <tr key={layer.id} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveLayer(idx, -1)}
                        className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 text-slate-600"
                        title="Nach oben verschieben"
                        aria-label={`Layer ${layer.label} nach oben verschieben`}
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftLayers.length - 1}
                        onClick={() => onMoveLayer(idx, 1)}
                        className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 text-slate-600"
                        title="Nach unten verschieben"
                        aria-label={`Layer ${layer.label} nach unten verschieben`}
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="text"
                      value={layer.label}
                      onChange={(e) =>
                        onUpdateLayer(layer.id, {
                          label: e.target.value
                        })
                      }
                      className="w-full max-w-[240px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="text"
                      value={layer.shortLabel}
                      onChange={(e) =>
                        onUpdateLayer(layer.id, {
                          shortLabel: e.target.value
                        })
                      }
                      placeholder={layer.label}
                      className="w-full max-w-[160px] px-2.5 py-1 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={layer.color}
                        onChange={(e) =>
                          onUpdateLayer(layer.id, {
                            color: e.target.value
                          })
                        }
                        className="w-8 h-7 rounded border border-slate-300 cursor-pointer bg-white p-0.5 shrink-0"
                        title="Layer-Farbe wählen"
                      />
                      <div className="flex flex-wrap gap-1">
                        {LAYER_COLORS.slice(0, 6).map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              onUpdateLayer(layer.id, { color: hex })
                            }
                            className={`w-4 h-4 rounded-full border transition-transform ${
                              layer.color.toLowerCase() ===
                              hex.toLowerCase()
                                ? 'border-slate-900 scale-110'
                                : 'border-white shadow-sm'
                            }`}
                            style={{ backgroundColor: hex }}
                            title={hex}
                          />
                        ))}
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                      style={getLayerBadgeStyle(layer.color)}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: layer.color }}
                      />
                      {layer.shortLabel || layer.label || 'Layer'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <label
                      className="inline-flex items-center gap-1.5 cursor-pointer select-none"
                      title="Schützt Projekte dieses Layers vor versehentlichem Pausieren, Stoppen oder Verschieben (CAB-Override-Begründung erforderlich)"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(layer.isMandatory)}
                        onChange={(e) =>
                          onUpdateLayer(layer.id, {
                            isMandatory: e.target.checked
                          })
                        }
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-500"
                      />
                      <span
                        className={`text-[10px] font-semibold ${
                          layer.isMandatory
                            ? 'text-slate-900'
                            : 'text-slate-400'
                        }`}
                      >
                        {layer.isMandatory ? 'Pflicht' : 'Frei'}
                      </span>
                    </label>
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-700">
                    {count}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      disabled={disableDelete}
                      onClick={() => onDeleteLayer(layer.id)}
                      className={`p-1.5 rounded-lg ${
                        disableDelete
                          ? 'text-slate-300 cursor-not-allowed'
                          : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                      }`}
                      title={
                        disableDelete
                          ? 'Mindestens ein Projekt-Layer muss erhalten bleiben'
                          : count > 0
                          ? `Layer entfernen (${count} Projekt(e) werden beim Speichern dem ersten verbleibenden Layer zugeordnet)`
                          : 'Layer entfernen'
                      }
                      aria-label={`Layer ${layer.label} entfernen`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add Custom Layer */}
      <div className="flex flex-wrap items-center gap-2 pt-2">
        <input
          type="text"
          value={newLayerLabel}
          onChange={(e) => onChangeNewLayerLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onAddLayer();
          }}
          placeholder="Neuen Projekt-Layer hinzufügen (z. B. Innovation)..."
          className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
        />
        <input
          type="text"
          value={newLayerShortLabel}
          onChange={(e) => onChangeNewLayerShortLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onAddLayer();
          }}
          placeholder="Kurzname (optional)"
          className="w-40 px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
        />
        <input
          type="color"
          value={newLayerColor}
          onChange={(e) => onChangeNewLayerColor(e.target.value)}
          className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer bg-white p-0.5"
          title="Farbe wählen"
        />
        <button
          type="button"
          onClick={onAddLayer}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" />
          Layer ergänzen
        </button>
      </div>
    </>
  );
};
