// Pure row <-> domain-type mappers for the Supabase tables in
// supabase/migrations/0001_init.sql. Kept free of any supabase import so they
// can be unit-tested in isolation; lib/sync.ts composes them with the client.
import { Alert, Offer, PricePoint, Wishlist, WishlistItem } from "@/lib/types";

// ── row → type ───────────────────────────────────────────────────────────────
export function rowToList(r: any): Wishlist {
  return {
    id: r.id,
    name: r.name,
    color: r.color,
    createdAt: r.created_at,
    sortOrder: Number(r.sort_order),
    isShared: r.is_shared ?? false,
    shareSlug: r.share_slug ?? null,
    parentId: r.parent_id ?? null,
  };
}

export function rowToOffer(r: any): Offer {
  return {
    id: r.id,
    itemId: r.item_id,
    retailer: r.retailer,
    url: r.url ?? "",
    price: Number(r.price),
    currency: r.currency,
    inStock: r.in_stock,
    shipping: Number(r.shipping),
    fetchedAt: r.fetched_at,
  };
}

export function rowToHistory(r: any): PricePoint {
  return { price: Number(r.price), capturedAt: r.captured_at };
}

export function rowToItem(r: any): WishlistItem {
  return {
    id: r.id,
    listId: r.list_id,
    title: r.title,
    imageUrl: r.image_url,
    sourceUrl: r.source_url,
    retailer: r.retailer,
    upc: r.upc,
    category: r.category,
    notes: r.notes,
    targetPrice: r.target_price != null ? Number(r.target_price) : null,
    mustHave: r.must_have,
    purchased: r.purchased ?? false,
    currency: r.currency,
    savedPrice: r.saved_price != null ? Number(r.saved_price) : null,
    createdAt: r.created_at,
    sortOrder: Number(r.sort_order),
    offers: (r.offers ?? []).map(rowToOffer),
    history: (r.price_history ?? [])
      .map(rowToHistory)
      .sort((a: PricePoint, b: PricePoint) => +new Date(a.capturedAt) - +new Date(b.capturedAt)),
  };
}

export function rowToAlert(r: any): Alert {
  return {
    id: r.id,
    itemId: r.item_id,
    itemTitle: r.item_title ?? "",
    imageUrl: r.image_url ?? null,
    type: r.type,
    retailer: r.retailer,
    oldPrice: r.old_price != null ? Number(r.old_price) : null,
    newPrice: Number(r.new_price),
    currency: r.currency,
    createdAt: r.created_at,
    seen: r.seen,
  };
}

// ── type → row ───────────────────────────────────────────────────────────────
export function listToRow(l: Wishlist, userId: string) {
  return {
    id: l.id,
    user_id: userId,
    name: l.name,
    color: l.color,
    sort_order: l.sortOrder,
    is_shared: l.isShared,
    share_slug: l.shareSlug,
    parent_id: l.parentId,
    created_at: l.createdAt,
  };
}

export function itemToRow(i: WishlistItem, userId: string) {
  return {
    id: i.id,
    list_id: i.listId,
    user_id: userId,
    title: i.title,
    image_url: i.imageUrl,
    source_url: i.sourceUrl,
    retailer: i.retailer,
    upc: i.upc,
    category: i.category,
    notes: i.notes,
    target_price: i.targetPrice,
    must_have: i.mustHave,
    purchased: i.purchased,
    currency: i.currency,
    saved_price: i.savedPrice,
    sort_order: i.sortOrder,
    created_at: i.createdAt,
  };
}

export function offerToRow(o: Offer) {
  return {
    item_id: o.itemId,
    retailer: o.retailer,
    url: o.url,
    price: o.price,
    currency: o.currency,
    in_stock: o.inStock,
    shipping: o.shipping,
    fetched_at: o.fetchedAt,
  };
}

// Only the fields the app actually edits in place.
export function itemPatchToRow(patch: Partial<WishlistItem>) {
  const row: Record<string, unknown> = {};
  if ("title" in patch) row.title = patch.title;
  if ("notes" in patch) row.notes = patch.notes;
  if ("category" in patch) row.category = patch.category;
  if ("imageUrl" in patch) row.image_url = patch.imageUrl;
  if ("targetPrice" in patch) row.target_price = patch.targetPrice;
  if ("mustHave" in patch) row.must_have = patch.mustHave;
  if ("purchased" in patch) row.purchased = patch.purchased;
  if ("savedPrice" in patch) row.saved_price = patch.savedPrice;
  return row;
}
