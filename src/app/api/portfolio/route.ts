import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/auth";
import { buildPortfolioSnapshot } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const refresh = request.nextUrl.searchParams.get("refresh") === "1";

  try {
    const snapshot = await buildPortfolioSnapshot(user, refresh);
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[api/portfolio] Error:", err);
    return NextResponse.json(
      { error: "Failed to load portfolio data" },
      { status: 500 }
    );
  }
}
