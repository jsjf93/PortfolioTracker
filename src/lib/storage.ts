import { and, asc, eq, inArray } from "drizzle-orm";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { getDb, isDatabaseConfigured } from "@/db";
import { accounts, holdings, priceCache } from "@/db/schema";
import type {
  AccountRecord,
  AccountType,
  AssetType,
  CurrencyCode,
  HoldingRecord,
} from "@/lib/types";

interface LocalPriceEntry {
  cacheKey: string;
  symbol: string;
  assetType: string;
  price: number;
  currency: string;
  change24hPct: number | null;
  marketState: string | null;
  fetchedAt: string;
}

interface LocalStore {
  accounts: AccountRecord[];
  holdings: HoldingRecord[];
  priceCache: Record<string, LocalPriceEntry>;
}

const LOCAL_DATA_DIR = path.join(process.cwd(), ".data");
const LOCAL_DATA_FILE = path.join(LOCAL_DATA_DIR, "portfolio.json");

function buildDefaultSeed(userId: string): LocalStore {
  const now = new Date().toISOString();
  const isaId = "11111111-1111-4111-8111-111111111111";
  const giaId = "22222222-2222-4222-8222-222222222222";
  const cryptoId = "33333333-3333-4333-8333-333333333333";
  const cashId = "44444444-4444-4444-8444-444444444444";

  return {
    accounts: [
      {
        id: isaId,
        userId,
        name: "Stocks & Shares ISA",
        type: "ISA",
        color: "#0066ff",
        sortOrder: 0,
        createdAt: now,
      },
      {
        id: giaId,
        userId,
        name: "General Investment Account",
        type: "GIA",
        color: "#7c3aed",
        sortOrder: 1,
        createdAt: now,
      },
      {
        id: cryptoId,
        userId,
        name: "Crypto",
        type: "CRYPTO",
        color: "#f59e0b",
        sortOrder: 2,
        createdAt: now,
      },
      {
        id: cashId,
        userId,
        name: "Cash Reserve",
        type: "CASH",
        color: "#10b981",
        sortOrder: 3,
        createdAt: now,
      },
    ],
    holdings: [
      {
        id: "aaaa1111-1111-4111-8111-111111111111",
        userId,
        accountId: isaId,
        assetType: "STOCK_ETF",
        symbol: "VALL.L",
        displaySymbol: "VALL",
        name: "Vanguard FTSE Global All-Cap UCITS ETF (Acc)",
        quantity: 21136.16,
        avgBuyPrice: 3.6891,
        avgBuyCurrency: "GBP",
        nativeCurrency: "GBP",
        notes: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "aaaa2222-2222-4222-8222-222222222222",
        userId,
        accountId: isaId,
        assetType: "STOCK_ETF",
        symbol: "COIN",
        displaySymbol: "COIN",
        name: "Coinbase Global, Inc.",
        quantity: 181.05,
        avgBuyPrice: 106.82,
        avgBuyCurrency: "GBP",
        nativeCurrency: "USD",
        notes: "Avg $140.23",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "aaaa3333-3333-4333-8333-333333333333",
        userId,
        accountId: isaId,
        assetType: "STOCK_ETF",
        symbol: "GOOGL",
        displaySymbol: "GOOGL",
        name: "Alphabet Inc.",
        quantity: 57.16,
        avgBuyPrice: 213.26,
        avgBuyCurrency: "GBP",
        nativeCurrency: "USD",
        notes: "Avg $282.29",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "cccc1111-1111-4111-8111-111111111111",
        userId,
        accountId: cryptoId,
        assetType: "CRYPTO",
        symbol: "bitcoin",
        displaySymbol: "BTC",
        name: "Bitcoin",
        quantity: 0.803524,
        avgBuyPrice: 38472.13,
        avgBuyCurrency: "USD",
        nativeCurrency: "GBP",
        notes: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "cccc2222-2222-4222-8222-222222222222",
        userId,
        accountId: cryptoId,
        assetType: "CRYPTO",
        symbol: "sui",
        displaySymbol: "SUI",
        name: "Sui",
        quantity: 13900.41749,
        avgBuyPrice: 0.592,
        avgBuyCurrency: "GBP",
        nativeCurrency: "GBP",
        notes: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "dddd1111-1111-4111-8111-111111111111",
        userId,
        accountId: cashId,
        assetType: "CASH",
        symbol: "GBP",
        displaySymbol: "GBP",
        name: "British Pound Cash",
        quantity: 5000,
        avgBuyPrice: 1,
        avgBuyCurrency: "GBP",
        nativeCurrency: "GBP",
        notes: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    priceCache: {},
  };
}

async function readLocalStore(userId: string): Promise<LocalStore> {
  try {
    const raw = await fs.readFile(LOCAL_DATA_FILE, "utf-8");
    return JSON.parse(raw) as LocalStore;
  } catch {
    const seed = buildDefaultSeed(userId);
    await writeLocalStore(seed);
    return seed;
  }
}

async function writeLocalStore(store: LocalStore): Promise<void> {
  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  await fs.writeFile(LOCAL_DATA_FILE, JSON.stringify(store, null, 2), "utf-8");
}

function mapDbAccount(row: typeof accounts.$inferSelect): AccountRecord {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    type: row.type,
    color: row.color,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapDbHolding(row: typeof holdings.$inferSelect): HoldingRecord {
  return {
    id: row.id,
    userId: row.userId,
    accountId: row.accountId,
    assetType: row.assetType,
    symbol: row.symbol,
    displaySymbol: row.displaySymbol,
    name: row.name,
    quantity: Number(row.quantity),
    avgBuyPrice: row.avgBuyPrice !== null ? Number(row.avgBuyPrice) : null,
    avgBuyCurrency: (row.avgBuyCurrency as "GBP" | "USD" | "EUR") || "GBP",
    nativeCurrency: (row.nativeCurrency as CurrencyCode) || "GBP",
    notes: row.notes ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listAccounts(userId: string): Promise<AccountRecord[]> {
  const db = getDb();
  if (!db) {
    const store = await readLocalStore(userId);
    return store.accounts
      .filter((a) => a.userId === userId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }
  const rows = await db
    .select()
    .from(accounts)
    .where(eq(accounts.userId, userId))
    .orderBy(asc(accounts.sortOrder), asc(accounts.createdAt));

  if (rows.length === 0) {
    // Provision default starter buckets for a brand-new cloud user
    const defaults: Array<{ name: string; type: AccountType; color: string; sortOrder: number }> = [
      { name: "Stocks & Shares ISA", type: "ISA", color: "#0066ff", sortOrder: 0 },
      { name: "General Investment Account", type: "GIA", color: "#7c3aed", sortOrder: 1 },
      { name: "Crypto", type: "CRYPTO", color: "#f59e0b", sortOrder: 2 },
      { name: "Cash", type: "CASH", color: "#10b981", sortOrder: 3 },
    ];
    const inserted = await db
      .insert(accounts)
      .values(defaults.map((d) => ({ ...d, userId })))
      .returning();
    return inserted.map(mapDbAccount);
  }

  return rows.map(mapDbAccount);
}

export async function createAccount(
  userId: string,
  input: { name: string; type: AccountType; color: string }
): Promise<AccountRecord> {
  const db = getDb();
  if (!db) {
    const store = await readLocalStore(userId);
    const created: AccountRecord = {
      id: crypto.randomUUID(),
      userId,
      name: input.name,
      type: input.type,
      color: input.color,
      sortOrder: store.accounts.length,
      createdAt: new Date().toISOString(),
    };
    store.accounts.push(created);
    await writeLocalStore(store);
    return created;
  }

  const existing = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.userId, userId));

  const [row] = await db
    .insert(accounts)
    .values({
      userId,
      name: input.name,
      type: input.type,
      color: input.color,
      sortOrder: existing.length,
    })
    .returning();
  return mapDbAccount(row);
}

export async function updateAccount(
  userId: string,
  accountId: string,
  input: Partial<{ name: string; type: AccountType; color: string }>
): Promise<AccountRecord | null> {
  const db = getDb();
  if (!db) {
    const store = await readLocalStore(userId);
    const idx = store.accounts.findIndex(
      (a) => a.id === accountId && a.userId === userId
    );
    if (idx === -1) return null;
    store.accounts[idx] = { ...store.accounts[idx], ...input };
    await writeLocalStore(store);
    return store.accounts[idx];
  }

  const [row] = await db
    .update(accounts)
    .set(input)
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
    .returning();
  return row ? mapDbAccount(row) : null;
}

export async function deleteAccount(
  userId: string,
  accountId: string
): Promise<boolean> {
  const db = getDb();
  if (!db) {
    const store = await readLocalStore(userId);
    const before = store.accounts.length;
    store.accounts = store.accounts.filter(
      (a) => !(a.id === accountId && a.userId === userId)
    );
    store.holdings = store.holdings.filter(
      (h) => !(h.accountId === accountId && h.userId === userId)
    );
    await writeLocalStore(store);
    return store.accounts.length < before;
  }

  const deleted = await db
    .delete(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
    .returning({ id: accounts.id });
  return deleted.length > 0;
}

export async function listHoldings(userId: string): Promise<HoldingRecord[]> {
  const db = getDb();
  if (!db) {
    const store = await readLocalStore(userId);
    return store.holdings.filter((h) => h.userId === userId);
  }
  const rows = await db
    .select()
    .from(holdings)
    .where(eq(holdings.userId, userId))
    .orderBy(asc(holdings.createdAt));
  return rows.map(mapDbHolding);
}

export async function createHolding(
  userId: string,
  input: {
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
  }
): Promise<HoldingRecord> {
  const db = getDb();
  if (!db) {
    const store = await readLocalStore(userId);
    const now = new Date().toISOString();
    const created: HoldingRecord = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    store.holdings.push(created);
    await writeLocalStore(store);
    return created;
  }

  const [row] = await db
    .insert(holdings)
    .values({
      userId,
      accountId: input.accountId,
      assetType: input.assetType,
      symbol: input.symbol,
      displaySymbol: input.displaySymbol,
      name: input.name,
      quantity: input.quantity.toString(),
      avgBuyPrice: input.avgBuyPrice !== null ? input.avgBuyPrice.toString() : null,
      avgBuyCurrency: input.avgBuyCurrency,
      nativeCurrency: input.nativeCurrency,
      notes: input.notes,
    })
    .returning();
  return mapDbHolding(row);
}

export async function updateHolding(
  userId: string,
  holdingId: string,
  input: Partial<{
    accountId: string;
    quantity: number;
    avgBuyPrice: number | null;
    avgBuyCurrency: "GBP" | "USD" | "EUR";
    name: string;
    notes: string | null;
  }>
): Promise<HoldingRecord | null> {
  const db = getDb();
  if (!db) {
    const store = await readLocalStore(userId);
    const idx = store.holdings.findIndex(
      (h) => h.id === holdingId && h.userId === userId
    );
    if (idx === -1) return null;
    store.holdings[idx] = {
      ...store.holdings[idx],
      ...input,
      updatedAt: new Date().toISOString(),
    };
    await writeLocalStore(store);
    return store.holdings[idx];
  }

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.accountId !== undefined) patch.accountId = input.accountId;
  if (input.quantity !== undefined) patch.quantity = input.quantity.toString();
  if (input.avgBuyPrice !== undefined) {
    patch.avgBuyPrice = input.avgBuyPrice !== null ? input.avgBuyPrice.toString() : null;
  }
  if (input.avgBuyCurrency !== undefined) patch.avgBuyCurrency = input.avgBuyCurrency;
  if (input.name !== undefined) patch.name = input.name;
  if (input.notes !== undefined) patch.notes = input.notes;

  const [row] = await db
    .update(holdings)
    .set(patch)
    .where(and(eq(holdings.id, holdingId), eq(holdings.userId, userId)))
    .returning();
  return row ? mapDbHolding(row) : null;
}

export async function deleteHolding(
  userId: string,
  holdingId: string
): Promise<boolean> {
  const db = getDb();
  if (!db) {
    const store = await readLocalStore(userId);
    const before = store.holdings.length;
    store.holdings = store.holdings.filter(
      (h) => !(h.id === holdingId && h.userId === userId)
    );
    await writeLocalStore(store);
    return store.holdings.length < before;
  }

  const deleted = await db
    .delete(holdings)
    .where(and(eq(holdings.id, holdingId), eq(holdings.userId, userId)))
    .returning({ id: holdings.id });
  return deleted.length > 0;
}

export async function getCachedPrices(
  cacheKeys: string[],
  userId = "demo-user"
): Promise<Map<string, LocalPriceEntry>> {
  const map = new Map<string, LocalPriceEntry>();
  if (cacheKeys.length === 0) return map;

  const db = getDb();
  if (!db) {
    const store = await readLocalStore(userId);
    for (const key of cacheKeys) {
      const entry = store.priceCache[key];
      if (entry) map.set(key, entry);
    }
    return map;
  }

  const rows = await db
    .select()
    .from(priceCache)
    .where(inArray(priceCache.cacheKey, cacheKeys));

  for (const r of rows) {
    map.set(r.cacheKey, {
      cacheKey: r.cacheKey,
      symbol: r.symbol,
      assetType: r.assetType,
      price: Number(r.price),
      currency: r.currency,
      change24hPct: r.change24hPct !== null ? Number(r.change24hPct) : null,
      marketState: r.marketState ?? null,
      fetchedAt: r.fetchedAt.toISOString(),
    });
  }
  return map;
}

export async function upsertCachedPrices(
  entries: LocalPriceEntry[],
  userId = "demo-user"
): Promise<void> {
  if (entries.length === 0) return;

  const db = getDb();
  if (!db) {
    const store = await readLocalStore(userId);
    for (const entry of entries) {
      store.priceCache[entry.cacheKey] = entry;
    }
    await writeLocalStore(store);
    return;
  }

  for (const entry of entries) {
    await db
      .insert(priceCache)
      .values({
        cacheKey: entry.cacheKey,
        symbol: entry.symbol,
        assetType: entry.assetType,
        price: entry.price.toString(),
        currency: entry.currency,
        change24hPct:
          entry.change24hPct !== null ? entry.change24hPct.toString() : null,
        marketState: entry.marketState,
        fetchedAt: new Date(entry.fetchedAt),
      })
      .onConflictDoUpdate({
        target: priceCache.cacheKey,
        set: {
          price: entry.price.toString(),
          currency: entry.currency,
          change24hPct:
            entry.change24hPct !== null ? entry.change24hPct.toString() : null,
          marketState: entry.marketState,
          fetchedAt: new Date(entry.fetchedAt),
        },
      });
  }
}

export function getStorageMode(): "cloud" | "demo" {
  return isDatabaseConfigured() ? "cloud" : "demo";
}
