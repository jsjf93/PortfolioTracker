export type AccountType = "ISA" | "GIA" | "CRYPTO" | "CASH" | "OTHER";
export type AssetType = "STOCK_ETF" | "UK_FUND" | "CRYPTO" | "CASH";
export type CurrencyCode = "GBP" | "USD" | "EUR" | "GBX";

export interface AccountRecord {
  id: string;
  userId: string;
  name: string;
  type: AccountType;
  color: string;
  sortOrder: number;
  createdAt: string;
}

export interface HoldingRecord {
  id: string;
  userId: string;
  accountId: string;
  assetType: AssetType;
  symbol: string;
  displaySymbol: string;
  name: string;
  quantity: number;
  avgBuyPrice: number | null;
  avgBuyCurrency: "GBP" | "USD" | "EUR";
  nativeCurrency: CurrencyCode;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PriceQuote {
  cacheKey: string;
  symbol: string;
  assetType: AssetType;
  /** Unit price in `currency` (already normalized: GBX divided by 100 into GBP) */
  price: number;
  currency: "GBP" | "USD" | "EUR";
  /** Unit price converted to GBP */
  priceGbp: number;
  change24hPct: number | null;
  marketState: string | null;
  fetchedAt: string;
  isStale?: boolean;
}

export interface FxRates {
  GBP: number;
  USD: number; // 1 USD in GBP
  EUR: number; // 1 EUR in GBP
  fetchedAt: string;
}

export interface EnrichedHolding extends HoldingRecord {
  accountName: string;
  accountType: AccountType;
  accountColor: string;
  unitPriceNative: number | null;
  unitPriceCurrency: "GBP" | "USD" | "EUR";
  unitPriceGbp: number | null;
  valueGbp: number;
  change24hPct: number | null;
  dayChangeGbp: number | null;
  costBasisGbp: number | null;
  pnlGbp: number | null;
  pnlPct: number | null;
  allocationPct: number;
  marketState: string | null;
  priceFetchedAt: string | null;
}

export interface AccountSummary extends AccountRecord {
  holdingCount: number;
  totalValueGbp: number;
  dayChangeGbp: number;
  dayChangePct: number | null;
  costBasisGbp: number | null;
  pnlGbp: number | null;
  pnlPct: number | null;
  allocationPct: number;
}

export interface PortfolioSnapshotResponse {
  mode: "cloud" | "demo";
  user: {
    id: string;
    name: string;
    email: string | null;
    image: string | null;
  };
  totals: {
    totalValueGbp: number;
    dayChangeGbp: number;
    dayChangePct: number | null;
    costBasisGbp: number | null;
    pnlGbp: number | null;
    pnlPct: number | null;
  };
  fxRates: FxRates;
  accounts: AccountSummary[];
  holdings: EnrichedHolding[];
  lastUpdated: string;
}

export interface AssetSearchResult {
  assetType: AssetType;
  symbol: string;
  displaySymbol: string;
  name: string;
  exchange?: string;
  currency: "GBP" | "USD" | "EUR";
  priceHint?: number | null;
}
