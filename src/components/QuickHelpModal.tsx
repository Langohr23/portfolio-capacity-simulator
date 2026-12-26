import React, { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  Flag,
  HelpCircle,
  Keyboard,
  Lock,
  Palmtree,
  Presentation,
  Sliders,
  Sparkles,
  X
} from 'lucide-react';

interface QuickHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QuickHelpModal: React.FC<QuickHelpModalProps> = ({
  isOpen,
  onClose
}) => {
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

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-help-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="quick-help-modal-title"
                className="text-base font-bold text-slate-900"
              >
                Kurzhilfe, Workflow &amp; Legende
              </h2>
              <p className="text-xs text-slate-500">
                100% lokal im Browser · Read-Only gegenüber Jira
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Kurzhilfe schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
          {/* Section 1: 5-Step Workflow */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Empfohlener Arbeitsablauf in 5 Schritten
            </h3>
            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <div>
                  <div className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500" />
                    Daten laden
                  </div>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    Demo testen oder Jira-Structure-CSV importieren (ab Zyklus 2 im Modus <strong>Delta-Merge</strong>).
                  </p>
                </div>
              </li>

              <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <div className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                    Organisation &amp; Kapazitäten
                  </div>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    Abteilungen, Teams, Personen, Urlaube, Feiertage und Layer pflegen &amp; als JSON-Vorlage sichern.
                  </p>
                </div>
              </li>

              <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <div>
                  <div className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
                    Projekte &amp; Kapazitäten prüfen
                  </div>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    KPI-Karten, Projekt-Tabelle, Balken im Chart und Heatmap-Zellen anklicken, um Engpässe zu öffnen.
                  </p>
                </div>
              </li>

              <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  4
                </span>
                <div>
                  <div className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-fuchsia-600" />
                    Szenarien simulieren
                  </div>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    Varianten klonen (<code>+ Variante</code>), Termine/Status anpassen, Engpass-Assistent oder KI-Round-Trip nutzen.
                  </p>
                </div>
              </li>

              <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start gap-2.5 sm:col-span-2">
                <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  5
                </span>
                <div>
                  <div className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <Presentation className="w-3.5 h-3.5 text-violet-600" />
                    Präsentieren &amp; nach Jira übertragen
                  </div>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    In <strong>Präsentation</strong> (Fokus-Modus, Live-Simulation, PDF-Druck) entscheiden und im Reiter <strong>Änderungen</strong> per Checkliste, Jira-Kommentar &amp; CAB-Protokoll (MD) abschließen.
                  </p>
                </div>
              </li>
            </ol>
          </section>

          {/* Section 2: Keyboard Shortcuts */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 inline-flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5 text-slate-500" />
              Tastenkürzel
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-slate-700">Rückgängig</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[10px] font-semibold text-slate-800">
                  Strg+Z
                </kbd>
              </div>
              <div className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-slate-700">Wiederholen</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[10px] font-semibold text-slate-800">
                  Strg+Y
                </kbd>
              </div>
              <div className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-slate-700">Dialog / Panel schließen</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[10px] font-semibold text-slate-800">
                  Esc
                </kbd>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Alternativ funktioniert auch <kbd className="px-1 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[10px]">Strg+Umschalt+Z</kbd> zum Wiederholen.
            </p>
          </section>

          {/* Section 3: Color & Icon Legend */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Farb- &amp; Symbol-Legende
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                <span className="inline-flex items-center justify-center w-12 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200 shrink-0">
                  &lt; 80 %
                </span>
                <span className="text-slate-700">Im grünen Bereich (Puffer vorhanden)</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                <span className="inline-flex items-center justify-center w-12 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold border border-amber-200 shrink-0">
                  80–100 %
                </span>
                <span className="text-slate-700">Hohe Auslastung (wenig Reserve)</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                <span className="inline-flex items-center justify-center w-12 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-bold border border-red-200 shrink-0">
                  &gt; 100 %
                </span>
                <span className="text-slate-700">Überlastung / Kapazitätsengpass</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                <span className="inline-flex items-center justify-center gap-1 w-12 py-0.5 rounded bg-sky-50 text-sky-700 ring-1 ring-sky-300 text-[10px] font-semibold shrink-0">
                  <Palmtree className="w-2.5 h-2.5" />
                  −PT
                </span>
                <span className="text-slate-700">Urlaub / Abwesenheit im Monat</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                <span className="inline-flex items-center justify-center w-12 py-0.5 rounded bg-rose-50 text-rose-700 border border-dashed border-rose-500 text-[10px] font-bold shrink-0">
                  Vertr.
                </span>
                <span className="text-slate-700">Einsatz nach Vertragsende (Extern)</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                <span className="inline-flex items-center justify-center gap-0.5 w-12 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-semibold shrink-0">
                  <Lock className="w-2.5 h-2.5" />
                  Pflicht
                </span>
                <span className="text-slate-700">Pflichtprojekt (CAB-Override geschützt)</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                <span className="inline-flex items-center justify-center gap-0.5 w-12 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-semibold shrink-0">
                  <Flag className="w-2.5 h-2.5" />
                  Frist
                </span>
                <span className="text-slate-700">Harte Frist / Compliance-Termin</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                <span className="inline-flex items-center justify-center w-12 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold shrink-0">
                  SPOF
                </span>
                <span className="text-slate-700">Single Point of Failure (nur 1 Person)</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                <span className="inline-flex items-center justify-center w-12 py-0.5 rounded bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-200 text-[10px] font-bold shrink-0">
                  What-If
                </span>
                <span className="text-slate-700">Temporäres Ad-hoc-Projekt der Variante</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                <span className="inline-flex items-center justify-center w-12 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold shrink-0">
                  <AlertTriangle className="w-3 h-3" />
                </span>
                <span className="text-slate-700">Abhängigkeits- oder Governance-Hinweis</span>
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 flex items-center gap-2 text-[11px] text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>Tipp:</strong> Klicken Sie in Heatmaps auf eine <strong>Zeile</strong> zum Filtern oder auf eine <strong>Zelle</strong> für die Engpass-Details. Ein Klick auf eine <strong>Skill-Zeile</strong> filtert die Projekttabelle direkt auf diesen Skill.
              </span>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
};
