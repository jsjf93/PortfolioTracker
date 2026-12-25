"use client";

import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { usePrivacy } from "@/components/PrivacyContext";
import type { AccountSummary, AccountType } from "@/lib/types";

const SWATCHES = [
  "#0066ff",
  "#7c3aed",
  "#f59e0b",
  "#10b981",
  "#ec4899",
  "#06b6d4",
  "#f97316",
  "#475569",
];

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  accounts: AccountSummary[];
  onChanged: () => Promise<void> | void;
}

export function AccountModal({
  open,
  onClose,
  accounts,
  onChanged,
}: AccountModalProps) {
  const { maskCurrency } = usePrivacy();
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("ISA");
  const [color, setColor] = useState(SWATCHES[0]);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), type, color }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error ?? "Failed to create account");
      }
      setName("");
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setConfirmDeleteId(null);
    setError(null);
    try {
      const res = await fetch(`/api/accounts/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete account");
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Manage Accounts"
      subtitle="Organise your holdings into buckets like ISA, GIA, Crypto, or Cash"
    >
      <div className="space-y-5">
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="new-account-name"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                New Account Name
              </label>
              <input
                id="new-account-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Trading212 ISA, Ledger..."
                className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="new-account-type"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Type
              </label>
              <select
                id="new-account-type"
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-base sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="ISA">ISA</option>
                <option value="GIA">GIA</option>
                <option value="CRYPTO">Crypto</option>
                <option value="CASH">Cash</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={`Select color ${swatch}`}
                  className={`h-6 w-6 rounded-full transition-transform cursor-pointer ${
                    color === swatch
                      ? "scale-110 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-canvas)]"
                      : "opacity-80 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50 sm:w-auto cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Add Account
            </button>
          </div>
        </form>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-[var(--negative-soft)] px-3 py-2 text-xs font-medium text-[var(--negative)]"
          >
            {error}
          </p>
        )}

        <div>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Existing Accounts ({accounts.length})
          </h2>
          <ul className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)]">
            {accounts.map((acc) => (
              <li
                key={acc.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: acc.color }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {acc.name}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {acc.type} · {acc.holdingCount}{" "}
                      {acc.holdingCount === 1 ? "holding" : "holdings"} ·{" "}
                      <span className="tabular-nums">
                        {maskCurrency(acc.totalValueGbp)}
                      </span>
                    </p>
                  </div>
                </div>
                {confirmDeleteId === acc.id ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-[var(--border-hairline)] px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === acc.id}
                      onClick={() => handleDelete(acc.id)}
                      className="rounded-lg bg-[var(--negative)] px-2 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      Confirm
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={deletingId === acc.id || accounts.length <= 1}
                    onClick={() => setConfirmDeleteId(acc.id)}
                    aria-label={
                      accounts.length <= 1
                        ? `Cannot delete ${acc.name} (keep at least one account)`
                        : `Delete ${acc.name} and its holdings`
                    }
                    title={
                      accounts.length <= 1
                        ? "Keep at least one account"
                        : `Delete ${acc.name} and its holdings`
                    }
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--negative-soft)] hover:text-[var(--negative)] disabled:opacity-30 cursor-pointer"
                  >
                    {deletingId === acc.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </ModalDialog>
  );
}
