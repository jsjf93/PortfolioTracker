import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/auth";
import { searchAssets } from "@/lib/market-data";
import type { AssetType } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_TYPES = new Set(["ALL", "STOCK_ETF", "UK_FUND", "CRYPTO", "CASH"]);

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const q = request.nextUrl.searchParams.get("q") ?? "";
  const typeParam = (request.nextUrl.searchParams.get("type") ?? "ALL").toUpperCase();
  const filterType = VALID_TYPES.has(typeParam)
    ? (typeParam as AssetType | "ALL")
    : "ALL";

  if (q.trim().length < 1) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await searchAssets(q, filterType);
    return NextResponse.json({ results });
  } catch (err) {
    console.error("[api/search] Error:", err);
    return NextResponse.json(
      { error: "Asset search failed" },
      { status: 500 }
    );
  }
}
