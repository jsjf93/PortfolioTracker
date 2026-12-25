import type { AppUser } from "@/auth";
import {
  convertToGbp,
  fetchPricesForHoldings,
  makeCacheKey,
} from "@/lib/market-data";
import { getStorageMode, listAccounts, listHoldings } from "@/lib/storage";
import type {
  AccountSummary,
  EnrichedHolding,
  PortfolioSnapshotResponse,
} from "@/lib/types";

export async function buildPortfolioSnapshot(
  user: AppUser,
  forceRefresh = false
): Promise<PortfolioSnapshotResponse> {
  const [accountRows, holdingRows] = await Promise.all([
    listAccounts(user.id),
    listHoldings(user.id),
  ]);

  const { quotes, fxRates } = await fetchPricesForHoldings(
    holdingRows,
    user.id,
    forceRefresh
  );

  const accountById = new Map(accountRows.map((a) => [a.id, a]));

  // First pass: enrich holdings with live values
  const draftHoldings: EnrichedHolding[] = holdingRows.map((h) => {
    const account = accountById.get(h.accountId);
    const key = makeCacheKey(h.assetType, h.symbol);
    const quote = quotes.get(key);

    const unitPriceGbp = quote ? quote.priceGbp : null;
    const valueGbp = unitPriceGbp !== null ? h.quantity * unitPriceGbp : 0;

    const change24hPct = quote?.change24hPct ?? null;
    const dayChangeGbp =
      change24hPct !== null && valueGbp > 0
        ? valueGbp - valueGbp / (1 + change24hPct / 100)
        : null;

    const costBasisGbp =
      h.avgBuyPrice !== null
        ? h.quantity * convertToGbp(h.avgBuyPrice, h.avgBuyCurrency, fxRates)
        : null;

    const pnlGbp =
      costBasisGbp !== null && unitPriceGbp !== null
        ? valueGbp - costBasisGbp
        : null;

    const pnlPct =
      pnlGbp !== null && costBasisGbp !== null && costBasisGbp > 0
        ? (pnlGbp / costBasisGbp) * 100
        : null;

    return {
      ...h,
      accountName: account?.name ?? "Unassigned",
      accountType: account?.type ?? "OTHER",
      accountColor: account?.color ?? "#64748b",
      unitPriceNative: quote?.price ?? null,
      unitPriceCurrency: quote?.currency ?? "GBP",
      unitPriceGbp,
      valueGbp,
      change24hPct,
      dayChangeGbp,
      costBasisGbp,
      pnlGbp,
      pnlPct,
      allocationPct: 0,
      marketState: quote?.marketState ?? null,
      priceFetchedAt: quote?.fetchedAt ?? null,
    };
  });

  const totalValueGbp = draftHoldings.reduce((sum, h) => sum + h.valueGbp, 0);
  const totalDayChangeGbp = draftHoldings.reduce(
    (sum, h) => sum + (h.dayChangeGbp ?? 0),
    0
  );
  const prevTotalValueGbp = totalValueGbp - totalDayChangeGbp;
  const totalDayChangePct =
    prevTotalValueGbp > 0 ? (totalDayChangeGbp / prevTotalValueGbp) * 100 : null;

  let trackedCostBasis = 0;
  let trackedValueForPnl = 0;
  let hasAnyCostBasis = false;

  for (const h of draftHoldings) {
    h.allocationPct =
      totalValueGbp > 0 ? (h.valueGbp / totalValueGbp) * 100 : 0;
    if (h.costBasisGbp !== null && h.unitPriceGbp !== null) {
      hasAnyCostBasis = true;
      trackedCostBasis += h.costBasisGbp;
      trackedValueForPnl += h.valueGbp;
    }
  }

  const totalPnlGbp = hasAnyCostBasis
    ? trackedValueForPnl - trackedCostBasis
    : null;
  const totalPnlPct =
    totalPnlGbp !== null && trackedCostBasis > 0
      ? (totalPnlGbp / trackedCostBasis) * 100
      : null;

  // Sort holdings by GBP value descending
  draftHoldings.sort((a, b) => b.valueGbp - a.valueGbp);

  // Build per-account summaries
  const accountSummaries: AccountSummary[] = accountRows.map((acc) => {
    const items = draftHoldings.filter((h) => h.accountId === acc.id);
    const accValue = items.reduce((s, h) => s + h.valueGbp, 0);
    const accDayChange = items.reduce((s, h) => s + (h.dayChangeGbp ?? 0), 0);
    const accPrev = accValue - accDayChange;
    const accDayChangePct = accPrev > 0 ? (accDayChange / accPrev) * 100 : null;

    let accCost = 0;
    let accValWithCost = 0;
    let accHasCost = false;
    for (const h of items) {
      if (h.costBasisGbp !== null && h.unitPriceGbp !== null) {
        accHasCost = true;
        accCost += h.costBasisGbp;
        accValWithCost += h.valueGbp;
      }
    }
    const accPnlGbp = accHasCost ? accValWithCost - accCost : null;
    const accPnlPct =
      accPnlGbp !== null && accCost > 0 ? (accPnlGbp / accCost) * 100 : null;

    return {
      ...acc,
      holdingCount: items.length,
      totalValueGbp: accValue,
      dayChangeGbp: accDayChange,
      dayChangePct: accDayChangePct,
      costBasisGbp: accHasCost ? accCost : null,
      pnlGbp: accPnlGbp,
      pnlPct: accPnlPct,
      allocationPct: totalValueGbp > 0 ? (accValue / totalValueGbp) * 100 : 0,
    };
  });

  return {
    mode: user.isDemo || getStorageMode() === "demo" ? "demo" : "cloud",
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
    },
    totals: {
      totalValueGbp,
      dayChangeGbp: totalDayChangeGbp,
      dayChangePct: totalDayChangePct,
      costBasisGbp: hasAnyCostBasis ? trackedCostBasis : null,
      pnlGbp: totalPnlGbp,
      pnlPct: totalPnlPct,
    },
    fxRates,
    accounts: accountSummaries,
    holdings: draftHoldings,
    lastUpdated: new Date().toISOString(),
  };
}
