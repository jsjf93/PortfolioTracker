import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/auth";
import { createAccount, listAccounts } from "@/lib/storage";

const createAccountSchema = z.object({
  name: z.string().trim().min(1, "Account name is required").max(60),
  type: z.enum(["ISA", "GIA", "CRYPTO", "CASH", "OTHER"]).default("OTHER"),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex code")
    .default("#0066ff"),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const items = await listAccounts(user.id);
  return NextResponse.json({ accounts: items });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const account = await createAccount(user.id, parsed.data);
    return NextResponse.json({ account }, { status: 201 });
  } catch (err) {
    console.error("[api/accounts] POST error:", err);
    return NextResponse.json(
      { error: "Failed to create account" },
      { status: 500 }
    );
  }
}
