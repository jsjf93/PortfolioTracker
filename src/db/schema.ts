import {
  pgTable,
  uuid,
  text,
  integer,
  numeric,
  timestamp,
  pgEnum,
} from "drizzle-orm/pg-core";

export const accountTypeEnum = pgEnum("account_type", [
  "ISA",
  "GIA",
  "CRYPTO",
  "CASH",
  "OTHER",
]);

export const assetTypeEnum = pgEnum("asset_type", [
  "STOCK_ETF",
  "UK_FUND",
  "CRYPTO",
  "CASH",
]);

export const accounts = pgTable("accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  type: accountTypeEnum("type").notNull().default("OTHER"),
  color: text("color").notNull().default("#2563eb"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const holdings = pgTable("holdings", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id").notNull(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  assetType: assetTypeEnum("asset_type").notNull(),
  /** Provider symbol/ID: e.g. GOOGL, VWRP.L, 0P00018XAR.L, bitcoin, GBP */
  symbol: text("symbol").notNull(),
  /** Short ticker shown in UI: e.g. GOOGL, VWRP, BTC, GBP */
  displaySymbol: text("display_symbol").notNull(),
  name: text("name").notNull(),
  quantity: numeric("quantity", { precision: 20, scale: 8 }).notNull(),
  avgBuyPrice: numeric("avg_buy_price", { precision: 18, scale: 6 }),
  avgBuyCurrency: text("avg_buy_currency").notNull().default("GBP"),
  nativeCurrency: text("native_currency").notNull().default("GBP"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const priceCache = pgTable("price_cache", {
  cacheKey: text("cache_key").primaryKey(),
  symbol: text("symbol").notNull(),
  assetType: text("asset_type").notNull(),
  price: numeric("price", { precision: 18, scale: 8 }).notNull(),
  currency: text("currency").notNull(),
  change24hPct: numeric("change_24h_pct", { precision: 10, scale: 4 }),
  marketState: text("market_state"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/**
 * Reserved for v2+: daily historical snapshots for return calculations
 * and cycle/sell-signal analytics.
 */
export const portfolioSnapshots = pgTable("portfolio_snapshots", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id").notNull(),
  accountId: uuid("account_id").references(() => accounts.id, {
    onDelete: "cascade",
  }),
  totalGbp: numeric("total_gbp", { precision: 18, scale: 2 }).notNull(),
  costBasisGbp: numeric("cost_basis_gbp", { precision: 18, scale: 2 }),
  snapshotDate: text("snapshot_date").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
