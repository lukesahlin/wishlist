// POST { url, title?, upc? } → resolves product metadata + initial offers.
// Called by the app right after a user adds an item.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { matchOffers, resolveAndMatch } from "../_shared/apify.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { url, title, upc, itemId, currency } = await req.json();
    const cur = (currency ?? "USD");

    // One SerpApi call. With a URL, resolveAndMatch returns the canonical product
    // (title + image) and its offers together; otherwise search by title/upc and
    // synthesize the product record from the top offer.
    let resolved;
    let offers;
    if (url) {
      ({ resolved, offers } = await resolveAndMatch(url, currency));
    } else {
      offers = await matchOffers({ upc, title, currency });
      const top = offers[0];
      resolved = top
        ? { title: top.title ?? title ?? "Saved item", imageUrl: top.image ?? null, price: top.price, currency: cur, retailer: top.retailer, upc: upc ?? null }
        : { title: title ?? "Saved item", imageUrl: null, price: null, currency: cur, retailer: "Store", upc: upc ?? null };
    }

    // If an itemId is supplied, persist offers + first history point.
    if (itemId) {
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );
      if (offers.length) {
        await supabase.from("offers").insert(
          offers.map((o) => ({ item_id: itemId, ...toRow(o) })),
        );
        const best = cheapest(offers);
        await supabase.from("price_history").insert({
          item_id: itemId,
          price: best.price + best.shipping,
        });
      }
    }

    return Response.json({ resolved, offers }, { headers: cors });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500, headers: cors });
  }
});

function toRow(o: any) {
  return {
    retailer: o.retailer,
    url: o.url,
    price: o.price,
    currency: o.currency,
    in_stock: o.inStock,
    shipping: o.shipping,
  };
}

function cheapest(offers: any[]) {
  const pool = offers.filter((o) => o.inStock);
  const arr = pool.length ? pool : offers;
  return arr.reduce((b, o) => (o.price + o.shipping < b.price + b.shipping ? o : b));
}
