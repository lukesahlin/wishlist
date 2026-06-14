// Scheduled by pg_cron (see 0002_cron.sql). For every tracked item it re-prices
// across stores, appends price history, and raises + pushes alerts on drops.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { matchOffers, MatchedOffer } from "../_shared/apify.ts";

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: items, error } = await supabase
    .from("items")
    .select("id, user_id, title, image_url, upc, source_url, target_price, currency");
  if (error) return Response.json({ error: error.message }, { status: 500 });

  // Batch every user's profile up front (alert sensitivity + push token) so we
  // don't make two profile round-trips per item inside the loop (N+1).
  const userIds = [...new Set((items ?? []).map((i) => i.user_id))];
  const profiles = new Map<string, { sensitivity: number; pushToken: string | null }>();
  if (userIds.length) {
    const { data: rows } = await supabase
      .from("profiles")
      .select("id, alert_sensitivity, push_token")
      .in("id", userIds);
    for (const p of rows ?? []) {
      profiles.set(p.id, {
        sensitivity: Number(p.alert_sensitivity ?? 0),
        pushToken: p.push_token ?? null,
      });
    }
  }

  let checked = 0;
  let alertsRaised = 0;

  for (const item of items ?? []) {
    // Previous cheapest total from the most recent history point.
    const { data: lastPoint } = await supabase
      .from("price_history")
      .select("price")
      .eq("item_id", item.id)
      .order("captured_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const prevTotal: number | null = lastPoint?.price ?? null;

    let offers: MatchedOffer[];
    try {
      offers = await matchOffers({
        upc: item.upc,
        title: item.title,
        url: item.source_url,
        currency: item.currency,
      });
    } catch {
      continue;
    }
    if (!offers.length) continue;
    checked++;

    // Backfill a product image from the offer thumbnails if the item has none.
    const image = offers.find((o) => o.image)?.image ?? null;
    if (image && !item.image_url) {
      await supabase.from("items").update({ image_url: image }).eq("id", item.id);
    }

    // Replace this item's offers with the fresh snapshot.
    await supabase.from("offers").delete().eq("item_id", item.id);
    await supabase.from("offers").insert(
      offers.map((o) => ({
        item_id: item.id,
        retailer: o.retailer,
        url: o.url,
        price: o.price,
        currency: o.currency,
        in_stock: o.inStock,
        shipping: o.shipping,
      })),
    );

    const best = cheapest(offers);
    const newTotal = best.price + best.shipping;
    await supabase.from("price_history").insert({ item_id: item.id, price: newTotal });

    // Per-user alert sensitivity: a drop only counts if it clears the threshold.
    const profile = profiles.get(item.user_id);
    const sensitivity = profile?.sensitivity ?? 0;

    const newAlerts: { type: string; reason: string }[] = [];
    if (prevTotal != null) {
      const threshold = prevTotal * (1 - sensitivity / 100) - 0.01;
      if (newTotal <= threshold) newAlerts.push({ type: "price_drop", reason: "drop" });
    }
    if (item.target_price != null && newTotal <= Number(item.target_price)) {
      newAlerts.push({ type: "target_hit", reason: "target" });
    }

    for (const a of newAlerts) {
      await supabase.from("alerts").insert({
        item_id: item.id,
        user_id: item.user_id,
        type: a.type,
        retailer: best.retailer,
        old_price: prevTotal,
        new_price: newTotal,
        currency: item.currency,
      });
      alertsRaised++;
      await pushToUser(profile?.pushToken ?? null, item, a.type, prevTotal, newTotal, best.retailer);
    }
  }

  return Response.json({ checked, alertsRaised });
});

function cheapest(offers: MatchedOffer[]): MatchedOffer {
  const pool = offers.filter((o) => o.inStock);
  const arr = pool.length ? pool : offers;
  return arr.reduce((b, o) => (o.price + o.shipping < b.price + b.shipping ? o : b));
}

async function pushToUser(
  token: string | null,
  item: { title: string; currency: string },
  type: string,
  oldPrice: number | null,
  newPrice: number,
  retailer: string,
) {
  if (!token) return;

  const title = type === "target_hit" ? `🎯 Target hit: ${item.title}` : `📉 Price drop: ${item.title}`;
  const body = oldPrice != null
    ? `Now ${fmt(newPrice, item.currency)} at ${retailer} (was ${fmt(oldPrice, item.currency)})`
    : `Now ${fmt(newPrice, item.currency)} at ${retailer}`;

  await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to: token, title, body, sound: "default", channelId: "deals" }),
  });
}

function fmt(n: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n);
  } catch {
    return `$${n.toFixed(2)}`;
  }
}
