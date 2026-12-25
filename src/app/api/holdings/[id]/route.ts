import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/auth";
import { deleteHolding, updateHolding } from "@/lib/storage";

const updateHoldingSchema = z.object({
  accountId: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(140).optional(),
  quantity: z.coerce.number().positive("Quantity must be greater than 0").optional(),
  avgBuyPrice: z
    .union([z.coerce.number().nonnegative(), z.null(), z.literal("")])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  avgBuyCurrency: z.enum(["GBP", "USD", "EUR"]).optional(),
  notes: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = updateHoldingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const updated = await updateHolding(user.id, id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Holding not found" }, { status: 404 });
    }
    return NextResponse.json({ holding: updated });
  } catch (err) {
    console.error("[api/holdings/[id]] PATCH error:", err);
    return NextResponse.json(
      { error: "Failed to update holding" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const ok = await deleteHolding(user.id, id);
    if (!ok) {
      return NextResponse.json({ error: "Holding not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("[api/holdings/[id]] DELETE error:", err);
    return NextResponse.json(
      { error: "Failed to delete holding" },
      { status: 500 }
    );
  }
}
