import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  Link2,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  Department,
  LayerConfig,
  MonthBucket,
  PersonCapacity,
  Project,
  ScenarioView,
  TeamCapacity
} from '../types/portfolio';
import { ValidatedAiPatchItem } from '../utils/aiPatchImporter';
import {
  AnonymizedExportOptions,
  AnonymizedPortfolioExport,
  buildAnonymizedAiPrompt,
  exportAnonymizedPlanCsv,
  exportAnonymizedPlanJson
} from '../utils/anonymizedExporter';
import { EffortCalcOptions } from '../utils/capacityEngine';
import {
  CapacityImportMode,
  ParsedCapacitiesData,
  readCapacitiesFile
} from '../utils/capacityIO';
import { triggerTextDownload } from '../utils/csvExporter';
import { generateSampleJiraCsv } from '../utils/csvImporter';
import { AiPatchImportCard } from './AiPatchImportCard';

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
    importedHolidays: string[] | undefined,
    mode: CapacityImportMode,
    fileName: string
  ) => void;
  onExportCsv: () => void;
  scenarioView: ScenarioView;
  horizonMonths: 12 | 15 | 18;
  onBuildAnonymizedExport: (
    options: AnonymizedExportOptions
  ) => AnonymizedPortfolioExport;
  projects: Project[];
  layers: LayerConfig[];
  teamCapacities: TeamCapacity[];
  people: PersonCapacity[];
  months: MonthBucket[];
  calcOptions?: EffortCalcOptions;
  scenariosCount: number;
  maxScenarios: number;
  onApplyAiPatch: (
    items: ValidatedAiPatchItem[],
    target: 'active' | 'new-variant',
    variantName?: string
  ) => void;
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
  scenarioView,
  horizonMonths,
  onBuildAnonymizedExport,
  projects,
  layers,
  teamCapacities,
  people,
  months,
  calcOptions,
  scenariosCount,
  maxScenarios,
  onApplyAiPatch,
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
  const [confirmResetSim, setConfirmResetSim] = useState(false);
  const [confirmLoadDemo, setConfirmLoadDemo] = useState(false);

  const hasValidJiraUrl =
    jiraBaseUrl.trim().length === 0 ||
    /^https?:\/\//i.test(jiraBaseUrl.trim());

  const [aiExportMode, setAiExportMode] = useState<ScenarioView>(scenarioView);
  const [omitProjectTitles, setOmitProjectTitles] = useState(false);
  const [showAiPreview, setShowAiPreview] = useState(false);
  const [copiedAiJson, setCopiedAiJson] = useState(false);
  const [copiedAiPrompt, setCopiedAiPrompt] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<string | null>(null);

  useEffect(() => {
    setAiExportMode(scenarioView);
  }, [scenarioView]);

  const anonymizedPreview = useMemo(
    () =>
      onBuildAnonymizedExport({
        mode: aiExportMode,
        omitProjectTitles
      }),
    [onBuildAnonymizedExport, aiExportMode, omitProjectTitles]
  );

  const anonymizedJsonString = useMemo(
    () => JSON.stringify(anonymizedPreview, null, 2),
    [anonymizedPreview]
  );

  const anonymizedSizeKb = useMemo(() => {
    const kb = anonymizedJsonString.length / 1024;
    return kb < 10 ? kb.toFixed(1).replace('.', ',') : String(Math.round(kb));
  }, [anonymizedJsonString]);

  const showAiToast = (message: string) => {
    setAiFeedback(message);
    window.setTimeout(() => {
      setAiFeedback((prev) => (prev === message ? null : prev));
    }, 3000);
  };

  const copyTextToClipboard = async (text: string): Promise<boolean> => {
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', 'true');
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        textarea.style.top = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    return copied;
  };

  const handleCopyAnonymizedJson = async () => {
    const copied = await copyTextToClipboard(anonymizedJsonString);
    if (copied) {
      setCopiedAiJson(true);
      showAiToast('Anonymisiertes JSON wurde in die Zwischenablage kopiert.');
      window.setTimeout(() => setCopiedAiJson(false), 2500);
    } else {
      setErrorMsg(
        'Kopieren in die Zwischenablage nicht möglich. Bitte nutzen Sie den JSON-Download.'
      );
    }
  };

  const handleCopyAnonymizedPrompt = async () => {
    const prompt = buildAnonymizedAiPrompt(anonymizedPreview);
    const copied = await copyTextToClipboard(prompt);
    if (copied) {
      setCopiedAiPrompt(true);
      showAiToast('Analyse-Prompt inkl. anonymisiertem JSON wurde kopiert.');
      window.setTimeout(() => setCopiedAiPrompt(false), 2500);
    } else {
      setErrorMsg(
        'Kopieren in die Zwischenablage nicht möglich. Bitte nutzen Sie den JSON-Download.'
      );
    }
  };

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
      pendingImport.data.holidays,
      importMode,
      pendingImport.fileName
    );
    setPendingImport(null);
    setErrorMsg(null);
  };

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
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
          Zurück zu Projekten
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
                  {pendingImport.data.departments.length} Abt. ·{' '}
                  {pendingImport.data.teamCapacities.length} Teams ·{' '}
                  {pendingImport.data.people.length} Personen
                  {pendingImport.data.layers
                    ? ` · ${pendingImport.data.layers.length} Layer`
                    : ''}
                  {pendingImport.data.holidays &&
                  pendingImport.data.holidays.length > 0
                    ? ` · ${pendingImport.data.holidays.length} Feiertage`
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
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Fehlermeldung schließen"
              className="p-0.5 rounded text-red-500 hover:text-red-700 hover:bg-red-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Section 1: Project, Scenario & Master Data */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              1. Projektdaten, Szenarien &amp; Stammdaten
            </span>
            <span className="flex-1 h-px bg-slate-200" />
          </div>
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
                    'jira-structure-beispiel.csv'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                Beispiel-CSV
              </button>
              {!confirmLoadDemo ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!isDemo || hasChanges) {
                      setConfirmLoadDemo(true);
                    } else {
                      onLoadDemo();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium transition-colors"
                >
                  Beispiel-Portfolio laden
                </button>
              ) : (
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs">
                  <span className="font-semibold text-amber-900">
                    Aktuelle Daten ersetzen?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmLoadDemo(false);
                      onLoadDemo();
                    }}
                    className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                  >
                    Ja, Demo laden
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmLoadDemo(false)}
                    className="px-2 py-0.5 rounded border border-slate-300 bg-white text-slate-700 font-medium"
                  >
                    Abbrechen
                  </button>
                </div>
              )}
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
              {!confirmResetSim ? (
                <button
                  type="button"
                  disabled={!hasChanges}
                  onClick={() => setConfirmResetSim(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-amber-50 hover:text-amber-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 text-xs font-semibold transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Simulation zurücksetzen
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs">
                  <span className="font-semibold text-amber-900">
                    Zurücksetzen?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmResetSim(false);
                      onResetSimulation();
                    }}
                    className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                  >
                    Ja
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetSim(false)}
                    className="px-2 py-0.5 rounded border border-slate-300 bg-white text-slate-700 font-medium"
                  >
                    Abbrechen
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Capacities & Layers Preset JSON */}
          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-slate-50/50 p-5 flex flex-col justify-between gap-4">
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
          </div>
        </div>

        {/* Section 2: Anonymized AI Round-Trip */}
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              2. KI-Round-Trip (anonymisiert · ohne PII)
            </span>
            <span className="flex-1 h-px bg-emerald-200" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Card 5 (Full Width): Anonymized AI Export */}
          <div className="lg:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      KI-Export (ohne Personenbezug)
                    </h3>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-emerald-100 text-emerald-800 border-emerald-200">
                      Aggregiert · ohne PII
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Kompakte Planungsdaten auf Ebene von Abteilung, Team, Skill-Pools und Intern/Extern — direkt nutzbar für KI-gestützte Kapazitäts- und Szenarioplanung.
                  </p>
                </div>
              </div>

              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => setAiExportMode('simulated')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    aiExportMode === 'simulated'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Simuliertes Szenario
                </button>
                <button
                  type="button"
                  onClick={() => setAiExportMode('original')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    aiExportMode === 'original'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Original (CSV-Stand)
                </button>
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 rounded-lg border border-emerald-200/80 bg-white/90 px-3.5 py-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={omitProjectTitles}
                  onChange={(e) => setOmitProjectTitles(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Projekttitel auslassen (nur Ticket-Key verwenden)</span>
              </label>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 tabular-nums">
                <span>
                  {anonymizedPreview.capacities.teams.length} Teams ·{' '}
                  {anonymizedPreview.capacities.departments.length} Abteilungen ·{' '}
                  {anonymizedPreview.projects.length} Projekte · Horizont{' '}
                  {horizonMonths} Mon. · ~{anonymizedSizeKb} KB JSON
                </span>
                <button
                  type="button"
                  onClick={() => setShowAiPreview((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold transition-colors"
                >
                  {showAiPreview ? (
                    <>
                      <ChevronUp className="w-3 h-3" />
                      Vorschau ausblenden
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3 h-3" />
                      JSON-Vorschau
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-amber-200/90 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-900 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                Enthält Pflicht-Flags, harte Fristen, Entweder-oder-Gruppen und monatliche Urlaube (PT), jedoch keine Personennamen, Projektleiter, Freitextnotizen oder Jira-URLs. Bitte prüfen Sie Projekttitel/Keys bei Bedarf manuell auf interne Namen.
              </span>
            </div>

            {showAiPreview && (
              <div className="rounded-lg border border-slate-800 bg-slate-950 overflow-hidden">
                <div className="px-3 py-1.5 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-300">
                  <span className="font-mono">
                    portfolio-plan-anonymized-{new Date().toISOString().slice(0, 10)}.json
                  </span>
                  <span className="text-emerald-400 font-semibold">
                    {aiExportMode === 'simulated' ? 'Simuliert' : 'Original'}
                    {omitProjectTitles ? ' · Key-only' : ''}
                  </span>
                </div>
                <pre className="p-3 text-[11px] leading-relaxed text-slate-100 font-mono max-h-72 overflow-auto whitespace-pre">
                  {anonymizedJsonString}
                </pre>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const filename = exportAnonymizedPlanJson(anonymizedPreview);
                    showAiToast(`${filename} wurde heruntergeladen.`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-sm transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  KI-Export herunterladen (.json)
                </button>
                <button
                  type="button"
                  onClick={handleCopyAnonymizedJson}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold transition-colors"
                >
                  {copiedAiJson ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Kopiert!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-emerald-700" />
                      In Zwischenablage kopieren
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCopyAnonymizedPrompt}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold transition-colors"
                  title="Kopiert einen fertigen Optimierungs-Prompt inkl. anonymisiertem JSON"
                >
                  {copiedAiPrompt ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Prompt kopiert!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-emerald-700" />
                      Mit Analyse-Prompt kopieren
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const filename = exportAnonymizedPlanCsv(anonymizedPreview);
                    showAiToast(`${filename} wurde heruntergeladen.`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                  Projektliste (.csv)
                </button>
              </div>

              {aiFeedback && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Check className="w-3.5 h-3.5" />
                  {aiFeedback}
                </span>
              )}
            </div>
          </div>

          {/* Card 6 (Full Width): AI Round-Trip Patch Import */}
          <AiPatchImportCard
            projects={projects}
            layers={layers}
            teamCapacities={teamCapacities}
            people={people}
            months={months}
            calcOptions={calcOptions}
            scenariosCount={scenariosCount}
            maxScenarios={maxScenarios}
            onApply={onApplyAiPatch}
          />
          </div>
        </div>

        {/* Section 3: Handoff, Settings & Danger Zone */}
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              3. Übergabe, Einstellungen &amp; Browser-Speicher
            </span>
            <span className="flex-1 h-px bg-slate-200" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-slate-50/50 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Ausgabe &amp; Jira-Übergabe
                    </h3>
                    <p className="text-xs text-slate-500">
                      Entscheidungsliste für Excel/Jira und direkte Ticket-Links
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
                    placeholder="https://ihre-firma.atlassian.net/browse/"
                    className={`w-full px-3 py-1.5 rounded-lg border text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none ${
                      hasValidJiraUrl
                        ? 'border-slate-300 bg-white focus:border-blue-500'
                        : 'border-rose-300 bg-rose-50/40 focus:border-rose-500'
                    }`}
                  />
                  {!hasValidJiraUrl && (
                    <p className="mt-1 text-[11px] font-medium text-rose-600">
                      Bitte mit https:// oder http:// beginnen.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={onExportCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Entscheidungsliste (CSV)
                </button>
              </div>
            </div>

            {/* Danger Zone */}
            <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <h3 className="text-sm font-bold text-rose-900 flex items-center gap-1.5">
                  <Trash2 className="w-4 h-4 text-rose-600" />
                  Gefahrenzone
                </h3>
                <p className="text-xs text-rose-800/80 leading-relaxed">
                  Entfernt alle gespeicherten Projekte, Szenario-Varianten, Stammdaten und Einstellungen dauerhaft aus dem Browser-Speicher (<code>localStorage</code>).
                </p>
              </div>

              <div>
                {!confirmClearLocal ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearLocal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-300 bg-white hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Lokale Daten leeren
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-2 text-xs">
                    <span className="font-semibold text-rose-800 w-full">
                      Wirklich alle lokalen Daten löschen?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmClearLocal(false);
                        onClearLocalData();
                      }}
                      className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                    >
                      Ja, leeren
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearLocal(false)}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 font-medium"
                    >
                      Abbrechen
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
