"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  Info,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { ProjectionChart } from "@/components/ProjectionChart";
import { usePrivacy } from "@/components/PrivacyContext";
import { Select } from "@/components/Select";
import { formatCurrency } from "@/lib/format";
import {
  buildDefaultAssumption,
  buildDefaultAssumptionsMap,
  computePortfolioProjection,
  isAltCryptoHolding,
  isBitcoinHolding,
  type ExitDestinationType,
  type HoldingAssumption,
  type ProjectionModelType,
} from "@/lib/projections";
import type { PortfolioSnapshotResponse } from "@/lib/types";

const HORIZONS = [1, 3, 5, 10, 15, 20];
const EXIT_YEAR_OPTIONS = [1, 2, 3, 4, 5, 7, 10];
const EXIT_DESTINATION_LABELS: Record<
  Exclude<ExitDestinationType, "NONE">,
  string
> = {
  INDEX: "Index (8%)",
  CASH: "Cash (4%)",
  BTC: "BTC (PL)",
  HOLD_FLAT: "Hold flat (0%)",
};

interface ProjectionsViewProps {
  data: PortfolioSnapshotResponse;
}

export function ProjectionsView({ data }: ProjectionsViewProps) {
  const { maskCurrency } = usePrivacy();
  const [years, setYears] = useState<number>(5);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null
  );
  const [monthlyContribution, setMonthlyContribution] = useState<string>("0");
  const [contributionTarget, setContributionTarget] = useState<
    string | "PROPORTIONAL"
  >("PROPORTIONAL");
  const [includeCycleWave, setIncludeCycleWave] = useState<boolean>(true);

  const [customAssumptions, setCustomAssumptions] = useState<
    Record<string, HoldingAssumption>
  >(() => buildDefaultAssumptionsMap(data.holdings));

  // Merge defaults for any newly added holdings
  const mergedAssumptions = useMemo(() => {
    const out: Record<string, HoldingAssumption> = {};
    for (const h of data.holdings) {
      out[h.id] = customAssumptions[h.id] ?? buildDefaultAssumption(h);
    }
    return out;
  }, [data.holdings, customAssumptions]);

  const monthlyGbp = Math.max(0, Number(monthlyContribution) || 0);

  const projection = useMemo(
    () =>
      computePortfolioProjection({
        holdings: data.holdings,
        accounts: data.accounts,
        fxRates: data.fxRates,
        assumptions: mergedAssumptions,
        years,
        selectedAccountId,
        monthlyContributionGbp: monthlyGbp,
        contributionTargetAccountId: contributionTarget,
        includeCycleWave,
      }),
    [
      data.holdings,
      data.accounts,
      data.fxRates,
      mergedAssumptions,
      years,
      selectedAccountId,
      monthlyGbp,
      contributionTarget,
      includeCycleWave,
    ]
  );

  const updateAssumption = (
    holdingId: string,
    patch: Partial<HoldingAssumption>
  ) => {
    setCustomAssumptions((prev) => {
      const existing =
        prev[holdingId] ??
        buildDefaultAssumption(
          data.holdings.find((h) => h.id === holdingId) ?? data.holdings[0]
        );
      return {
        ...prev,
        [holdingId]: { ...existing, ...patch },
      };
    });
  };

  const resetDefaults = () => {
    setCustomAssumptions(buildDefaultAssumptionsMap(data.holdings));
    setYears(5);
    setMonthlyContribution("0");
    setContributionTarget("PROPORTIONAL");
    setIncludeCycleWave(true);
  };

  const baseInvested =
    projection.startValueGbp + projection.totalFutureContributionsGbp;
  const mult = (val: number) =>
    baseInvested > 0 ? `${(val / baseInvested).toFixed(2)}×` : "—";

  const btcGauge = projection.btcGauge;

  return (
    <div className="space-y-6">
      {/* Planner Controls Card */}
      <section
        aria-label="Projection controls"
        className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Future Portfolio Projections
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Model Bear / Base / Bull ranges over time using asset-class growth
              rates, Bitcoin Power Law bands, and optional monthly DCA.
            </p>
          </div>
          <button
            type="button"
            onClick={resetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset defaults
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Horizon */}
          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Time Horizon
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {HORIZONS.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setYears(y)}
                  className={`rounded-lg px-2.5 py-2 md:py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    years === y
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {y}Y
                </button>
              ))}
            </div>
          </div>

          {/* Account Scope */}
          <div>
            <label
              htmlFor="proj-account-scope"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Portfolio Scope
            </label>
            <Select
              id="proj-account-scope"
              size="md"
              value={selectedAccountId ?? "__ALL__"}
              onChange={(e) =>
                setSelectedAccountId(
                  e.target.value === "__ALL__" ? null : e.target.value
                )
              }
              className="mt-1.5 w-full"
            >
              <option value="__ALL__">All Accounts</option>
              {data.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({maskCurrency(acc.totalValueGbp)})
                </option>
              ))}
            </Select>
          </div>

          {/* Monthly Contribution (DCA) */}
          <div>
            <label
              htmlFor="proj-monthly-dca"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Monthly Contribution (£ / mo)
            </label>
            <div className="mt-1.5 flex flex-col gap-1.5 sm:flex-row">
              <input
                id="proj-monthly-dca"
                type="number"
                min="0"
                step="50"
                value={monthlyContribution}
                onChange={(e) => setMonthlyContribution(e.target.value)}
                placeholder="0"
                className="tabular-nums w-full sm:w-24 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
              {!selectedAccountId && (
                <Select
                  aria-label="Contribution destination account"
                  size="md"
                  value={contributionTarget}
                  onChange={(e) => setContributionTarget(e.target.value)}
                  className="min-w-0 flex-1"
                >
                  <option value="PROPORTIONAL">Split proportionally</option>
                  {data.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      Into {acc.name}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          </div>

          {/* 4-Year Halving Cycle Wave */}
          <div className="flex flex-col justify-between">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Crypto Cycle Overlay
            </span>
            <label className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
              <span className="flex items-center gap-1.5">
                <Activity
                  className="h-3.5 w-3.5 text-[var(--accent)]"
                  aria-hidden="true"
                />
                4-Year Halving Wave
              </span>
              <input
                type="checkbox"
                checked={includeCycleWave}
                onChange={(e) => setIncludeCycleWave(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)] cursor-pointer"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Scenario Outcome Cards */}
      <section
        aria-label={`Projected ${years}-year outcomes`}
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--warning)]">
              Conservative · Bear ({years}Y)
            </span>
            <span className="tabular-nums rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              {mult(projection.endBearGbp)}
            </span>
          </div>
          <p className="tabular-nums mt-2 text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {maskCurrency(projection.endBearGbp)}
          </p>
          <p className="tabular-nums mt-1 text-xs text-[var(--text-secondary)]">
            {maskCurrency(projection.endBearGbp - baseInvested, "GBP", {
              signed: true,
            })}{" "}
            vs capital invested
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[var(--accent)]/40 bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              Expected · Base ({years}Y)
            </span>
            <span className="tabular-nums rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
              {mult(projection.endBaseGbp)}
            </span>
          </div>
          <p className="tabular-nums mt-2 text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {maskCurrency(projection.endBaseGbp)}
          </p>
          <p className="tabular-nums mt-1 text-xs text-[var(--text-secondary)]">
            {maskCurrency(projection.endBaseGbp - baseInvested, "GBP", {
              signed: true,
            })}{" "}
            projected gain
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--positive)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Optimistic · Bull ({years}Y)
            </span>
            <span className="tabular-nums rounded-full bg-[var(--positive-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--positive)]">
              {mult(projection.endBullGbp)}
            </span>
          </div>
          <p className="tabular-nums mt-2 text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {maskCurrency(projection.endBullGbp)}
          </p>
          <p className="tabular-nums mt-1 text-xs text-[var(--text-secondary)]">
            {maskCurrency(projection.endBullGbp - baseInvested, "GBP", {
              signed: true,
            })}{" "}
            projected gain
          </p>
        </div>
      </section>

      {/* Fan Chart + BTC Power Law Gauge */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section
          aria-label="Projected range chart"
          className={`rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] ${
            btcGauge ? "lg:col-span-2" : "lg:col-span-3"
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {years}-Year Potential Value Range (GBP)
              </h2>
              <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                Starting from {maskCurrency(projection.startValueGbp)}
                {projection.totalFutureContributionsGbp > 0 &&
                  ` + ${maskCurrency(projection.totalFutureContributionsGbp)} future contributions`}
              </p>
            </div>
          </div>

          <ProjectionChart
            points={projection.points}
            hasContributions={projection.totalFutureContributionsGbp > 0}
          />
        </section>

        {btcGauge && (
          <section
            aria-label="Bitcoin Power Law valuation gauge"
            className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  BTC Power Law Gauge
                </h2>
                <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                  Where are we now?
                </span>
              </div>

              <div className="mt-3">
                <span
                  className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
                    btcGauge.zoneTone === "positive"
                      ? "bg-[var(--positive-soft)] text-[var(--positive)]"
                      : btcGauge.zoneTone === "negative"
                        ? "bg-[var(--negative-soft)] text-[var(--negative)]"
                        : btcGauge.zoneTone === "warning"
                          ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                          : "bg-[var(--accent-soft)] text-[var(--accent)]"
                  }`}
                >
                  {btcGauge.zoneLabel}
                </span>
              </div>

              {/* Corridor Bar */}
              <div className="mt-5">
                <div className="relative h-3 w-full rounded-full bg-gradient-to-r from-[var(--positive)] via-[var(--accent)] via-60% to-[var(--negative)]">
                  <div
                    className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[var(--text-primary)] shadow-md"
                    style={{
                      left: `${Math.max(3, Math.min(97, btcGauge.bandPosition * 100))}%`,
                    }}
                    title={`Live BTC: ${formatCurrency(btcGauge.livePriceGbp)}`}
                  />
                </div>
                <div className="mt-2 flex justify-between text-[10px] font-medium text-[var(--text-muted)]">
                  <span>Support</span>
                  <span>Fair Value</span>
                  <span>Cycle Top</span>
                </div>
              </div>

              <dl className="tabular-nums mt-5 space-y-2 border-t border-[var(--border-hairline)] pt-4 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--text-secondary)]">Live BTC Price</dt>
                  <dd className="font-semibold text-[var(--text-primary)]">
                    {formatCurrency(btcGauge.livePriceGbp)}{" "}
                    <span className="font-normal text-[var(--text-muted)]">
                      ({formatCurrency(btcGauge.livePriceUsd, "USD", { maxFractionDigits: 0 })})
                    </span>
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-secondary)]">Power Law Support</dt>
                  <dd className="text-[var(--text-primary)]">
                    {formatCurrency(btcGauge.supportGbp, "GBP", { maxFractionDigits: 0 })}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-secondary)]">Power Law Fair Value</dt>
                  <dd className="font-medium text-[var(--accent)]">
                    {formatCurrency(btcGauge.fairGbp, "GBP", { maxFractionDigits: 0 })}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-secondary)]">Upper Resistance</dt>
                  <dd className="text-[var(--text-primary)]">
                    {formatCurrency(btcGauge.resistanceGbp, "GBP", { maxFractionDigits: 0 })}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2">
                  <dt className="text-[var(--text-secondary)]">Ratio to Fair Value</dt>
                  <dd className="font-semibold text-[var(--text-primary)]">
                    {btcGauge.ratioToFair.toFixed(2)}×
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-secondary)]">Halving Cycle</dt>
                  <dd className="text-[var(--text-primary)]">
                    {btcGauge.monthsSinceLastHalving}m in · Next ~{btcGauge.nextHalvingDate}
                  </dd>
                </div>
              </dl>
            </div>

            <p className="mt-4 text-[11px] leading-relaxed text-[var(--text-muted)]">
              {btcGauge.model === "BTC_DAMPENED_PL"
                ? "Dampened Power Law: tapers the long-term slope and compresses cycle peak multiples to reflect diminishing returns as Bitcoin matures."
                : "Classic Santostasi / Burger Power Law corridor from Genesis Block (Jan 2009), converted to GBP at live FX."}
            </p>
          </section>
        )}
      </div>

      {/* Per-Asset Assumptions & Projected Breakdown */}
      <section
        aria-label="Per-asset growth assumptions"
        className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Per-Asset Assumptions &amp; Year-{years} Range
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Adjust growth models per holding (Bitcoin Power Law, Dampened BTC
              Beta for altcoins, or custom CAGR) and optionally plan an exit &amp;
              rotation year.
            </p>
          </div>
        </div>

        {/* Mobile & Tablet Stacked Cards */}
        <div className="space-y-3 lg:hidden">
          {projection.byHolding.map((row) => {
            const holding = data.holdings.find((h) => h.id === row.holdingId);
            const assumption = mergedAssumptions[row.holdingId];
            const isBtc = holding ? isBitcoinHolding(holding) : false;
            const isAltCrypto = holding ? isAltCryptoHolding(holding) : false;
            const isCash = holding?.assetType === "CASH";

            return (
              <div
                key={row.holdingId}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/50 p-3.5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: row.accountColor }}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[var(--text-primary)]">
                        {row.displaySymbol}
                      </div>
                      <div className="truncate text-xs text-[var(--text-secondary)]">
                        {row.name}
                      </div>
                    </div>
                  </div>
                  <div className="tabular-nums shrink-0 text-right">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">
                      Today
                    </div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {maskCurrency(row.currentGbp)}
                    </div>
                  </div>
                </div>

                {isBtc && (
                  <Select
                    aria-label="Bitcoin projection model"
                    size="sm"
                    surface="surface"
                    value={assumption.model}
                    onChange={(e) =>
                      updateAssumption(row.holdingId, {
                        model: e.target.value as ProjectionModelType,
                      })
                    }
                    className="w-full"
                    selectClassName="font-medium"
                  >
                    <option value="BTC_DAMPENED_PL">Dampened Power Law</option>
                    <option value="BTC_POWER_LAW">Classic Power Law</option>
                    <option value="CAGR">Custom CAGR</option>
                  </Select>
                )}

                {isAltCrypto && (
                  <div className="space-y-1">
                    <Select
                      aria-label={`${row.displaySymbol} projection model`}
                      size="sm"
                      surface="surface"
                      value={assumption.model}
                      onChange={(e) =>
                        updateAssumption(row.holdingId, {
                          model: e.target.value as ProjectionModelType,
                        })
                      }
                      className="w-full"
                      selectClassName="font-medium"
                    >
                      <option value="ALT_BTC_BETA">Dampened BTC Beta</option>
                      <option value="CAGR">Custom CAGR</option>
                    </Select>
                    {assumption.model === "ALT_BTC_BETA" && (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Decaying beta vs BTC Power Law · -12%/yr bear drift
                      </p>
                    )}
                  </div>
                )}

                {assumption.model === "CAGR" && (
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="block text-[10px] font-medium text-[var(--warning)]">
                        Bear %
                      </span>
                      <input
                        type="number"
                        step="1"
                        min="-80"
                        max="200"
                        value={assumption.bearPct}
                        onChange={(e) =>
                          updateAssumption(row.holdingId, {
                            bearPct: Number(e.target.value) || 0,
                          })
                        }
                        className="tabular-nums mt-0.5 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-xs text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-[10px] font-medium text-[var(--accent)]">
                        Base %
                      </span>
                      <input
                        type="number"
                        step="1"
                        min="-80"
                        max="200"
                        value={assumption.basePct}
                        onChange={(e) =>
                          updateAssumption(row.holdingId, {
                            basePct: Number(e.target.value) || 0,
                          })
                        }
                        className="tabular-nums mt-0.5 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-xs text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-[10px] font-medium text-[var(--positive)]">
                        Bull %
                      </span>
                      <input
                        type="number"
                        step="1"
                        min="-80"
                        max="200"
                        value={assumption.bullPct}
                        onChange={(e) =>
                          updateAssumption(row.holdingId, {
                            bullPct: Number(e.target.value) || 0,
                          })
                        }
                        className="tabular-nums mt-0.5 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-xs text-[var(--text-primary)]"
                      />
                    </label>
                  </div>
                )}

                {!isCash && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      aria-label={`Planned exit year for ${row.displaySymbol}`}
                      size="sm"
                      surface="surface"
                      value={assumption.exitYear ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          updateAssumption(row.holdingId, {
                            exitYear: null,
                            exitDestination: "NONE",
                          });
                        } else {
                          updateAssumption(row.holdingId, {
                            exitYear: Number(val),
                            exitDestination:
                              assumption.exitDestination === "NONE"
                                ? "INDEX"
                                : assumption.exitDestination,
                          });
                        }
                      }}
                      className="flex-1 min-w-[110px]"
                    >
                      <option value="">Hold full horizon</option>
                      {EXIT_YEAR_OPTIONS.map((yr) => (
                        <option key={yr} value={yr}>
                          Sell in Year {yr}
                        </option>
                      ))}
                    </Select>

                    {assumption.exitYear !== null && (
                      <Select
                        aria-label={`Reinvest proceeds for ${row.displaySymbol}`}
                        size="sm"
                        surface="surface"
                        value={
                          assumption.exitDestination === "NONE"
                            ? "INDEX"
                            : assumption.exitDestination
                        }
                        onChange={(e) =>
                          updateAssumption(row.holdingId, {
                            exitDestination: e.target
                              .value as ExitDestinationType,
                          })
                        }
                        className="flex-1 min-w-[125px]"
                      >
                        {(
                          Object.entries(EXIT_DESTINATION_LABELS) as [
                            Exclude<ExitDestinationType, "NONE">,
                            string,
                          ][]
                        ).map(([key, label]) => (
                          <option key={key} value={key}>
                            → {label}
                          </option>
                        ))}
                      </Select>
                    )}
                  </div>
                )}

                <div className="tabular-nums grid grid-cols-3 gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                  <div>
                    <span className="block text-[10px] text-[var(--text-muted)]">
                      Bear ({years}Y)
                    </span>
                    <span className="font-medium text-[var(--warning)]">
                      {maskCurrency(row.bearEndGbp)}
                    </span>
                  </div>
                  <div className="text-center">
                    <span className="block text-[10px] text-[var(--text-muted)]">
                      Base ({years}Y)
                    </span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {maskCurrency(row.baseEndGbp)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] text-[var(--text-muted)]">
                      Bull ({years}Y)
                    </span>
                    <span className="font-semibold text-[var(--positive)]">
                      {maskCurrency(row.bullEndGbp)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[780px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="pb-2.5 pr-3 text-left">Asset</th>
                <th className="pb-2.5 px-2 text-left">Model / Annual CAGR (%)</th>
                <th className="pb-2.5 px-2 text-left">Planned Exit</th>
                <th className="pb-2.5 px-2 text-right">Today</th>
                <th className="pb-2.5 px-2 text-right">Bear ({years}Y)</th>
                <th className="pb-2.5 px-2 text-right">Base ({years}Y)</th>
                <th className="pb-2.5 pl-2 text-right">Bull ({years}Y)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {projection.byHolding.map((row) => {
                const holding = data.holdings.find(
                  (h) => h.id === row.holdingId
                );
                const assumption = mergedAssumptions[row.holdingId];
                const isBtc = holding ? isBitcoinHolding(holding) : false;
                const isAltCrypto = holding
                  ? isAltCryptoHolding(holding)
                  : false;
                const isCash = holding?.assetType === "CASH";

                return (
                  <tr
                    key={row.holdingId}
                    className="transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: row.accountColor }}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)]">
                            {row.displaySymbol}
                          </div>
                          <div className="max-w-[160px] truncate text-xs text-[var(--text-secondary)]">
                            {row.name}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {isBtc && (
                          <Select
                            aria-label="Bitcoin projection model"
                            size="xs"
                            value={assumption.model}
                            onChange={(e) =>
                              updateAssumption(row.holdingId, {
                                model: e.target.value as ProjectionModelType,
                              })
                            }
                          >
                            <option value="BTC_DAMPENED_PL">
                              Dampened Power Law
                            </option>
                            <option value="BTC_POWER_LAW">
                              Classic Power Law
                            </option>
                            <option value="CAGR">Custom CAGR</option>
                          </Select>
                        )}

                        {isAltCrypto && (
                          <Select
                            aria-label={`${row.displaySymbol} projection model`}
                            size="xs"
                            value={assumption.model}
                            onChange={(e) =>
                              updateAssumption(row.holdingId, {
                                model: e.target.value as ProjectionModelType,
                              })
                            }
                          >
                            <option value="ALT_BTC_BETA">
                              Dampened BTC Beta
                            </option>
                            <option value="CAGR">Custom CAGR</option>
                          </Select>
                        )}

                        {assumption.model === "BTC_DAMPENED_PL" ? (
                          <span className="text-xs text-[var(--text-secondary)]">
                            Diminishing returns · tapering peaks
                          </span>
                        ) : assumption.model === "BTC_POWER_LAW" ? (
                          <span className="text-xs text-[var(--text-secondary)]">
                            Support (0.42×) · Fair · Top (2.35×)
                          </span>
                        ) : assumption.model === "ALT_BTC_BETA" ? (
                          <span className="text-xs text-[var(--text-secondary)]">
                            Decaying BTC beta · -12% bear
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs">
                            <label className="flex items-center gap-1">
                              <span className="text-[10px] font-medium text-[var(--warning)]">
                                Bear
                              </span>
                              <input
                                type="number"
                                step="1"
                                min="-80"
                                max="200"
                                value={assumption.bearPct}
                                onChange={(e) =>
                                  updateAssumption(row.holdingId, {
                                    bearPct: Number(e.target.value) || 0,
                                  })
                                }
                                className="tabular-nums w-14 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-1 text-right text-xs text-[var(--text-primary)]"
                              />
                            </label>
                            <label className="flex items-center gap-1">
                              <span className="text-[10px] font-medium text-[var(--accent)]">
                                Base
                              </span>
                              <input
                                type="number"
                                step="1"
                                min="-80"
                                max="200"
                                value={assumption.basePct}
                                onChange={(e) =>
                                  updateAssumption(row.holdingId, {
                                    basePct: Number(e.target.value) || 0,
                                  })
                                }
                                className="tabular-nums w-14 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-1 text-right text-xs text-[var(--text-primary)]"
                              />
                            </label>
                            <label className="flex items-center gap-1">
                              <span className="text-[10px] font-medium text-[var(--positive)]">
                                Bull
                              </span>
                              <input
                                type="number"
                                step="1"
                                min="-80"
                                max="200"
                                value={assumption.bullPct}
                                onChange={(e) =>
                                  updateAssumption(row.holdingId, {
                                    bullPct: Number(e.target.value) || 0,
                                  })
                                }
                                className="tabular-nums w-14 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-1 text-right text-xs text-[var(--text-primary)]"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-2">
                      {isCash ? (
                        <span className="text-xs text-[var(--text-muted)]">
                          —
                        </span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Select
                            aria-label={`Planned exit year for ${row.displaySymbol}`}
                            size="xs"
                            value={assumption.exitYear ?? ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) {
                                updateAssumption(row.holdingId, {
                                  exitYear: null,
                                  exitDestination: "NONE",
                                });
                              } else {
                                updateAssumption(row.holdingId, {
                                  exitYear: Number(val),
                                  exitDestination:
                                    assumption.exitDestination === "NONE"
                                      ? "INDEX"
                                      : assumption.exitDestination,
                                });
                              }
                            }}
                          >
                            <option value="">Hold</option>
                            {EXIT_YEAR_OPTIONS.map((yr) => (
                              <option key={yr} value={yr}>
                                Sell Y{yr}
                              </option>
                            ))}
                          </Select>

                          {assumption.exitYear !== null && (
                            <Select
                              aria-label={`Reinvest proceeds for ${row.displaySymbol}`}
                              size="xs"
                              value={
                                assumption.exitDestination === "NONE"
                                  ? "INDEX"
                                  : assumption.exitDestination
                              }
                              onChange={(e) =>
                                updateAssumption(row.holdingId, {
                                  exitDestination: e.target
                                    .value as ExitDestinationType,
                                })
                              }
                            >
                              {(
                                Object.entries(EXIT_DESTINATION_LABELS) as [
                                  Exclude<ExitDestinationType, "NONE">,
                                  string,
                                ][]
                              ).map(([key, label]) => (
                                <option key={key} value={key}>
                                  → {label}
                                </option>
                              ))}
                            </Select>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="tabular-nums whitespace-nowrap py-3 px-2 text-right text-[var(--text-secondary)]">
                      {maskCurrency(row.currentGbp)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap py-3 px-2 text-right font-medium text-[var(--warning)]">
                      {maskCurrency(row.bearEndGbp)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap py-3 px-2 text-right font-semibold text-[var(--text-primary)]">
                      {maskCurrency(row.baseEndGbp)}
                    </td>
                    <td className="tabular-nums whitespace-nowrap py-3 pl-2 text-right font-semibold text-[var(--positive)]">
                      {maskCurrency(row.bullEndGbp)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Projections are illustrative mathematical models based on your chosen
          assumptions and historical patterns — not financial advice.
        </p>
      </section>
    </div>
  );
}
