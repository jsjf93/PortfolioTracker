const COMPACT_UNITS = [
  { threshold: 1e12, suffix: "t" },
  { threshold: 1e9, suffix: "b" },
  { threshold: 1e6, suffix: "m" },
  { threshold: 1e3, suffix: "k" },
] as const;

export function formatCurrency(
  value: number | null | undefined,
  currency: "GBP" | "USD" | "EUR" = "GBP",
  options?: { signed?: boolean; compact?: boolean; maxFractionDigits?: number }
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";

  const abs = Math.abs(value);
  const maxFrac =
    options?.maxFractionDigits ?? (abs > 0 && abs < 1 ? 4 : 2);

  let formatted: string;
  if (options?.compact && abs >= 1e3) {
    // Use fixed lowercase suffixes instead of Intl compact notation to avoid
    // Node vs browser ICU casing mismatches (e.g. "£146.87K" vs "£146.87k").
    let unitIndex = COMPACT_UNITS.findIndex((u) => abs >= u.threshold);
    let scaled = abs / COMPACT_UNITS[unitIndex].threshold;
    if (Number(scaled.toFixed(maxFrac)) >= 1000 && unitIndex > 0) {
      unitIndex -= 1;
      scaled = abs / COMPACT_UNITS[unitIndex].threshold;
    }
    const base = new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      minimumFractionDigits: Math.min(2, maxFrac),
      maximumFractionDigits: maxFrac,
    }).format(scaled);
    formatted = `${base}${COMPACT_UNITS[unitIndex].suffix}`;
  } else {
    formatted = new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      minimumFractionDigits: Math.min(2, maxFrac),
      maximumFractionDigits: maxFrac,
    }).format(abs);
  }

  if (options?.signed) {
    if (value > 0) return `+${formatted}`;
    if (value < 0) return `-${formatted}`;
    return formatted;
  }
  return value < 0 ? `-${formatted}` : formatted;
}

export function formatPercent(
  value: number | null | undefined,
  signed = true
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const prefix = signed && value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(2)}%`;
}

export function formatQuantity(value: number): string {
  if (Number.isInteger(value)) {
    return new Intl.NumberFormat("en-GB").format(value);
  }
  return new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: 0,
    maximumFractionDigits: value < 1 ? 6 : 4,
  }).format(value);
}

export function formatRelativeSeconds(isoDate: string | null): string {
  if (!isoDate) return "—";
  const diffSec = Math.max(
    0,
    Math.round((Date.now() - new Date(isoDate).getTime()) / 1000)
  );
  if (diffSec < 5) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}
