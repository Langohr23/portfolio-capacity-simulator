import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  GitMerge,
  Upload,
  X
} from 'lucide-react';
import {
  ColumnMapping,
  Department,
  EffortUnit,
  LayerConfig,
  MappingFieldKey,
  MultiTeamStrategy,
  PersonCapacity,
  Project,
  ScenarioVariant,
  TeamCapacity
} from '../types/portfolio';
import {
  autoMapColumns,
  buildProjectsFromCsv,
  convertEffortToDays,
  CsvImportReport,
  extractDistinctIssueTypes,
  extractDistinctStatuses,
  generateSampleJiraCsv,
  parseCsvRaw,
  parseLocaleNumber
} from '../utils/csvImporter';
import { CsvImportReportPanel } from './CsvImportReportPanel';
import {
  CsvImportMode,
  CsvMergeResult,
  CsvMissingStrategy,
  mergeCsvProjects
} from '../utils/csvMerger';
import { triggerTextDownload } from '../utils/csvExporter';

interface CsvImportModalProps {
  isOpen: boolean;
  initialFile: File | null;
  isDemo: boolean;
  existingLayers: LayerConfig[];
  existingDepartments: Department[];
  existingTeamCapacities: TeamCapacity[];
  existingPeople: PersonCapacity[];
  existingProjects?: Project[];
  existingScenarios?: ScenarioVariant[];
  onClose: () => void;
  onImportComplete: (result: {
    projects: Project[];
    layers: LayerConfig[];
    departments: Department[];
    teams: TeamCapacity[];
    people: PersonCapacity[];
    fileName: string;
    merged?: {
      baseProjects: Project[];
      scenarios: ScenarioVariant[];
      summary: CsvMergeResult['summary'];
    };
  }) => void;
}

const TARGET_FIELDS: Array<{
  key: MappingFieldKey;
  label: string;
  required?: boolean;
  hint: string;
}> = [
  { key: 'key', label: 'Key', hint: 'z.B. Vorgangsschlüssel, Key' },
  {
    key: 'title',
    label: 'Title / Summary',
    required: true,
    hint: 'Einrückungen werden bereinigt'
  },
  {
    key: 'issueType',
    label: 'IssueType (optional)',
    hint: 'Filtert Initiatives/Epics gegen Sub-Tasks'
  },
  {
    key: 'status',
    label: 'Status (optional)',
    hint: 'Erkennt z.B. Done, Fertig, Abgeschlossen'
  },
  {
    key: 'layer',
    label: 'Layer',
    hint: 'z.B. Mandatory / Compliance, TechDebt, Grow, Transform, Run'
  },
  {
    key: 'department',
    label: 'Abteilung (optional)',
    hint: 'z.B. Portfolio & PM, Applications, Netzwerk'
  },
  {
    key: 'team',
    label: 'Team / Rolle',
    hint: 'Kommagetrennte Teams möglich'
  },
  {
    key: 'assignee',
    label: 'Person / Bearbeiter (opt.)',
    hint: '„Nachname, Vorname“ bleibt 1 Person'
  },
  {
    key: 'projectLead',
    label: 'Projektleiter (optional)',
    hint: '„Nachname, Vorname“ ohne Doppelzählung'
  },
  {
    key: 'requiredSkills',
    label: 'Skills (optional)',
    hint: 'Kommagetrennte Kompetenzen für Matching'
  },
  {
    key: 'startDate',
    label: 'StartDate',
    hint: 'Zielstartdatum, DD.MM.YYYY / YYYY-MM-DD'
  },
  {
    key: 'endDate',
    label: 'EndDate',
    hint: 'Zielenddatum, DD.MM.YYYY / YYYY-MM-DD'
  },
  {
    key: 'hardDeadline',
    label: 'Harte Frist (optional)',
    hint: 'Compliance-Frist, Lizenz-/Support-Ende (EOL/EOS)'
  },
  {
    key: 'effort',
    label: 'Effort (Aufwand)',
    hint: 'PT, Stunden oder Jira-Sekunden'
  },
  {
    key: 'score',
    label: 'Priorität / Score (opt.)',
    hint: 'Hoch/Mittel/Niedrig, Highest–Lowest oder 1–100'
  },
  {
    key: 'dependencies',
    label: 'Dependencies (optional)',
    hint: 'Blocker-Keys, z.B. SEC-101'
  }
];

type AssigneeImportRole = 'projectLead' | 'both' | 'assignee';

const ASSIGNEE_ROLE_STORAGE_KEY = 'portfolio_csv_assignee_role_v1';

function loadAssigneeRole(): AssigneeImportRole {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(ASSIGNEE_ROLE_STORAGE_KEY);
      if (saved === 'projectLead' || saved === 'both' || saved === 'assignee') {
        return saved;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return 'projectLead';
}

function saveAssigneeRole(role: AssigneeImportRole): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ASSIGNEE_ROLE_STORAGE_KEY, role);
    }
  } catch {
    // Ignore storage access errors
  }
}

function applyAssigneeRoleToMapping(
  baseMapping: ColumnMapping,
  sourceHeader: string | null,
  role: AssigneeImportRole
): ColumnMapping {
  if (!sourceHeader) return baseMapping;
  if (role === 'projectLead') {
    return { ...baseMapping, projectLead: sourceHeader, assignee: null };
  }
  if (role === 'both') {
    return { ...baseMapping, projectLead: sourceHeader, assignee: sourceHeader };
  }
  return { ...baseMapping, projectLead: null, assignee: sourceHeader };
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  initialFile,
  isDemo,
  existingLayers,
  existingDepartments,
  existingTeamCapacities,
  existingPeople,
  existingProjects = [],
  existingScenarios = [],
  onClose,
  onImportComplete
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [rawText, setRawText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [delimiter, setDelimiter] = useState<';' | ','>(';');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({
    key: null,
    title: null,
    issueType: null,
    status: null,
    layer: null,
    department: null,
    team: null,
    assignee: null,
    projectLead: null,
    requiredSkills: null,
    startDate: null,
    endDate: null,
    hardDeadline: null,
    effort: null,
    score: null,
    dependencies: null
  });
  const [effortUnit, setEffortUnit] = useState<EffortUnit>('days');
  const [multiTeamStrategy, setMultiTeamStrategy] =
    useState<MultiTeamStrategy>('split');
  const [assigneeRole, setAssigneeRole] = useState<AssigneeImportRole>(() =>
    loadAssigneeRole()
  );
  const [detectedAssigneeHeader, setDetectedAssigneeHeader] = useState<
    string | null
  >(null);
  const [selectedIssueTypes, setSelectedIssueTypes] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [keepUnreferencedExisting, setKeepUnreferencedExisting] =
    useState(false);
  const canDeltaMerge = !isDemo && existingProjects.length > 0;
  const [importMode, setImportMode] = useState<CsvImportMode>('merge');
  const [preserveGovernanceMetadata, setPreserveGovernanceMetadata] =
    useState(true);
  const [preserveManualAssignments, setPreserveManualAssignments] =
    useState(true);
  const [missingStrategy, setMissingStrategy] =
    useState<CsvMissingStrategy>('keep');
  const [showDeltaDetails, setShowDeltaDetails] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const processCsvText = (
    text: string,
    name: string,
    overrideDelim?: ';' | ','
  ) => {
    try {
      const parsed = parseCsvRaw(text, overrideDelim);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setErrorMsg(
          'Die CSV-Datei enthält keine gültigen Spaltenüberschriften oder Datenzeilen.'
        );
        return;
      }
      setErrorMsg(null);
      setRawText(text);
      setFileName(name);
      setDelimiter(parsed.detectedDelimiter);
      setHeaders(parsed.headers);
      setRows(parsed.rows);

      const autoMap = autoMapColumns(parsed.headers);
      setDetectedAssigneeHeader(autoMap.assignee);
      const effectiveMap =
        autoMap.assignee && !autoMap.projectLead
          ? applyAssigneeRoleToMapping(autoMap, autoMap.assignee, assigneeRole)
          : autoMap;
      setMapping(effectiveMap);

      // Guess effort unit from header name
      const effortHeader = (autoMap.effort || '').toLowerCase();
      if (effortHeader.includes('sek') || effortHeader.includes('sec')) {
        setEffortUnit('seconds');
      } else if (
        effortHeader.includes('std') ||
        effortHeader.includes('hour') ||
        effortHeader.includes('(h)')
      ) {
        setEffortUnit('hours');
      } else {
        setEffortUnit('days');
      }

      // Initialize IssueType filter (exclude Sub-task/Unteraufgabe by default if higher types exist)
      const types = extractDistinctIssueTypes(parsed.rows, autoMap.issueType);
      if (types.length > 0) {
        const nonSubTasks = types
          .map((t) => t.type)
          .filter((t) => {
            const low = t.toLowerCase();
            return (
              !low.includes('sub-task') &&
              !low.includes('subtask') &&
              !low.includes('unteraufgabe')
            );
          });
        setSelectedIssueTypes(
          nonSubTasks.length > 0 ? nonSubTasks : types.map((t) => t.type)
        );
      } else {
        setSelectedIssueTypes([]);
      }

      // Initialize Status filter (include all statuses by default so nothing vanishes silently)
      const statuses = extractDistinctStatuses(parsed.rows, autoMap.status);
      setSelectedStatuses(statuses.map((s) => s.rawStatus));
    } catch {
      setErrorMsg('Fehler beim Lesen der CSV-Datei.');
    }
  };

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      processCsvText(text, file.name);
    };
    reader.readAsText(file, 'UTF-8');
  };

  useEffect(() => {
    if (isOpen) {
      setKeepUnreferencedExisting(false);
      setImportMode(!isDemo && existingProjects.length > 0 ? 'merge' : 'replace');
      setShowDeltaDetails(false);
      if (initialFile) {
        readFile(initialFile);
      } else {
        setRawText('');
        setFileName('');
        setHeaders([]);
        setRows([]);
        setMapping({
          key: null,
          title: null,
          issueType: null,
          status: null,
          layer: null,
          department: null,
          team: null,
          assignee: null,
          projectLead: null,
          requiredSkills: null,
          startDate: null,
          endDate: null,
          hardDeadline: null,
          effort: null,
          score: null,
          dependencies: null
        });
        setDetectedAssigneeHeader(null);
        setSelectedIssueTypes([]);
        setSelectedStatuses([]);
        setErrorMsg(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialFile]);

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

  const handleDelimiterSwitch = (newDelim: ';' | ',') => {
    if (!rawText) return;
    processCsvText(rawText, fileName, newDelim);
  };

  const distinctIssueTypes = useMemo(
    () => extractDistinctIssueTypes(rows, mapping.issueType),
    [rows, mapping.issueType]
  );

  const distinctStatuses = useMemo(
    () => extractDistinctStatuses(rows, mapping.status),
    [rows, mapping.status]
  );

  useEffect(() => {
    if (distinctStatuses.length > 0) {
      setSelectedStatuses(distinctStatuses.map((s) => s.rawStatus));
    } else {
      setSelectedStatuses([]);
    }
  }, [distinctStatuses]);

  useEffect(() => {
    if (distinctIssueTypes.length > 0) {
      const nonSubTasks = distinctIssueTypes
        .map((t) => t.type)
        .filter((t) => {
          const low = t.toLowerCase();
          return (
            !low.includes('sub-task') &&
            !low.includes('subtask') &&
            !low.includes('unteraufgabe')
          );
        });
      setSelectedIssueTypes(
        nonSubTasks.length > 0
          ? nonSubTasks
          : distinctIssueTypes.map((t) => t.type)
      );
    } else {
      setSelectedIssueTypes([]);
    }
  }, [distinctIssueTypes]);

  const effectiveExistingTeams = useMemo(
    () => (isDemo ? [] : existingTeamCapacities),
    [isDemo, existingTeamCapacities]
  );
  const effectiveExistingPeople = useMemo(
    () => (isDemo ? [] : existingPeople),
    [isDemo, existingPeople]
  );

  const previewBuild = useMemo((): {
    total: number;
    scheduled: number;
    unscheduled: number;
    teamsCount: number;
    peopleCount: number;
    mergePreview?: CsvMergeResult | null;
    report: CsvImportReport | null;
  } => {
    if (rows.length === 0 || !mapping.title) {
      return {
        total: 0,
        scheduled: 0,
        unscheduled: 0,
        teamsCount: 0,
        peopleCount: 0,
        report: null
      };
    }
    const res = buildProjectsFromCsv(
      rows,
      mapping,
      {
        effortUnit,
        multiTeamStrategy,
        allowedIssueTypes:
          mapping.issueType && distinctIssueTypes.length > 0
            ? selectedIssueTypes
            : null,
        allowedRawStatuses:
          mapping.status && distinctStatuses.length > 0
            ? selectedStatuses
            : null,
        keepUnreferencedExisting:
          !isDemo && (keepUnreferencedExisting || importMode === 'merge')
      },
      effectiveExistingTeams,
      effectiveExistingPeople,
      existingDepartments,
      existingLayers
    );
    const scheduled = res.projects.filter(
      (p) => p.startDate && p.endDate
    ).length;
    const mergePreview =
      canDeltaMerge && importMode === 'merge' && res.projects.length > 0
        ? mergeCsvProjects({
            existingBaseProjects: existingProjects,
            existingScenarios,
            importedProjects: res.projects,
            options: {
              preserveGovernanceMetadata,
              preserveManualAssignments,
              missingStrategy
            }
          })
        : null;
    return {
      total: res.projects.length,
      scheduled,
      unscheduled: res.projects.length - scheduled,
      teamsCount: res.teams.length,
      peopleCount: res.people.length,
      mergePreview,
      report: res.report
    };
  }, [
    rows,
    mapping,
    effortUnit,
    multiTeamStrategy,
    selectedIssueTypes,
    selectedStatuses,
    distinctIssueTypes.length,
    distinctStatuses.length,
    isDemo,
    keepUnreferencedExisting,
    canDeltaMerge,
    importMode,
    existingProjects,
    existingScenarios,
    preserveGovernanceMetadata,
    preserveManualAssignments,
    missingStrategy,
    effectiveExistingTeams,
    effectiveExistingPeople,
    existingDepartments,
    existingLayers
  ]);

  const sampleEffortPreview = useMemo(() => {
    if (!mapping.effort || rows.length === 0) return null;
    const raw = rows[0][mapping.effort];
    const num = parseLocaleNumber(raw);
    const converted = convertEffortToDays(num, effortUnit);
    return { raw: raw || '0', converted };
  }, [mapping.effort, rows, effortUnit]);

  const handleConfirmImport = () => {
    if (!mapping.title) {
      setErrorMsg('Bitte ordnen Sie mindestens die Spalte „Title / Summary“ zu.');
      return;
    }
    const res = buildProjectsFromCsv(
      rows,
      mapping,
      {
        effortUnit,
        multiTeamStrategy,
        allowedIssueTypes:
          mapping.issueType && distinctIssueTypes.length > 0
            ? selectedIssueTypes
            : null,
        allowedRawStatuses:
          mapping.status && distinctStatuses.length > 0
            ? selectedStatuses
            : null,
        keepUnreferencedExisting:
          !isDemo && (keepUnreferencedExisting || importMode === 'merge')
      },
      effectiveExistingTeams,
      effectiveExistingPeople,
      existingDepartments,
      existingLayers
    );
    if (res.projects.length === 0) {
      setErrorMsg(
        'Keine Projekte für den Import übrig (prüfen Sie ggf. den IssueType-Filter).'
      );
      return;
    }
    const mergedResult =
      canDeltaMerge && importMode === 'merge'
        ? mergeCsvProjects({
            existingBaseProjects: existingProjects,
            existingScenarios,
            importedProjects: res.projects,
            options: {
              preserveGovernanceMetadata,
              preserveManualAssignments,
              missingStrategy
            }
          })
        : null;
    onImportComplete({
      projects: res.projects,
      layers: res.layers,
      departments: res.departments,
      teams: res.teams,
      people: res.people,
      fileName: fileName || 'Jira-Import.csv',
      ...(mergedResult
        ? {
            merged: {
              baseProjects: mergedResult.baseProjects,
              scenarios: mergedResult.scenarios,
              summary: mergedResult.summary
            }
          }
        : {})
    });
  };

  if (!isOpen) return null;

  const handleAssigneeRoleChange = (nextRole: AssigneeImportRole) => {
    setAssigneeRole(nextRole);
    saveAssigneeRole(nextRole);
    const sourceHeader =
      detectedAssigneeHeader || mapping.projectLead || mapping.assignee;
    if (sourceHeader) {
      setMapping((prev) =>
        applyAssigneeRoleToMapping(prev, sourceHeader, nextRole)
      );
    }
  };

  const previewRows = rows.slice(0, 5);
  const reverseMappedHeader = new Map<string, string[]>();
  (Object.keys(mapping) as MappingFieldKey[]).forEach((k) => {
    const col = mapping[k];
    if (col) {
      const existing = reverseMappedHeader.get(col) || [];
      existing.push(k);
      reverseMappedHeader.set(col, existing);
    }
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="csv-import-modal-title"
                className="text-base font-bold text-slate-900"
              >
                Jira-Structure-CSV importieren &amp; Spalten zuordnen
              </h2>
              <p className="text-xs text-slate-500">
                {fileName
                  ? `Geladene Datei: ${fileName} (${rows.length} Zeilen)`
                  : 'CSV-Datei hochladen oder per Drag-and-Drop ablegen'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Dropzone (always accessible to replace file) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) readFile(f);
            }}
            className={`rounded-xl border-2 border-dashed p-5 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-50'
                : 'border-slate-300 bg-slate-50/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) readFile(f);
                e.target.value = '';
              }}
            />
            <div className="flex items-center gap-3">
              <Upload className="w-5 h-5 text-blue-600 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold text-slate-800">
                  {rows.length > 0
                    ? 'Andere CSV-Datei auswählen oder hierher ziehen'
                    : 'Jira-Structure-CSV-Datei hier ablegen'}
                </p>
                <p className="text-slate-500">
                  Unterstützt Semikolon (<code>;</code>) und Komma (<code>,</code>),
                  UTF-8 &amp; ISO-Datumsformate.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  triggerTextDownload(
                    generateSampleJiraCsv(),
                    'jira-structure-beispiel.csv'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                Beispiel-CSV
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                Datei wählen
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {rows.length > 0 && (
            <>
              {/* Delimiter, Effort Unit, Multi-Team & Assignee Role Options */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <label className="block text-xs font-bold text-slate-800 mb-2">
                    Erkanntes Trennzeichen
                  </label>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleDelimiterSwitch(';')}
                      className={`px-3 py-1 rounded-md font-medium ${
                        delimiter === ';'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Semikolon (;)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelimiterSwitch(',')}
                      className={`px-3 py-1 rounded-md font-medium ${
                        delimiter === ','
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Komma (,)
                    </button>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <label className="block text-xs font-bold text-slate-800 mb-2">
                    Aufwand-Einheit (Effort)
                  </label>
                  <select
                    value={effortUnit}
                    onChange={(e) => setEffortUnit(e.target.value as EffortUnit)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                  >
                    <option value="days">Personentage (PT)</option>
                    <option value="hours">Stunden (÷ 8)</option>
                    <option value="seconds">Jira Sekunden (÷ 28.800)</option>
                  </select>
                  {sampleEffortPreview && (
                    <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                      Beispiel Zeile 1: „{sampleEffortPreview.raw}“ →{' '}
                      <span className="font-semibold text-slate-800">
                        {sampleEffortPreview.converted} PT
                      </span>
                    </p>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <label className="block text-xs font-bold text-slate-800 mb-2">
                    Mehrere Teams in einer Zelle
                  </label>
                  <select
                    value={multiTeamStrategy}
                    onChange={(e) =>
                      setMultiTeamStrategy(e.target.value as MultiTeamStrategy)
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                  >
                    <option value="split">
                      Aufwand gleichmäßig aufteilen
                    </option>
                    <option value="first">
                      Nur erstes genanntes Team zuordnen
                    </option>
                  </select>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Kann später pro Zeile angepasst werden.
                  </p>
                </div>

                <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3.5">
                  <label className="block text-xs font-bold text-slate-800 mb-2">
                    Jira-Assignee übernehmen als
                  </label>
                  <select
                    value={assigneeRole}
                    onChange={(e) =>
                      handleAssigneeRoleChange(
                        e.target.value as AssigneeImportRole
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white text-xs font-semibold text-slate-800"
                  >
                    <option value="projectLead">
                      Projektleiter (PL) — Standard
                    </option>
                    <option value="both">
                      Projektleiter (PL) + Bearbeiter (PT)
                    </option>
                    <option value="assignee">Nur Bearbeiter (PT)</option>
                  </select>
                  <p className="mt-1.5 text-[11px] text-sky-900/80">
                    {assigneeRole === 'projectLead'
                      ? 'PT bleiben im Team-Pool (keine Doppelzählung).'
                      : assigneeRole === 'both'
                      ? 'Setzt PL und weist den Aufwand zusätzlich zu.'
                      : 'Weist Aufwand operativ zu, ohne PL zu setzen.'}
                  </p>
                </div>
              </div>

              {!isDemo &&
                (existingTeamCapacities.length > 0 ||
                  existingPeople.length > 0) && (
                  <label className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={importMode === 'merge' || keepUnreferencedExisting}
                      disabled={importMode === 'merge'}
                      onChange={(e) =>
                        setKeepUnreferencedExisting(e.target.checked)
                      }
                      className="rounded border-slate-300 text-blue-600 disabled:opacity-60"
                    />
                    <span>
                      Nicht in dieser CSV enthaltene Teams &amp; Personen behalten
                      {importMode === 'merge' && (
                        <span className="ml-1.5 text-[11px] text-slate-500">
                          (im Delta-Merge automatisch aktiv)
                        </span>
                      )}
                    </span>
                  </label>
                )}

              {/* Delta Re-Import Mode (when a non-demo portfolio is already loaded) */}
              {canDeltaMerge && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-indigo-950">
                      <GitMerge className="w-4 h-4 text-indigo-600" />
                      Import-Modus (bestehendes Portfolio erkannt)
                    </div>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setImportMode('merge')}
                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                          importMode === 'merge'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Delta-Merge (empfohlen)
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportMode('replace')}
                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                          importMode === 'replace'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Komplett ersetzen
                      </button>
                    </div>
                  </div>

                  {importMode === 'merge' && previewBuild.mergePreview && (
                    <>
                      <div className="flex flex-wrap items-center gap-2 tabular-nums">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[11px]">
                          +{previewBuild.mergePreview.summary.addedCount} Neu
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200 font-bold text-[11px]">
                          ~{previewBuild.mergePreview.summary.updatedCount}{' '}
                          Geändert
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-[11px]">
                          ={previewBuild.mergePreview.summary.unchangedCount}{' '}
                          Unverändert
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[11px]">
                          !{previewBuild.mergePreview.summary.missingCount} Nicht
                          im Export
                        </span>
                        {previewBuild.mergePreview.deltaItems.some(
                          (d) => d.kind !== 'unchanged'
                        ) && (
                          <button
                            type="button"
                            onClick={() => setShowDeltaDetails((v) => !v)}
                            className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 text-[11px] font-semibold"
                          >
                            {showDeltaDetails ? (
                              <>
                                <ChevronUp className="w-3 h-3" />
                                Details ausblenden
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3 h-3" />
                                Delta-Vorschau
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-700">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={preserveGovernanceMetadata}
                            onChange={(e) =>
                              setPreserveGovernanceMetadata(e.target.checked)
                            }
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          CAB-Metadaten erhalten (Fristen, Gruppen, Pflicht-Override)
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={preserveManualAssignments}
                            onChange={(e) =>
                              setPreserveManualAssignments(e.target.checked)
                            }
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          Manuelle Zuweisungen / PL behalten (wenn CSV leer)
                        </label>
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-semibold">Fehlende Tickets:</span>
                          <select
                            value={missingStrategy}
                            onChange={(e) =>
                              setMissingStrategy(
                                e.target.value as CsvMissingStrategy
                              )
                            }
                            className="px-2 py-0.5 rounded border border-slate-300 bg-white text-[11px] font-semibold"
                          >
                            <option value="keep">Beibehalten</option>
                            <option value="remove">Entfernen</option>
                          </select>
                        </div>
                      </div>

                      {showDeltaDetails && (
                        <div className="max-h-40 overflow-y-auto rounded-lg border border-indigo-200 bg-white divide-y divide-slate-100 text-[11px]">
                          {previewBuild.mergePreview.deltaItems
                            .filter((d) => d.kind !== 'unchanged')
                            .map((item) => (
                              <div
                                key={`${item.kind}-${item.key}`}
                                className="px-3 py-1.5 flex flex-wrap items-center gap-2"
                              >
                                <span
                                  className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                                    item.kind === 'added'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : item.kind === 'updated'
                                      ? 'bg-blue-100 text-blue-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {item.kind === 'added'
                                    ? 'Neu'
                                    : item.kind === 'updated'
                                    ? 'Geändert'
                                    : missingStrategy === 'keep'
                                    ? 'Behalten'
                                    : 'Entfernt'}
                                </span>
                                <span className="font-mono font-bold text-slate-800">
                                  {item.key}
                                </span>
                                <span className="text-slate-600 truncate max-w-[240px]">
                                  {item.title}
                                </span>
                                {item.changedFields.length > 0 && (
                                  <span className="text-slate-500 ml-auto">
                                    {item.changedFields
                                      .map(
                                        (cf) =>
                                          `${cf.field}: ${cf.before} → ${cf.after}`
                                      )
                                      .join(' · ')}
                                  </span>
                                )}
                              </div>
                            ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Column Mapping Grid */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
                  Spalten-Zuordnung (Fuzzy-Auto-Mapping)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {TARGET_FIELDS.map((field) => {
                    const value = mapping[field.key] || '';
                    return (
                      <div
                        key={field.key}
                        className={`rounded-lg border p-2.5 ${
                          value
                            ? 'border-emerald-200 bg-emerald-50/30'
                            : field.required
                            ? 'border-red-200 bg-red-50/40'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-bold text-slate-800">
                            {field.label}
                          </span>
                          {value && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                        </div>
                        <select
                          value={value}
                          onChange={(e) =>
                            setMapping((prev) => ({
                              ...prev,
                              [field.key]: e.target.value || null
                            }))
                          }
                          className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                        >
                          <option value="">— Nicht zugeordnet —</option>
                          {headers.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                        <p className="mt-1 text-[10px] text-slate-500 truncate">
                          {field.hint}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* IssueType Filter */}
              {distinctIssueTypes.length > 0 && (
                <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        Vorgangstyp-Filter (Doppelzählungen durch Sub-Tasks vermeiden)
                      </h4>
                      <p className="text-[11px] text-slate-600">
                        Wählen Sie, welche Jira-Ebenen importiert werden sollen.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {distinctIssueTypes.map(({ type, count }) => {
                      const checked = selectedIssueTypes.includes(type);
                      return (
                        <label
                          key={type}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer select-none ${
                            checked
                              ? 'bg-white border-blue-400 text-slate-900 font-semibold'
                              : 'bg-slate-100 border-slate-200 text-slate-500'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedIssueTypes((prev) => [...prev, type]);
                              } else {
                                setSelectedIssueTypes((prev) =>
                                  prev.filter((t) => t !== type)
                                );
                              }
                            }}
                            className="rounded border-slate-300 text-blue-600"
                          />
                          <span>{type}</span>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            ({count})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Status Filter */}
              {distinctStatuses.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        Status-Filter (alle Status standardmäßig sichtbar)
                      </h4>
                      <p className="text-[11px] text-slate-600">
                        Abgeschlossene oder gestoppte Vorgänge können optional vom Import ausgeschlossen werden.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedStatuses(
                            distinctStatuses
                              .filter(
                                (s) =>
                                  s.normalized !== 'completed' &&
                                  s.normalized !== 'stopped'
                              )
                              .map((s) => s.rawStatus)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                      >
                        Abgeschlossene/Gestoppte ausblenden
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedStatuses(
                            distinctStatuses.map((s) => s.rawStatus)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                      >
                        Alle
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {distinctStatuses.map(({ rawStatus, normalized, count }) => {
                      const checked = selectedStatuses.includes(rawStatus);
                      return (
                        <label
                          key={rawStatus}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer select-none ${
                            checked
                              ? 'bg-white border-slate-400 text-slate-900 font-semibold'
                              : 'bg-slate-100 border-slate-200 text-slate-500'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedStatuses((prev) => [...prev, rawStatus]);
                              } else {
                                setSelectedStatuses((prev) =>
                                  prev.filter((s) => s !== rawStatus)
                                );
                              }
                            }}
                            className="rounded border-slate-300 text-blue-600"
                          />
                          <span>{rawStatus}</span>
                          {(normalized === 'completed' || normalized === 'stopped') && (
                            <span className="px-1 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                              {normalized === 'completed' ? 'Erledigt' : 'Gestoppt'}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            ({count})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Import Report */}
              {previewBuild.report && (
                <CsvImportReportPanel
                  report={previewBuild.report}
                  fileName={fileName}
                />
              )}

              {/* 5-Row Raw Preview */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Vorschau (erste {previewRows.length} Zeilen der CSV)
                </h3>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200">
                        {headers.map((h) => {
                          const mappedTarget = reverseMappedHeader.get(h);
                          return (
                            <th
                              key={h}
                              className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap"
                            >
                              <div>{h}</div>
                              {mappedTarget && mappedTarget.length > 0 && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                                  → {mappedTarget.join(', ')}
                                </span>
                              )}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewRows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50">
                          {headers.map((h) => (
                            <td
                              key={h}
                              className="py-2 px-3 text-slate-600 whitespace-nowrap max-w-[220px] truncate"
                            >
                              {row[h] || '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-slate-600 tabular-nums">
            {rows.length > 0 ? (
              <span>
                Import-Ergebnis:{' '}
                <strong className="text-slate-900">{previewBuild.total}</strong>{' '}
                Projekte ({previewBuild.scheduled} eingeplant,{' '}
                {previewBuild.unscheduled} Backlog) ·{' '}
                <strong className="text-slate-900">
                  {previewBuild.teamsCount}
                </strong>{' '}
                Teams
                {previewBuild.peopleCount > 0 && (
                  <>
                    {' '}·{' '}
                    <strong className="text-slate-900">
                      {previewBuild.peopleCount}
                    </strong>{' '}
                    Personen
                  </>
                )}{' '}
                erkannt
              </span>
            ) : (
              'Wählen Sie eine CSV-Datei aus, um das Spalten-Mapping zu starten.'
            )}
          </div>
          <div className="flex items-center gap-2.5 self-end sm:self-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              Abbrechen
            </button>
            <button
              type="button"
              disabled={rows.length === 0 || !mapping.title || previewBuild.total === 0}
              onClick={handleConfirmImport}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm"
            >
              {previewBuild.total > 0
                ? `${previewBuild.total} Projekte importieren`
                : 'Importieren'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
