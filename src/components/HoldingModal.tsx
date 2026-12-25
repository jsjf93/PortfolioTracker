"use client";

import { useEffect, useState } from "react";
import { Loader2, Search, Trash2 } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import type {
  AccountSummary,
  AssetSearchResult,
  AssetType,
  EnrichedHolding,
} from "@/lib/types";

interface HoldingModalProps {
  open: boolean;
  onClose: () => void;
  accounts: AccountSummary[];
  defaultAccountId?: string | null;
  editingHolding?: EnrichedHolding | null;
  onSaved: () => Promise<void> | void;
}

const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  STOCK_ETF: "Stock / ETF",
  UK_FUND: "UK Fund (OEIC)",
  CRYPTO: "Crypto",
  CASH: "Cash",
};

export function HoldingModal({
  open,
  onClose,
  accounts,
  defaultAccountId,
  editingHolding,
  onSaved,
}: HoldingModalProps) {
  const isEditing = Boolean(editingHolding);

  const [accountId, setAccountId] = useState(
    editingHolding?.accountId ?? defaultAccountId ?? accounts[0]?.id ?? ""
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFilter, setSearchFilter] = useState<AssetType | "ALL">("ALL");
  const [searchResults, setSearchResults] = useState<AssetSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [manualMode, setManualMode] = useState(false);

  const initialNativeCurrency: "GBP" | "USD" | "EUR" =
    editingHolding?.nativeCurrency === "USD" ||
    editingHolding?.nativeCurrency === "EUR"
      ? editingHolding.nativeCurrency
      : "GBP";

  const [selectedAsset, setSelectedAsset] = useState<AssetSearchResult | null>(
    editingHolding
      ? {
          assetType: editingHolding.assetType,
          symbol: editingHolding.symbol,
          displaySymbol: editingHolding.displaySymbol,
          name: editingHolding.name,
          currency: initialNativeCurrency,
        }
      : null
  );
  const [assetType, setAssetType] = useState<AssetType>(
    editingHolding?.assetType ?? "STOCK_ETF"
  );
  const [symbol, setSymbol] = useState(editingHolding?.symbol ?? "");
  const [displaySymbol, setDisplaySymbol] = useState(
    editingHolding?.displaySymbol ?? ""
  );
  const [name, setName] = useState(editingHolding?.name ?? "");
  const [nativeCurrency, setNativeCurrency] = useState<"GBP" | "USD" | "EUR">(
    initialNativeCurrency
  );

  const [quantity, setQuantity] = useState(
    editingHolding ? String(editingHolding.quantity) : ""
  );
  const [avgBuyPrice, setAvgBuyPrice] = useState(
    editingHolding?.avgBuyPrice !== null &&
      editingHolding?.avgBuyPrice !== undefined
      ? String(editingHolding.avgBuyPrice)
      : ""
  );
  const [avgBuyCurrency, setAvgBuyCurrency] = useState<"GBP" | "USD" | "EUR">(
    editingHolding?.avgBuyCurrency ?? "GBP"
  );
  const [notes, setNotes] = useState(editingHolding?.notes ?? "");

  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Debounced live asset search
  useEffect(() => {
    if (!open || isEditing || manualMode) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 1) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&type=${searchFilter}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { results: AssetSearchResult[] };
          setSearchResults(data.results ?? []);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          console.warn("Search error:", err);
        }
      } finally {
        setSearching(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, searchFilter, open, isEditing, manualMode]);

  const chooseAsset = (asset: AssetSearchResult) => {
    setSelectedAsset(asset);
    setAssetType(asset.assetType);
    setSymbol(asset.symbol);
    setDisplaySymbol(asset.displaySymbol);
    setName(asset.name);
    setNativeCurrency(asset.currency);
    if (asset.assetType === "CASH") {
      setAvgBuyPrice("1");
      setAvgBuyCurrency(asset.currency);
    }
    setSearchResults([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const qtyNum = Number(quantity);
    if (!qtyNum || qtyNum <= 0) {
      setError("Please enter a quantity greater than 0.");
      return;
    }
    if (!accountId) {
      setError("Please select an account.");
      return;
    }
    if (!isEditing && (!symbol.trim() || !name.trim())) {
      setError("Please search and pick an asset (or enter one manually).");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isEditing
        ? `/api/holdings/${editingHolding!.id}`
        : "/api/holdings";
      const method = isEditing ? "PATCH" : "POST";

      const payload = isEditing
        ? {
            accountId,
            name: name.trim(),
            quantity: qtyNum,
            avgBuyPrice: avgBuyPrice.trim() === "" ? null : Number(avgBuyPrice),
            avgBuyCurrency,
            notes: notes.trim() || null,
          }
        : {
            accountId,
            assetType,
            symbol: symbol.trim(),
            displaySymbol: (displaySymbol.trim() || symbol.trim()).slice(0, 20),
            name: name.trim(),
            quantity: qtyNum,
            avgBuyPrice: avgBuyPrice.trim() === "" ? null : Number(avgBuyPrice),
            avgBuyCurrency,
            nativeCurrency,
            notes: notes.trim() || null,
          };

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Failed to save holding");
      }

      await onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingHolding) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/holdings/${editingHolding.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error("Failed to delete holding");
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEditing ? `Edit ${editingHolding?.displaySymbol}` : "Add Holding"}
      subtitle={
        isEditing
          ? editingHolding?.name
          : "Search stocks, ETFs, UK Vanguard funds, crypto, or cash"
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!isEditing && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {(["ALL", "STOCK_ETF", "UK_FUND", "CRYPTO", "CASH"] as const).map(
                  (t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setSearchFilter(t);
                        setManualMode(false);
                      }}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        !manualMode && searchFilter === t
                          ? "bg-[var(--accent)] text-white"
                          : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {t === "ALL" ? "All" : ASSET_TYPE_LABELS[t]}
                    </button>
                  )
                )}
              </div>
              <button
                type="button"
                onClick={() => setManualMode((v) => !v)}
                className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                {manualMode ? "Back to search" : "Manual entry"}
              </button>
            </div>

            {!manualMode ? (
              <div>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search assets"
                    value={searchQuery}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSearchQuery(next);
                      if (next.trim().length < 1) {
                        setSearchResults([]);
                      }
                    }}
                    placeholder='Try "Vanguard Global All Cap", "GOOGL", "Bitcoin", "GBP"...'
                    autoFocus={!isEditing}
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-2.5 pl-9 pr-9 text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  {searching && (
                    <Loader2
                      className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  )}
                </div>

                {searchResults.length > 0 && (
                  <ul className="mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)] shadow-md">
                    {searchResults.map((item) => (
                      <li key={`${item.assetType}:${item.symbol}`}>
                        <button
                          type="button"
                          onClick={() => chooseAsset(item)}
                          className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm text-[var(--text-primary)]">
                                {item.displaySymbol}
                              </span>
                              <span className="shrink-0 whitespace-nowrap rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                {ASSET_TYPE_LABELS[item.assetType]}
                              </span>
                            </div>
                            <p className="truncate text-xs text-[var(--text-secondary)]">
                              {item.name}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs text-[var(--text-muted)]">
                            {item.exchange ?? item.currency}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="manual-asset-type"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Asset Type
                  </label>
                  <select
                    id="manual-asset-type"
                    value={assetType}
                    onChange={(e) => setAssetType(e.target.value as AssetType)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-base sm:text-sm text-[var(--text-primary)]"
                  >
                    <option value="STOCK_ETF">Stock / ETF</option>
                    <option value="UK_FUND">UK Fund (OEIC)</option>
                    <option value="CRYPTO">Crypto (CoinGecko ID)</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="manual-symbol"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Ticker / ID
                  </label>
                  <input
                    id="manual-symbol"
                    type="text"
                    value={symbol}
                    onChange={(e) => {
                      setSymbol(e.target.value);
                      if (!displaySymbol) setDisplaySymbol(e.target.value);
                    }}
                    placeholder="e.g. VWRP.L or bitcoin"
                    className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-base sm:text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="manual-name"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Display Name
                  </label>
                  <input
                    id="manual-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Vanguard FTSE All-World ETF"
                    className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-base sm:text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>
            )}

            {selectedAsset && !manualMode && (
              <div className="flex items-center justify-between rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {selectedAsset.displaySymbol}{" "}
                    <span className="font-normal text-xs text-[var(--text-secondary)]">
                      ({selectedAsset.symbol})
                    </span>
                  </p>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {selectedAsset.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAsset(null);
                    setSymbol("");
                    setName("");
                  }}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Change
                </button>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="holding-account"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Account
            </label>
            <select
              id="holding-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-base sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.type})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="holding-quantity"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {assetType === "CASH" ? "Balance Amount" : "Quantity / Shares / Units"}
            </label>
            <input
              id="holding-quantity"
              type="number"
              step="any"
              min="0"
              required
              autoFocus={isEditing}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder={assetType === "CRYPTO" ? "e.g. 0.085" : "e.g. 12.5"}
              className="tabular-nums mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-base sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>

        {assetType !== "CASH" && (
          <div>
            <label
              htmlFor="holding-avg-price"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Average Buy Price{" "}
              <span className="font-normal text-[var(--text-muted)]">
                (optional — for P&amp;L)
              </span>
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="holding-avg-price"
                type="number"
                step="any"
                min="0"
                value={avgBuyPrice}
                onChange={(e) => setAvgBuyPrice(e.target.value)}
                placeholder="Leave blank if unknown"
                className="tabular-nums min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-base sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
              <select
                aria-label="Average buy price currency"
                value={avgBuyCurrency}
                onChange={(e) =>
                  setAvgBuyCurrency(e.target.value as "GBP" | "USD" | "EUR")
                }
                className="w-24 shrink-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2.5 text-sm font-medium text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="GBP">GBP £</option>
                <option value="USD">USD $</option>
                <option value="EUR">EUR €</option>
              </select>
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="holding-notes"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Notes{" "}
            <span className="font-normal text-[var(--text-muted)]">(optional)</span>
          </label>
          <input
            id="holding-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Held on Ledger, Vanguard ISA..."
            className="mt-1 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-[var(--negative-soft)] px-3 py-2 text-xs font-medium text-[var(--negative)]"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
          {isEditing ? (
            confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting || submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--negative)] px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {deleting ? "Removing..." : "Confirm delete"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="rounded-xl border border-[var(--border-hairline)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  Keep
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={deleting || submitting}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--negative)] transition-colors hover:bg-[var(--negative-soft)] disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </button>
            )
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-hairline)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || deleting}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              {submitting && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {isEditing ? "Save Changes" : "Add Holding"}
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
