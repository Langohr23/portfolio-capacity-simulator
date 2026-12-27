import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Filter,
  Info,
  Search,
  UserCheck,
  XCircle
} from 'lucide-react';
import {
  CsvImportReasonCode,
  CsvImportReport,
  CsvImportReportEntry
} from '../utils/csvImporter';
import { triggerTextDownload } from '../utils/csvExporter';

interface CsvImportReportPanelProps {
  report: CsvImportReport;
  fileName: string;
}

const REASON_META: Record<
  CsvImportReasonCode,
  { label: string; badgeClass: string; category: 'filtered' | 'warning' }
> = {
  issue_type_filtered: {
    label: 'IssueType ausgefiltert',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    category: 'filtered'
  },
  status_filtered: {
    label: 'Status ausgefiltert',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    category: 'filtered'
  },
  invalid_date: {
    label: 'Ungültiges Datum',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    category: 'warning'
  },
  end_before_start: {
    label: 'Ende vor Start',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    category: 'warning'
  },
  incomplete_dates: {
    label: 'Unvollständiges Datum',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    category: 'warning'
  },
  missing_dates: {
    label: 'Kein Zielstart-/Zielenddatum',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    category: 'warning'
  },
  zero_effort: {
    label: 'Aufwand fehlt / 0 PT',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    category: 'warning'
  },
  missing_key: {
    label: 'Fehlender Key',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    category: 'warning'
  },
  missing_title: {
    label: 'Fehlender Titel',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    category: 'warning'
  },
  duplicate_key: {
    label: 'Doppelter Key',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
    category: 'warning'
  },
  status_inactive: {
    label: 'Status: Abgeschlossen/Gestoppt',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    category: 'warning'
  }
};

type ViewScope = 'attention' | 'filtered' | 'warning' | 'all';

function buildPlainTextReport(
  report: CsvImportReport,
  fileName: string,
  entries: CsvImportReportEntry[]
): string {
  const lines: string[] = [
    `Import-Report: ${fileName || 'Jira-Import.csv'}`,
    `==================================================`,
    `Gelesene CSV-Zeilen gesamt: ${report.totalRows}`,
    `Übernommene Projekte:       ${report.importedCount} (${report.scheduledCount} eingeplant, ${report.unscheduledCount} Backlog)`,
    `Herausgefiltert:            ${report.filteredCount}`,
    `Mit Hinweisen übernommen:   ${report.warningCount}`,
    `Namen „Nachname, Vorname“:  ${report.lastFirstNamesCount}`,
    `Neu entdeckte Teams/Pers.:  ${report.newTeamsCount} Teams, ${report.newPeopleCount} Personen`,
    ``,
    `Einträge (${entries.length}):`
  ];

  for (const e of entries) {
    const reasonLabels = e.reasons.map((r) => REASON_META[r].label).join(', ');
    const statusLabel = e.rawStatus || e.normalizedStatus;
    lines.push(
      `Zeile ${e.rowNumber} | ${e.key} | ${e.title} | Status: ${statusLabel} | Ergebnis: ${e.outcome.toUpperCase()}${
        reasonLabels ? ` | Gründe: ${reasonLabels}` : ''
      }${e.details.length > 0 ? ` | Details: ${e.details.join('; ')}` : ''}`
    );
  }
  return lines.join('\n');
}

export const CsvImportReportPanel: React.FC<CsvImportReportPanelProps> = ({
  report,
  fileName
}) => {
  const [scope, setScope] = useState<ViewScope>('attention');
  const [reasonFilter, setReasonFilter] = useState<CsvImportReasonCode | 'ALL'>(
    'ALL'
  );
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);

  const activeReasonChips = useMemo(() => {
    return (Object.keys(REASON_META) as CsvImportReasonCode[])
      .map((code) => ({
        code,
        count: report.reasonCounts[code] || 0,
        ...REASON_META[code]
      }))
      .filter((item) => item.count > 0);
  }, [report.reasonCounts]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.entries.filter((entry) => {
      if (scope === 'attention' && entry.outcome === 'imported') return false;
      if (scope === 'filtered' && entry.outcome !== 'filtered') return false;
      if (scope === 'warning' && entry.outcome !== 'warning') return false;
      if (reasonFilter !== 'ALL' && !entry.reasons.includes(reasonFilter)) {
        return false;
      }
      if (q) {
        const hay = `${entry.rowNumber} ${entry.key} ${entry.title} ${entry.rawStatus} ${entry.issueType} ${entry.details.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report.entries, scope, reasonFilter, search]);

  const handleCopyReport = async () => {
    const text = buildPlainTextReport(report, fileName, filteredEntries);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  const handleDownloadCsvReport = () => {
    const header = [
      'Zeile',
      'Ergebnis',
      'Key',
      'Titel',
      'Vorgangstyp',
      'Status (CSV)',
      'Status (Normalisiert)',
      'Markierungen',
      'Details'
    ].join(';');
    const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const body = filteredEntries.map((e) =>
      [
        e.rowNumber,
        e.outcome,
        esc(e.key),
        esc(e.title),
        esc(e.issueType),
        esc(e.rawStatus),
        esc(e.normalizedStatus),
        esc(e.reasons.map((r) => REASON_META[r].label).join(', ')),
        esc(e.details.join(' | '))
      ].join(';')
    );
    const baseName = (fileName || 'import').replace(/\.csv$/i, '');
    triggerTextDownload(
      '\uFEFF' + [header, ...body].join('\r\n'),
      `${baseName}-import-report.csv`
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Import-Report &amp; Zeilenprotokoll
          </h3>
          <p className="text-[11px] text-slate-500">
            Transparente Prüfung aller gelesenen CSV-Zeilen vor dem Übernehmen in den Plan.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Kopiert
              </>
            ) : (
              <>
                <ClipboardCopy className="w-3.5 h-3.5" />
                Report kopieren
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownloadCsvReport}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
          >
            <Download className="w-3.5 h-3.5" />
            Report-CSV
          </button>
        </div>
      </div>

      {/* KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-[11px] font-semibold text-slate-500">
            Gelesene CSV-Zeilen
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
            {report.totalRows}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Vollständig geparst
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800">
            <span>Übernommene Projekte</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-emerald-950 tabular-nums">
            {report.importedCount}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-800/80 tabular-nums">
            {report.scheduledCount} eingeplant · {report.unscheduledCount} Backlog
          </div>
        </div>

        <div
          className={`rounded-xl border p-3 ${
            report.filteredCount > 0 || report.warningCount > 0
              ? 'border-amber-200 bg-amber-50/50'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
            <span>Gefiltert / Hinweise</span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
            {report.filteredCount} / {report.warningCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            {report.filteredCount} übersprungen · {report.warningCount} auffällig
          </div>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-sky-900">
            <span>Erkannte Sonderfälle</span>
            <UserCheck className="w-3.5 h-3.5 text-sky-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-sky-950 tabular-nums">
            {report.lastFirstNamesCount}
          </div>
          <div className="mt-0.5 text-[11px] text-sky-900/80 tabular-nums">
            „Nachname, Vorname“ · +{report.newTeamsCount} Teams / +{report.newPeopleCount} Pers.
          </div>
        </div>
      </div>

      {/* Reason Breakdown Chips */}
      {activeReasonChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-600 mr-1 inline-flex items-center gap-1">
            <Filter className="w-3 h-3" />
            Gründe:
          </span>
          <button
            type="button"
            onClick={() => setReasonFilter('ALL')}
            className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold transition-colors ${
              reasonFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Alle
          </button>
          {activeReasonChips.map((chip) => {
            const active = reasonFilter === chip.code;
            return (
              <button
                key={chip.code}
                type="button"
                onClick={() => {
                  setReasonFilter(active ? 'ALL' : chip.code);
                  if (!active && scope === 'all') return;
                  if (!active) setScope('attention');
                }}
                className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold tabular-nums transition-all ${
                  active
                    ? 'ring-2 ring-slate-900/30 ' + chip.badgeClass
                    : chip.badgeClass + ' opacity-85 hover:opacity-100'
                }`}
              >
                {chip.label} ({chip.count})
              </button>
            );
          })}
        </div>
      )}

      {/* Filter Bar + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
          {(
            [
              { id: 'attention', label: `Auffällige (${report.filteredCount + report.warningCount})` },
              { id: 'filtered', label: `Übersprungen (${report.filteredCount})` },
              { id: 'warning', label: `Hinweise (${report.warningCount})` },
              { id: 'all', label: `Alle Zeilen (${report.totalRows})` }
            ] as Array<{ id: ViewScope; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id)}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                scope === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Suche Key, Titel, Status..."
            className="w-full pl-8 pr-3 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Row-by-row Log Table */}
      <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white">
        {filteredEntries.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {report.filteredCount === 0 && report.warningCount === 0 && scope === 'attention'
              ? 'Alle CSV-Zeilen wurden ohne Auffälligkeiten oder Filterungen übernommen.'
              : 'Keine Zeilen für den gewählten Filter gefunden.'}
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 z-10">
              <tr>
                <th className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">
                  Zeile
                </th>
                <th className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">
                  Key
                </th>
                <th className="py-2 px-3 font-semibold text-slate-700">
                  Titel / Zusammenfassung
                </th>
                <th className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">
                  Status
                </th>
                <th className="py-2 px-3 font-semibold text-slate-700">
                  Markierung / Grund
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEntries.map((entry) => (
                <tr key={`${entry.rowNumber}-${entry.key}`} className="hover:bg-slate-50/80 align-top">
                  <td className="py-2 px-3 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                    #{entry.rowNumber}
                  </td>
                  <td className="py-2 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                    {entry.rawKey ? entry.key : <span className="text-slate-400 italic">{entry.key}</span>}
                  </td>
                  <td className="py-2 px-3 text-slate-700 max-w-[240px]">
                    <div className="truncate font-medium" title={entry.title}>
                      {entry.title}
                    </div>
                    {entry.issueType && (
                      <div className="text-[10px] text-slate-400">{entry.issueType}</div>
                    )}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap text-[11px]">
                    {entry.rawStatus ? (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {entry.rawStatus}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-2 px-3">
                    {entry.reasons.length === 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        Sauber übernommen
                      </span>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex flex-wrap gap-1">
                          {entry.reasons.map((r) => (
                            <span
                              key={r}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${REASON_META[r].badgeClass}`}
                            >
                              {entry.outcome === 'filtered' ? (
                                <XCircle className="w-2.5 h-2.5" />
                              ) : (
                                <Info className="w-2.5 h-2.5" />
                              )}
                              {REASON_META[r].label}
                            </span>
                          ))}
                        </div>
                        {entry.details.length > 0 && (
                          <div className="text-[11px] text-slate-500">
                            {entry.details.join(' · ')}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
