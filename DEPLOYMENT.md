# Deployment Guide — PortfolioTracker

This guide walks through deploying **PortfolioTracker** to **Vercel** with **Neon Postgres** and **GitHub OAuth** so you can access your live GBP portfolio securely from desktop or mobile.

---

## 1. Push Your Code to GitHub

If you haven't already, push this repository to a private GitHub repository:

```bash
git add .
git commit -m "Initial PortfolioTracker v1"
git remote add origin https://github.com/<your-username>/portfolio-tracker.git
git push -u origin main
```

---

## 2. Create a Neon Postgres Database

You can create a free Postgres database in either of two ways:

- **Option A — Directly on Neon**: Go to [neon.tech](https://neon.tech), create a project (pick `eu-west-2` London for lowest latency in the UK), and copy the **Pooled connection string** (`DATABASE_URL`).
- **Option B — Inside Vercel**: When importing the project in Vercel, go to the **Storage** tab → **Create Database** → **Neon** to auto-provision `DATABASE_URL`.

### Push the Database Schema

Once you have your `DATABASE_URL`, push the Drizzle schema (`accounts`, `holdings`, `price_cache`, `portfolio_snapshots`) from your local machine:

```bash
DATABASE_URL="postgresql://..." pnpm run db:push
```

> You can also inspect your tables anytime with `DATABASE_URL="postgresql://..." pnpm run db:studio`.

---

## 3. Create a GitHub OAuth App

1. Open [GitHub Developer Settings → OAuth Apps](https://github.com/settings/developers) and click **New OAuth App**.
2. Fill in the fields (replace `<your-domain>` with your Vercel URL, e.g. `my-portfolio.vercel.app`):
   - **Application name**: `PortfolioTracker`
   - **Homepage URL**: `https://<your-domain>`
   - **Authorization callback URL**: `https://<your-domain>/api/auth/callback/github`
3. Click **Register application**, then generate a **Client Secret**.
4. Copy both the **Client ID** (`AUTH_GITHUB_ID`) and **Client Secret** (`AUTH_GITHUB_SECRET`).

*(Tip: For local testing with GitHub login, create a second GitHub OAuth App with callback URL `http://localhost:3000/api/auth/callback/github` and put its keys in `.env.local`.)*

### Optional: Add Google Sign-In Later

In [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials), create an OAuth 2.0 Client ID (Web application) with Authorized redirect URI `https://<your-domain>/api/auth/callback/google`, then set `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`. The login page automatically shows the Google button when both are set.

---

## 4. Generate `AUTH_SECRET`

Generate a secure random secret for Auth.js session encryption:

```bash
openssl rand -base64 32
```

---

## 5. Deploy to Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
2. Framework Preset should auto-detect **Next.js** (leave build command as `pnpm build` / default).
3. Under **Environment Variables**, add the following for **Production** (and Preview if desired):

| Variable | Required | Value / Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon Postgres pooled connection string (`?sslmode=require`) |
| `AUTH_SECRET` | Yes | Output of `openssl rand -base64 32` |
| `AUTH_TRUST_HOST` | Yes | `true` (required by Auth.js v5 behind Vercel's proxy) |
| `AUTH_GITHUB_ID` | Yes | GitHub OAuth Client ID |
| `AUTH_GITHUB_SECRET` | Yes | GitHub OAuth Client Secret |
| `ALLOWED_EMAILS` | Recommended | Your GitHub email (e.g. `you@example.com`) so **only you** can sign in. Supports comma-separated emails. |
| `AUTH_GOOGLE_ID` | Optional | Google OAuth Client ID |
| `AUTH_GOOGLE_SECRET` | Optional | Google OAuth Client Secret |

4. Click **Deploy**.
5. Once Vercel gives you your live URL (e.g. `https://portfolio-tracker-xyz.vercel.app`), double-check that your GitHub OAuth App's **Homepage URL** and **Authorization callback URL** match it exactly.

---

## 6. First Login & Adding Your Holdings

1. Open your deployed URL — you'll be redirected to `/login`.
2. Sign in with GitHub. On your first login, the app automatically creates starter accounts (**Stocks & Shares ISA**, **General Investment Account**, **Crypto**, **Cash**).
3. Click **Add** in the header to search and add your holdings (`VALL.L`, `COIN`, `GOOGL`, `bitcoin`, `sui`, `GBP`, etc.) with your quantities and optional average buy prices.

---

## 7. Pin to Your Phone (Optional PWA)

PortfolioTracker includes a web app manifest (`public/manifest.json`) so it behaves like a lightweight mobile app:

- **iOS (Safari)**: Open your Vercel URL → tap **Share** → **Add to Home Screen**.
- **Android (Chrome)**: Open your Vercel URL → tap the **⋮ menu** → **Add to Home screen / Install app**.

---

## Troubleshooting

- **Redirect / `UntrustedHost` error on login**: Make sure `AUTH_TRUST_HOST=true` is set in Vercel Environment Variables and redeploy.
- **GitHub OAuth `redirect_uri_mismatch`**: Confirm the callback URL in GitHub Developer Settings is `https://<your-exact-vercel-domain>/api/auth/callback/github` with no trailing slash.
- **`AccessDenied` after GitHub sign-in**: Check that `ALLOWED_EMAILS` matches the primary email on your GitHub account (and that your GitHub email is verified/accessible to OAuth).
- **Database table missing errors**: Re-run `DATABASE_URL="postgresql://..." pnpm run db:push` against your production Neon database.
