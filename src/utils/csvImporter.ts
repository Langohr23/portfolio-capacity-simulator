import Papa from 'papaparse';
import {
  ColumnMapping,
  DEFAULT_DEPARTMENTS,
  DEFAULT_LAYERS,
  Department,
  EffortUnit,
  LAYER_COLORS,
  LayerConfig,
  MappingFieldKey,
  MultiTeamStrategy,
  PersonCapacity,
  PortfolioLayer,
  Project,
  ProjectAssignment,
  ProjectStatus,
  TeamCapacity
} from '../types/portfolio';
import {
  addMonthsISO,
  daysInMonth,
  getCurrentMonthStart,
  parseFlexibleDate,
  toIsoDate
} from './dateUtils';

export interface ParsedCsvResult {
  headers: string[];
  rows: Record<string, string>[];
  detectedDelimiter: ';' | ',';
}

export function detectDelimiter(text: string): ';' | ',' {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 10);

  let semicolons = 0;
  let commas = 0;

  for (const line of lines) {
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (!inQuotes) {
        if (ch === ';') semicolons++;
        if (ch === ',') commas++;
      }
    }
  }

  return semicolons >= commas ? ';' : ',';
}

export function parseCsvRaw(
  text: string,
  overrideDelimiter?: ';' | ','
): ParsedCsvResult {
  const cleanText = text.replace(/^\uFEFF/, '');
  const detectedDelimiter = overrideDelimiter ?? detectDelimiter(cleanText);

  const result = Papa.parse<Record<string, string>>(cleanText, {
    header: true,
    delimiter: detectedDelimiter,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim()
  });

  const headers = (result.meta.fields || []).filter((h) => h.length > 0);
  const rows = (result.data || []).filter((row) =>
    Object.values(row).some((v) => String(v ?? '').trim() !== '')
  );

  return {
    headers,
    rows,
    detectedDelimiter
  };
}

/**
 * Removes leading spaces, non-breaking spaces, tabs, and Jira Structure tree prefixes
 * (e.g. "  ├─ ", "└─ ", "|-- ", "> ") from exported titles.
 */
export function cleanStructureTitle(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/^[\s\u00A0\u200B\t|├└│─\-+•>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses numbers formatted in German (1.200,5 / 45,5) or English (1,200.5 / 45.5).
 */
export function parseLocaleNumber(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (!raw) return 0;
  let cleaned = String(raw)
    .trim()
    .replace(/[^\d.,-]/g, '');
  if (!cleaned) return 0;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Whichever appears last is the decimal separator
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts.length > 2) {
      // Multiple commas -> thousands separators (e.g. "1,200,000")
      cleaned = cleaned.replace(/,/g, '');
    } else if (
      parts.length === 2 &&
      parts[1].length === 3 &&
      parts[0].replace(/^-/, '').length >= 1 &&
      parts[0].replace(/^-/, '').length <= 3
    ) {
      // Ambiguous single comma with 3 trailing digits (e.g. "1,200"): treat as decimal only if leading is 0
      cleaned =
        parts[0].replace(/^-/, '') === '0'
          ? cleaned.replace(',', '.')
          : cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  } else if (hasDot) {
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      // Multiple dots -> German thousands separators (e.g. "1.200.000")
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

export function convertEffortToDays(rawValue: number, unit: EffortUnit): number {
  if (!Number.isFinite(rawValue) || rawValue <= 0) return 0;
  let days = rawValue;
  if (unit === 'hours') {
    days = rawValue / 8;
  } else if (unit === 'seconds') {
    days = rawValue / 28800;
  }
  return Math.round(days * 10) / 10;
}

export function normalizeProjectStatus(
  raw: string | undefined | null
): ProjectStatus {
  const val = (raw || '').trim().toLowerCase();
  if (!val) return 'active';

  if (
    val === 'done' ||
    val === 'fertig' ||
    val === 'abgeschlossen' ||
    val === 'erledigt' ||
    val === 'closed' ||
    val === 'geschlossen' ||
    val === 'resolved' ||
    val === 'gelöst' ||
    val === 'geloest' ||
    val === 'complete' ||
    val === 'completed' ||
    val === 'finished' ||
    val === 'beendet' ||
    val === 'deployed' ||
    val === 'released' ||
    val === 'veröffentlicht' ||
    val === 'veroeffentlicht'
  ) {
    return 'completed';
  }

  if (
    val === 'stopped' ||
    val === 'gestoppt' ||
    val === 'stop' ||
    val === 'cancelled' ||
    val === 'canceled' ||
    val === 'abgebrochen' ||
    val === 'rejected' ||
    val === 'abgelehnt' ||
    val === 'verworfen' ||
    val === 'discarded'
  ) {
    return 'stopped';
  }

  if (
    val === 'paused' ||
    val === 'pausiert' ||
    val === 'on hold' ||
    val === 'parked' ||
    val === 'zurückgestellt' ||
    val === 'zurueckgestellt'
  ) {
    return 'paused';
  }

  return 'active';
}

export function normalizeLayer(
  raw: string | undefined | null,
  configuredLayers: LayerConfig[] = DEFAULT_LAYERS
): PortfolioLayer {
  const layers = configuredLayers.length > 0 ? configuredLayers : DEFAULT_LAYERS;
  const fallbackId =
    layers.find((l) => l.id === 'Grow')?.id || layers[0].id || 'Grow';

  const trimmed = (raw || '').trim();
  if (!trimmed) return fallbackId;

  const norm = (s: string) =>
    s.trim().toLowerCase().replace(/\s*\/\s*/g, '/');
  const target = norm(trimmed);

  const exact = layers.find(
    (l) =>
      norm(l.id) === target ||
      norm(l.label) === target ||
      norm(l.shortLabel) === target
  );
  if (exact) return exact.id;

  const val = trimmed.toLowerCase();
  const findByPattern = (re: RegExp): string | null => {
    const match = layers.find(
      (l) =>
        re.test(l.id.toLowerCase()) ||
        re.test(l.label.toLowerCase()) ||
        re.test(l.shortLabel.toLowerCase())
    );
    return match ? match.id : null;
  };

  if (
    val.includes('mandat') ||
    val.includes('complian') ||
    val.includes('regulat') ||
    val.includes('pflicht') ||
    val.includes('nis2') ||
    val.includes('dora') ||
    val.includes('audit') ||
    val.includes('legal')
  ) {
    const hit = findByPattern(/mandat|complian|regulat|pflicht/);
    if (hit) return hit;
  }
  if (
    val.includes('tech') ||
    val.includes('debt') ||
    val.includes('schuld') ||
    val.includes('legacy') ||
    val.includes('refactor') ||
    val.includes('wartung')
  ) {
    const hit = findByPattern(/tech|debt|schuld/);
    if (hit) return hit;
  }
  if (
    val.includes('trans') ||
    val.includes('modern')
  ) {
    const hit = findByPattern(/trans|modern/);
    if (hit) return hit;
  }
  if (
    val.includes('run') ||
    val.includes('betrieb') ||
    val.includes('ops') ||
    val.includes('operat') ||
    val.includes('bau') ||
    val.includes('support') ||
    val.includes('ktlo')
  ) {
    const hit = findByPattern(/\brun\b|betrieb|\bops\b|operat/);
    if (hit) return hit;
  }
  if (val.includes('grow') || val.includes('wachs') || val.includes('busi')) {
    const hit = findByPattern(/grow|wachs/);
    if (hit) return hit;
  }

  // Unknown custom layer value from CSV -> preserve as new layer
  return trimmed;
}

/**
 * Parses classic Jira priority labels (English & German, P1–P5, Blocker/Critical/Major/Minor/Trivial)
 * as well as numeric scores (1–100) into a normalized 1–100 score.
 */
export function parsePriorityScore(
  raw: string | number | null | undefined
): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0
      ? Math.min(100, Math.max(1, Math.round(raw)))
      : null;
  }

  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const val = trimmed.toLowerCase();

  // Check superlatives before base words (e.g. "highest" before "high", "lowest" before "low")
  if (
    val.includes('highest') ||
    val.includes('höchste') ||
    val.includes('hoechste') ||
    val.includes('sehr hoch') ||
    val.includes('critical') ||
    val.includes('kritisch') ||
    val.includes('blocker') ||
    val === 'p1' ||
    val === 'prio 1' ||
    val.includes('must')
  ) {
    return 95;
  }
  if (
    val.includes('lowest') ||
    val.includes('niedrigste') ||
    val.includes('sehr niedrig') ||
    val.includes('trivial') ||
    val === 'p5' ||
    val === 'prio 5' ||
    val.includes("won't") ||
    val.includes('wont')
  ) {
    return 15;
  }
  if (
    val.includes('high') ||
    val.includes('hoch') ||
    val.includes('major') ||
    val.includes('wichtig') ||
    val === 'p2' ||
    val === 'prio 2' ||
    val.includes('should')
  ) {
    return 80;
  }
  if (
    val.includes('medium') ||
    val.includes('mittel') ||
    val.includes('normal') ||
    val.includes('moderate') ||
    val === 'p3' ||
    val === 'prio 3' ||
    val.includes('could')
  ) {
    return 55;
  }
  if (
    val.includes('low') ||
    val.includes('niedrig') ||
    val.includes('minor') ||
    val.includes('gering') ||
    val === 'p4' ||
    val === 'prio 4'
  ) {
    return 30;
  }

  // Fallback: numeric score (e.g. WSJF or 1–100)
  const num = parseLocaleNumber(trimmed);
  if (num > 0) {
    return Math.min(100, Math.max(1, Math.round(num)));
  }

  return null;
}

const FIELD_ALIASES: Record<MappingFieldKey, string[]> = {
  key: [
    'key',
    'issue key',
    'vorgangsschlüssel',
    'vorgangsschluessel',
    'schlüssel',
    'schluessel',
    'id',
    'jira key',
    'ticket'
  ],
  title: [
    'summary',
    'zusammenfassung',
    'title',
    'titel',
    'name',
    'thema',
    'projekt',
    'project',
    'vorgang'
  ],
  issueType: [
    'issue type',
    'issuetype',
    'vorgangstyp',
    'typ',
    'type',
    'ebene',
    'level'
  ],
  status: [
    'status',
    'vorgangsstatus',
    'issue status',
    'zustand',
    'state'
  ],
  layer: [
    'layer',
    'portfolio layer',
    'portfolio-layer',
    'kategorie',
    'category',
    'investment category',
    'portfolio kategorie',
    'bucket',
    'strategic theme'
  ],
  department: [
    'abteilung',
    'department',
    'bereich',
    'division',
    'org unit',
    'organisationseinheit'
  ],
  team: [
    'team',
    'teams',
    'engpass',
    'engpass-rolle',
    'rolle',
    'squad',
    'delivery team',
    'komponente',
    'component'
  ],
  assignee: [
    'assignee',
    'bearbeiter',
    'zugewiesene person',
    'person',
    'personen',
    'owner',
    'verantwortlicher',
    'mitarbeiter',
    'resource',
    'ressource',
    'spezialist'
  ],
  projectLead: [
    'projektleiter',
    'project lead',
    'project manager',
    'projektmanager',
    'projektleitung',
    'pl',
    'pm'
  ],
  requiredSkills: [
    'required skills',
    'requiredskills',
    'skills',
    'kompetenzen',
    'fähigkeiten',
    'faehigkeiten',
    'spezialthemen'
  ],
  startDate: [
    'zielstartdatum',
    'ziel-startdatum',
    'ziel startdatum',
    'zielstart',
    'target start date',
    'target start',
    'start date',
    'startdate',
    'startdatum',
    'start',
    'beginn',
    'planned start',
    'geplanter start',
    'from'
  ],
  endDate: [
    'zielenddatum',
    'ziel-enddatum',
    'ziel enddatum',
    'zielende',
    'target end date',
    'target end',
    'end date',
    'enddate',
    'enddatum',
    'ende',
    'due date',
    'duedate',
    'fälligkeitsdatum',
    'faelligkeitsdatum',
    'planned end',
    'geplantes ende',
    'bis'
  ],
  hardDeadline: [
    'hard deadline',
    'deadline',
    'frist',
    'harte frist',
    'stichtag',
    'support ende',
    'support-ende',
    'lizenz ende',
    'lizenz-ende',
    'compliance frist',
    'compliance-frist',
    'eol',
    'eos'
  ],
  effort: [
    'effort',
    'aufwand',
    'estimate',
    'original estimate',
    'ursprüngliche schätzung',
    'ursprungliche schatzung',
    'schätzung',
    'personentage',
    'pt',
    'story points',
    'days',
    'remaining estimate',
    'time spent'
  ],
  score: [
    'priority',
    'score',
    'priority score',
    'prioritäts-score',
    'prioritaets-score',
    'priorität',
    'prioritaet',
    'wsjf',
    'rank',
    'wert',
    'prio'
  ],
  dependencies: [
    'dependencies',
    'dependency',
    'abhängigkeiten',
    'abhaengigkeiten',
    'blocker',
    'blocked by',
    'blockiert durch',
    'linked issues',
    'verknüpfte vorgänge',
    'predecessor'
  ]
};

function normalizeHeader(str: string): string {
  return str
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function scoreHeaderMatch(header: string, aliases: string[]): number {
  const h = normalizeHeader(header);
  if (!h) return 0;
  let best = 0;

  for (const rawAlias of aliases) {
    const alias = normalizeHeader(rawAlias);
    if (h === alias) {
      // Prefer explicit target/ziel date columns if both generic and target columns exist
      if (alias.includes('ziel') || alias.includes('target')) {
        return 102;
      }
      return 100;
    }
    if (h.includes(alias) || alias.includes(h)) {
      const ratio = Math.min(h.length, alias.length) / Math.max(h.length, alias.length);
      best = Math.max(best, 72 + Math.round(ratio * 22));
    }
    const maxLen = Math.max(h.length, alias.length);
    if (maxLen >= 4) {
      const dist = levenshtein(h, alias);
      const sim = 1 - dist / maxLen;
      if (sim >= 0.65) {
        best = Math.max(best, Math.round(sim * 80));
      }
    }
  }
  return best;
}

/**
 * Automatically maps CSV headers to portfolio target fields via fuzzy matching.
 * Each CSV column can be assigned to at most one target field.
 */
export function autoMapColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {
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
  };

  const candidates: Array<{
    field: MappingFieldKey;
    header: string;
    score: number;
  }> = [];

  (Object.keys(FIELD_ALIASES) as MappingFieldKey[]).forEach((field) => {
    headers.forEach((header) => {
      const score = scoreHeaderMatch(header, FIELD_ALIASES[field]);
      if (score >= 55) {
        candidates.push({ field, header, score });
      }
    });
  });

  candidates.sort((a, b) => b.score - a.score);
  const usedHeaders = new Set<string>();

  for (const c of candidates) {
    if (mapping[c.field] === null && !usedHeaders.has(c.header)) {
      mapping[c.field] = c.header;
      usedHeaders.add(c.header);
    }
  }

  return mapping;
}

export function extractDistinctIssueTypes(
  rows: Record<string, string>[],
  issueTypeColumn: string | null
): Array<{ type: string; count: number }> {
  if (!issueTypeColumn) return [];
  const counts = new Map<string, number>();
  for (const row of rows) {
    const val = (row[issueTypeColumn] || '').trim() || '(Leer)';
    counts.set(val, (counts.get(val) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);
}

export function extractDistinctStatuses(
  rows: Record<string, string>[],
  statusColumn: string | null
): Array<{ rawStatus: string; normalized: ProjectStatus; count: number }> {
  if (!statusColumn) return [];
  const counts = new Map<string, { normalized: ProjectStatus; count: number }>();
  for (const row of rows) {
    const raw = (row[statusColumn] || '').trim() || '(Leer)';
    const existing = counts.get(raw);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(raw, {
        normalized: raw === '(Leer)' ? 'active' : normalizeProjectStatus(raw),
        count: 1
      });
    }
  }
  return Array.from(counts.entries())
    .map(([rawStatus, info]) => ({
      rawStatus,
      normalized: info.normalized,
      count: info.count
    }))
    .sort((a, b) => b.count - a.count);
}

export interface ParsedPersonNamesResult {
  names: string[];
  lastFirstCount: number;
}

/**
 * Parses person names from a CSV cell while preserving "Nachname, Vorname" as a single person.
 * Multiple people may be separated by ';', '/', '|', newline, or by ',' ONLY when each side
 * clearly represents a multi-word full name (e.g. "Lukas Klein, Timo Schulz").
 */
export function parsePersonNames(raw: string | null | undefined): ParsedPersonNamesResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { names: [], lastFirstCount: 0 };

  const segments = trimmed
    .split(/[;/|\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const names: string[] = [];
  let lastFirstCount = 0;

  for (const seg of segments) {
    if (!seg.includes(',')) {
      names.push(seg);
      continue;
    }

    const parts = seg
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length === 2) {
      const leftWords = parts[0].split(/\s+/).filter(Boolean).length;
      const rightWords = parts[1].split(/\s+/).filter(Boolean).length;

      // "Nachname, Vorname" (or "von Berg, Hans" / "Müller, Hans Peter"):
      // at least one side is a single word, so do NOT split at the comma.
      if (leftWords === 1 || rightWords === 1) {
        names.push(`${parts[0]}, ${parts[1]}`);
        lastFirstCount += 1;
      } else {
        // Both sides have 2+ words -> likely "Vorname1 Nachname1, Vorname2 Nachname2"
        names.push(parts[0], parts[1]);
      }
    } else if (parts.length > 2) {
      const allMultiWord = parts.every(
        (p) => p.split(/\s+/).filter(Boolean).length >= 2
      );
      if (allMultiWord) {
        names.push(...parts);
      } else {
        names.push(seg);
      }
    } else if (parts.length === 1) {
      names.push(parts[0]);
    }
  }

  return { names, lastFirstCount };
}

export type CsvImportRowOutcome = 'imported' | 'filtered' | 'warning';

export type CsvImportReasonCode =
  | 'issue_type_filtered'
  | 'status_filtered'
  | 'missing_dates'
  | 'incomplete_dates'
  | 'invalid_date'
  | 'end_before_start'
  | 'zero_effort'
  | 'missing_key'
  | 'missing_title'
  | 'duplicate_key'
  | 'status_inactive';

export interface CsvImportReportEntry {
  rowNumber: number;
  key: string;
  rawKey: string;
  title: string;
  issueType: string;
  rawStatus: string;
  normalizedStatus: ProjectStatus;
  outcome: CsvImportRowOutcome;
  reasons: CsvImportReasonCode[];
  details: string[];
}

export interface CsvImportReport {
  totalRows: number;
  importedCount: number;
  scheduledCount: number;
  unscheduledCount: number;
  filteredCount: number;
  warningCount: number;
  lastFirstNamesCount: number;
  newTeamsCount: number;
  newPeopleCount: number;
  reasonCounts: Record<CsvImportReasonCode, number>;
  entries: CsvImportReportEntry[];
}

export interface BuildProjectsOptions {
  effortUnit: EffortUnit;
  multiTeamStrategy: MultiTeamStrategy;
  allowedIssueTypes: string[] | null;
  allowedRawStatuses?: string[] | null;
  keepUnreferencedExisting?: boolean;
}

function slugifyPersonId(name: string, index: number): string {
  const base = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return base ? `person-${base}` : `person-${index}`;
}

export function buildProjectsFromCsv(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
  options: BuildProjectsOptions,
  existingCapacities: TeamCapacity[] = [],
  existingPeople: PersonCapacity[] = [],
  existingDepartments: Department[] = [],
  existingLayers: LayerConfig[] = DEFAULT_LAYERS
): {
  projects: Project[];
  layers: LayerConfig[];
  departments: Department[];
  teams: TeamCapacity[];
  people: PersonCapacity[];
  report: CsvImportReport;
} {
  const layersList: LayerConfig[] = (
    existingLayers.length > 0 ? existingLayers : DEFAULT_LAYERS
  ).map((l) => ({ ...l }));
  const layerIds = new Set(layersList.map((l) => l.id));
  const defaultLayerId =
    layersList.find((l) => l.id === 'Grow')?.id || layersList[0].id || 'Grow';

  const deptPalette = [
    '#7c3aed',
    '#2563eb',
    '#0d9488',
    '#d97706',
    '#e11d48',
    '#4f46e5',
    '#0891b2'
  ];
  const deptList: Department[] = (
    existingDepartments.length > 0 ? existingDepartments : DEFAULT_DEPARTMENTS
  ).map((d) => ({ ...d }));
  const deptByNameLower = new Map<string, Department>();
  const usedDeptIds = new Set<string>();
  deptList.forEach((d) => {
    deptByNameLower.set(d.name.toLowerCase(), d);
    usedDeptIds.add(d.id);
  });
  const teamToDeptId = new Map<string, string | null>();

  const getOrCreateDeptId = (rawName: string): string => {
    const trimmed = rawName.trim();
    const low = trimmed.toLowerCase();
    const existing = deptByNameLower.get(low);
    if (existing) return existing.id;
    let baseId = `dept-${slugifyPersonId(trimmed, deptList.length + 1).replace(/^person-/, '')}`;
    let candidate = baseId;
    let idx = 2;
    while (usedDeptIds.has(candidate)) {
      candidate = `${baseId}-${idx}`;
      idx += 1;
    }
    usedDeptIds.add(candidate);
    const created: Department = {
      id: candidate,
      name: trimmed,
      color: deptPalette[deptList.length % deptPalette.length]
    };
    deptList.push(created);
    deptByNameLower.set(low, created);
    return candidate;
  };

  const existingMap = new Map(
    existingCapacities.map((t) => [t.teamName.toLowerCase(), t])
  );
  const existingPeopleMap = new Map<string, PersonCapacity>();
  const usedPersonIds = new Set<string>();
  existingPeople.forEach((p) => {
    existingPeopleMap.set(p.name.toLowerCase(), { ...p, skills: [...p.skills] });
    usedPersonIds.add(p.id);
  });

  const peopleByName = new Map<string, PersonCapacity>();
  const discoveredTeamNames = new Set<string>();
  const projects: Project[] = [];

  const reasonCounts: Record<CsvImportReasonCode, number> = {
    issue_type_filtered: 0,
    status_filtered: 0,
    missing_dates: 0,
    incomplete_dates: 0,
    invalid_date: 0,
    end_before_start: 0,
    zero_effort: 0,
    missing_key: 0,
    missing_title: 0,
    duplicate_key: 0,
    status_inactive: 0
  };
  const reportEntries: CsvImportReportEntry[] = [];
  const seenKeysUpper = new Set<string>();
  let lastFirstNamesCount = 0;
  let filteredCount = 0;
  let warningCount = 0;
  let scheduledCount = 0;
  let unscheduledCount = 0;
  let newPeopleCount = 0;

  // Pre-scan all included rows for team names so existing people keep their home team
  // regardless of row order in the CSV.
  rows.forEach((row) => {
    if (mapping.issueType && options.allowedIssueTypes) {
      const rowType = (row[mapping.issueType] || '').trim() || '(Leer)';
      if (!options.allowedIssueTypes.includes(rowType)) return;
    }
    if (mapping.status && options.allowedRawStatuses) {
      const rowStatus = (row[mapping.status] || '').trim() || '(Leer)';
      if (!options.allowedRawStatuses.includes(rowStatus)) return;
    }
    const rawTeam = mapping.team ? (row[mapping.team] || '').trim() : '';
    let teams = rawTeam
      ? rawTeam
          .split(/[,;/]+/)
          .map((t) => t.trim())
          .filter(Boolean)
      : ['Allgemein'];
    if (teams.length === 0) teams = ['Allgemein'];
    if (options.multiTeamStrategy === 'first' && teams.length > 1) {
      teams = [teams[0]];
    }
    teams.forEach((t) => discoveredTeamNames.add(t));
  });

  rows.forEach((row, index) => {
    const rowNumber = index + 2; // 1-based CSV line number (header = line 1)
    const rawIssueType = mapping.issueType
      ? (row[mapping.issueType] || '').trim() || '(Leer)'
      : '';
    const rawStatusStr = mapping.status
      ? (row[mapping.status] || '').trim() || '(Leer)'
      : '';
    const importedStatus = mapping.status
      ? normalizeProjectStatus(rawStatusStr === '(Leer)' ? '' : rawStatusStr)
      : 'active';

    const rawTitle = mapping.title ? row[mapping.title] || '' : '';
    const cleanedTitle = cleanStructureTitle(rawTitle);
    const title = cleanedTitle || `Unbenanntes Vorhaben ${index + 1}`;
    const rawKey = mapping.key ? (row[mapping.key] || '').trim() : '';
    const key = rawKey || `PRJ-${index + 1}`;

    if (mapping.issueType && options.allowedIssueTypes) {
      if (!options.allowedIssueTypes.includes(rawIssueType)) {
        filteredCount += 1;
        reasonCounts.issue_type_filtered += 1;
        reportEntries.push({
          rowNumber,
          key,
          rawKey,
          title,
          issueType: rawIssueType,
          rawStatus: rawStatusStr,
          normalizedStatus: importedStatus,
          outcome: 'filtered',
          reasons: ['issue_type_filtered'],
          details: [`Vorgangstyp „${rawIssueType}“ im Filter abgewählt`]
        });
        return;
      }
    }

    if (mapping.status && options.allowedRawStatuses) {
      if (!options.allowedRawStatuses.includes(rawStatusStr)) {
        filteredCount += 1;
        reasonCounts.status_filtered += 1;
        reportEntries.push({
          rowNumber,
          key,
          rawKey,
          title,
          issueType: rawIssueType,
          rawStatus: rawStatusStr,
          normalizedStatus: importedStatus,
          outcome: 'filtered',
          reasons: ['status_filtered'],
          details: [`Status „${rawStatusStr}“ (${importedStatus}) im Filter abgewählt`]
        });
        return;
      }
    }

    const rowReasons: CsvImportReasonCode[] = [];
    const rowDetails: string[] = [];

    if (mapping.key && !rawKey) {
      rowReasons.push('missing_key');
      rowDetails.push(`Kein Key vorhanden (Ersatz: ${key})`);
    }
    if (!cleanedTitle) {
      rowReasons.push('missing_title');
      rowDetails.push('Kein Titel/Zusammenfassung vorhanden');
    }

    const keyUpper = key.toUpperCase();
    if (rawKey && seenKeysUpper.has(keyUpper)) {
      rowReasons.push('duplicate_key');
      rowDetails.push(`Doppelter Key „${rawKey}“ in der CSV`);
    }
    seenKeysUpper.add(keyUpper);

    const rawTeam = mapping.team ? (row[mapping.team] || '').trim() : '';
    let teams = rawTeam
      ? rawTeam
          .split(/[,;/]+/)
          .map((t) => t.trim())
          .filter(Boolean)
      : ['Allgemein'];

    if (teams.length === 0) {
      teams = ['Allgemein'];
    }
    if (options.multiTeamStrategy === 'first' && teams.length > 1) {
      teams = [teams[0]];
    }
    teams.forEach((t) => discoveredTeamNames.add(t));

    if (mapping.department && row[mapping.department]) {
      const rawDept = row[mapping.department].trim();
      if (rawDept) {
        const deptId = getOrCreateDeptId(rawDept.split(/[,;/]+/)[0]);
        teams.forEach((t) => {
          const lowT = t.toLowerCase();
          if (!teamToDeptId.has(lowT)) {
            teamToDeptId.set(lowT, deptId);
          }
        });
      }
    }

    const rawStartStr = mapping.startDate
      ? (row[mapping.startDate] || '').trim()
      : '';
    const rawEndStr = mapping.endDate ? (row[mapping.endDate] || '').trim() : '';
    const parsedStart = mapping.startDate ? parseFlexibleDate(rawStartStr) : null;
    const parsedEnd = mapping.endDate ? parseFlexibleDate(rawEndStr) : null;

    const isPlaceholderDate = (s: string) =>
      !s || s === '-' || s.toLowerCase() === 'null';
    const hasInvalidStart = !isPlaceholderDate(rawStartStr) && parsedStart === null;
    const hasInvalidEnd = !isPlaceholderDate(rawEndStr) && parsedEnd === null;
    const endBeforeStart =
      parsedStart !== null && parsedEnd !== null && parsedEnd < parsedStart;

    if (hasInvalidStart || hasInvalidEnd) {
      rowReasons.push('invalid_date');
      const parts: string[] = [];
      if (hasInvalidStart) parts.push(`Start „${rawStartStr}“`);
      if (hasInvalidEnd) parts.push(`Ende „${rawEndStr}“`);
      rowDetails.push(`Ungültiges Datumsformat (${parts.join(', ')})`);
    }

    if (endBeforeStart) {
      rowReasons.push('end_before_start');
      rowDetails.push(
        `Enddatum (${parsedEnd}) liegt vor Startdatum (${parsedStart})`
      );
    } else if (parsedStart === null && parsedEnd === null) {
      if (!hasInvalidStart && !hasInvalidEnd) {
        rowReasons.push('missing_dates');
        rowDetails.push('Kein Zielstart-/Zielenddatum → Ungeplantes Backlog');
      }
    } else if (
      (parsedStart === null || parsedEnd === null) &&
      !hasInvalidStart &&
      !hasInvalidEnd
    ) {
      rowReasons.push('incomplete_dates');
      rowDetails.push(
        parsedStart
          ? 'Nur Startdatum vorhanden (Enddatum fehlt) → Backlog'
          : 'Nur Enddatum vorhanden (Startdatum fehlt) → Backlog'
      );
    }

    const validRange =
      parsedStart !== null && parsedEnd !== null && !endBeforeStart;

    const startDate = endBeforeStart ? null : parsedStart;
    const endDate = endBeforeStart ? null : parsedEnd;

    if (validRange) {
      scheduledCount += 1;
    } else {
      unscheduledCount += 1;
    }

    const rawEffort = mapping.effort ? parseLocaleNumber(row[mapping.effort]) : 0;
    const effortDays = convertEffortToDays(rawEffort, options.effortUnit);
    if (effortDays <= 0) {
      rowReasons.push('zero_effort');
      rowDetails.push('Aufwand fehlt oder beträgt 0 PT');
    }

    const score = mapping.score ? parsePriorityScore(row[mapping.score]) : null;

    const rawDeps = mapping.dependencies ? row[mapping.dependencies] || '' : '';
    const dependencies = rawDeps
      .split(/[\s,;]+/)
      .map((d) => d.trim().toUpperCase())
      .filter((d) => d.length > 0 && d !== key.toUpperCase());

    const layer = mapping.layer
      ? normalizeLayer(row[mapping.layer], layersList)
      : defaultLayerId;
    if (!layerIds.has(layer)) {
      layerIds.add(layer);
      layersList.push({
        id: layer,
        label: layer,
        shortLabel: layer,
        color: LAYER_COLORS[layersList.length % LAYER_COLORS.length],
        isMandatory: /mandat|complian|pflicht|regulat/i.test(layer)
      });
    }

    const issueType = mapping.issueType
      ? (row[mapping.issueType] || '').trim() || undefined
      : undefined;

    const rawAssignee = mapping.assignee
      ? (row[mapping.assignee] || '').trim()
      : '';
    const parsedAssignees = parsePersonNames(rawAssignee);
    lastFirstNamesCount += parsedAssignees.lastFirstCount;
    const assigneeNames = parsedAssignees.names;

    const uniqueAssigneeNames: string[] = [];
    const seenRowAssignees = new Set<string>();
    for (const aName of assigneeNames) {
      const low = aName.toLowerCase();
      if (!seenRowAssignees.has(low)) {
        seenRowAssignees.add(low);
        uniqueAssigneeNames.push(aName);
      }
    }

    const rowAssignments: ProjectAssignment[] = [];
    if (uniqueAssigneeNames.length > 0) {
      const assignedIds: string[] = [];
      for (const aName of uniqueAssigneeNames) {
        const low = aName.toLowerCase();
        let person = peopleByName.get(low);
        if (!person) {
          const existing = existingPeopleMap.get(low);
          if (existing) {
            const targetTeam = discoveredTeamNames.has(existing.teamName)
              ? existing.teamName
              : teams[0] || existing.teamName || 'Allgemein';
            person = {
              ...existing,
              teamName: targetTeam,
              skills: [...existing.skills]
            };
          } else {
            let candidateId = slugifyPersonId(aName, peopleByName.size + 1);
            let suffix = 2;
            while (usedPersonIds.has(candidateId)) {
              candidateId = `${slugifyPersonId(aName, peopleByName.size + 1)}-${suffix}`;
              suffix += 1;
            }
            usedPersonIds.add(candidateId);
            newPeopleCount += 1;
            person = {
              id: candidateId,
              name: aName,
              teamName: teams[0] || 'Allgemein',
              skills: [],
              grossCapacityPerMonth: 20,
              runPct: 50,
              resourceType: 'internal',
              vendor: '',
              contractEndDate: null
            };
          }
          peopleByName.set(low, person);
        }
        assignedIds.push(person.id);
      }

      const count = assignedIds.length;
      const baseShare = Math.round((effortDays / count) * 10) / 10;
      const remainder =
        Math.round((effortDays - baseShare * count) * 10) / 10;
      assignedIds.forEach((pid, pIdx) => {
        const share =
          pIdx === 0 ? Math.max(0, Math.round((baseShare + remainder) * 10) / 10) : baseShare;
        rowAssignments.push({
          personId: pid,
          effortDays: share
        });
      });
    }

    let projectLeadId: string | null = null;
    if (mapping.projectLead && row[mapping.projectLead]) {
      const parsedLead = parsePersonNames(String(row[mapping.projectLead]));
      if (mapping.projectLead !== mapping.assignee) {
        lastFirstNamesCount += parsedLead.lastFirstCount;
      }
      const leadName = parsedLead.names[0];
      if (leadName) {
        const lowLead = leadName.toLowerCase();
        let leadPerson = peopleByName.get(lowLead);
        if (!leadPerson) {
          const existing = existingPeopleMap.get(lowLead);
          if (existing) {
            leadPerson = {
              ...existing,
              skills: [...existing.skills]
            };
          } else {
            let candidateId = slugifyPersonId(leadName, peopleByName.size + 1);
            let suffix = 2;
            while (usedPersonIds.has(candidateId)) {
              candidateId = `${slugifyPersonId(
                leadName,
                peopleByName.size + 1
              )}-${suffix}`;
              suffix += 1;
            }
            usedPersonIds.add(candidateId);
            newPeopleCount += 1;
            leadPerson = {
              id: candidateId,
              name: leadName,
              teamName: teams[0] || 'Allgemein',
              skills: [],
              grossCapacityPerMonth: 20,
              runPct: 50,
              resourceType: 'internal',
              vendor: '',
              contractEndDate: null
            };
          }
          peopleByName.set(lowLead, leadPerson);
        }
        projectLeadId = leadPerson.id;
      }
    }

    if (importedStatus === 'completed' || importedStatus === 'stopped') {
      rowReasons.push('status_inactive');
      rowDetails.push(
        `Status „${rawStatusStr || importedStatus}“ → ${
          importedStatus === 'completed' ? 'Abgeschlossen' : 'Gestoppt'
        } (kein aktiver Kapazitätsbedarf)`
      );
    }

    const hardDeadline = mapping.hardDeadline
      ? parseFlexibleDate(row[mapping.hardDeadline])
      : null;

    const rawReqSkills = mapping.requiredSkills
      ? (row[mapping.requiredSkills] || '').trim()
      : '';
    const requiredSkills = rawReqSkills
      ? Array.from(
          new Set(
            rawReqSkills
              .split(/[,;/]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          )
        )
      : [];

    rowReasons.forEach((r) => {
      reasonCounts[r] += 1;
    });

    if (rowReasons.length > 0) {
      warningCount += 1;
    }

    reportEntries.push({
      rowNumber,
      key,
      rawKey,
      title,
      issueType: rawIssueType,
      rawStatus: rawStatusStr,
      normalizedStatus: importedStatus,
      outcome: rowReasons.length > 0 ? 'warning' : 'imported',
      reasons: rowReasons,
      details: rowDetails
    });

    projects.push({
      id: `${key}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      key,
      title,
      issueType,
      originalLayer: layer,
      layer,
      originalTeams: [...teams],
      teams,
      multiTeamMode: 'split',
      originalAssignments: rowAssignments.map((a) => ({ ...a })),
      assignments: rowAssignments.map((a) => ({ ...a })),
      originalProjectLeadId: projectLeadId,
      projectLeadId,
      originalStartDate: startDate,
      originalEndDate: endDate,
      startDate,
      endDate,
      originalEffortDays: effortDays,
      effortDays,
      score,
      dependencies,
      originalStatus: importedStatus,
      status: importedStatus,
      shiftMonths: 0,
      wasUnscheduled: !validRange,
      isMandatoryOverride: null,
      hardDeadline,
      deadlineLabel: '',
      exclusiveGroup: null,
      cabDecisionReason: '',
      isOverrideDecision: false,
      ...(requiredSkills.length > 0 ? { requiredSkills } : {})
    });
  });

  // Ensure discovered teams + preserve existing teams/people only when matching or explicitly kept
  const discoveredTeamSetLower = new Set<string>();
  discoveredTeamNames.forEach((name) => discoveredTeamSetLower.add(name.toLowerCase()));

  let newTeamsCount = 0;
  const mergedTeamsMap = new Map<string, TeamCapacity>();
  discoveredTeamNames.forEach((name) => {
    const lowName = name.toLowerCase();
    const existing = existingMap.get(lowName);
    const csvDeptId = teamToDeptId.get(lowName) ?? null;
    if (existing) {
      mergedTeamsMap.set(lowName, {
        ...existing,
        teamName: name,
        departmentId: csvDeptId ?? existing.departmentId ?? null
      });
    } else {
      newTeamsCount += 1;
      mergedTeamsMap.set(lowName, {
        teamName: name,
        departmentId: csvDeptId,
        grossCapacityPerMonth: 70,
        runPct: 40
      });
    }
  });

  // Keep existing people whose team is present in this CSV (e.g. re-importing updated CSV without Assignee column)
  existingPeople.forEach((p) => {
    const lowName = p.name.toLowerCase();
    if (
      !peopleByName.has(lowName) &&
      discoveredTeamSetLower.has(p.teamName.toLowerCase())
    ) {
      peopleByName.set(lowName, { ...p, skills: [...p.skills] });
    }
  });

  if (options.keepUnreferencedExisting) {
    existingCapacities.forEach((cap) => {
      if (!mergedTeamsMap.has(cap.teamName.toLowerCase())) {
        mergedTeamsMap.set(cap.teamName.toLowerCase(), cap);
      }
    });
    existingPeople.forEach((p) => {
      const lowName = p.name.toLowerCase();
      if (!peopleByName.has(lowName)) {
        peopleByName.set(lowName, { ...p, skills: [...p.skills] });
        if (!mergedTeamsMap.has(p.teamName.toLowerCase())) {
          const existingCap = existingMap.get(p.teamName.toLowerCase());
          mergedTeamsMap.set(
            p.teamName.toLowerCase(),
            existingCap ?? {
              teamName: p.teamName,
              departmentId: null,
              grossCapacityPerMonth: p.grossCapacityPerMonth,
              runPct: p.runPct
            }
          );
        }
      }
    });
  }

  return {
    projects,
    layers: layersList,
    departments: deptList,
    teams: Array.from(mergedTeamsMap.values()).sort((a, b) =>
      a.teamName.localeCompare(b.teamName, 'de')
    ),
    people: Array.from(peopleByName.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'de')
    ),
    report: {
      totalRows: rows.length,
      importedCount: projects.length,
      scheduledCount,
      unscheduledCount,
      filteredCount,
      warningCount,
      lastFirstNamesCount,
      newTeamsCount,
      newPeopleCount,
      reasonCounts,
      entries: reportEntries
    }
  };
}

/**
 * Generates a realistic semicolon-delimited Jira Structure CSV sample
 * (with indented Structure titles, DD.MM.YYYY dates, and Sub-tasks to showcase filtering).
 */
export function generateSampleJiraCsv(): string {
  const { year, month } = getCurrentMonthStart();
  const mIso = (offset: number, day: number) => {
    const base = toIsoDate(year, month, 1);
    const shifted = addMonthsISO(base, offset);
    const [y, m] = shifted.split('-');
    const clampedDay = Math.min(day, daysInMonth(Number(y), Number(m)));
    const dd = String(clampedDay).padStart(2, '0');
    return `${dd}.${m}.${y}`;
  };

  const lines = [
    'Vorgangsschlüssel;Zusammenfassung;Vorgangstyp;Portfolio-Layer;Team;Bearbeiter;Startdatum;Enddatum;Aufwand (PT);Prioritäts-Score;Abhängigkeiten',
    `SEC-101;NIS2 Audit & Governance Readiness;Initiative;Mandatory/Compliance;Security Engineering;Anna Weber;${mIso(0, 1)};${mIso(3, 28)};140;96;`,
    `SEC-101-1;  ├─ Gap-Analyse Kritische Systeme;Sub-task;Mandatory/Compliance;Security Engineering;Anna Weber;${mIso(0, 1)};${mIso(1, 28)};45;85;`,
    `CLD-201;Zero-Trust Identity & SSO Rollout;Initiative;Mandatory/Compliance;Security Engineering, Cloud & Platform;Lukas Klein, Timo Schulz;${mIso(0, 15)};${mIso(4, 30)};210;92;`,
    `CLD-202;Kubernetes Multi-Region Migration;Initiative;Transform;Cloud & Platform;Jonas Becker, Elena Wagner;${mIso(1, 1)};${mIso(5, 30)};195;84;CLD-201`,
    `ERP-301;SAP S/4HANA Schnittstellen-Modernisierung;Epic;Transform;Core ERP & Integration;Stefan Hoffmann;${mIso(1, 1)};${mIso(6, 30)};220;88;`,
    `DAT-401;Self-Service Analytics Lakehouse;Initiative;Grow;Data & AI Engineering;Dr. Markus Neumann;${mIso(2, 1)};${mIso(7, 31)};185;79;CLD-202`,
    `ERP-302;  ├─ Legacy Middleware Ablösung;Epic;TechDebt;Core ERP & Integration;Katrin Bauer;${mIso(0, 1)};${mIso(2, 30)};90;71;`,
    `DAT-402;GenAI Service-Desk Copilot;Epic;Grow;Data & AI Engineering, Cloud & Platform;Sophie Richter, Elena Wagner;${mIso(4, 1)};${mIso(8, 30)};130;81;DAT-401`,
    `SEC-102;Automated Secrets & Vault Rotation;Epic;TechDebt;Security Engineering;Lukas Klein;${mIso(3, 1)};${mIso(5, 30)};65;74;CLD-201`,
    `CLD-203;FinOps Cost Governance Automation;Epic;TechDebt;Cloud & Platform;Elena Wagner;${mIso(6, 1)};${mIso(8, 30)};75;66;`,
    `OPS-501;24/7 Monitoring & Patch-Betrieb;Epic;Run;Cloud & Platform;Timo Schulz;${mIso(0, 1)};${mIso(11, 28)};120;70;`,
    `ERP-303;B2B Partner API Portal v2;Initiative;Grow;Core ERP & Integration;Katrin Bauer;; ;150;76;ERP-301`
  ];

  return '\uFEFF' + lines.join('\r\n');
}
