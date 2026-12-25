import React, { useRef, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Play,
  ShieldCheck,
  Sliders,
  Upload
} from 'lucide-react';
import { generateSampleJiraCsv } from '../utils/csvImporter';
import { triggerTextDownload } from '../utils/csvExporter';

interface EmptyStateLandingProps {
  onFileSelected: (file: File) => void;
  onScenarioFileSelected: (file: File) => void;
  onLoadDemo: () => void;
}

function isJsonFile(file: File): boolean {
  return (
    file.name.toLowerCase().endsWith('.json') ||
    file.type === 'application/json'
  );
}

export const EmptyStateLanding: React.FC<EmptyStateLandingProps> = ({
  onFileSelected,
  onScenarioFileSelected,
  onLoadDemo
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scenarioInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectedFile = (file: File) => {
    if (isJsonFile(file)) {
      onScenarioFileSelected(file);
    } else {
      onFileSelected(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleSelectedFile(file);
    }
  };

  const handleDownloadSample = () => {
    const csv = generateSampleJiraCsv();
    triggerTextDownload(csv, 'jira-structure-beispiel.csv');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto w-full">
        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold tracking-wide uppercase mb-4">
            <ShieldCheck className="w-3.5 h-3.5" />
            100% Lokal im Browser · Read-Only gegenüber Jira
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
            Portfolio Capacity Simulator
          </h1>
          <p className="mt-3 text-base sm:text-lg text-slate-600 max-w-2xl mx-auto">
            Importieren Sie Ihren Jira-Structure-CSV-Export, erkennen Sie
            Team-Engpässe über die nächsten 12–18 Monate und simulieren Sie
            Verschiebungen oder Pausierungen in Echtzeit.
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
          <div
            role="button"
            tabIndex={0}
            aria-label="Jira-Structure-CSV oder Szenario-JSON auswählen"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition-all ${
              isDragging
                ? 'border-blue-500 bg-blue-50/70'
                : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50/70'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleSelectedFile(file);
                e.target.value = '';
              }}
            />
            <div className="w-14 h-14 mx-auto rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
              <Upload className="w-7 h-7" />
            </div>
            <p className="text-base font-semibold text-slate-800">
              Jira-Structure-CSV oder gespeichertes Szenario (.json) hier ablegen
            </p>
            <p className="mt-1.5 text-sm text-slate-500">
              Automatische Erkennung von Trennzeichen (<code>;</code> /{' '}
              <code>,</code>), deutschen &amp; englischen Datumsformaten (
              <code>DD.MM.YYYY</code>, <code>YYYY-MM-DD</code>) und
              Spalten-Mapping.
            </p>
          </div>

          {/* CTA Divider */}
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onLoadDemo}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                Mit Beispiel-Portfolio starten
              </button>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm transition-colors"
              >
                <Download className="w-4 h-4 text-slate-500" />
                Beispiel-CSV herunterladen
              </button>
              <input
                ref={scenarioInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onScenarioFileSelected(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => scenarioInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm transition-colors"
              >
                <FolderOpen className="w-4 h-4 text-slate-500" />
                Szenario laden (JSON)
              </button>
            </div>
            <span className="text-xs text-slate-400">
              Alle Daten bleiben lokal in Ihrem Browser (LocalStorage)
            </span>
          </div>
        </div>

        {/* 3 Feature Highlights */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2.5 text-slate-800 font-semibold text-sm mb-1.5">
              <FileSpreadsheet className="w-4 h-4 text-blue-600" />
              1. Smarter CSV-Importer
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Fuzzy-Spalten-Mapping, Sub-Task-Filter gegen Doppelzählungen und
              Einheiten-Umrechnung (PT, Stunden ÷ 8, Jira-Sekunden ÷ 28.800).
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2.5 text-slate-800 font-semibold text-sm mb-1.5">
              <Sliders className="w-4 h-4 text-violet-600" />
              2. Run / Projekt-Kapazitätsmodell
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Automatische Team-Erkennung mit Brutto-PT und konfigurierbarer
              Aufteilung in Run (%) und Projekt (%).
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2.5 text-slate-800 font-semibold text-sm mb-1.5">
              <BarChart3 className="w-4 h-4 text-teal-600" />
              3. What-If &amp; Export
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Projekte pausieren oder um Monate verschieben, Abhängigkeits-Konflikte
              sofort sehen und als Jira-Checkliste (CSV) exportieren.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
