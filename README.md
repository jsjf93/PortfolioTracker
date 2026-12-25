# PortfolioTracker

A clean, mobile-friendly Next.js web application to track your investments across multiple accounts (ISA, GIA, Crypto, Cash) in **GBP (£)** with live prices, unrealised P&L, allocation breakdown, and multi-year future projections.

## Features

- **Live GBP Valuation**: Auto-fetches stocks, ETFs, and UK OEIC funds via Yahoo Finance (converting `GBX` pence and `USD`/`EUR` FX automatically) and crypto via CoinGecko, polling every 45 seconds with server-side caching.
- **Multi-Account Breakdown**: Organise holdings across Stocks & Shares ISA, GIA, Crypto, Cash, or custom buckets, with per-account and combined totals.
- **Allocation Donut**: Interactive SVG breakdown toggleable between **By Account** and **By Asset**.
- **Future Projections Planner**: Model 1–20 year Bear / Base / Bull value ranges with per-asset CAGR controls, monthly DCA contributions, 4-year halving cycle overlay, and a **Dampened / Classic Bitcoin Power Law** valuation gauge.
- **Light Mode Default + Dark Mode Toggle**: Responsive Trading212-inspired UI with PWA support for mobile home screens.

## Quick Start (Local Demo Mode)

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Without `.env.local`, the app runs in **Local Demo Mode** with live market prices and persists changes to `.data/portfolio.json`.

## Production Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the step-by-step guide to deploying on **Vercel** with **Neon Postgres** and **GitHub OAuth** (plus optional Google OAuth and email allowlisting).
