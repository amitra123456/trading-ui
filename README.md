# Trading UI (Unified Vercel Terminal)

Dedicated Next.js + Tailwind CSS Vercel frontend that aggregates live signals, forecasts, and portfolio state from independent strategy repositories via standardized GitHub Raw JSON feeds.

## Connected Strategy Repositories
* **CSP-Nirvana:** `https://github.com/amitra123456/csp-nirvana` (`/`, `/cc-scanner`, `/evidence`, `/rules`)
* **Adaptive Wheel Strategy (6 Tickers — `GOOG`, `AMZN`, `NVDA`, `MSFT`, `JPM`, `ISRG`):** `https://github.com/amitra123456/wheel-strategy` (`/wheel`, `/api/wheel`)

## Quick Start
```bash
npm install
npm run dev
# Open http://localhost:3000 (and http://localhost:3000/wheel)
```

## Deploying to Vercel
Connect `https://github.com/amitra123456/trading-ui` directly in Vercel (Framework Preset: **Next.js**, Root Directory: `.`).
* If any connected strategy repository is private, add a read-only `GITHUB_TOKEN` environment variable in Vercel Project Settings.
