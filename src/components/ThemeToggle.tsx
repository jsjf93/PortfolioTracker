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

export function ThemeToggle({
  variant = "icon",
  onToggled,
}: {
  variant?: "icon" | "menu";
  onToggled?: () => void;
}) {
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
    onToggled?.();
  };

  if (variant === "menu") {
    return (
      <button
        type="button"
        role="menuitem"
        onClick={toggle}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
      >
        {scheme === "dark" ? (
          <Sun className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
        )}
        <span>{scheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}</span>
      </button>
    );
  }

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
