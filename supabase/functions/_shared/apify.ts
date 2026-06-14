// Server-side price provider (Deno). Keeps the API key off the client.
// Set the secret:
//   supabase secrets set SERPAPI_KEY=...
//
// This adapter targets SerpApi's Google Shopping engine, which finds a product
// across many retailers from a search query and — unlike the raw Google Shopping
// scrapers we tried before — returns a product image (thumbnail) and a link for
// each offer. So we get cross-store price comparison WITH images out of one call.
//
// File name kept as apify.ts so the existing edge-function imports don't change.

const SERPAPI_KEY = Deno.env.get("SERPAPI_KEY") ?? "";
const COUNTRY = Deno.env.get("SERPAPI_COUNTRY") ?? "us"; // gl= (fallback)
const LANG = Deno.env.get("SERPAPI_LANG") ?? "en"; // hl=

// Google Shopping prices come back in the currency of the `gl` country, so we
// pick a representative country per supported currency. Keeps the numeric price
// and its currency label consistent (no formatting a USD number with a € sign).
const CURRENCY_COUNTRY: Record<string, string> = {
  USD: "us",
  EUR: "de",
  GBP: "gb",
  CAD: "ca",
  AUD: "au",
  JPY: "jp",
};

function countryForCurrency(currency?: string | null): string {
  if (!currency) return COUNTRY;
  return CURRENCY_COUNTRY[currency.toUpperCase()] ?? COUNTRY;
}

export interface MatchedOffer {
  retailer: string;
  url: string;
  price: number;
  currency: string;
  inStock: boolean;
  shipping: number;
  image?: string | null;
  /** The retailer's product title — lets the app show a correct canonical name. */
  title?: string | null;
}

export interface ResolvedProduct {
  title: string;
  imageUrl: string | null;
  price: number | null;
  currency: string;
  retailer: string;
  upc: string | null;
}

// One SerpApi call. Returns the shopping_results array (offers across retailers).
async function runSearch(query: string, country = COUNTRY): Promise<any[]> {
  if (!SERPAPI_KEY) throw new Error("SERPAPI_KEY not configured");
  const params = new URLSearchParams({
    engine: "google_shopping",
    q: query,
    gl: country,
    hl: LANG,
    api_key: SERPAPI_KEY,
  });
  const res = await fetch(`https://serpapi.com/search?${params.toString()}`);
  if (!res.ok) throw new Error(`SerpApi ${res.status}: ${await res.text()}`);
  const data = await res.json();
  if (data.error) throw new Error(`SerpApi: ${data.error}`);
  return Array.isArray(data.shopping_results) ? data.shopping_results : [];
}

// Debug helper: returns the raw shopping_results for a query, so we can inspect
// the exact output keys. Surfaced via match-offers with { debug: true }.
export async function debugRunActor(query: string): Promise<any[]> {
  return await runSearch(query);
}

export async function resolveFromUrl(
  url: string,
  currency?: string | null,
): Promise<ResolvedProduct> {
  const cur = (currency && currency.toUpperCase()) || "USD";
  const query = queryFromUrl(url);
  // No usable slug to search on — return a minimal record so the item still saves.
  if (!query) {
    return {
      title: "Saved item",
      imageUrl: null,
      price: null,
      currency: cur,
      retailer: hostName(url),
      upc: null,
    };
  }
  const items = await runSearch(query, countryForCurrency(cur));
  const top = items[0] ?? {};
  return {
    // Prefer Google's canonical product title, else a tidy version of the slug.
    title: typeof top.title === "string" && top.title ? top.title : toTitleCase(query),
    imageUrl: typeof top.thumbnail === "string" ? top.thumbnail : null,
    price: extractPrice(top),
    currency: cur,
    retailer: top.source ?? hostName(url),
    upc: null,
  };
}

export async function matchOffers(q: {
  upc?: string | null;
  title?: string | null;
  url?: string | null;
  currency?: string | null;
}): Promise<MatchedOffer[]> {
  // SerpApi searches by text, so build the best query we can: an explicit
  // title, else the barcode, else a slug derived from the product URL.
  const query =
    (q.title && q.title.trim()) ||
    (q.upc && q.upc.trim()) ||
    (q.url ? queryFromUrl(q.url) : null);
  if (!query) return [];

  const cur = (q.currency && q.currency.toUpperCase()) || "USD";
  const items = await runSearch(query, countryForCurrency(cur));
  return offersFromResults(items, cur);
}

// One SerpApi call that returns BOTH a resolved product (the top result) and the
// full cross-store offer list. resolve-item uses this so adding an item costs a
// single request instead of two separate searches.
export async function resolveAndMatch(
  url: string,
  currency?: string | null,
): Promise<{ resolved: ResolvedProduct; offers: MatchedOffer[] }> {
  const cur = (currency && currency.toUpperCase()) || "USD";
  const query = queryFromUrl(url);
  if (!query) {
    return {
      resolved: { title: "Saved item", imageUrl: null, price: null, currency: cur, retailer: hostName(url), upc: null },
      offers: [],
    };
  }
  const items = await runSearch(query, countryForCurrency(cur));
  const offers = offersFromResults(items, cur);
  const top = items[0] ?? {};
  return {
    resolved: {
      title: typeof top.title === "string" && top.title ? top.title : toTitleCase(query),
      imageUrl:
        typeof top.thumbnail === "string" ? top.thumbnail : offers.find((o) => o.image)?.image ?? null,
      price: extractPrice(top),
      currency: cur,
      retailer: top.source ?? hostName(url),
      upc: null,
    },
    offers,
  };
}

// ── helpers ──────────────────────────────────────────────────────────────────

// Shape SerpApi shopping_results into our MatchedOffer list (shared by
// matchOffers and resolveAndMatch). Drops rows with no parseable price.
function offersFromResults(items: any[], cur: string): MatchedOffer[] {
  return items
    .map((i) => ({ i, price: extractPrice(i) }))
    .filter((x): x is { i: any; price: number } => x.price != null)
    .map(({ i, price }) => ({
      retailer: i.source ?? "Store",
      url: i.product_link ?? i.link ?? "",
      price,
      // Prices are in the `gl` country's currency, so label them as requested.
      currency: cur,
      // Google Shopping only lists buyable offers; treat them as in stock.
      inStock: true,
      shipping: parseShipping(i.delivery),
      image: typeof i.thumbnail === "string" ? i.thumbnail : null,
      title: typeof i.title === "string" ? i.title : null,
    }));
}

// SerpApi gives both `extracted_price` (numeric) and `price` ("$92.00"). Prefer
// the numeric one; fall back to parsing the string.
function extractPrice(i: any): number | null {
  if (typeof i?.extracted_price === "number") return i.extracted_price;
  if (typeof i?.price === "string") {
    const m = i.price.replace(/,/g, "").match(/[\d]+(?:\.[\d]+)?/);
    if (m) return Number(m[0]);
  }
  return null;
}

// Turn a product URL into a search query by lifting its most descriptive path
// segment (the human-readable slug) and de-slugging it. e.g.
//   https://www.target.com/p/espresso-machine/-/A-123 → "espresso machine"
function queryFromUrl(url: string): string | null {
  try {
    const segments = new URL(url).pathname.split("/").filter(Boolean);
    let best = "";
    for (const seg of segments) {
      // A descriptive slug has word separators and isn't an opaque id/sku.
      if (/[-_]/.test(seg) && /[a-z]{3,}/i.test(seg) && seg.length > best.length) {
        best = seg;
      }
    }
    if (!best) return null;
    return decodeURIComponent(best)
      .replace(/\.[a-z0-9]+$/i, "") // strip a trailing extension
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return null;
  }
}

function toTitleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

// Shipping comes back as free-text ("Free delivery by Tue", "Get it today ($10)").
function parseShipping(raw: unknown): number {
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") {
    if (/free/i.test(raw)) return 0;
    const m = raw.match(/[\d]+(?:\.[\d]+)?/);
    if (m) return Number(m[0]);
  }
  return 0;
}

function hostName(url: string): string {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "").split(".")[0];
    return h.charAt(0).toUpperCase() + h.slice(1);
  } catch {
    return "Store";
  }
}
