// POST { upc?, title?, url? } → live multi-store offers (no persistence).
// Used by the app's "Where to buy" / refresh action.
import { matchOffers, debugRunActor } from "../_shared/apify.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { upc, title, url, currency, debug } = await req.json();
    // Debug passthrough: returns the raw dataset so we can see the provider's
    // exact output keys when wiring up a new source. Not used by the app.
    if (debug) {
      const raw = await debugRunActor(title || upc || url || "wireless headphones");
      return Response.json({ raw }, { headers: cors });
    }
    const offers = await matchOffers({ upc, title, url, currency });
    return Response.json({ offers }, { headers: cors });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500, headers: cors });
  }
});
