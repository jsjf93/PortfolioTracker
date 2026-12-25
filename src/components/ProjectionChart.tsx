"use client";

import { useEffect, useRef, useState } from "react";
import { usePrivacy } from "@/components/PrivacyContext";
import type { ProjectionPoint } from "@/lib/projections";

interface ProjectionChartProps {
  points: ProjectionPoint[];
  hasContributions: boolean;
}

export function ProjectionChart({
  points,
  hasContributions,
}: ProjectionChartProps) {
  const { maskCurrency } = usePrivacy();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(760);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setContainerWidth(Math.max(260, w));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (points.length < 2) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[var(--text-secondary)]">
        Add holdings to chart future projections
      </div>
    );
  }

  const isCompact = containerWidth < 460;
  const width = containerWidth;
  const height = isCompact ? 220 : 290;
  const pad = {
    top: 18,
    right: isCompact ? 10 : 18,
    bottom: 30,
    left: isCompact ? 54 : 68,
  };
  const plotW = Math.max(100, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.bullGbp, p.baseGbp, p.bearGbp, p.contributedGbp))
  );
  // Nice rounded upper bound
  const niceMax = (() => {
    const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
    return Math.ceil((maxVal * 1.08) / magnitude) * magnitude;
  })();

  const xFor = (idx: number) =>
    pad.left + (idx / (points.length - 1)) * plotW;
  const yFor = (val: number) =>
    pad.top + plotH - (Math.max(0, val) / niceMax) * plotH;

  const buildLinePath = (getter: (p: ProjectionPoint) => number) =>
    points
      .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(getter(p)).toFixed(1)}`)
      .join(" ");

  const bullPath = buildLinePath((p) => p.bullGbp);
  const basePath = buildLinePath((p) => p.baseGbp);
  const bearPath = buildLinePath((p) => p.bearGbp);
  const contribPath = buildLinePath((p) => p.contributedGbp);

  // Shaded Bear -> Bull range polygon
  const areaPath = [
    ...points.map(
      (p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(p.bullGbp).toFixed(1)}`
    ),
    ...[...points]
      .reverse()
      .map(
        (p, revIdx) =>
          `L ${xFor(points.length - 1 - revIdx).toFixed(1)} ${yFor(p.bearGbp).toFixed(1)}`
      ),
    "Z",
  ].join(" ");

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    val: niceMax * t,
    y: yFor(niceMax * t),
  }));

  // Choose evenly spaced X labels (fewer on narrow mobile to prevent overlap)
  const xTickIndices = (() => {
    const desiredCount = containerWidth < 340 ? 3 : isCompact ? 4 : 6;
    const count = Math.min(desiredCount, points.length);
    const idxs = new Set<number>([0, points.length - 1]);
    for (let i = 1; i < count - 1; i++) {
      idxs.add(Math.round((i / (count - 1)) * (points.length - 1)));
    }
    return Array.from(idxs).sort((a, b) => a - b);
  })();

  const activePoint = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];
  const activeX = hoverIdx !== null ? xFor(hoverIdx) : null;

  return (
    <div className="space-y-3">
      {/* Live Scrub Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
        <span className="font-semibold text-[var(--text-primary)]">
          {activePoint.dateLabel}
          {hoverIdx === null && (
            <span className="ml-1.5 font-normal text-[var(--text-muted)]">
              (hover chart to inspect any date)
            </span>
          )}
        </span>
        <div className="tabular-nums flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--positive)]" />
            <span className="text-[var(--text-secondary)]">Bull:</span>
            <strong className="text-[var(--text-primary)]">
              {maskCurrency(activePoint.bullGbp)}
            </strong>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
            <span className="text-[var(--text-secondary)]">Base:</span>
            <strong className="text-[var(--text-primary)]">
              {maskCurrency(activePoint.baseGbp)}
            </strong>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--warning)]" />
            <span className="text-[var(--text-secondary)]">Bear:</span>
            <strong className="text-[var(--text-primary)]">
              {maskCurrency(activePoint.bearGbp)}
            </strong>
          </span>
        </div>
      </div>

      <div ref={containerRef} className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none overflow-visible touch-pan-y"
          role="img"
          aria-label="Projected portfolio value range chart"
          onMouseLeave={() => setHoverIdx(null)}
          onPointerMove={(e) => {
            if (e.pointerType === "mouse") return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = e.clientX - rect.left - pad.left;
            const ratio = Math.max(0, Math.min(1, relX / plotW));
            setHoverIdx(Math.round(ratio * (points.length - 1)));
          }}
        >
          <defs>
            <linearGradient id="rangeBandGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--positive)" stopOpacity="0.18" />
              <stop offset="55%" stopColor="var(--accent)" stopOpacity="0.14" />
              <stop offset="100%" stopColor="var(--warning)" stopOpacity="0.10" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines */}
          {yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={tick.y}
                y2={tick.y}
                stroke="var(--border-hairline)"
                strokeDasharray={idx === 0 ? undefined : "3 3"}
              />
              <text
                x={pad.left - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--text-muted)"
                className="tabular-nums"
              >
                {maskCurrency(tick.val, "GBP", { compact: true, maxFractionDigits: 1 })}
              </text>
            </g>
          ))}

          {/* X-axis labels */}
          {xTickIndices.map((idx) => (
            <text
              key={idx}
              x={xFor(idx)}
              y={height - 8}
              textAnchor={
                idx === 0
                  ? "start"
                  : idx === points.length - 1
                    ? "end"
                    : "middle"
              }
              fontSize="11"
              fill="var(--text-muted)"
            >
              {points[idx].dateLabel}
            </text>
          ))}

          {/* Bear-to-Bull Shaded Cone */}
          <path d={areaPath} fill="url(#rangeBandGrad)" />

          {/* Optional Contributed Baseline */}
          {hasContributions && (
            <path
              d={contribPath}
              fill="none"
              stroke="var(--text-muted)"
              strokeWidth="1.5"
              strokeDasharray="2 4"
              opacity="0.7"
            />
          )}

          {/* Bear, Base, Bull Curves */}
          <path
            d={bearPath}
            fill="none"
            stroke="var(--warning)"
            strokeWidth="1.75"
            strokeDasharray="5 4"
          />
          <path
            d={bullPath}
            fill="none"
            stroke="var(--positive)"
            strokeWidth="1.75"
            strokeDasharray="5 4"
          />
          <path
            d={basePath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Hover vertical guideline + dots */}
          {activeX !== null && (
            <g pointerEvents="none">
              <line
                x1={activeX}
                x2={activeX}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
              <circle
                cx={activeX}
                cy={yFor(activePoint.bullGbp)}
                r="4"
                fill="var(--positive)"
                stroke="var(--bg-surface)"
                strokeWidth="2"
              />
              <circle
                cx={activeX}
                cy={yFor(activePoint.baseGbp)}
                r="5"
                fill="var(--accent)"
                stroke="var(--bg-surface)"
                strokeWidth="2"
              />
              <circle
                cx={activeX}
                cy={yFor(activePoint.bearGbp)}
                r="4"
                fill="var(--warning)"
                stroke="var(--bg-surface)"
                strokeWidth="2"
              />
            </g>
          )}

          {/* Invisible hit columns for smooth scrubbing */}
          {points.map((p, idx) => {
            const colW = plotW / Math.max(1, points.length - 1);
            const x = Math.max(pad.left, xFor(idx) - colW / 2);
            return (
              <rect
                key={p.monthIndex}
                x={x}
                y={pad.top}
                width={colW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
                onClick={() => setHoverIdx(idx)}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}
