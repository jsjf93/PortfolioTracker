import { redirect } from "next/navigation";
import { getCurrentUser, isAuthConfigured } from "@/auth";
import { buildPortfolioSnapshot } from "@/lib/portfolio";
import { PortfolioDashboard } from "@/components/PortfolioDashboard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const snapshot = await buildPortfolioSnapshot(user, false);

  return (
    <PortfolioDashboard
      initialData={snapshot}
      authEnabled={isAuthConfigured()}
    />
  );
}
