# Snag — a wishlist app that finds the cheapest place to buy

Save items from any store, see them in beautiful lists, and let Snag **price-match
the same product across retailers** so you always know the cheapest source — then
get **alerted the moment anything you saved goes on sale**.

## What makes it different
Most wishlist apps only track the price of the exact link you saved. Snag resolves
each item's **UPC/EAN** and actively searches other stores, so it can tell you
"saved at Target for $79 — it's $61 at Walmart." That cross-store "where to buy"
view is the headline feature.

## Run it (demo mode — no keys needed)
```bash
npm install
npx expo start
```
Open in **Expo Go** (scan the QR) or a simulator. It boots with seeded lists and
**simulated prices** so every feature is usable immediately.

> Share-sheet adding and push notifications need a **dev build** (not Expo Go).
> Build one with EAS (config in [`eas.json`](eas.json)):
> `npx eas build --profile development --platform ios` (or `android`), then
> `npx expo start --dev-client`. Locally you can also use `npx expo run:ios` / `run:android`.

## Tests & checks
```bash
npm test         # jest-expo unit tests (format, types, mappers, price provider, ids)
npm run typecheck
```

## Features
- **Add anything, fast** — share a link from any app, paste a URL, or scan a barcode.
- **Beautiful lists** — grouped wishlists, rich item cards, sort & filter, must-have ⭐, manual order.
- **Cross-store price match** — ranked "Where to buy" table (price + shipping), cheapest flagged.
- **Price history** — sparkline chart + all-time low per item.
- **Sale alerts** — set a target price; get a push when the best total drops or hits it.
- **Savings tracker** — running total of what you've saved vs. your save-time prices.
- **Settings** — default currency, deal-alert sensitivity (any drop → 10%+), account/sign-out, demo reset.
- **Shareable lists** — flip a read-only public link for gifting (`/share/<slug>`); recipients view without an account.

## Architecture
- **App:** Expo (React Native) + Expo Router. State in `lib/store.tsx` (AsyncStorage-backed), runs offline.
- **Price engine:** swappable adapter in `lib/priceProvider.ts` — `MockProvider` (default) or `ApifyProvider`.
- **Backend (optional):** Supabase — Postgres + Auth + Edge Functions + pg_cron for scheduled re-pricing and push alerts. See [`supabase/README.md`](supabase/README.md).

## Going live
Copy `.env.example` → `.env` and fill in your Apify token (real prices) and/or
Supabase keys (accounts + sync + server-side scheduled alerts). Details in
[`supabase/README.md`](supabase/README.md).

## Layout
```
app/                 Expo Router screens
  (tabs)/            Lists + Deals tabs
  list/[id].tsx      list detail (sort/filter)
  (tabs)/settings    currency, alert sensitivity, account, demo reset
  item/[id].tsx      where-to-buy + price chart + target price
  add.tsx            paste / scan / pick list
  share/[slug].tsx   public read-only shared list
  +native-intent.ts  routes shared URLs into Add
components/          UI primitives + Sparkline + ItemCard
lib/                 types, store, theme, priceProvider, supabase, sync, mappers, prefs, notifications
supabase/            migrations + edge functions
__tests__/           jest-expo unit tests
```
