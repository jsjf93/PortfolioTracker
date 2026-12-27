"use client";

import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";

type SelectSize = "xs" | "sm" | "md" | "lg";
type SelectSurface = "canvas" | "surface";

export interface SelectProps
  extends Omit<ComponentProps<"select">, "size"> {
  size?: SelectSize;
  surface?: SelectSurface;
  selectClassName?: string;
}

const SIZE_CLASSES: Record<SelectSize, string> = {
  xs: "rounded-lg py-1 pl-2.5 pr-8 text-xs font-medium",
  sm: "rounded-lg py-2 pl-3 pr-9 text-base sm:text-sm",
  md: "rounded-xl py-2 pl-3 pr-9 text-base sm:text-sm",
  lg: "rounded-xl py-2.5 pl-3 pr-9 text-base sm:text-sm",
};

const ICON_CLASSES: Record<SelectSize, string> = {
  xs: "right-2.5 h-3.5 w-3.5",
  sm: "right-3 h-4 w-4",
  md: "right-3 h-4 w-4",
  lg: "right-3 h-4 w-4",
};

const SURFACE_CLASSES: Record<SelectSurface, string> = {
  canvas: "bg-[var(--bg-canvas)]",
  surface: "bg-[var(--bg-surface)]",
};

export function Select({
  size = "lg",
  surface = "canvas",
  className = "",
  selectClassName = "",
  children,
  ...props
}: SelectProps) {
  return (
    <div className={`relative ${className}`.trim()}>
      <select
        {...props}
        className={`w-full appearance-none border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${SURFACE_CLASSES[surface]} ${SIZE_CLASSES[size]} ${selectClassName}`.trim()}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-[var(--text-secondary)] ${ICON_CLASSES[size]}`}
      />
    </div>
  );
}
