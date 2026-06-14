export function money(amount: number | null | undefined, currency = "USD"): string {
  if (amount == null) return "—";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

// Skip generic path segments that never describe the product itself.
const URL_TITLE_SKIP = new Set([
  "dp", "gp", "p", "ip", "pd", "site", "product", "products", "item", "items",
  "sku", "buy", "shop", "store", "category", "ref", "www", "the", "and", "for",
]);

/**
 * Best-effort product title from a URL slug, e.g.
 *   https://www.target.com/p/espresso-machine → "Espresso Machine"
 * Only considers "sluggy" segments (containing a separator, or all letters) so
 * an opaque ASIN/SKU like B0BDHB9Y8H is ignored rather than turned into junk.
 * Picks the segment with the most word-like tokens (so a descriptive slug beats
 * a short one), keeps alphabetic runs of 3+ letters, title-cases them. Returns
 * null when nothing readable is found (caller falls back).
 */
export function titleFromUrl(url: string): string | null {
  try {
    const segments = new URL(url).pathname.split("/").filter(Boolean);
    let best: string[] = [];
    for (const seg of segments) {
      if (URL_TITLE_SKIP.has(seg.toLowerCase())) continue;
      const looksSluggy = /[-_]/.test(seg) || /^[a-z]+$/i.test(seg);
      if (!looksSluggy) continue;
      const words = (seg.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(
        (w) => !URL_TITLE_SKIP.has(w)
      );
      if (words.length > best.length) best = words;
    }
    if (best.length === 0) return null;
    return best
      .slice(0, 5)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  } catch {
    return null;
  }
}

export function retailerFromUrl(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const base = host.split(".")[0];
    return base.charAt(0).toUpperCase() + base.slice(1);
  } catch {
    return "Store";
  }
}

export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return new Date(iso).toLocaleDateString();
}
