/**
 * Shared German locale formatting helpers for UI display.
 * Machine-readable CSV/JSON exports should NOT use these helpers.
 */

const eurFormatterDE = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0
});

export function formatNumberDE(
  value: number,
  options?: { maxDecimals?: number; fixedDecimals?: number }
): string {
  if (!Number.isFinite(value)) return '0';
  const normalized = Math.abs(value) < 1e-9 ? 0 : value;
  const maxDecimals = options?.maxDecimals ?? 1;
  const minDecimals =
    options?.fixedDecimals !== undefined ? options.fixedDecimals : 0;
  const effectiveMax =
    options?.fixedDecimals !== undefined ? options.fixedDecimals : maxDecimals;
  return new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: effectiveMax
  }).format(normalized);
}

export function formatPt(
  value: number,
  options?: { decimals?: number; fixed?: boolean; unit?: boolean }
): string {
  const decimals = options?.decimals ?? 1;
  const unit = options?.unit ?? true;
  const formatted = formatNumberDE(value, {
    maxDecimals: decimals,
    fixedDecimals: options?.fixed ? decimals : undefined
  });
  return unit ? `${formatted} PT` : formatted;
}

export function formatPct(
  value: number,
  maxDecimals: number = 0
): string {
  return `${formatNumberDE(value, { maxDecimals })}%`;
}

export function formatPeakPct(value: number): string {
  if (!Number.isFinite(value)) return '0%';
  if (value >= 999) return '>999%';
  return `${Math.round(value)}%`;
}

export function formatEurDE(value: number): string {
  if (!Number.isFinite(value)) return eurFormatterDE.format(0);
  return eurFormatterDE.format(value);
}

/**
 * Formats a signed numeric delta using a typographic Unicode minus sign (−).
 */
export function formatSignedPt(
  value: number,
  options?: { unit?: boolean; decimals?: number }
): string {
  const decimals = options?.decimals ?? 1;
  const unit = options?.unit ?? false;
  if (Math.abs(value) < 1e-9) {
    return unit ? '0 PT' : '0';
  }
  const absStr = formatNumberDE(Math.abs(value), { maxDecimals: decimals });
  const sign = value > 0 ? '+' : '−';
  return unit ? `${sign}${absStr} PT` : `${sign}${absStr}`;
}
