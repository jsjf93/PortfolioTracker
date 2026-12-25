"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type Scheme = "light" | "dark";

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const l of listeners) l();
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === "color-scheme") callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): Scheme {
  try {
    return localStorage.getItem("color-scheme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getServerSnapshot(): Scheme {
  return "light";
}

function applyScheme(scheme: Scheme) {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  if (meta) {
    meta.content = scheme;
  }
}

export function ThemeToggle() {
  const scheme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    applyScheme(scheme);
  }, [scheme]);

  const toggle = () => {
    const next: Scheme = scheme === "dark" ? "light" : "dark";
    applyScheme(next);
    try {
      localStorage.setItem("color-scheme", next);
    } catch {
      // Theme still applies even if storage is unavailable
    }
    notifyListeners();
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={
        scheme === "dark" ? "Switch to light mode" : "Switch to dark mode"
      }
      title={scheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
    >
      {scheme === "dark" ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
