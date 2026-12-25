"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";
import { Eye, EyeOff } from "lucide-react";
import { formatCurrency, formatQuantity } from "@/lib/format";

const STORAGE_KEY = "privacy-mode";
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const l of listeners) l();
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getServerSnapshot(): boolean {
  return false;
}

const CURRENCY_PREFIX: Record<"GBP" | "USD" | "EUR", string> = {
  GBP: "£",
  USD: "$",
  EUR: "€",
};

interface PrivacyContextValue {
  isPrivate: boolean;
  togglePrivacy: () => void;
  maskCurrency: (
    value: number | null | undefined,
    currency?: "GBP" | "USD" | "EUR",
    options?: { signed?: boolean; compact?: boolean; maxFractionDigits?: number }
  ) => string;
  maskQuantity: (value: number) => string;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const isPrivate = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  const togglePrivacy = useCallback(() => {
    const next = !getSnapshot();
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
    notifyListeners();
  }, []);

  const maskCurrency = useCallback<PrivacyContextValue["maskCurrency"]>(
    (value, currency = "GBP", options) => {
      if (!isPrivate) return formatCurrency(value, currency, options);
      if (value === null || value === undefined || Number.isNaN(value)) {
        return "—";
      }
      const prefix = CURRENCY_PREFIX[currency] ?? "£";
      if (options?.signed && value !== 0) {
        return `${value > 0 ? "+" : "-"}${prefix}*****`;
      }
      return `${prefix}*****`;
    },
    [isPrivate]
  );

  const maskQuantity = useCallback(
    (value: number) => (isPrivate ? "****" : formatQuantity(value)),
    [isPrivate]
  );

  return (
    <PrivacyContext.Provider
      value={{ isPrivate, togglePrivacy, maskCurrency, maskQuantity }}
    >
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext);
  if (!ctx) {
    throw new Error("usePrivacy must be used within a PrivacyProvider");
  }
  return ctx;
}

export function PrivacyToggle() {
  const { isPrivate, togglePrivacy } = usePrivacy();

  return (
    <button
      type="button"
      onClick={togglePrivacy}
      aria-pressed={isPrivate}
      aria-label={isPrivate ? "Show monetary values" : "Hide monetary values"}
      title={
        isPrivate
          ? "Secret mode ON — click to show values"
          : "Secret mode — hide balances & quantities"
      }
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
        isPrivate
          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      }`}
    >
      {isPrivate ? (
        <EyeOff className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Eye className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
