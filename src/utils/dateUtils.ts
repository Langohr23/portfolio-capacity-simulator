import {
  EffortProfile,
  MonthBucket,
  QuarterBucket
} from '../types/portfolio';

const MONTH_NAMES_DE = [
  'Jan',
  'Feb',
  'Mär',
  'Apr',
  'Mai',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Okt',
  'Nov',
  'Dez'
];

const MS_PER_DAY = 86_400_000;

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isValidCalendarDate(
  year: number,
  month: number,
  day: number
): boolean {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false;
  }
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1) {
    return false;
  }
  return day <= daysInMonth(year, month);
}

export function toIsoDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoParts(
  iso: string
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return { year, month, day };
}

const MONTH_ABBR_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  mär: 3,
  maer: 3,
  mrz: 3,
  apr: 4,
  may: 5,
  mai: 5,
  jun: 6,
  juni: 6,
  jul: 7,
  juli: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  okt: 10,
  nov: 11,
  dec: 12,
  dez: 12
};

function expandTwoDigitYear(yy: number): number {
  return yy >= 70 ? 1900 + yy : 2000 + yy;
}

/**
 * Parses German (DD.MM.YYYY, D.M.YYYY, DD.MM.YY), Jira English/German month-name
 * (DD/MMM/YYYY, DD/MMM/YY, DD.MMM.YYYY), slash (DD/MM/YYYY), and ISO/English
 * (YYYY-MM-DD, YYYY/MM/DD, ISO timestamps) date strings and returns canonical
 * YYYY-MM-DD or null if invalid/empty.
 */
export function parseFlexibleDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === '-' || trimmed.toLowerCase() === 'null') {
    return null;
  }

  // German DD.MM.YYYY or DD.MM.YY (with optional time after space or comma)
  const deMatch = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})(?:[\s,].*)?$/.exec(trimmed);
  if (deMatch) {
    const day = Number(deMatch[1]);
    const month = Number(deMatch[2]);
    const rawYear = Number(deMatch[3]);
    const year = deMatch[3].length === 2 ? expandTwoDigitYear(rawYear) : rawYear;
    return isValidCalendarDate(year, month, day)
      ? toIsoDate(year, month, day)
      : null;
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD (with optional time after T, space, or comma)
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s,].*)?$/.exec(
    trimmed
  );
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    return isValidCalendarDate(year, month, day)
      ? toIsoDate(year, month, day)
      : null;
  }

  // Jira month-name format: 15/Jan/27, 15/Jan/2027, 15.Mär.2027, 15-Dez-2027
  const namedMonthMatch =
    /^(\d{1,2})[./-]([A-Za-zÄÖÜäöü]{3,4})[./-](\d{2}|\d{4})(?:[\s,].*)?$/.exec(
      trimmed
    );
  if (namedMonthMatch) {
    const day = Number(namedMonthMatch[1]);
    const monthKey = namedMonthMatch[2].toLowerCase();
    const month = MONTH_ABBR_MAP[monthKey];
    const rawYear = Number(namedMonthMatch[3]);
    const year =
      namedMonthMatch[3].length === 2 ? expandTwoDigitYear(rawYear) : rawYear;
    if (!month) return null;
    return isValidCalendarDate(year, month, day)
      ? toIsoDate(year, month, day)
      : null;
  }

  // European slash/dash DD/MM/YYYY or DD-MM-YYYY (with optional time)
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[\s,].*)?$/.exec(
    trimmed
  );
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    return isValidCalendarDate(year, month, day)
      ? toIsoDate(year, month, day)
      : null;
  }

  return null;
}

export function formatDateDE(iso: string | null | undefined): string {
  if (!iso) return 'Ungeplant';
  const parts = parseIsoParts(iso);
  if (!parts) return 'Ungeplant';
  return `${String(parts.day).padStart(2, '0')}.${String(parts.month).padStart(
    2,
    '0'
  )}.${parts.year}`;
}

export function formatDateShortDE(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parts = parseIsoParts(iso);
  if (!parts) return '—';
  const yy = String(parts.year).slice(-2);
  return `${String(parts.day).padStart(2, '0')}.${String(parts.month).padStart(
    2,
    '0'
  )}.${yy}`;
}

export function isoToUtcMs(iso: string): number {
  const parts = parseIsoParts(iso);
  if (!parts) return NaN;
  return Date.UTC(parts.year, parts.month - 1, parts.day);
}

export function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = isoToUtcMs(startIso);
  const e = isoToUtcMs(endIso);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  return Math.floor((e - s) / MS_PER_DAY) + 1;
}

/**
 * Counts weekdays (Mon-Fri) inclusive between two ISO dates using UTC dates.
 * Returns 0 if either date is invalid or endIso < startIso.
 */
export function countWeekdaysInclusive(startIso: string, endIso: string): number {
  const s = isoToUtcMs(startIso);
  const e = isoToUtcMs(endIso);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  let count = 0;
  for (let ms = s; ms <= e; ms += MS_PER_DAY) {
    const day = new Date(ms).getUTCDay();
    if (day !== 0 && day !== 6) {
      count += 1;
    }
  }
  return count;
}

/**
 * Counts workdays (Mon-Fri) minus optional holiday dates (YYYY-MM-DD) inclusive.
 */
export function countWorkdaysInclusive(
  startIso: string,
  endIso: string,
  holidays?: Set<string>
): number {
  const s = isoToUtcMs(startIso);
  const e = isoToUtcMs(endIso);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  let count = 0;
  for (let ms = s; ms <= e; ms += MS_PER_DAY) {
    const d = new Date(ms);
    const day = d.getUTCDay();
    if (day === 0 || day === 6) continue;
    if (holidays && holidays.size > 0) {
      const iso = toIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
      if (holidays.has(iso)) continue;
    }
    count += 1;
  }
  return count;
}

function getEasterSundayIso(year: number): string {
  // Anonymous Gregorian algorithm (Meeus/Jones/Butcher)
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toIsoDate(year, month, day);
}

/**
 * Returns nationwide German public holidays (YYYY-MM-DD) for the given years.
 */
export function getDefaultGermanHolidays(years: number[]): string[] {
  const uniqueYears = Array.from(new Set(years)).sort((a, b) => a - b);
  const out = new Set<string>();
  for (const year of uniqueYears) {
    const easter = getEasterSundayIso(year);
    out.add(toIsoDate(year, 1, 1)); // Neujahr
    out.add(addDaysISO(easter, -2)); // Karfreitag
    out.add(addDaysISO(easter, 1)); // Ostermontag
    out.add(toIsoDate(year, 5, 1)); // Tag der Arbeit
    out.add(addDaysISO(easter, 39)); // Christi Himmelfahrt
    out.add(addDaysISO(easter, 50)); // Pfingstmontag
    out.add(toIsoDate(year, 10, 3)); // Tag der Deutschen Einheit
    out.add(toIsoDate(year, 12, 25)); // 1. Weihnachtstag
    out.add(toIsoDate(year, 12, 26)); // 2. Weihnachtstag
  }
  return Array.from(out).sort();
}

/**
 * Groups consecutive MonthBuckets into QuarterBuckets.
 */
export function groupMonthsByQuarter(months: MonthBucket[]): QuarterBucket[] {
  const result: QuarterBucket[] = [];
  const map = new Map<string, QuarterBucket>();
  for (const m of months) {
    const quarter = Math.floor((m.month - 1) / 3) + 1;
    const key = `${m.year}-Q${quarter}`;
    let q = map.get(key);
    if (!q) {
      q = {
        key,
        label: `Q${quarter} ${String(m.year).slice(-2)}`,
        year: m.year,
        quarter,
        monthKeys: [],
        months: []
      };
      map.set(key, q);
      result.push(q);
    }
    q.monthKeys.push(m.key);
    q.months.push(m);
  }
  return result;
}

function getEffortProfileWeight(
  profile: EffortProfile,
  t: number
): number {
  if (profile === 'frontloaded') return 1.5 - t;
  if (profile === 'backloaded') return 0.5 + t;
  if (profile === 'bell') return 0.5 + Math.sin(Math.PI * t);
  return 1;
}

/**
 * Computes each visible MonthBucket's unrounded effort share for an active project,
 * always based on workdays (Mon–Fri, minus optional holidays) and the project's
 * effort profile ('linear', 'frontloaded', 'backloaded', 'bell').
 * Falls back to calendar days only if a range contains 0 workdays (e.g. weekend-only).
 * Normalizes weights across the project's FULL duration so total sum across all
 * project months equals totalEffort.
 */
export function computeProjectMonthlyShares(params: {
  startDate: string;
  endDate: string;
  totalEffort: number;
  months: MonthBucket[];
  holidays?: Set<string>;
  profile?: EffortProfile;
}): number[] {
  const {
    startDate,
    endDate,
    totalEffort,
    months,
    holidays,
    profile = 'linear'
  } = params;

  const shares = months.map(() => 0);
  if (totalEffort <= 0 || months.length === 0) return shares;

  const startParts = parseIsoParts(startDate);
  const endParts = parseIsoParts(endDate);
  if (!startParts || !endParts || endDate < startDate) return shares;

  // Build all calendar months spanned by [startDate, endDate]
  const span: Array<{
    key: string;
    calDays: number;
    workDays: number;
  }> = [];
  let y = startParts.year;
  let m = startParts.month;
  while (y < endParts.year || (y === endParts.year && m <= endParts.month)) {
    const mStart = toIsoDate(y, m, 1);
    const mEnd = toIsoDate(y, m, daysInMonth(y, m));
    const ovStart = startDate > mStart ? startDate : mStart;
    const ovEnd = endDate < mEnd ? endDate : mEnd;
    const calDays = diffDaysInclusive(ovStart, ovEnd);
    const workDays = countWorkdaysInclusive(ovStart, ovEnd, holidays);
    span.push({
      key: `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`,
      calDays,
      workDays
    });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  if (span.length === 0) return shares;

  const totalWorkDays = span.reduce((s, item) => s + item.workDays, 0);
  const useWorkdays = totalWorkDays > 0;

  const weightsByKey = new Map<string, number>();
  let totalWeight = 0;
  for (let idx = 0; idx < span.length; idx += 1) {
    const item = span[idx];
    const d = useWorkdays ? item.workDays : item.calDays;
    const t = (idx + 0.5) / span.length;
    const w = d * getEffortProfileWeight(profile, t);
    weightsByKey.set(item.key, w);
    totalWeight += w;
  }

  if (totalWeight <= 0) return shares;

  for (let i = 0; i < months.length; i += 1) {
    const w = weightsByKey.get(months[i].key);
    if (w && w > 0) {
      shares[i] = totalEffort * (w / totalWeight);
    }
  }

  return shares;
}

/**
 * Splits a vacation date range [startIso, endIso] into working days (Mo–Fr,
 * excluding optional holidays) per affected calendar month (YYYY-MM -> workdays).
 * Omits months with 0 workdays.
 */
export function distributeVacationRangeByMonth(
  startIso: string,
  endIso: string,
  holidays?: Set<string> | string[]
): Record<string, number> {
  const startParts = parseIsoParts(startIso);
  const endParts = parseIsoParts(endIso);
  if (!startParts || !endParts || endIso < startIso) {
    return {};
  }
  const holidaySet =
    holidays instanceof Set
      ? holidays
      : Array.isArray(holidays)
      ? new Set(holidays)
      : undefined;
  const result: Record<string, number> = {};
  let year = startParts.year;
  let month = startParts.month;

  while (year < endParts.year || (year === endParts.year && month <= endParts.month)) {
    const monthStart = toIsoDate(year, month, 1);
    const monthEnd = toIsoDate(year, month, daysInMonth(year, month));
    const overlapStart = startIso > monthStart ? startIso : monthStart;
    const overlapEnd = endIso < monthEnd ? endIso : monthEnd;
    const workdays =
      holidaySet && holidaySet.size > 0
        ? countWorkdaysInclusive(overlapStart, overlapEnd, holidaySet)
        : countWeekdaysInclusive(overlapStart, overlapEnd);
    if (workdays > 0) {
      const monthKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
      result[monthKey] = workdays;
    }
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  return result;
}

/**
 * Adds deltaDays (UTC) to an ISO date string (YYYY-MM-DD).
 */
export function addDaysISO(iso: string, deltaDays: number): string {
  const ms = isoToUtcMs(iso);
  if (Number.isNaN(ms)) return iso;
  const target = new Date(ms + Math.round(deltaDays) * MS_PER_DAY);
  return toIsoDate(
    target.getUTCFullYear(),
    target.getUTCMonth() + 1,
    target.getUTCDate()
  );
}

/**
 * Adds deltaMonths to an ISO date, clamping day to the target month's max days.
 */
export function addMonthsISO(iso: string, deltaMonths: number): string {
  const parts = parseIsoParts(iso);
  if (!parts) return iso;
  const zeroBasedMonth = parts.month - 1 + deltaMonths;
  const targetYear = parts.year + Math.floor(zeroBasedMonth / 12);
  const normalizedMonth = ((zeroBasedMonth % 12) + 12) % 12 + 1;
  const maxDay = daysInMonth(targetYear, normalizedMonth);
  const clampedDay = Math.min(parts.day, maxDay);
  return toIsoDate(targetYear, normalizedMonth, clampedDay);
}

export function makeMonthBucket(year: number, month: number): MonthBucket {
  const mm = String(month).padStart(2, '0');
  const shortLabel = MONTH_NAMES_DE[month - 1] || mm;
  const yy = String(year).slice(-2);
  const maxDay = daysInMonth(year, month);
  return {
    key: `${year}-${mm}`,
    label: `${shortLabel} ${yy}`,
    shortLabel,
    year,
    month,
    startIso: toIsoDate(year, month, 1),
    endIso: toIsoDate(year, month, maxDay)
  };
}

export function generateMonthHorizon(
  startYear: number,
  startMonth: number,
  count: number
): MonthBucket[] {
  const buckets: MonthBucket[] = [];
  for (let i = 0; i < count; i++) {
    const totalMonths = startMonth - 1 + i;
    const year = startYear + Math.floor(totalMonths / 12);
    const month = (((totalMonths % 12) + 12) % 12) + 1;
    buckets.push(makeMonthBucket(year, month));
  }
  return buckets;
}

export function getCurrentMonthStart(): { year: number; month: number } {
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1
  };
}

/**
 * Identifies the next full upcoming quarter inside the active planning horizon
 * (e.g. if horizon starts Dec 2026, next full quarter is Q1 2027: Jan–Mär).
 */
export function getNextQuarterInfo(months: MonthBucket[]): {
  quarterLabel: string;
  rangeText: string;
  monthKeys: string[];
} {
  if (months.length === 0) {
    return { quarterLabel: 'Q1', rangeText: '—', monthKeys: [] };
  }

  for (let i = 0; i < months.length; i++) {
    const m = months[i];
    const isQuarterStart = m.month === 1 || m.month === 4 || m.month === 7 || m.month === 10;
    if (isQuarterStart && i + 2 < months.length) {
      const m2 = months[i + 1];
      const m3 = months[i + 2];
      if (m2.month === m.month + 1 && m3.month === m.month + 2) {
        const qNum = Math.floor((m.month - 1) / 3) + 1;
        return {
          quarterLabel: `Q${qNum} ${String(m.year).slice(-2)}`,
          rangeText: `${m.shortLabel}–${m3.shortLabel} ${m.year}`,
          monthKeys: [m.key, m2.key, m3.key]
        };
      }
    }
  }

  // Fallback: first 3 months of horizon
  const slice = months.slice(0, Math.min(3, months.length));
  return {
    quarterLabel: 'Nächste 3 Mon.',
    rangeText: `${slice[0].shortLabel}–${slice[slice.length - 1].shortLabel}`,
    monthKeys: slice.map((s) => s.key)
  };
}

/**
 * Returns the exact whole-month shift if newStart/newEnd match addMonthsISO(orig, k)
 * for the same integer k, or null if dates were adjusted individually (custom day/duration).
 */
export function computeExactMonthShift(
  origStart: string | null,
  origEnd: string | null,
  newStart: string | null,
  newEnd: string | null
): number | null {
  if (!origStart || !origEnd || !newStart || !newEnd) return null;
  const origS = parseIsoParts(origStart);
  const origE = parseIsoParts(origEnd);
  const newS = parseIsoParts(newStart);
  const newE = parseIsoParts(newEnd);
  if (!origS || !origE || !newS || !newE) return null;

  if (origStart === newStart && origEnd === newEnd) return 0;

  const deltaMonths = (newS.year - origS.year) * 12 + (newS.month - origS.month);
  if (
    deltaMonths !== 0 &&
    addMonthsISO(origStart, deltaMonths) === newStart &&
    addMonthsISO(origEnd, deltaMonths) === newEnd
  ) {
    return deltaMonths;
  }

  return null;
}

/**
 * Shifts a YYYY-MM month key by an integer number of months, crossing year boundaries safely.
 */
export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec((monthKey || '').trim());
  if (!match || !Number.isFinite(deltaMonths) || deltaMonths === 0) {
    return monthKey;
  }
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const total = year * 12 + monthIdx + Math.round(deltaMonths);
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12 + 12) % 12 + 1;
  return `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}`;
}

/**
 * Returns ordered MonthBuckets spanning [startIso, endIso] inclusive (capped at maxMonths).
 */
export function getMonthsBetweenIso(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  maxMonths: number = 36
): MonthBucket[] {
  if (!startIso || !endIso || endIso < startIso) return [];
  const s = parseIsoParts(startIso);
  const e = parseIsoParts(endIso);
  if (!s || !e) return [];

  const result: MonthBucket[] = [];
  let y = s.year;
  let m = s.month;
  while (
    result.length < maxMonths &&
    (y < e.year || (y === e.year && m <= e.month))
  ) {
    result.push(makeMonthBucket(y, m));
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return result;
}
