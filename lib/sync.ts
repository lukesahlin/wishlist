// Supabase persistence: maps domain types (lib/types.ts) <-> table rows
// (supabase/migrations/0001_init.sql) and provides write-through CRUD.
// Only used when Supabase is configured AND a user is signed in; otherwise the
// store falls back to local AsyncStorage.
import { supabase } from "@/lib/supabase";
import { Alert, Wishlist, WishlistItem } from "@/lib/types";
import {
  itemToRow,
  listToRow,
  itemPatchToRow,
  offerToRow,
  rowToAlert,
  rowToItem,
  rowToList,
} from "@/lib/mappers";

function sb() {
  if (!supabase) throw new Error("Supabase not configured");
  return supabase;
}

// ── reads ────────────────────────────────────────────────────────────────────
export async function loadAll(): Promise<{
  lists: Wishlist[];
  items: WishlistItem[];
  alerts: Alert[];
}> {
  const [lists, items, alerts] = await Promise.all([
    sb().from("lists").select("*").order("sort_order", { ascending: true }),
    sb()
      .from("items")
      .select("*, offers(*), price_history(*)")
      .order("sort_order", { ascending: false }),
    sb().from("alerts").select("*, items(title, image_url)").order("created_at", { ascending: false }),
  ]);
  if (lists.error) throw lists.error;
  if (items.error) throw items.error;
  if (alerts.error) throw alerts.error;
  return {
    lists: (lists.data ?? []).map(rowToList),
    items: (items.data ?? []).map(rowToItem),
    alerts: (alerts.data ?? []).map((r) =>
      rowToAlert({ ...r, item_title: r.items?.title, image_url: r.items?.image_url })
    ),
  };
}

// ── writes (fire-and-forget from the store; errors are logged) ───────────────
export async function upsertList(list: Wishlist, userId: string) {
  await sb().from("lists").upsert(listToRow(list, userId));
}

export async function patchList(id: string, fields: Partial<Pick<Wishlist, "name">>) {
  await sb().from("lists").update(fields).eq("id", id);
}

export async function deleteList(id: string) {
  await sb().from("lists").delete().eq("id", id);
}

export async function setListShare(id: string, isShared: boolean, shareSlug: string | null) {
  await sb().from("lists").update({ is_shared: isShared, share_slug: shareSlug }).eq("id", id);
}

/** A shared parent list plus its (one-level) sublists, for the read-only page. */
export interface SharedListData {
  list: Wishlist;
  items: WishlistItem[];
  sublists: { list: Wishlist; items: WishlistItem[] }[];
}

/** Public read of a shared list by its slug (used by the read-only share page). */
export async function loadSharedList(slug: string): Promise<SharedListData | null> {
  const listRes = await sb().from("lists").select("*").eq("share_slug", slug).eq("is_shared", true).single();
  if (listRes.error || !listRes.data) return null;
  const parentId = listRes.data.id;

  // Parent's direct items and the child sublist rows, in parallel.
  const [itemsRes, subsRes] = await Promise.all([
    sb()
      .from("items")
      .select("*, offers(*), price_history(*)")
      .eq("list_id", parentId)
      .order("sort_order", { ascending: false }),
    sb()
      .from("lists")
      .select("*")
      .eq("parent_id", parentId)
      .order("sort_order", { ascending: true }),
  ]);
  if (itemsRes.error) throw itemsRes.error;
  if (subsRes.error) throw subsRes.error;

  // Fetch every sublist's items in one query, then group by list_id.
  const subRows = subsRes.data ?? [];
  const byList = new Map<string, WishlistItem[]>();
  if (subRows.length) {
    const subItemsRes = await sb()
      .from("items")
      .select("*, offers(*), price_history(*)")
      .in("list_id", subRows.map((r) => r.id))
      .order("sort_order", { ascending: false });
    if (subItemsRes.error) throw subItemsRes.error;
    for (const row of subItemsRes.data ?? []) {
      const it = rowToItem(row);
      const arr = byList.get(it.listId) ?? [];
      arr.push(it);
      byList.set(it.listId, arr);
    }
  }

  return {
    list: rowToList(listRes.data),
    items: (itemsRes.data ?? []).map(rowToItem),
    sublists: subRows.map((r) => ({ list: rowToList(r), items: byList.get(r.id) ?? [] })),
  };
}

export async function insertItemFull(item: WishlistItem, userId: string) {
  await sb().from("items").insert(itemToRow(item, userId));
  if (item.offers.length) await sb().from("offers").insert(item.offers.map(offerToRow));
  if (item.history.length) {
    await sb()
      .from("price_history")
      .insert(item.history.map((h) => ({ item_id: item.id, price: h.price, captured_at: h.capturedAt })));
  }
}

export async function patchItem(id: string, patch: Partial<WishlistItem>) {
  await sb().from("items").update(itemPatchToRow(patch)).eq("id", id);
}

export async function deleteItem(id: string) {
  await sb().from("items").delete().eq("id", id);
}

/** Replace an item's offers and append the latest history point (used on refresh). */
export async function replaceOffers(item: WishlistItem) {
  await sb().from("offers").delete().eq("item_id", item.id);
  if (item.offers.length) await sb().from("offers").insert(item.offers.map(offerToRow));
  const last = item.history[item.history.length - 1];
  if (last) await sb().from("price_history").insert({ item_id: item.id, price: last.price, captured_at: last.capturedAt });
}

export async function insertAlerts(alerts: Alert[], userId: string) {
  if (!alerts.length) return;
  await sb()
    .from("alerts")
    .insert(
      alerts.map((a) => ({
        id: a.id,
        item_id: a.itemId,
        user_id: userId,
        type: a.type,
        retailer: a.retailer,
        old_price: a.oldPrice,
        new_price: a.newPrice,
        currency: a.currency,
        seen: a.seen,
        created_at: a.createdAt,
      }))
    );
}

export async function markAlertsSeen(userId: string) {
  await sb().from("alerts").update({ seen: true }).eq("user_id", userId).eq("seen", false);
}

export async function savePushToken(userId: string, token: string) {
  await sb().from("profiles").upsert({ id: userId, push_token: token });
}
