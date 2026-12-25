import { redirect } from "next/navigation";
import { TrendingUp } from "lucide-react";
import {
  getCurrentUser,
  getEnabledAuthProviders,
  isAuthConfigured,
  signIn,
} from "@/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!isAuthConfigured()) {
    redirect("/");
  }

  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  const providers = getEnabledAuthProviders();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-4">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-7 shadow-[var(--shadow-card)]">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)] text-white shadow-sm">
            <TrendingUp className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-[var(--text-primary)]">
            PortfolioTracker
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Sign in to view your live GBP investments
          </p>
        </div>

        <div className="mt-6 space-y-3">
          {providers.github && (
            <form
              action={async () => {
                "use server";
                await signIn("github", { redirectTo: "/" });
              }}
            >
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--text-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--bg-surface)] transition-opacity hover:opacity-90 cursor-pointer"
              >
                Continue with GitHub
              </button>
            </form>
          )}

          {providers.google && (
            <form
              action={async () => {
                "use server";
                await signIn("google", { redirectTo: "/" });
              }}
            >
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Continue with Google
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
