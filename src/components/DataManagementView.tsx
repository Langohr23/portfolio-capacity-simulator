import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  Link2,
  RotateCcw,
  Save,
  Trash2,
  Upload
} from 'lucide-react';
import {
  Department,
  LayerConfig,
  PersonCapacity,
  TeamCapacity
} from '../types/portfolio';
import {
  CapacityImportMode,
  ParsedCapacitiesData,
  readCapacitiesFile
} from '../utils/capacityIO';
import { triggerTextDownload } from '../utils/csvExporter';
import { generateSampleJiraCsv } from '../utils/csvImporter';

interface DataManagementViewProps {
  datasetName: string;
  isDemo: boolean;
  projectsCount: number;
  departmentsCount: number;
  teamsCount: number;
  peopleCount: number;
  layersCount: number;
  hasChanges: boolean;
  modifiedCount: number;
  jiraBaseUrl: string;
  onChangeJiraBaseUrl: (url: string) => void;
  onOpenCsvImport: () => void;
  onLoadDemo: () => void;
  onExportScenario: () => void;
  onImportScenarioFile: (file: File) => void;
  onExportCapacities: () => void;
  onImportCapacities: (
    importedDepartments: Department[],
    importedTeams: TeamCapacity[],
    importedPeople: PersonCapacity[],
    importedLayers: LayerConfig[] | undefined,
    mode: CapacityImportMode,
    fileName: string
  ) => void;
  onExportCsv: () => void;
  onResetSimulation: () => void;
  onClearLocalData: () => void;
  onBackToProjects: () => void;
}

export const DataManagementView: React.FC<DataManagementViewProps> = ({
  datasetName,
  isDemo,
  projectsCount,
  departmentsCount,
  teamsCount,
  peopleCount,
  layersCount,
  hasChanges,
  modifiedCount,
  jiraBaseUrl,
  onChangeJiraBaseUrl,
  onOpenCsvImport,
  onLoadDemo,
  onExportScenario,
  onImportScenarioFile,
  onExportCapacities,
  onImportCapacities,
  onExportCsv,
  onResetSimulation,
  onClearLocalData,
  onBackToProjects
}) => {
  const capacityFileInputRef = useRef<HTMLInputElement | null>(null);
  const scenarioFileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    data: ParsedCapacitiesData;
  } | null>(null);
  const [importMode, setImportMode] = useState<CapacityImportMode>('merge');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmClearLocal, setConfirmClearLocal] = useState(false);

  const handleCapacityFileChange = async (file: File) => {
    setErrorMsg(null);
    const result = await readCapacitiesFile(file);
    if (!result.ok) {
      setPendingImport(null);
      setErrorMsg(result.error);
      return;
    }
    setImportMode('merge');
    setPendingImport({
      fileName: file.name,
      data: result.data
    });
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    onImportCapacities(
      pendingImport.data.departments,
      pendingImport.data.teamCapacities,
      pendingImport.data.people,
      pendingImport.data.layers,
      importMode,
      pendingImport.fileName
    );
    setPendingImport(null);
    setErrorMsg(null);
  };

  return (
    <section className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
      {/* Hidden file inputs */}
      <input
        ref={scenarioFileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onImportScenarioFile(file);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={capacityFileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleCapacityFileChange(file);
          }
          e.target.value = '';
        }}
      />

      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <ArrowLeftRight className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Import / Export &amp; Datenverwaltung
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Jira-CSV-Import, Szenario- &amp; Stammdaten-JSON, Entscheidungsliste sowie Browser-Speicher
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToProjects}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors self-start sm:self-auto"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
          Zur Projektansicht
        </button>
      </div>

      {/* Body */}
      <div className="p-6 space-y-4">
        {pendingImport && (
          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <FileJson className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="font-bold text-slate-900">
                  Import bereit: {pendingImport.fileName}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-blue-200 text-blue-800 font-semibold tabular-nums">
                  {pendingImport.data.teamCapacities.length} Teams ·{' '}
                  {pendingImport.data.people.length} Personen
                  {pendingImport.data.layers
                    ? ` · ${pendingImport.data.layers.length} Layer`
                    : ''}
                </span>
                {pendingImport.data.sourceKind === 'scenario' && (
                  <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-semibold">
                    Aus Szenario-Datei extrahiert (Projekte bleiben unverändert)
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800 font-medium">
                  <input
                    type="radio"
                    name="data-capacity-import-mode"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                    className="text-blue-600 focus:ring-blue-500"
                  />
                  Zusammenführen &amp; aktualisieren (empfohlen)
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800 font-medium">
                  <input
                    type="radio"
                    name="data-capacity-import-mode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="text-blue-600 focus:ring-blue-500"
                  />
                  Ungenutzte ersetzen (zugewiesene bleiben erhalten)
                </label>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPendingImport(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold"
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm"
                >
                  <Check className="w-3.5 h-3.5" />
                  Import anwenden
                </button>
              </div>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 2x2 Action Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Card 1: Jira CSV */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Jira-Structure-CSV (Projektdaten)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Initiativen &amp; Epics lokal einlesen (Read-Only gegenüber Jira)
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                    isDemo
                      ? 'bg-violet-50 text-violet-700 border-violet-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {isDemo ? 'Demo' : 'CSV'}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 flex items-center justify-between gap-2">
                <span className="truncate font-medium">{datasetName}</span>
                <span className="tabular-nums text-slate-500 shrink-0">
                  {projectsCount} Projekte
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenCsvImport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Neue CSV importieren
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerTextDownload(
                    generateSampleJiraCsv(),
                    'beispiel-jira-structure.csv'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                Beispiel-CSV
              </button>
              <button
                type="button"
                onClick={onLoadDemo}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium transition-colors"
              >
                Beispiel-Portfolio laden
              </button>
            </div>
          </div>

          {/* Card 2: Full Scenario JSON */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <Save className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Komplettes Szenario (.json)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Archiviert Projekte, Simulation, Abhak-Status, Kapazitäten, Layer &amp; Jira-URL
                  </p>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 flex items-center justify-between gap-2">
                <span>Aktuelle Simulationsänderungen:</span>
                <span
                  className={`font-semibold tabular-nums ${
                    hasChanges ? 'text-amber-700' : 'text-slate-500'
                  }`}
                >
                  {modifiedCount} {modifiedCount === 1 ? 'Projekt' : 'Projekte'} geändert
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportScenario}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors"
              >
                <Save className="w-3.5 h-3.5 text-blue-600" />
                Szenario speichern (.json)
              </button>
              <button
                type="button"
                onClick={() => scenarioFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
                Szenario laden (.json)
              </button>
              <button
                type="button"
                disabled={!hasChanges}
                onClick={onResetSimulation}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-amber-50 hover:text-amber-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 text-xs font-semibold transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Simulation zurücksetzen
              </button>
            </div>
          </div>

          {/* Card 3: Capacities & Layers Preset JSON */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                  <FileJson className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Stammdaten- &amp; Kapazitäts-Vorlage (.json)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Unabhängig von Projekten nutzbar — akzeptiert auch Szenario-JSON als Quelle
                  </p>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 tabular-nums">
                {departmentsCount} Abteilungen · {teamsCount} Teams ·{' '}
                {peopleCount} Personen · {layersCount} Layer
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportCapacities}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-blue-600" />
                Kapazitäten exportieren (.json)
              </button>
              <button
                type="button"
                onClick={() => capacityFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                Kapazitäten importieren (.json)
              </button>
            </div>
          </div>

          {/* Card 4: Decision Export, Jira Base URL & Browser Storage */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Ausgabe, Jira-Übergabe &amp; Browser-Speicher
                  </h3>
                  <p className="text-xs text-slate-500">
                    Entscheidungsliste für Excel/Jira, Ticket-Links &amp; lokaler Reset
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="data-jira-base-url"
                  className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 mb-1"
                >
                  <Link2 className="w-3 h-3" />
                  Jira-Basis-URL (optional, für direkte Ticket-Links im Reiter „Änderungen“)
                </label>
                <input
                  id="data-jira-base-url"
                  type="url"
                  value={jiraBaseUrl}
                  onChange={(e) => onChangeJiraBaseUrl(e.target.value)}
                  placeholder="https://jira.beispiel.de/browse/"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
              <button
                type="button"
                onClick={onExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Entscheidungsliste (CSV)
              </button>

              {!confirmClearLocal ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearLocal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Lokale Daten leeren
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs">
                  <span className="font-semibold text-rose-800">
                    Wirklich löschen?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClearLocal(false);
                      onClearLocalData();
                    }}
                    className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                  >
                    Ja, leeren
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearLocal(false)}
                    className="px-2 py-0.5 rounded border border-slate-300 bg-white text-slate-700 font-medium"
                  >
                    Abbrechen
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
