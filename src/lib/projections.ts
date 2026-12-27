import type { AccountSummary, EnrichedHolding, FxRates } from "@/lib/types";

export type ProjectionModelType =
  | "CAGR"
  | "ALT_BTC_BETA"
  | "BTC_DAMPENED_PL"
  | "BTC_POWER_LAW";

export type ExitDestinationType = "NONE" | "CASH" | "INDEX" | "BTC" | "HOLD_FLAT";

export interface HoldingAssumption {
  holdingId: string;
  model: ProjectionModelType;
  /** Annual % rates used when model === "CAGR" */
  bearPct: number;
  basePct: number;
  bullPct: number;
  /** Optional planned exit year (e.g. 3 = sell after 3 years) */
  exitYear: number | null;
  /** Where proceeds are rotated after exitYear */
  exitDestination: ExitDestinationType;
}

export interface ProjectionPoint {
  monthIndex: number;
  yearLabel: string;
  dateLabel: string;
  isoDate: string;
  bearGbp: number;
  baseGbp: number;
  bullGbp: number;
  contributedGbp: number;
}

export interface HoldingProjectionEnd {
  holdingId: string;
  displaySymbol: string;
  name: string;
  accountId: string;
  accountName: string;
  accountColor: string;
  model: ProjectionModelType;
  exitYear: number | null;
  exitDestination: ExitDestinationType;
  exitedInHorizon: boolean;
  currentGbp: number;
  bearEndGbp: number;
  baseEndGbp: number;
  bullEndGbp: number;
}

export interface BtcValuationGauge {
  hasBtc: boolean;
  model: "BTC_DAMPENED_PL" | "BTC_POWER_LAW";
  livePriceUsd: number;
  livePriceGbp: number;
  supportUsd: number;
  fairUsd: number;
  resistanceUsd: number;
  supportGbp: number;
  fairGbp: number;
  resistanceGbp: number;
  /** 0 = at Power Law support, 0.5 = near fair value, 1 = at upper resistance */
  bandPosition: number;
  ratioToFair: number;
  zoneLabel: string;
  zoneTone: "positive" | "neutral" | "warning" | "negative";
  nextHalvingDate: string;
  monthsSinceLastHalving: number;
}

export interface PortfolioProjectionResult {
  years: number;
  startValueGbp: number;
  totalFutureContributionsGbp: number;
  endBearGbp: number;
  endBaseGbp: number;
  endBullGbp: number;
  points: ProjectionPoint[];
  byHolding: HoldingProjectionEnd[];
  btcGauge: BtcValuationGauge | null;
}

// Bitcoin Genesis Block: Jan 3, 2009
const BTC_GENESIS_MS = Date.UTC(2009, 0, 3);
// Last halving: April 20, 2024 (~every 4 years / 1461 days)
const LAST_HALVING_MS = Date.UTC(2024, 3, 20);
const HALVING_CYCLE_DAYS = 1461;

// Santostasi / Burger Classic Power Law calibration (USD):
// fair(d) = 10^(-17.01593313) * d^(5.84509376)
const PL_INTERCEPT = -17.01593313;
const PL_SLOPE = 5.84509376;
const PL_SUPPORT_MULT = 0.42;
const PL_RESISTANCE_MULT = 2.35;

// Dampened / Diminishing-Returns Power Law (institutional-era calibration):
// Anchors to a flatter modern slope (~3.8 tapering gently with age) and
// compresses cycle peak/trough multiples over time as BTC matures.
const DAMPENED_REF_DAYS = 6564; // Late 2026 reference age
const DAMPENED_REF_FAIR_USD = 95_000;
const DAMPENED_BASE_SLOPE = 3.8;

export function getBtcPowerLawUsd(date: Date): {
  supportUsd: number;
  fairUsd: number;
  resistanceUsd: number;
} {
  const days = Math.max(1000, (date.getTime() - BTC_GENESIS_MS) / 86_400_000);
  const fairUsd = Math.pow(10, PL_INTERCEPT + PL_SLOPE * Math.log10(days));
  return {
    supportUsd: fairUsd * PL_SUPPORT_MULT,
    fairUsd,
    resistanceUsd: fairUsd * PL_RESISTANCE_MULT,
  };
}

export function getBtcDampenedPowerLawUsd(date: Date): {
  supportUsd: number;
  fairUsd: number;
  resistanceUsd: number;
} {
  const days = Math.max(1000, (date.getTime() - BTC_GENESIS_MS) / 86_400_000);
  const ageRatio = days / DAMPENED_REF_DAYS;
  // Exponent gradually tapers as Bitcoin matures (diminishing returns)
  const effectiveSlope = DAMPENED_BASE_SLOPE * Math.pow(1 / ageRatio, 0.15);
  const fairUsd = DAMPENED_REF_FAIR_USD * Math.pow(ageRatio, effectiveSlope);

  const yearsFromRef = Math.max(0, (days - DAMPENED_REF_DAYS) / 365.25);
  // Volatility compression: support rises slightly toward fair value, peaks compress
  const supportMult = Math.min(0.68, 0.5 + 0.015 * yearsFromRef);
  const resistanceMult = Math.max(1.3, 1.7 - 0.035 * yearsFromRef);

  return {
    supportUsd: fairUsd * supportMult,
    fairUsd,
    resistanceUsd: fairUsd * resistanceMult,
  };
}

/**
 * Smooth 4-year halving cycle multiplier centered on 1.0.
 * Historically peaks ~15 months after halving, troughs ~33 months after halving.
 */
function getHalvingCycleMultiplier(date: Date, amplitude = 0.3): number {
  const daysSinceRef = (date.getTime() - LAST_HALVING_MS) / 86_400_000;
  const phase =
    (((daysSinceRef % HALVING_CYCLE_DAYS) + HALVING_CYCLE_DAYS) %
      HALVING_CYCLE_DAYS) /
    HALVING_CYCLE_DAYS;
  // Peak around phase ~0.31 (~15 months post-halving), trough around phase ~0.81 (~39m / ~33-36m)
  const angle = 2 * Math.PI * (phase - 0.31);
  return Math.exp(amplitude * Math.cos(angle));
}

export function isBitcoinHolding(h: EnrichedHolding): boolean {
  return (
    h.assetType === "CRYPTO" &&
    (h.symbol.toLowerCase() === "bitcoin" ||
      h.displaySymbol.toUpperCase() === "BTC")
  );
}

export function isAltCryptoHolding(h: EnrichedHolding): boolean {
  return h.assetType === "CRYPTO" && !isBitcoinHolding(h);
}

const EXIT_DESTINATION_RATES: Record<
  Exclude<ExitDestinationType, "NONE" | "BTC">,
  { bearPct: number; basePct: number; bullPct: number }
> = {
  CASH: { bearPct: 2, basePct: 4, bullPct: 4.5 },
  INDEX: { bearPct: 5, basePct: 8, bullPct: 11 },
  HOLD_FLAT: { bearPct: 0, basePct: 0, bullPct: 0 },
};

const INDEX_ETF_HINTS = [
  "VALL",
  "VWRP",
  "VUAG",
  "VUSA",
  "VWRL",
  "SWDA",
  "FWRG",
  "VHVG",
  "ISF",
  "CSP1",
  "SPY",
  "VOO",
  "VTI",
  "ALL-WORLD",
  "GLOBAL ALL-CAP",
  "S&P 500",
];

export function buildDefaultAssumption(h: EnrichedHolding): HoldingAssumption {
  if (isBitcoinHolding(h)) {
    return {
      holdingId: h.id,
      model: "BTC_DAMPENED_PL",
      bearPct: 8,
      basePct: 18,
      bullPct: 28,
      exitYear: null,
      exitDestination: "NONE",
    };
  }

  if (h.assetType === "CASH") {
    return {
      holdingId: h.id,
      model: "CAGR",
      bearPct: 2,
      basePct: 4,
      bullPct: 4.5,
      exitYear: null,
      exitDestination: "NONE",
    };
  }

  if (h.assetType === "CRYPTO") {
    return {
      holdingId: h.id,
      model: "ALT_BTC_BETA",
      bearPct: -15,
      basePct: 18,
      bullPct: 45,
      exitYear: null,
      exitDestination: "NONE",
    };
  }

  const upper = `${h.displaySymbol} ${h.name}`.toUpperCase();
  const isIndexFund =
    h.assetType === "UK_FUND" ||
    INDEX_ETF_HINTS.some((hint) => upper.includes(hint));

  if (isIndexFund) {
    return {
      holdingId: h.id,
      model: "CAGR",
      bearPct: 5,
      basePct: 8,
      bullPct: 11,
      exitYear: null,
      exitDestination: "NONE",
    };
  }

  // Higher-beta crypto-proxy stocks
  if (h.displaySymbol.toUpperCase() === "COIN" || upper.includes("COINBASE")) {
    return {
      holdingId: h.id,
      model: "CAGR",
      bearPct: -5,
      basePct: 14,
      bullPct: 28,
      exitYear: null,
      exitDestination: "NONE",
    };
  }

  // Individual equities default
  return {
    holdingId: h.id,
    model: "CAGR",
    bearPct: 5,
    basePct: 11,
    bullPct: 18,
    exitYear: null,
    exitDestination: "NONE",
  };
}

export function buildDefaultAssumptionsMap(
  holdings: EnrichedHolding[]
): Record<string, HoldingAssumption> {
  const map: Record<string, HoldingAssumption> = {};
  for (const h of holdings) {
    map[h.id] = buildDefaultAssumption(h);
  }
  return map;
}

export function computeBtcValuationGauge(
  holdings: EnrichedHolding[],
  fxRates: FxRates,
  model: "BTC_DAMPENED_PL" | "BTC_POWER_LAW" = "BTC_DAMPENED_PL",
  now = new Date()
): BtcValuationGauge | null {
  const btc = holdings.find(isBitcoinHolding);
  if (!btc || !btc.unitPriceGbp || btc.unitPriceGbp <= 0) return null;

  const livePriceGbp = btc.unitPriceGbp;
  const usdToGbp = fxRates.USD > 0 ? fxRates.USD : 0.79;
  const livePriceUsd = livePriceGbp / usdToGbp;

  const pl =
    model === "BTC_POWER_LAW"
      ? getBtcPowerLawUsd(now)
      : getBtcDampenedPowerLawUsd(now);
  const logNow = Math.log(livePriceUsd);
  const logSupport = Math.log(pl.supportUsd);
  const logRes = Math.log(pl.resistanceUsd);

  const rawPos = (logNow - logSupport) / (logRes - logSupport);
  const bandPosition = Math.max(0, Math.min(1, rawPos));
  const ratioToFair = livePriceUsd / pl.fairUsd;

  let zoneLabel = "Fair Value Corridor";
  let zoneTone: BtcValuationGauge["zoneTone"] = "neutral";
  if (bandPosition < 0.25) {
    zoneLabel = "Deep Value / Accumulate Zone";
    zoneTone = "positive";
  } else if (bandPosition < 0.48) {
    zoneLabel = "Below Fair Value";
    zoneTone = "positive";
  } else if (bandPosition < 0.68) {
    zoneLabel = "Fair Value Corridor";
    zoneTone = "neutral";
  } else if (bandPosition < 0.85) {
    zoneLabel = "Heated / Consider Trimming";
    zoneTone = "warning";
  } else {
    zoneLabel = "Overheated / Cycle Top Zone";
    zoneTone = "negative";
  }

  const daysSinceHalving = Math.max(
    0,
    (now.getTime() - LAST_HALVING_MS) / 86_400_000
  );
  const cycleIdx = Math.floor(daysSinceHalving / HALVING_CYCLE_DAYS);
  const nextHalvingMs =
    LAST_HALVING_MS + (cycleIdx + 1) * HALVING_CYCLE_DAYS * 86_400_000;
  const nextHalvingDate = new Date(nextHalvingMs).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
  const monthsSinceLastHalving = Math.round(
    ((daysSinceHalving % HALVING_CYCLE_DAYS) / 30.4375) * 10
  ) / 10;

  return {
    hasBtc: true,
    model,
    livePriceUsd,
    livePriceGbp,
    supportUsd: pl.supportUsd,
    fairUsd: pl.fairUsd,
    resistanceUsd: pl.resistanceUsd,
    supportGbp: pl.supportUsd * usdToGbp,
    fairGbp: pl.fairUsd * usdToGbp,
    resistanceGbp: pl.resistanceUsd * usdToGbp,
    bandPosition,
    ratioToFair,
    zoneLabel,
    zoneTone,
    nextHalvingDate,
    monthsSinceLastHalving,
  };
}

function addMonths(base: Date, months: number): Date {
  const d = new Date(base.getTime());
  d.setMonth(d.getMonth() + months);
  return d;
}

export function computePortfolioProjection(params: {
  holdings: EnrichedHolding[];
  accounts: AccountSummary[];
  fxRates: FxRates;
  assumptions: Record<string, HoldingAssumption>;
  years: number;
  selectedAccountId: string | null;
  monthlyContributionGbp: number;
  contributionTargetAccountId: string | "PROPORTIONAL";
  includeCycleWave: boolean;
}): PortfolioProjectionResult {
  const {
    holdings,
    fxRates,
    assumptions,
    years,
    selectedAccountId,
    monthlyContributionGbp,
    contributionTargetAccountId,
    includeCycleWave,
  } = params;

  const scopedHoldings = selectedAccountId
    ? holdings.filter((h) => h.accountId === selectedAccountId)
    : holdings;

  const now = new Date();
  const totalMonths = Math.max(12, Math.round(years * 12));
  // Step size in months so long horizons stay crisp and fast (monthly for <=5y, quarterly for >5y)
  const stepMonths = years <= 5 ? 1 : 3;
  const usdToGbp = fxRates.USD > 0 ? fxRates.USD : 0.79;

  // Determine how monthly contributions are weighted across scoped holdings
  const contribHoldings =
    contributionTargetAccountId === "PROPORTIONAL" || selectedAccountId
      ? scopedHoldings
      : scopedHoldings.filter(
          (h) => h.accountId === contributionTargetAccountId
        );

  const contribBaseTotal = contribHoldings.reduce(
    (s, h) => s + Math.max(0, h.valueGbp),
    0
  );

  const holdingWeights = new Map<string, number>();
  if (monthlyContributionGbp > 0 && contribHoldings.length > 0) {
    for (const h of contribHoldings) {
      const w =
        contribBaseTotal > 0
          ? Math.max(0, h.valueGbp) / contribBaseTotal
          : 1 / contribHoldings.length;
      holdingWeights.set(h.id, w);
    }
  }

  // Simulate month-by-month per holding so DCA + Power Law + Cycle Wave + Exits compose cleanly
  const state = scopedHoldings.map((h) => {
    const assumption = assumptions[h.id] ?? buildDefaultAssumption(h);
    const hasPlannedExit =
      assumption.exitYear !== null &&
      assumption.exitYear > 0 &&
      assumption.exitDestination !== "NONE";
    return {
      holding: h,
      assumption,
      exitMonth: hasPlannedExit ? Math.round((assumption.exitYear ?? 0) * 12) : null,
      hasExited: false,
      bearVal: h.valueGbp,
      baseVal: h.valueGbp,
      bullVal: h.valueGbp,
      lastDisplayBear: h.valueGbp,
      lastDisplayBase: h.valueGbp,
      lastDisplayBull: h.valueGbp,
      // For BTC Power Law (or holdings rotated into BTC) we track BTC units separately
      bearUnits: h.quantity,
      baseUnits: h.quantity,
      bullUnits: h.quantity,
    };
  });

  const startValueGbp = scopedHoldings.reduce((s, h) => s + h.valueGbp, 0);
  const points: ProjectionPoint[] = [];

  const formatPointDate = (d: Date, m: number) => ({
    yearLabel: m === 0 ? "Now" : `${d.getFullYear()}`,
    dateLabel:
      m === 0
        ? "Today"
        : d.toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
    isoDate: d.toISOString().slice(0, 10),
  });

  // Month 0 point (exact live values)
  points.push({
    monthIndex: 0,
    ...formatPointDate(now, 0),
    bearGbp: startValueGbp,
    baseGbp: startValueGbp,
    bullGbp: startValueGbp,
    contributedGbp: startValueGbp,
  });

  let prevBtcDampenedFairUsd = getBtcDampenedPowerLawUsd(now).fairUsd;

  for (let m = 1; m <= totalMonths; m++) {
    const dt = addMonths(now, m);
    const tYears = m / 12;
    // Smooth blend from today's live price into Power Law bands over the first 12 months
    const plBlend = Math.min(1, m / 12);
    const cycleMult = includeCycleWave
      ? getHalvingCycleMultiplier(dt, 0.28)
      : 1;
    const altCycleMult = includeCycleWave
      ? getHalvingCycleMultiplier(
          dt,
          Math.max(0.14, 0.34 * Math.pow(0.95, tYears))
        )
      : 1;

    // Precompute BTC Dampened Power Law values for this month (used by BTC, ALT_BTC_BETA, and BTC rotations)
    const btcDampenedPl = getBtcDampenedPowerLawUsd(dt);
    const btcMonthFactor =
      prevBtcDampenedFairUsd > 0
        ? Math.max(1, btcDampenedPl.fairUsd / prevBtcDampenedFairUsd)
        : 1;
    prevBtcDampenedFairUsd = btcDampenedPl.fairUsd;

    const btcDampenedWave = includeCycleWave
      ? getHalvingCycleMultiplier(
          dt,
          Math.max(0.1, 0.2 * Math.pow(0.94, tYears))
        )
      : 1;
    const btcDampenedBearGbp = btcDampenedPl.supportUsd * usdToGbp;
    const btcDampenedBaseGbp =
      btcDampenedPl.fairUsd * usdToGbp * btcDampenedWave;
    const btcDampenedBullGbp =
      btcDampenedPl.resistanceUsd *
      usdToGbp *
      (includeCycleWave ? Math.max(0.88, btcDampenedWave) : 1);

    let sumBear = 0;
    let sumBase = 0;
    let sumBull = 0;

    for (const st of state) {
      const monthlyAdd =
        monthlyContributionGbp * (holdingWeights.get(st.holding.id) ?? 0);

      let displayBear: number;
      let displayBase: number;
      let displayBull: number;

      if (st.hasExited) {
        const dest = st.assumption.exitDestination;
        if (dest === "BTC") {
          if (monthlyAdd > 0) {
            if (btcDampenedBearGbp > 0)
              st.bearUnits += monthlyAdd / btcDampenedBearGbp;
            if (btcDampenedBaseGbp > 0)
              st.baseUnits += monthlyAdd / btcDampenedBaseGbp;
            if (btcDampenedBullGbp > 0)
              st.bullUnits += monthlyAdd / btcDampenedBullGbp;
          }
          st.bearVal = st.bearUnits * btcDampenedBearGbp;
          st.baseVal = st.baseUnits * btcDampenedBaseGbp;
          st.bullVal = st.bullUnits * btcDampenedBullGbp;
        } else if (dest !== "NONE") {
          const rates = EXIT_DESTINATION_RATES[dest];
          const rBear = Math.pow(1 + rates.bearPct / 100, 1 / 12);
          const rBase = Math.pow(1 + rates.basePct / 100, 1 / 12);
          const rBull = Math.pow(1 + rates.bullPct / 100, 1 / 12);
          st.bearVal = st.bearVal * rBear + monthlyAdd;
          st.baseVal = st.baseVal * rBase + monthlyAdd;
          st.bullVal = st.bullVal * rBull + monthlyAdd;
        }

        displayBear = st.bearVal;
        displayBase = st.baseVal;
        displayBull = st.bullVal;
      } else {
        if (
          st.assumption.model === "BTC_POWER_LAW" ||
          st.assumption.model === "BTC_DAMPENED_PL"
        ) {
          const liveGbp = st.holding.unitPriceGbp ?? 0;
          const isDampened = st.assumption.model === "BTC_DAMPENED_PL";
          let plBearGbp: number;
          let plBaseGbp: number;
          let plBullGbp: number;

          if (isDampened) {
            plBearGbp = btcDampenedBearGbp;
            plBaseGbp = btcDampenedBaseGbp;
            plBullGbp = btcDampenedBullGbp;
          } else {
            const pl = getBtcPowerLawUsd(dt);
            plBearGbp = pl.supportUsd * usdToGbp;
            plBaseGbp = pl.fairUsd * usdToGbp * cycleMult;
            plBullGbp =
              pl.resistanceUsd *
              usdToGbp *
              (includeCycleWave ? Math.max(0.88, cycleMult) : 1);
          }

          const priceBear = liveGbp * (1 - plBlend) + plBearGbp * plBlend;
          const priceBase = liveGbp * (1 - plBlend) + plBaseGbp * plBlend;
          const priceBull = liveGbp * (1 - plBlend) + plBullGbp * plBlend;

          if (monthlyAdd > 0) {
            if (priceBear > 0) st.bearUnits += monthlyAdd / priceBear;
            if (priceBase > 0) st.baseUnits += monthlyAdd / priceBase;
            if (priceBull > 0) st.bullUnits += monthlyAdd / priceBull;
          }

          st.bearVal = st.bearUnits * priceBear;
          st.baseVal = st.baseUnits * priceBase;
          st.bullVal = st.bullUnits * priceBull;
        } else if (st.assumption.model === "ALT_BTC_BETA") {
          // Asymmetric, time-decaying beta anchored to BTC's Dampened Power Law:
          // - Bull starts at ~2.4x BTC log-growth and decays excess beta with a 4-year half-life
          // - Base starts near 1.0x BTC growth and gently tapers toward ~0.7x (dilution/competition)
          // - Bear reflects structural altcoin attrition (-12%/yr)
          const bullBeta = 1.0 + 1.4 * Math.pow(0.5, tYears / 4);
          const baseBeta = 0.7 + 0.3 * Math.pow(0.5, tYears / 5);
          const rBear = Math.pow(1 - 0.12, 1 / 12);
          const rBase = Math.pow(btcMonthFactor, baseBeta);
          const rBull = Math.pow(btcMonthFactor, bullBeta);

          st.bearVal = st.bearVal * rBear + monthlyAdd;
          st.baseVal = st.baseVal * rBase + monthlyAdd;
          st.bullVal = st.bullVal * rBull + monthlyAdd;
        } else {
          const rBear = Math.pow(1 + st.assumption.bearPct / 100, 1 / 12);
          const rBase = Math.pow(1 + st.assumption.basePct / 100, 1 / 12);
          const rBull = Math.pow(1 + st.assumption.bullPct / 100, 1 / 12);

          st.bearVal = st.bearVal * rBear + monthlyAdd;
          st.baseVal = st.baseVal * rBase + monthlyAdd;
          st.bullVal = st.bullVal * rBull + monthlyAdd;
        }

        // Apply optional cycle wave to non-BTC crypto on display values
        const isAltCrypto =
          st.holding.assetType === "CRYPTO" &&
          (st.assumption.model === "CAGR" ||
            st.assumption.model === "ALT_BTC_BETA");
        displayBear = st.bearVal;
        displayBase = isAltCrypto ? st.baseVal * altCycleMult : st.baseVal;
        displayBull = isAltCrypto
          ? st.bullVal * (includeCycleWave ? Math.max(0.85, altCycleMult) : 1)
          : st.bullVal;

        // Trigger planned exit / rotation at exitMonth, crystallizing displayed value
        if (st.exitMonth !== null && m === st.exitMonth) {
          st.hasExited = true;
          st.bearVal = displayBear;
          st.baseVal = displayBase;
          st.bullVal = displayBull;
          if (st.assumption.exitDestination === "BTC") {
            st.bearUnits =
              btcDampenedBearGbp > 0 ? displayBear / btcDampenedBearGbp : 0;
            st.baseUnits =
              btcDampenedBaseGbp > 0 ? displayBase / btcDampenedBaseGbp : 0;
            st.bullUnits =
              btcDampenedBullGbp > 0 ? displayBull / btcDampenedBullGbp : 0;
          }
        }
      }

      st.lastDisplayBear = displayBear;
      st.lastDisplayBase = displayBase;
      st.lastDisplayBull = displayBull;

      sumBear += displayBear;
      sumBase += displayBase;
      sumBull += displayBull;
    }

    if (m % stepMonths === 0 || m === totalMonths) {
      points.push({
        monthIndex: m,
        ...formatPointDate(dt, m),
        bearGbp: sumBear,
        baseGbp: sumBase,
        bullGbp: sumBull,
        contributedGbp: startValueGbp + monthlyContributionGbp * m,
      });
    }
  }

  const last = points[points.length - 1];
  const byHolding: HoldingProjectionEnd[] = state
    .map((st) => ({
      holdingId: st.holding.id,
      displaySymbol: st.holding.displaySymbol,
      name: st.holding.name,
      accountId: st.holding.accountId,
      accountName: st.holding.accountName,
      accountColor: st.holding.accountColor,
      model: st.assumption.model,
      exitYear: st.assumption.exitYear,
      exitDestination: st.assumption.exitDestination,
      exitedInHorizon: st.hasExited,
      currentGbp: st.holding.valueGbp,
      bearEndGbp: st.lastDisplayBear,
      baseEndGbp: st.lastDisplayBase,
      bullEndGbp: st.lastDisplayBull,
    }))
    .sort((a, b) => b.baseEndGbp - a.baseEndGbp);

  const btcHolding = holdings.find(isBitcoinHolding);
  const btcModel =
    btcHolding && assumptions[btcHolding.id]?.model === "BTC_POWER_LAW"
      ? "BTC_POWER_LAW"
      : "BTC_DAMPENED_PL";

  return {
    years,
    startValueGbp,
    totalFutureContributionsGbp: monthlyContributionGbp * totalMonths,
    endBearGbp: last?.bearGbp ?? startValueGbp,
    endBaseGbp: last?.baseGbp ?? startValueGbp,
    endBullGbp: last?.bullGbp ?? startValueGbp,
    points,
    byHolding,
    btcGauge: computeBtcValuationGauge(holdings, fxRates, btcModel, now),
  };
}
