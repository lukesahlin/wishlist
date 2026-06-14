# Snag backend (Supabase)

The app runs fully offline on a local store, so you can develop the UI with zero
backend. Wire this up when you want auth, cross-device sync, and **server-side
scheduled price checks with push notifications**.

## 1. Create the project & schema
```bash
npm i -g supabase
supabase login
supabase link --project-ref <your-project-ref>
supabase db push            # applies migrations/0001_init.sql and 0002_cron.sql
```
`0001_init.sql` creates the tables (mirrors `lib/types.ts`) with row-level
security so every row is private to its owner. `0002_cron.sql` schedules the
8-hour price refresh.

## 2. Deploy the edge functions
```bash
supabase functions deploy resolve-item
supabase functions deploy match-offers
supabase functions deploy refresh-prices
```

| Function          | Purpose                                                            |
|-------------------|-------------------------------------------------------------------|
| `resolve-item`    | URL → product metadata + initial offers (called on add)           |
| `match-offers`    | UPC/title/URL → live multi-store offers (the "Where to buy" data) |
| `refresh-prices`  | Cron target: re-price everything, raise + push alerts on drops    |

## 3. Set secrets
```bash
supabase secrets set APIFY_TOKEN=<token>          # https://apify.com → Settings → Integrations
# optional override of the actor:
supabase secrets set APIFY_ACTOR=junipr~price-comparison
```
`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically.

## 4. Point the app at Supabase
Add to the project root `.env` (see `.env.example`):
```
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
EXPO_PUBLIC_PRICE_PROVIDER=apify
EXPO_PUBLIC_APIFY_TOKEN=<token>     # dev only; production calls go through edge functions
```
`lib/supabase.ts` activates automatically once the URL + anon key are present.

## Swapping the price vendor
Everything price-related goes through one adapter:
- Client: `lib/priceProvider.ts` (`MockProvider` / `ApifyProvider`)
- Server: `supabase/functions/_shared/apify.ts`

To use PricesAPI or PriceAPI.com instead of Apify, implement the same two
methods (`resolveFromUrl`, `matchOffers`) in a new class and swap it in `build()`.
No UI code changes.
