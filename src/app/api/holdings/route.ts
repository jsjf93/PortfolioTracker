import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/auth";
import { createHolding, listHoldings } from "@/lib/storage";

const createHoldingSchema = z.object({
  accountId: z.string().min(1, "Account is required"),
  assetType: z.enum(["STOCK_ETF", "UK_FUND", "CRYPTO", "CASH"]),
  symbol: z.string().trim().min(1, "Symbol is required").max(80),
  displaySymbol: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1, "Name is required").max(140),
  quantity: z.coerce.number().positive("Quantity must be greater than 0"),
  avgBuyPrice: z
    .union([z.coerce.number().nonnegative(), z.null(), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  avgBuyCurrency: z.enum(["GBP", "USD", "EUR"]).default("GBP"),
  nativeCurrency: z.enum(["GBP", "USD", "EUR", "GBX"]).default("GBP"),
  notes: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const items = await listHoldings(user.id);
  return NextResponse.json({ holdings: items });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createHoldingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid holding input" },
        { status: 400 }
      );
    }

    const holding = await createHolding(user.id, parsed.data);
    return NextResponse.json({ holding }, { status: 201 });
  } catch (err) {
    console.error("[api/holdings] POST error:", err);
    return NextResponse.json(
      { error: "Failed to add holding" },
      { status: 500 }
    );
  }
}
