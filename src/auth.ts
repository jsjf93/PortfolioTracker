import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import type { Provider } from "next-auth/providers";

export function isAuthConfigured(): boolean {
  const hasGitHub = Boolean(
    process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET
  );
  const hasGoogle = Boolean(
    process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET
  );
  return hasGitHub || hasGoogle;
}

export function getEnabledAuthProviders(): { github: boolean; google: boolean } {
  return {
    github: Boolean(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET),
    google: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
  };
}

const providers: Provider[] = [];
if (process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET) {
  providers.push(GitHub);
}
if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(Google);
}

const allowedEmails = (process.env.ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers,
  pages: {
    signIn: "/login",
  },
  callbacks: {
    async signIn({ user }) {
      if (allowedEmails.length === 0) return true;
      const email = user.email?.toLowerCase();
      return Boolean(email && allowedEmails.includes(email));
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
});

export interface AppUser {
  id: string;
  name: string;
  email: string | null;
  image: string | null;
  isDemo: boolean;
}

export const DEMO_USER: AppUser = {
  id: "demo-user",
  name: "Local Demo",
  email: null,
  image: null,
  isDemo: true,
};

export async function getCurrentUser(): Promise<AppUser | null> {
  if (!isAuthConfigured()) {
    return DEMO_USER;
  }
  const session = await auth();
  if (!session?.user) {
    return null;
  }
  return {
    id: session.user.id ?? session.user.email ?? "authenticated-user",
    name: session.user.name ?? "Investor",
    email: session.user.email ?? null,
    image: session.user.image ?? null,
    isDemo: false,
  };
}
