/**
 * Price provider adapter. The rest of the app only knows this interface, so the
 * pricing backend can be swapped without touching UI code.
 *
 * Live pricing (real cross-store offers) is opt-in via
 * EXPO_PUBLIC_PRICE_PROVIDER=apify, routed through the Supabase Edge Functions.
 * Without it the app uses UrlProvider, which derives a real title/retailer from
 * the saved URL and returns NO offers — it never invents prices.
 */

export interface ResolvedProduct {
  title: string;
  imageUrl: string | null;
  price: number | null;
  currency: string;
  retailer: string;
  upc: string | null;
}

export interface MatchedOffer {
  retailer: string;
  url: string;
  price: number;
  currency: string;
  inStock: boolean;
  shipping: number;
  /** Product image, when the provider returns one (SerpApi thumbnail). */
  image?: string | null;
  /** Canonical product title from the result — used to correct the item name. */
  title?: string | null;
}

export interface MatchQuery {
  upc?: string | null;
  title?: string | null;
  url?: string | null;
  /** Desired currency (drives the shopping locale and the offer currency). */
  currency?: string | null;
}

export interface PriceProvider {
  /** Pull title/image/price/UPC from a saved product URL. */
  resolveFromUrl(url: string): Promise<ResolvedProduct>;
  /** Find the same product across retailers (UPC preferred, else title). */
  matchOffers(query: MatchQuery): Promise<MatchedOffer[]>;
}

import { retailerFromUrl, titleFromUrl } from "@/lib/format";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

/**
 * Fallback provider for when live pricing isn't configured. It does NOT invent
 * prices: it derives a real title + retailer from the saved URL and returns no
 * cross-store offers. Keeps the app fully functional with zero simulated data.
 */
class UrlProvider implements PriceProvider {
  async resolveFromUrl(url: string): Promise<ResolvedProduct> {
    return {
      title: titleFromUrl(url) ?? "Saved item",
      imageUrl: null,
      price: null,
      currency: "USD",
      retailer: retailerFromUrl(url),
      upc: null,
    };
  }

  async matchOffers(_query: MatchQuery): Promise<MatchedOffer[]> {
    return [];
  }
}

/**
 * Apify "Price Comparison" actor. Real implementation hitting the run-sync API.
 * Requires EXPO_PUBLIC_APIFY_TOKEN. In production prefer routing this through a
 * Supabase Edge Function so the token never ships in the client bundle.
 */
class ApifyProvider implements PriceProvider {
  constructor(private token: string, private actorId = "junipr~price-comparison") {}

  private async run(input: Record<string, unknown>): Promise<any[]> {
    const res = await fetch(
      `https://api.apify.com/v2/acts/${this.actorId}/run-sync-get-dataset-items?token=${this.token}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }
    );
    if (!res.ok) throw new Error(`Apify error ${res.status}`);
    return (await res.json()) as any[];
  }

  async resolveFromUrl(url: string): Promise<ResolvedProduct> {
    const items = await this.run({ urls: [url], maxResults: 1 });
    const top = items[0] ?? {};
    return {
      title: top.title ?? top.name ?? "Saved item",
      imageUrl: top.image ?? top.imageUrl ?? null,
      price: typeof top.price === "number" ? top.price : null,
      currency: top.currency ?? "USD",
      retailer: top.retailer ?? retailerFromUrl(url),
      upc: top.upc ?? top.gtin ?? null,
    };
  }

  async matchOffers(query: MatchQuery): Promise<MatchedOffer[]> {
    const input: Record<string, unknown> = { maxResults: 8 };
    if (query.upc) input.barcode = query.upc;
    else if (query.title) input.query = query.title;
    else if (query.url) input.urls = [query.url];
    const items = await this.run(input);
    return items
      .filter((i) => typeof i.price === "number")
      .map((i) => ({
        retailer: i.retailer ?? i.source ?? "Store",
        url: i.url ?? i.link ?? "",
        price: i.price,
        currency: i.currency ?? "USD",
        inStock: i.inStock ?? i.availability !== "out_of_stock",
        shipping: typeof i.shipping === "number" ? i.shipping : 0,
        image: i.image ?? i.imageUrl ?? i.thumbnail ?? null,
        title: i.title ?? i.name ?? null,
      }));
  }
}

/**
 * Calls the Supabase Edge Functions (resolve-item / match-offers) so the Apify
 * token lives only on the server. Used whenever Supabase is configured.
 *
 * Both calls are bounded by a timeout: a live scraping actor can block for tens
 * of seconds (or stall entirely), and we never want the "Add" button frozen on
 * it. On timeout we reject; callers degrade gracefully (save without prices).
 */
// SerpApi's Google Shopping engine answers in ~1-3s. We keep a comfortable
// ceiling so a slow/stalled request fails fast and frees the background slot
// (pricing runs off the critical path in store.addItem) instead of hanging.
const EDGE_TIMEOUT_MS = 20000;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

class EdgeFunctionProvider implements PriceProvider {
  async resolveFromUrl(url: string): Promise<ResolvedProduct> {
    const { data, error } = await withTimeout(
      supabase!.functions.invoke("resolve-item", { body: { url } }),
      EDGE_TIMEOUT_MS,
      "resolve-item"
    );
    if (error) throw error;
    return (
      data?.resolved ?? {
        title: "Saved item",
        imageUrl: null,
        price: null,
        currency: "USD",
        retailer: retailerFromUrl(url),
        upc: null,
      }
    );
  }

  async matchOffers(query: MatchQuery): Promise<MatchedOffer[]> {
    const { data, error } = await withTimeout(
      supabase!.functions.invoke("match-offers", { body: query }),
      EDGE_TIMEOUT_MS,
      "match-offers"
    );
    if (error) throw error;
    return data?.offers ?? [];
  }
}

function build(): PriceProvider {
  const token = process.env.EXPO_PUBLIC_APIFY_TOKEN;
  const wantsLive = process.env.EXPO_PUBLIC_PRICE_PROVIDER === "apify";
  // Live prices are opt-in (EXPO_PUBLIC_PRICE_PROVIDER=apify). When Supabase is
  // configured we route through the edge functions so the Apify token stays
  // server-side; otherwise we hit Apify directly with a client token.
  //
  // Crucially, turning on Supabase for auth + sync does NOT force live prices:
  // without the opt-in we keep the deterministic mock, so the whole app works
  // for free (no Apify bill, no deployed edge functions) on a real backend.
  if (wantsLive && isSupabaseConfigured) return new EdgeFunctionProvider();
  if (wantsLive && token) return new ApifyProvider(token);
  return new UrlProvider();
}

export const priceProvider: PriceProvider = build();
/** True when real cross-store pricing is active (edge function or direct Apify). */
export const isLivePricing =
  process.env.EXPO_PUBLIC_PRICE_PROVIDER === "apify" &&
  (isSupabaseConfigured || Boolean(process.env.EXPO_PUBLIC_APIFY_TOKEN));
