"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  FolderCog,
  LogOut,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { signOutAction } from "@/app/actions";
import { AllocationDonut } from "@/components/AllocationDonut";
import { AccountModal } from "@/components/AccountModal";
import { HoldingModal } from "@/components/HoldingModal";
import { PrivacyToggle, usePrivacy } from "@/components/PrivacyContext";
import { ProjectionsView } from "@/components/ProjectionsView";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  formatCurrency,
  formatPercent,
  formatRelativeSeconds,
} from "@/lib/format";
import type {
  AssetType,
  EnrichedHolding,
  PortfolioSnapshotResponse,
} from "@/lib/types";

const POLL_INTERVAL_MS = 45_000;

const ASSET_BADGE: Record<AssetType, string> = {
  STOCK_ETF: "Stock / ETF",
  UK_FUND: "UK Fund",
  CRYPTO: "Crypto",
  CASH: "Cash",
};

interface PortfolioDashboardProps {
  initialData: PortfolioSnapshotResponse;
  authEnabled: boolean;
}

export function PortfolioDashboard({
  initialData,
  authEnabled,
}: PortfolioDashboardProps) {
  const { maskCurrency, maskQuantity } = usePrivacy();
  const [data, setData] = useState<PortfolioSnapshotResponse>(initialData);
  const [activeTab, setActiveTab] = useState<"dashboard" | "projections">(
    "dashboard"
  );
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null
  );
  const [refreshing, setRefreshing] = useState(false);
  const [relativeTime, setRelativeTime] = useState("just now");

  const [holdingModalOpen, setHoldingModalOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState<EnrichedHolding | null>(
    null
  );
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(e.target as Node)
      ) {
        setMobileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  const fetchSnapshot = useCallback(async (force = false) => {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/portfolio${force ? "?refresh=1" : ""}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as PortfolioSnapshotResponse;
        setData(json);
      }
    } catch (err) {
      console.warn("[dashboard] Poll error:", err);
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Poll live prices every 45s when tab is visible
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) {
        fetchSnapshot(false);
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [fetchSnapshot]);

  // Keep relative "Updated Xs ago" text fresh
  useEffect(() => {
    const update = () =>
      setRelativeTime(formatRelativeSeconds(data.lastUpdated));
    update();
    const id = setInterval(update, 5000);
    return () => clearInterval(id);
  }, [data.lastUpdated]);

  const activeAccount = selectedAccountId
    ? data.accounts.find((a) => a.id === selectedAccountId) ?? null
    : null;

  const visibleHoldings = activeAccount
    ? data.holdings.filter((h) => h.accountId === activeAccount.id)
    : data.holdings;

  const heroValue = activeAccount
    ? activeAccount.totalValueGbp
    : data.totals.totalValueGbp;
  const heroDayChangeGbp = activeAccount
    ? activeAccount.dayChangeGbp
    : data.totals.dayChangeGbp;
  const heroDayChangePct = activeAccount
    ? activeAccount.dayChangePct
    : data.totals.dayChangePct;
  const heroPnlGbp = activeAccount
    ? activeAccount.pnlGbp
    : data.totals.pnlGbp;
  const heroPnlPct = activeAccount
    ? activeAccount.pnlPct
    : data.totals.pnlPct;
  const heroCostBasisGbp = activeAccount
    ? activeAccount.costBasisGbp
    : data.totals.costBasisGbp;

  const openAddHolding = () => {
    setEditingHolding(null);
    setHoldingModalOpen(true);
  };

  const openEditHolding = (h: EnrichedHolding) => {
    setEditingHolding(h);
    setHoldingModalOpen(true);
  };

  const dayPositive = heroDayChangeGbp >= 0;
  const pnlPositive = (heroPnlGbp ?? 0) >= 0;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white shadow-xs">
              <TrendingUp className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block truncate text-sm font-bold tracking-tight leading-none sm:text-base">
                PortfolioTracker
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--positive)]" />
                <span className="truncate">
                  <span className="hidden sm:inline">Live GBP · Updated </span>
                  <span className="sm:hidden">Live · </span>
                  {relativeTime}
                </span>
              </span>
            </div>

            <nav
              aria-label="Primary sections"
              className="ml-2 hidden items-center rounded-xl bg-[var(--bg-subtle)] p-1 md:inline-flex"
            >
              <button
                type="button"
                aria-current={activeTab === "dashboard" ? "page" : undefined}
                onClick={() => setActiveTab("dashboard")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === "dashboard"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Dashboard
              </button>
              <button
                type="button"
                aria-current={activeTab === "projections" ? "page" : undefined}
                onClick={() => setActiveTab("projections")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === "projections"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Projections
              </button>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Desktop-only secondary actions (icon-only on md, labeled on lg+) */}
            <button
              type="button"
              onClick={() => fetchSnapshot(true)}
              disabled={refreshing}
              aria-label="Refresh live prices"
              title="Refresh live prices"
              className="hidden md:inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden lg:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              aria-label="Manage accounts"
              title="Manage accounts"
              className="hidden md:inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <FolderCog className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Accounts</span>
            </button>

            {/* Primary Add button (always visible) */}
            <button
              type="button"
              onClick={openAddHolding}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </button>

            {/* Secret mode toggle (always visible) */}
            <PrivacyToggle />

            {/* Desktop Theme & Sign out */}
            <div className="hidden md:flex shrink-0 items-center gap-1.5 sm:gap-2">
              <ThemeToggle />
              {authEnabled && (
                <form action={signOutAction} className="inline-flex shrink-0">
                  <button
                    type="submit"
                    aria-label="Sign out"
                    title={`Signed in as ${data.user.name} — Sign out`}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--negative-soft)] hover:text-[var(--negative)] hover:border-[var(--negative)]/30 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="hidden xl:inline">Sign out</span>
                  </button>
                </form>
              )}
            </div>

            {/* Mobile overflow menu */}
            <div ref={mobileMenuRef} className="relative md:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-expanded={mobileMenuOpen}
                aria-haspopup="menu"
                aria-label="More options"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>

              {mobileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 origin-top-right rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-xl z-30"
                >
                  <button
                    type="button"
                    role="menuitem"
                    disabled={refreshing}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      fetchSnapshot(true);
                    }}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-4 w-4 text-[var(--text-secondary)] ${refreshing ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    <span>Refresh live prices</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setAccountModalOpen(true);
                    }}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <FolderCog
                      className="h-4 w-4 text-[var(--text-secondary)]"
                      aria-hidden="true"
                    />
                    <span>Manage accounts</span>
                  </button>

                  <ThemeToggle
                    variant="menu"
                    onToggled={() => setMobileMenuOpen(false)}
                  />

                  {authEnabled && (
                    <>
                      <div className="my-1 border-t border-[var(--border-hairline)]" />
                      <form action={signOutAction}>
                        <button
                          type="submit"
                          role="menuitem"
                          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[var(--negative)] transition-colors hover:bg-[var(--negative-soft)] cursor-pointer"
                        >
                          <LogOut className="h-4 w-4" aria-hidden="true" />
                          <span>Sign out</span>
                        </button>
                      </form>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:space-y-6 sm:px-6 sm:py-6">
        {/* Mobile Tab Switcher */}
        <nav
          aria-label="Mobile sections"
          className="grid grid-cols-2 rounded-xl bg-[var(--bg-subtle)] p-1 md:hidden"
        >
          <button
            type="button"
            aria-current={activeTab === "dashboard" ? "page" : undefined}
            onClick={() => setActiveTab("dashboard")}
            className={`rounded-lg py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "dashboard"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Dashboard
          </button>
          <button
            type="button"
            aria-current={activeTab === "projections" ? "page" : undefined}
            onClick={() => setActiveTab("projections")}
            className={`rounded-lg py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "projections"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Projections
          </button>
        </nav>

        {activeTab === "projections" ? (
          <ProjectionsView data={data} />
        ) : (
          <>
        <h1 className="sr-only">Portfolio Overview</h1>
        {data.mode === "demo" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
            <span>
              <strong>Local Demo Mode</strong> — Live market prices are active
              and changes save locally to <code>.data/portfolio.json</code>. Add{" "}
              <code>DATABASE_URL</code> and GitHub OAuth keys in{" "}
              <code>.env.local</code> for Neon Postgres + cloud login.
            </span>
          </div>
        )}

        {/* Hero Summary Card */}
        <section
          aria-label="Portfolio total summary"
          className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                {activeAccount && (
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: activeAccount.color }}
                  />
                )}
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {activeAccount ? activeAccount.name : "Total Portfolio Value"}
                </p>
              </div>
              <p className="tabular-nums mt-1.5 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl">
                {maskCurrency(heroValue)}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <span
                  className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    dayPositive
                      ? "bg-[var(--positive-soft)] text-[var(--positive)]"
                      : "bg-[var(--negative-soft)] text-[var(--negative)]"
                  }`}
                >
                  {dayPositive ? (
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {maskCurrency(heroDayChangeGbp, "GBP", { signed: true })} (
                  {formatPercent(heroDayChangePct)})
                  <span className="ml-0.5 font-normal opacity-80">today</span>
                </span>

                {heroPnlGbp !== null && (
                  <span
                    className={`tabular-nums inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      pnlPositive
                        ? "bg-[var(--positive-soft)] text-[var(--positive)]"
                        : "bg-[var(--negative-soft)] text-[var(--negative)]"
                    }`}
                  >
                    {maskCurrency(heroPnlGbp, "GBP", { signed: true })} (
                    {formatPercent(heroPnlPct)})
                    <span className="ml-0.5 font-normal opacity-80">
                      total return
                    </span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 sm:flex-col sm:items-end sm:gap-1.5">
              {heroCostBasisGbp !== null && (
                <div className="text-left sm:text-right">
                  <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                    Tracked Cost Basis
                  </span>
                  <span className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                    {maskCurrency(heroCostBasisGbp)}
                  </span>
                </div>
              )}
              <div className="text-left sm:text-right">
                <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                  Live FX Rate
                </span>
                <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
                  $1 = £{data.fxRates.USD.toFixed(4)} · €1 = £
                  {data.fxRates.EUR.toFixed(4)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Account Breakdown Strip */}
        <section aria-label="Accounts breakdown">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <button
              type="button"
              onClick={() => setSelectedAccountId(null)}
              className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                selectedAccountId === null
                  ? "border-[var(--accent)] bg-[var(--bg-surface)] ring-2 ring-[var(--accent)]/20"
                  : "border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  All Accounts
                </span>
                <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                  100%
                </span>
              </div>
              <p className="tabular-nums mt-2 text-lg font-bold text-[var(--text-primary)]">
                {maskCurrency(data.totals.totalValueGbp)}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {data.holdings.length} holdings
              </p>
            </button>

            {data.accounts.map((acc) => {
              const selected = selectedAccountId === acc.id;
              const accUp = acc.dayChangeGbp >= 0;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() =>
                    setSelectedAccountId(selected ? null : acc.id)
                  }
                  className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                    selected
                      ? "border-[var(--accent)] bg-[var(--bg-surface)] ring-2 ring-[var(--accent)]/20"
                      : "border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: acc.color }}
                      />
                      <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {acc.name}
                      </span>
                    </span>
                    <span className="tabular-nums shrink-0 text-[11px] text-[var(--text-muted)]">
                      {acc.allocationPct.toFixed(0)}%
                    </span>
                  </div>
                  <p className="tabular-nums mt-2 text-lg font-bold text-[var(--text-primary)]">
                    {maskCurrency(acc.totalValueGbp)}
                  </p>
                  <p
                    className={`tabular-nums mt-0.5 text-[11px] font-medium ${
                      acc.dayChangeGbp === 0
                        ? "text-[var(--text-muted)]"
                        : accUp
                          ? "text-[var(--positive)]"
                          : "text-[var(--negative)]"
                    }`}
                  >
                    {acc.dayChangeGbp === 0
                      ? `${acc.holdingCount} ${acc.holdingCount === 1 ? "item" : "items"}`
                      : `${maskCurrency(acc.dayChangeGbp, "GBP", { signed: true })} (${formatPercent(acc.dayChangePct)})`}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Main Grid: Holdings Table + Allocation Donut */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section
            aria-labelledby="holdings-table-heading"
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-2"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2
                  id="holdings-table-heading"
                  className="text-sm font-semibold text-[var(--text-primary)]"
                >
                  {activeAccount ? `${activeAccount.name} Holdings` : "All Holdings"}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {visibleHoldings.length}{" "}
                  {visibleHoldings.length === 1 ? "position" : "positions"} ·
                  Tap any row to edit quantity or cost basis
                </p>
              </div>
              <button
                type="button"
                onClick={openAddHolding}
                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add holding
              </button>
            </div>

            {visibleHoldings.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-hairline)] py-12 text-center">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  No holdings here yet
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Add shares, UK funds, crypto, or cash to track live GBP value.
                </p>
                <button
                  type="button"
                  onClick={openAddHolding}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add your first holding
                </button>
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="holdings-table-heading"
                className="table-wrapper"
              >
                <table className="holdings-table">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <th scope="col" className="pb-2.5 pr-2 text-left">
                        Asset
                      </th>
                      <th scope="col" className="pb-2.5 px-1.5 text-right">
                        Price
                      </th>
                      <th scope="col" className="pb-2.5 px-1.5 text-right">
                        Qty
                      </th>
                      <th scope="col" className="pb-2.5 px-1.5 text-right">
                        Value
                      </th>
                      <th scope="col" className="pb-2.5 px-1.5 text-right">
                        24h / 1D
                      </th>
                      <th scope="col" className="pb-2.5 px-1.5 text-right">
                        P&amp;L
                      </th>
                      <th scope="col" className="pb-2.5 pl-1 text-right">
                        <span className="sr-only">Edit</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                    {visibleHoldings.map((h) => {
                      const dayUp = (h.change24hPct ?? 0) >= 0;
                      const pnlUp = (h.pnlGbp ?? 0) >= 0;
                      return (
                        <tr
                          key={h.id}
                          onClick={() => openEditHolding(h)}
                          className="group transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <th
                            scope="row"
                            className="py-3 pr-2 text-left font-normal"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold text-white"
                                style={{ backgroundColor: h.accountColor }}
                              >
                                {h.displaySymbol.slice(0, 4)}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="whitespace-nowrap font-semibold text-[var(--text-primary)]">
                                    {h.displaySymbol}
                                  </span>
                                  <span className="whitespace-nowrap rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                    {ASSET_BADGE[h.assetType]}
                                  </span>
                                </div>
                                <p className="max-w-[140px] truncate text-xs text-[var(--text-secondary)] xl:max-w-[165px]">
                                  {h.name}
                                </p>
                              </div>
                            </div>
                          </th>

                          <td className="tabular-nums whitespace-nowrap py-3 px-1.5 text-right">
                            <div className="text-right">
                              <div className="font-medium text-[var(--text-primary)]">
                                {formatCurrency(h.unitPriceGbp)}
                              </div>
                              {h.unitPriceCurrency !== "GBP" &&
                                h.unitPriceNative !== null && (
                                  <div className="text-[11px] text-[var(--text-muted)]">
                                    {formatCurrency(
                                      h.unitPriceNative,
                                      h.unitPriceCurrency
                                    )}
                                  </div>
                                )}
                            </div>
                          </td>

                          <td className="tabular-nums whitespace-nowrap py-3 px-1.5 text-right text-[var(--text-secondary)]">
                            {maskQuantity(h.quantity)}
                          </td>

                          <td className="tabular-nums whitespace-nowrap py-3 px-1.5 text-right">
                            <div className="text-right">
                              <div className="font-semibold text-[var(--text-primary)]">
                                {maskCurrency(h.valueGbp)}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {h.allocationPct.toFixed(1)}%
                              </div>
                            </div>
                          </td>

                          <td className="tabular-nums whitespace-nowrap py-3 px-1.5 text-right">
                            {h.change24hPct === null || h.assetType === "CASH" ? (
                              <span className="text-xs text-[var(--text-muted)]">
                                —
                              </span>
                            ) : (
                              <span
                                className={`inline-block whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                                  dayUp
                                    ? "bg-[var(--positive-soft)] text-[var(--positive)]"
                                    : "bg-[var(--negative-soft)] text-[var(--negative)]"
                                }`}
                              >
                                {formatPercent(h.change24hPct)}
                              </span>
                            )}
                          </td>

                          <td className="tabular-nums whitespace-nowrap py-3 px-1.5 text-right">
                            {h.pnlGbp === null ? (
                              <span className="text-xs text-[var(--text-muted)]">
                                —
                              </span>
                            ) : (
                              <div className="text-right">
                                <div
                                  className={`whitespace-nowrap text-xs font-semibold ${
                                    pnlUp
                                      ? "text-[var(--positive)]"
                                      : "text-[var(--negative)]"
                                  }`}
                                >
                                  {maskCurrency(h.pnlGbp, "GBP", {
                                    signed: true,
                                  })}
                                </div>
                                <div
                                  className={`whitespace-nowrap text-[11px] ${
                                    pnlUp
                                      ? "text-[var(--positive)]"
                                      : "text-[var(--negative)]"
                                  }`}
                                >
                                  {formatPercent(h.pnlPct)}
                                </div>
                              </div>
                            )}
                          </td>

                          <td className="py-3 pl-1 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditHolding(h);
                              }}
                              aria-label={`Edit ${h.displaySymbol}`}
                              className="inline-flex h-9 w-9 md:h-8 md:w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="lg:col-span-1">
            <AllocationDonut
              accounts={data.accounts}
              holdings={data.holdings}
              selectedAccountId={selectedAccountId}
            />
          </div>
        </div>
          </>
        )}
      </main>

      <HoldingModal
        key={`${holdingModalOpen ? "open" : "closed"}-${editingHolding?.id ?? "new"}-${selectedAccountId ?? "all"}`}
        open={holdingModalOpen}
        onClose={() => setHoldingModalOpen(false)}
        accounts={data.accounts}
        defaultAccountId={selectedAccountId}
        editingHolding={editingHolding}
        onSaved={() => fetchSnapshot(true)}
      />

      <AccountModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        accounts={data.accounts}
        onChanged={() => fetchSnapshot(false)}
      />
    </div>
  );
}
