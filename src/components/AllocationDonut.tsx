"use client";

import { useState } from "react";
import { usePrivacy } from "@/components/PrivacyContext";
import { formatPercent } from "@/lib/format";
import type { AccountSummary, EnrichedHolding } from "@/lib/types";

interface Slice {
  id: string;
  label: string;
  sublabel?: string;
  value: number;
  pct: number;
  color: string;
}

const ASSET_PALETTE = [
  "#0066ff",
  "#7c3aed",
  "#f59e0b",
  "#10b981",
  "#ec4899",
  "#06b6d4",
  "#f97316",
  "#6366f1",
  "#64748b",
];

interface AllocationDonutProps {
  accounts: AccountSummary[];
  holdings: EnrichedHolding[];
  selectedAccountId: string | null;
}

export function AllocationDonut({
  accounts,
  holdings,
  selectedAccountId,
}: AllocationDonutProps) {
  const { maskCurrency } = usePrivacy();
  const [mode, setMode] = useState<"account" | "asset">(
    selectedAccountId ? "asset" : "account"
  );
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const effectiveMode = selectedAccountId ? "asset" : mode;

  const slices: Slice[] = (() => {
    if (effectiveMode === "account") {
      const total = accounts.reduce((s, a) => s + a.totalValueGbp, 0);
      return accounts
        .filter((a) => a.totalValueGbp > 0)
        .sort((a, b) => b.totalValueGbp - a.totalValueGbp)
        .map((a) => ({
          id: a.id,
          label: a.name,
          sublabel: a.type,
          value: a.totalValueGbp,
          pct: total > 0 ? (a.totalValueGbp / total) * 100 : 0,
          color: a.color,
        }));
    }

    const scoped = selectedAccountId
      ? holdings.filter((h) => h.accountId === selectedAccountId)
      : holdings;

    // Aggregate same symbol across accounts when viewing All
    const bySymbol = new Map<string, { label: string; sublabel: string; value: number }>();
    for (const h of scoped) {
      if (h.valueGbp <= 0) continue;
      const key = `${h.assetType}:${h.symbol}`;
      const existing = bySymbol.get(key);
      if (existing) {
        existing.value += h.valueGbp;
      } else {
        bySymbol.set(key, {
          label: h.displaySymbol,
          sublabel: h.name,
          value: h.valueGbp,
        });
      }
    }

    const sorted = Array.from(bySymbol.entries()).sort(
      (a, b) => b[1].value - a[1].value
    );
    const total = sorted.reduce((s, [, v]) => s + v.value, 0);

    const top = sorted.slice(0, 7).map(([key, item], idx) => ({
      id: key,
      label: item.label,
      sublabel: item.sublabel,
      value: item.value,
      pct: total > 0 ? (item.value / total) * 100 : 0,
      color: ASSET_PALETTE[idx % ASSET_PALETTE.length],
    }));

    const rest = sorted.slice(7);
    if (rest.length > 0) {
      const restVal = rest.reduce((s, [, v]) => s + v.value, 0);
      top.push({
        id: "__other__",
        label: `Other (${rest.length})`,
        sublabel: "Remaining holdings",
        value: restVal,
        pct: total > 0 ? (restVal / total) * 100 : 0,
        color: "#94a3b8",
      });
    }

    return top;
  })();

  const totalValue = slices.reduce((s, sl) => s + sl.value, 0);
  const activeSlice = slices.find((s) => s.id === hoveredId) ?? null;

  const radius = 64;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  // Build cumulative offsets cleanly
  const segments = slices.reduce<Array<Slice & { dash: number; offset: number }>>(
    (acc, slice) => {
      const prevEnd =
        acc.length > 0
          ? acc[acc.length - 1].offset + acc[acc.length - 1].dash
          : 0;
      const dash = (slice.pct / 100) * circumference;
      acc.push({ ...slice, dash, offset: prevEnd });
      return acc;
    },
    []
  );

  return (
    <section
      aria-label="Portfolio allocation"
      className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Allocation
        </h2>
        {!selectedAccountId && (
          <div
            role="group"
            aria-label="Allocation breakdown mode"
            className="inline-flex rounded-lg bg-[var(--bg-subtle)] p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setMode("account")}
              className={`rounded-md px-2.5 py-1.5 md:py-1 font-medium transition-colors cursor-pointer ${
                effectiveMode === "account"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Account
            </button>
            <button
              type="button"
              onClick={() => setMode("asset")}
              className={`rounded-md px-2.5 py-1.5 md:py-1 font-medium transition-colors cursor-pointer ${
                effectiveMode === "asset"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Asset
            </button>
          </div>
        )}
      </div>

      {slices.length === 0 ? (
        <div className="flex h-52 items-center justify-center text-sm text-[var(--text-secondary)]">
          Add holdings to see allocation
        </div>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-5">
          <div className="relative flex h-44 w-44 items-center justify-center">
            <svg
              viewBox="0 0 168 168"
              className="h-full w-full -rotate-90"
              role="img"
              aria-label="Allocation donut chart"
            >
              <circle
                cx="84"
                cy="84"
                r={radius}
                fill="none"
                stroke="var(--bg-subtle)"
                strokeWidth={strokeWidth}
              />
              {segments.map((seg) => {
                const isActive = hoveredId === seg.id;
                const dimmed = hoveredId !== null && !isActive;
                return (
                  <circle
                    key={seg.id}
                    cx="84"
                    cy="84"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isActive ? strokeWidth + 3 : strokeWidth}
                    strokeDasharray={`${Math.max(seg.dash - 1.5, 0)} ${circumference}`}
                    strokeDashoffset={-seg.offset}
                    opacity={dimmed ? 0.35 : 1}
                    className="transition-all duration-150 cursor-pointer"
                    onMouseEnter={() => setHoveredId(seg.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
              <span className="max-w-full truncate text-[11px] font-medium text-[var(--text-secondary)]">
                {activeSlice ? activeSlice.label : "Total"}
              </span>
              <span className="tabular-nums mt-0.5 text-base font-bold text-[var(--text-primary)]">
                {maskCurrency(
                  activeSlice ? activeSlice.value : totalValue,
                  "GBP",
                  { compact: (activeSlice?.value ?? totalValue) >= 100_000 }
                )}
              </span>
              <span className="tabular-nums text-[11px] font-medium text-[var(--text-muted)]">
                {activeSlice
                  ? formatPercent(activeSlice.pct, false)
                  : `${slices.length} ${effectiveMode === "account" ? "accounts" : "assets"}`}
              </span>
            </div>
          </div>

          <ul className="w-full space-y-1.5">
            {slices.map((sl) => {
              const isActive = hoveredId === sl.id;
              return (
                <li key={sl.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredId(sl.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onFocus={() => setHoveredId(sl.id)}
                    onBlur={() => setHoveredId(null)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                      isActive ? "bg-[var(--bg-hover)]" : "hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: sl.color }}
                      />
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {sl.label}
                      </span>
                    </span>
                    <span className="tabular-nums flex shrink-0 items-center gap-2.5">
                      <span className="text-[var(--text-secondary)]">
                        {maskCurrency(sl.value)}
                      </span>
                      <span className="w-12 text-right font-semibold text-[var(--text-primary)]">
                        {sl.pct.toFixed(1)}%
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
