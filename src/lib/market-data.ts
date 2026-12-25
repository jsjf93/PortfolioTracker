import YahooFinance from "yahoo-finance2";
import { getCachedPrices, upsertCachedPrices } from "@/lib/storage";
import type {
  AssetSearchResult,
  AssetType,
  FxRates,
  HoldingRecord,
  PriceQuote,
} from "@/lib/types";

const yahooFinance = new YahooFinance({
  suppressNotices: ["yahooSurvey"],
});

const PRICE_TTL_MS = 45_000; // 45s server-side cache
const FX_TTL_MS = 5 * 60_000; // 5m FX cache

let memoryFxCache: { rates: FxRates; expiresAt: number } | null = null;

export function makeCacheKey(assetType: AssetType, symbol: string): string {
  return `${assetType}:${symbol.toUpperCase()}`;
}

export async function getFxRates(forceRefresh = false): Promise<FxRates> {
  const now = Date.now();
  if (!forceRefresh && memoryFxCache && memoryFxCache.expiresAt > now) {
    return memoryFxCache.rates;
  }

  let usdToGbp = 0.79;
  let eurToGbp = 0.84;

  try {
    const quotes = await yahooFinance.quote(["USDGBP=X", "EURGBP=X"]);
    const list = Array.isArray(quotes) ? quotes : [quotes];
    for (const q of list) {
      if (!q || typeof q.regularMarketPrice !== "number") continue;
      if (q.symbol === "USDGBP=X") usdToGbp = q.regularMarketPrice;
      if (q.symbol === "EURGBP=X") eurToGbp = q.regularMarketPrice;
    }
  } catch (err) {
    console.warn("[market-data] FX quote fetch failed, using fallback:", err);
  }

  const rates: FxRates = {
    GBP: 1,
    USD: usdToGbp,
    EUR: eurToGbp,
    fetchedAt: new Date().toISOString(),
  };

  memoryFxCache = { rates, expiresAt: now + FX_TTL_MS };
  return rates;
}

export function convertToGbp(
  amount: number,
  currency: string,
  fx: FxRates
): number {
  const upper = currency.toUpperCase();
  if (upper === "GBP") return amount;
  if (upper === "GBX") return amount / 100;
  if (upper === "USD") return amount * fx.USD;
  if (upper === "EUR") return amount * fx.EUR;
  return amount;
}

function normalizeYahooPrice(rawPrice: number, rawCurrency?: string): {
  price: number;
  currency: "GBP" | "USD" | "EUR";
} {
  // Yahoo Finance quotes many LSE stocks/ETFs in pence as "GBp" or "GBX"
  if (rawCurrency === "GBp" || rawCurrency === "GBX") {
    return { price: rawPrice / 100, currency: "GBP" };
  }
  const upper = (rawCurrency ?? "GBP").toUpperCase();
  if (upper === "USD") return { price: rawPrice, currency: "USD" };
  if (upper === "EUR") return { price: rawPrice, currency: "EUR" };
  return { price: rawPrice, currency: "GBP" };
}

export async function fetchPricesForHoldings(
  holdings: HoldingRecord[],
  userId: string,
  forceRefresh = false
): Promise<{ quotes: Map<string, PriceQuote>; fxRates: FxRates }> {
  const fxRates = await getFxRates(forceRefresh);
  const quotes = new Map<string, PriceQuote>();

  if (holdings.length === 0) {
    return { quotes, fxRates };
  }

  // Deduplicate symbols by asset type
  const uniqueAssets = new Map<string, { assetType: AssetType; symbol: string }>();
  for (const h of holdings) {
    const key = makeCacheKey(h.assetType, h.symbol);
    if (!uniqueAssets.has(key)) {
      uniqueAssets.set(key, { assetType: h.assetType, symbol: h.symbol });
    }
  }

  const allKeys = Array.from(uniqueAssets.keys());
  const cachedMap = await getCachedPrices(allKeys, userId);
  const now = Date.now();

  const staleYahoo: Array<{ key: string; assetType: AssetType; symbol: string }> = [];
  const staleCrypto: Array<{ key: string; symbol: string }> = [];

  for (const [key, item] of uniqueAssets.entries()) {
    if (item.assetType === "CASH") {
      const curr = (
        item.symbol.toUpperCase() === "USD" || item.symbol.toUpperCase() === "EUR"
          ? item.symbol.toUpperCase()
          : "GBP"
      ) as "GBP" | "USD" | "EUR";
      const priceGbp = convertToGbp(1, curr, fxRates);
      quotes.set(key, {
        cacheKey: key,
        symbol: item.symbol,
        assetType: "CASH",
        price: 1,
        currency: curr,
        priceGbp,
        change24hPct: 0,
        marketState: "CASH",
        fetchedAt: fxRates.fetchedAt,
      });
      continue;
    }

    const cached = cachedMap.get(key);
    const isFresh =
      !forceRefresh &&
      cached &&
      now - new Date(cached.fetchedAt).getTime() < PRICE_TTL_MS;

    if (isFresh && cached) {
      const normCurr = (
        cached.currency === "USD" || cached.currency === "EUR"
          ? cached.currency
          : "GBP"
      ) as "GBP" | "USD" | "EUR";
      quotes.set(key, {
        cacheKey: key,
        symbol: item.symbol,
        assetType: item.assetType,
        price: cached.price,
        currency: normCurr,
        priceGbp: convertToGbp(cached.price, normCurr, fxRates),
        change24hPct: cached.change24hPct,
        marketState: cached.marketState,
        fetchedAt: cached.fetchedAt,
      });
    } else if (item.assetType === "CRYPTO") {
      staleCrypto.push({ key, symbol: item.symbol.toLowerCase() });
    } else {
      staleYahoo.push({ key, assetType: item.assetType, symbol: item.symbol });
    }
  }

  const toPersist: Array<{
    cacheKey: string;
    symbol: string;
    assetType: string;
    price: number;
    currency: string;
    change24hPct: number | null;
    marketState: string | null;
    fetchedAt: string;
  }> = [];

  // 1. Fetch Yahoo Finance quotes in parallel (stocks, ETFs, UK OEIC funds)
  if (staleYahoo.length > 0) {
    const yahooResults = await Promise.allSettled(
      staleYahoo.map(async (item) => {
        const q = await yahooFinance.quote(item.symbol);
        return { item, q };
      })
    );

    const fetchedAt = new Date().toISOString();
    for (const res of yahooResults) {
      if (res.status === "fulfilled" && res.value.q) {
        const { item, q } = res.value;
        const rawPrice =
          typeof q.regularMarketPrice === "number"
            ? q.regularMarketPrice
            : typeof q.regularMarketPreviousClose === "number"
              ? q.regularMarketPreviousClose
              : null;

        if (rawPrice !== null) {
          const { price, currency } = normalizeYahooPrice(rawPrice, q.currency);
          const change24hPct =
            typeof q.regularMarketChangePercent === "number"
              ? q.regularMarketChangePercent
              : null;
          const marketState =
            item.assetType === "UK_FUND"
              ? "DAILY_NAV"
              : typeof q.marketState === "string"
                ? q.marketState
                : null;

          const quoteObj: PriceQuote = {
            cacheKey: item.key,
            symbol: item.symbol,
            assetType: item.assetType,
            price,
            currency,
            priceGbp: convertToGbp(price, currency, fxRates),
            change24hPct,
            marketState,
            fetchedAt,
          };
          quotes.set(item.key, quoteObj);
          toPersist.push({
            cacheKey: item.key,
            symbol: item.symbol,
            assetType: item.assetType,
            price,
            currency,
            change24hPct,
            marketState,
            fetchedAt,
          });
          continue;
        }
      }

      // Fallback to stale cache if live fetch failed
      if (res.status === "rejected") {
        console.warn("[market-data] Yahoo quote error:", res.reason);
      }
    }
  }

  // 2. Fetch CoinGecko quotes in a single batched request
  if (staleCrypto.length > 0) {
    try {
      const ids = staleCrypto.map((c) => encodeURIComponent(c.symbol)).join(",");
      const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=gbp&include_24hr_change=true`;
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        next: { revalidate: 0 },
      });
      if (response.ok) {
        const data = (await response.json()) as Record<
          string,
          { gbp?: number; gbp_24h_change?: number }
        >;
        const fetchedAt = new Date().toISOString();
        for (const item of staleCrypto) {
          const coin = data[item.symbol];
          if (coin && typeof coin.gbp === "number") {
            const change24hPct =
              typeof coin.gbp_24h_change === "number"
                ? coin.gbp_24h_change
                : null;
            quotes.set(item.key, {
              cacheKey: item.key,
              symbol: item.symbol,
              assetType: "CRYPTO",
              price: coin.gbp,
              currency: "GBP",
              priceGbp: coin.gbp,
              change24hPct,
              marketState: "CRYPTO_24_7",
              fetchedAt,
            });
            toPersist.push({
              cacheKey: item.key,
              symbol: item.symbol,
              assetType: "CRYPTO",
              price: coin.gbp,
              currency: "GBP",
              change24hPct,
              marketState: "CRYPTO_24_7",
              fetchedAt,
            });
          }
        }
      }
    } catch (err) {
      console.warn("[market-data] CoinGecko fetch failed:", err);
    }
  }

  // Fill any remaining missing keys from stale cache so UI never blanks out
  for (const [key, item] of uniqueAssets.entries()) {
    if (!quotes.has(key)) {
      const cached = cachedMap.get(key);
      if (cached) {
        const normCurr = (
          cached.currency === "USD" || cached.currency === "EUR"
            ? cached.currency
            : "GBP"
        ) as "GBP" | "USD" | "EUR";
        quotes.set(key, {
          cacheKey: key,
          symbol: item.symbol,
          assetType: item.assetType,
          price: cached.price,
          currency: normCurr,
          priceGbp: convertToGbp(cached.price, normCurr, fxRates),
          change24hPct: cached.change24hPct,
          marketState: cached.marketState,
          fetchedAt: cached.fetchedAt,
          isStale: true,
        });
      }
    }
  }

  if (toPersist.length > 0) {
    try {
      await upsertCachedPrices(toPersist, userId);
    } catch (err) {
      console.warn("[market-data] Failed to persist price cache:", err);
    }
  }

  return { quotes, fxRates };
}

export async function searchAssets(
  query: string,
  filterType?: AssetType | "ALL"
): Promise<AssetSearchResult[]> {
  const q = query.trim();
  if (q.length < 1) return [];

  const results: AssetSearchResult[] = [];

  // Cash quick matches
  if (!filterType || filterType === "ALL" || filterType === "CASH") {
    const cashOptions: AssetSearchResult[] = [
      {
        assetType: "CASH",
        symbol: "GBP",
        displaySymbol: "GBP",
        name: "British Pound Cash (£)",
        exchange: "Cash",
        currency: "GBP",
      },
      {
        assetType: "CASH",
        symbol: "USD",
        displaySymbol: "USD",
        name: "US Dollar Cash ($)",
        exchange: "Cash",
        currency: "USD",
      },
      {
        assetType: "CASH",
        symbol: "EUR",
        displaySymbol: "EUR",
        name: "Euro Cash (€)",
        exchange: "Cash",
        currency: "EUR",
      },
    ];
    const lower = q.toLowerCase();
    for (const c of cashOptions) {
      if (
        c.symbol.toLowerCase().includes(lower) ||
        c.name.toLowerCase().includes(lower) ||
        lower === "cash"
      ) {
        results.push(c);
      }
    }
  }

  const tasks: Promise<void>[] = [];

  // Yahoo Finance search (stocks, ETFs, UK OEIC mutual funds)
  if (
    !filterType ||
    filterType === "ALL" ||
    filterType === "STOCK_ETF" ||
    filterType === "UK_FUND"
  ) {
    tasks.push(
      (async () => {
        try {
          const searchRes = await yahooFinance.search(q, {
            quotesCount: 10,
            newsCount: 0,
          });
          const rawQuotes = searchRes.quotes ?? [];
          for (const item of rawQuotes) {
            if (!("symbol" in item) || !item.symbol) continue;
            const quoteType = "quoteType" in item ? String(item.quoteType) : "";
            if (
              quoteType !== "EQUITY" &&
              quoteType !== "ETF" &&
              quoteType !== "MUTUALFUND"
            ) {
              continue;
            }
            const inferredType: AssetType =
              quoteType === "MUTUALFUND" ? "UK_FUND" : "STOCK_ETF";
            if (
              filterType &&
              filterType !== "ALL" &&
              filterType !== inferredType
            ) {
              continue;
            }
            const exchange =
              "exchDisp" in item && item.exchDisp
                ? String(item.exchDisp)
                : "exchange" in item && item.exchange
                  ? String(item.exchange)
                  : undefined;
            const sym = String(item.symbol);
            const name: string =
              "longname" in item && item.longname
                ? String(item.longname)
                : "shortname" in item && item.shortname
                  ? String(item.shortname)
                  : sym;
            const displaySymbol = sym.endsWith(".L")
              ? sym.replace(/\.L$/, "")
              : sym;
            const currency: "GBP" | "USD" | "EUR" = sym.endsWith(".L")
              ? "GBP"
              : exchange?.toLowerCase().includes("xetra") ||
                  exchange?.toLowerCase().includes("euronext")
                ? "EUR"
                : "USD";

            results.push({
              assetType: inferredType,
              symbol: sym,
              displaySymbol:
                displaySymbol.length > 12 ? displaySymbol.slice(0, 12) : displaySymbol,
              name,
              exchange,
              currency,
            });
          }
        } catch (err) {
          console.warn("[market-data] Yahoo search error:", err);
        }
      })()
    );
  }

  // CoinGecko search (crypto)
  if (!filterType || filterType === "ALL" || filterType === "CRYPTO") {
    tasks.push(
      (async () => {
        try {
          const res = await fetch(
            `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(q)}`,
            { headers: { Accept: "application/json" } }
          );
          if (!res.ok) return;
          const data = (await res.json()) as {
            coins?: Array<{ id: string; name: string; symbol: string }>;
          };
          for (const coin of (data.coins ?? []).slice(0, 8)) {
            results.push({
              assetType: "CRYPTO",
              symbol: coin.id,
              displaySymbol: coin.symbol.toUpperCase(),
              name: coin.name,
              exchange: "Crypto",
              currency: "GBP",
            });
          }
        } catch (err) {
          console.warn("[market-data] CoinGecko search error:", err);
        }
      })()
    );
  }

  await Promise.all(tasks);
  return results.slice(0, 16);
}
