# KRX Watch

Dashboard for Korean gold and oil (휘발유/경유/등유/LPG) prices, sourced from the
공공데이터포털 (Korea Public Data Portal). Next.js + TypeScript.

## Current state — read before assuming anything from README/CLAUDE.md

- **There is no `package.json` in this repo** (not present on disk, not tracked
  in git, not gitignored — it appears to have been lost). `node_modules` is also
  absent. `npm install` / `npm run dev` will not work until a `package.json` is
  reconstructed (Next.js + React + `axios`, TypeScript, Tailwind, per
  `next.config.ts`/`tsconfig.json`/`postcss.config.mjs`).
- The Matter.js physics-canvas UI described in README.md/CLAUDE.md
  (`PhysicsCanvas.tsx`, draggable falling price cards) **no longer exists in the
  source**. The current UI (`src/components/PriceList.tsx`) is a plain sorted
  list/table with a manual refresh button, not a physics simulation. There is no
  `PhysicsCanvas.tsx` or Matter.js dependency in `src/`.

## What's actually here

- `src/app/page.tsx` — page shell, renders `PriceList` (dynamically imported,
  `ssr: false`) and `DonationPopup`
- `src/components/PriceList.tsx` — fetches and renders gold/oil prices, with a
  1-hour client-side refresh cooldown
- `src/components/DonationPopup.tsx` — donation prompt popup
- `src/utils/api.ts` — calls `apis.data.go.kr/1160100/.../GetGeneralProductInfoService`
  (`getGoldPriceInfo`, `getOilPriceInfo`); requires `NEXT_PUBLIC_API_KEY`
  (see `.env.local.example`); falls back to zeroed `MOCK_DATA` on API failure;
  caches responses in `localStorage` for 1 hour

## Gotchas

- Before doing any dev work, first restore/create a working `package.json` — this
  is the actual blocker, not a code bug.
- API key is a client-exposed `NEXT_PUBLIC_*` var by design (browser calls the
  public data portal directly) — don't "fix" this by moving it server-side
  without confirming that's wanted.
- Public data portal prices update the business day after the reference date,
  in the afternoon — "stale" data on nights/weekends/early mornings is expected.
- If `page.tsx` still imports `PhysicsCanvas`, or vice versa, treat README.md and
  CLAUDE.md's physics-engine description as aspirational/outdated, not current
  behavior — trust `src/` over the docs.
