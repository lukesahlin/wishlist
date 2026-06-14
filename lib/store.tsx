import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { priceProvider } from "@/lib/priceProvider";
import {
  Alert,
  cheapestOffer,
  Offer,
  PricePoint,
  Wishlist,
  WishlistItem,
} from "@/lib/types";
import { listColors } from "@/lib/theme";
import { retailerFromUrl, titleFromUrl } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { usePreferences } from "@/lib/prefs";
import * as sync from "@/lib/sync";

const STORAGE_KEY = "snag.state.v1";

interface PersistedState {
  lists: Wishlist[];
  items: WishlistItem[];
  alerts: Alert[];
}

/** RFC4122 v4 — valid for Postgres uuid columns and unique enough on-device. */
export function uid(_prefix?: string): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface StoreValue extends PersistedState {
  ready: boolean;
  busy: boolean;
  /** Item ids whose live prices are currently being fetched in the background. */
  resolvingIds: Record<string, boolean>;
  totalSavings: number;
  unseenAlerts: number;
  purchasedItems: WishlistItem[];
  topLevelLists: Wishlist[];
  createList: (name: string, parentId?: string | null) => Wishlist;
  renameList: (id: string, name: string) => void;
  deleteList: (id: string) => void;
  toggleShare: (id: string) => Wishlist | undefined;
  sublistsFor: (parentId: string) => Wishlist[];
  itemsForList: (listId: string) => WishlistItem[];
  aggregateItemCount: (listId: string) => number;
  getItem: (id: string) => WishlistItem | undefined;
  addItem: (input: AddItemInput) => Promise<WishlistItem>;
  updateItem: (id: string, patch: Partial<WishlistItem>) => void;
  deleteItem: (id: string) => void;
  setTargetPrice: (id: string, target: number | null) => void;
  toggleMustHave: (id: string) => void;
  togglePurchased: (id: string) => void;
  refreshItem: (id: string) => Promise<void>;
  refreshAll: () => Promise<void>;
  markAlertsSeen: () => void;
}

export interface AddItemInput {
  listId: string;
  sourceUrl?: string | null;
  upc?: string | null;
  title?: string;
  currency?: string;
  matchNow?: boolean;
}

/** URL-safe slug for a publicly shareable list link. */
export function shareSlug(): string {
  return Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 6);
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [lists, setLists] = useState<Wishlist[]>([]);
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  // Item ids whose live prices are being fetched in the background, so screens
  // can show a "comparing prices…" state instead of an empty offers list.
  const [resolvingIds, setResolvingIds] = useState<Record<string, boolean>>({});
  const hydrated = useRef(false);

  // Mirror the latest lists/items so callbacks can read current state
  // synchronously — without listing it as a dependency (which would recreate the
  // callbacks on every change) and without relying on React's functional-updater
  // running eagerly (it doesn't when another update on the same hook is pending).
  const listsRef = useRef(lists);
  useEffect(() => {
    listsRef.current = lists;
  }, [lists]);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const { userId } = useAuth();
  const userIdRef = useRef<string | null>(userId);
  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  const { alertSensitivity } = usePreferences();
  const sensitivityRef = useRef(alertSensitivity);
  useEffect(() => {
    sensitivityRef.current = alertSensitivity;
  }, [alertSensitivity]);

  // Fire-and-forget a Supabase write when signed in; no-op in local/demo mode.
  // Returns a promise that settles when the write finishes (always resolves, even
  // on error), so callers can chain dependent writes deterministically.
  const pushRemote = useCallback(
    (fn: (uid: string) => Promise<unknown>): Promise<void> => {
      const uidNow = userIdRef.current;
      if (isSupabaseConfigured && uidNow) {
        return Promise.resolve(fn(uidNow)).then(
          () => undefined,
          (e) => {
            console.warn("[sync]", e);
          }
        );
      }
      return Promise.resolve();
    },
    []
  );

  // Hydrate: from Supabase when signed in, otherwise from local storage / seed.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      hydrated.current = false;
      setReady(false);
      try {
        if (isSupabaseConfigured) {
          if (!userId) {
            // Signed out — show nothing until the user authenticates.
            if (!cancelled) {
              setLists([]);
              setItems([]);
              setAlerts([]);
            }
          } else {
            const data = await sync.loadAll();
            if (!cancelled) {
              setLists(data.lists);
              setItems(data.items);
              setAlerts(data.alerts);
            }
          }
        } else {
          const raw = await AsyncStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as PersistedState;
            if (!cancelled) {
              setLists(parsed.lists ?? []);
              setItems(parsed.items ?? []);
              setAlerts(parsed.alerts ?? []);
            }
          }
          // No stored data → start empty. (We no longer seed demo lists/items.)
        }
      } catch (e) {
        console.warn("[store] hydrate failed", e);
      } finally {
        hydrated.current = true;
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Persist the whole blob locally — only in local/demo mode. With Supabase,
  // writes happen per-action via pushRemote so this stays off.
  useEffect(() => {
    if (!hydrated.current || isSupabaseConfigured) return;
    AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ lists, items, alerts } satisfies PersistedState)
    ).catch(() => {});
  }, [lists, items, alerts]);

  const createList = useCallback((name: string, parentId: string | null = null): Wishlist => {
    const list: Wishlist = {
      id: uid("list"),
      name: name.trim() || "New list",
      color: listColors[Math.floor(Math.random() * listColors.length)],
      createdAt: new Date().toISOString(),
      sortOrder: Date.now(),
      isShared: false,
      shareSlug: null,
      parentId,
    };
    setLists((prev) => [...prev, list]);
    pushRemote((uidNow) => sync.upsertList(list, uidNow));
    return list;
  }, [pushRemote]);

  const renameList = useCallback((id: string, name: string) => {
    const cleaned = name.trim();
    setLists((prev) =>
      prev.map((l) => (l.id === id ? { ...l, name: cleaned || l.name } : l))
    );
    if (cleaned) pushRemote(() => sync.patchList(id, { name: cleaned }));
  }, [pushRemote]);

  const deleteList = useCallback((id: string) => {
    // Also drop any child sublists and their items locally. Remote relies on the
    // parent_id FK cascade (deleting the parent row removes children + items).
    setLists((prev) => {
      const childIds = prev.filter((l) => l.parentId === id).map((l) => l.id);
      const removed = new Set([id, ...childIds]);
      setItems((items) => items.filter((i) => !removed.has(i.listId)));
      return prev.filter((l) => !removed.has(l.id));
    });
    pushRemote(() => sync.deleteList(id));
  }, [pushRemote]);

  const toggleShare = useCallback((id: string): Wishlist | undefined => {
    // Compute the result from current state up front so the return value (used by
    // the share button to get the slug) is always correct, not dependent on when
    // React runs the updater.
    const current = listsRef.current.find((l) => l.id === id);
    if (!current) return undefined;
    const isShared = !current.isShared;
    // Turning sharing off keeps the slug so re-sharing yields the same gift link.
    const slug = isShared ? current.shareSlug ?? shareSlug() : current.shareSlug;
    const result: Wishlist = { ...current, isShared, shareSlug: slug };
    setLists((prev) => prev.map((l) => (l.id === id ? result : l)));
    pushRemote(() => sync.setListShare(result.id, result.isShared, result.shareSlug));
    return result;
  }, [pushRemote]);

  const itemsForList = useCallback(
    (listId: string) =>
      items
        .filter((i) => i.listId === listId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [items]
  );

  const sublistsFor = useCallback(
    (parentId: string) =>
      lists
        .filter((l) => l.parentId === parentId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [lists]
  );

  // Direct items in this list plus items in its (one-level) sublists. Used for
  // grid/header counts; itemsForList still returns DIRECT items only.
  const aggregateItemCount = useCallback(
    (listId: string) => {
      const childIds = new Set(lists.filter((l) => l.parentId === listId).map((l) => l.id));
      return items.filter((i) => i.listId === listId || childIds.has(i.listId)).length;
    },
    [lists, items]
  );

  const getItem = useCallback((id: string) => items.find((i) => i.id === id), [items]);

  const addItem = useCallback(async (input: AddItemInput): Promise<WishlistItem> => {
    // Save the item immediately with a title derived from the URL — no network in
    // the critical path, so the "Add" button never waits on the price backend
    // (a live scrape takes several seconds). Prices are fetched in the background
    // below and patched into the item when they arrive.
    const id = uid("item");
    const item: WishlistItem = {
      id,
      listId: input.listId,
      title:
        input.title ||
        (input.sourceUrl ? titleFromUrl(input.sourceUrl) : null) ||
        "Saved item",
      imageUrl: null,
      sourceUrl: input.sourceUrl ?? null,
      retailer: input.sourceUrl ? retailerFromUrl(input.sourceUrl) : null,
      upc: input.upc ?? null,
      category: null,
      notes: null,
      targetPrice: null,
      mustHave: false,
      purchased: false,
      currency: input.currency ?? "USD",
      savedPrice: null,
      createdAt: new Date().toISOString(),
      sortOrder: Date.now(),
      offers: [],
      history: [],
    };
    setItems((prev) => [item, ...prev]);
    // Keep the insert promise so the background offers write can chain off it —
    // offers reference item_id, so they must land after the item row exists.
    const insertDone = pushRemote((uidNow) => sync.insertItemFull(item, uidNow));

    // Background price lookup — deliberately not awaited. When offers come back we
    // patch the item in place (local + remote); failures degrade to no offers.
    const willPrice =
      input.matchNow !== false && Boolean(input.sourceUrl || input.title || input.upc);
    if (willPrice) {
      setResolvingIds((prev) => ({ ...prev, [id]: true }));
      void (async () => {
        try {
          const matched = await priceProvider.matchOffers({
            upc: input.upc,
            title: item.title,
            url: input.sourceUrl,
            currency: item.currency,
          });
          if (!matched.length) return;
          const offers: Offer[] = matched.map((m) => ({
            id: uid("offer"),
            itemId: id,
            retailer: m.retailer,
            url: m.url,
            price: m.price,
            currency: m.currency,
            inStock: m.inStock,
            shipping: m.shipping,
            fetchedAt: new Date().toISOString(),
          }));
          // Source the canonical name + image from the cheapest matched offer (the
          // one we surface as "best"), falling back to any result that has them.
          const bestMatched = matched.reduce((b, m) =>
            m.price + m.shipping < b.price + b.shipping ? m : b
          );
          const total = bestMatched.price + bestMatched.shipping;
          const point: PricePoint = { price: total, capturedAt: new Date().toISOString() };
          const foundImage = bestMatched.image || matched.find((m) => m.image)?.image || null;
          // Correct the name from the live result — but never override a title the
          // user typed themselves (the add screen passes input.title in that case).
          const userTitled = Boolean(input.title && input.title.trim());
          const canonicalTitle = bestMatched.title || matched.find((m) => m.title)?.title || null;
          const nextTitle = !userTitled && canonicalTitle ? canonicalTitle : item.title;
          setItems((prev) =>
            prev.map((i) =>
              i.id === id
                ? {
                    ...i,
                    title: nextTitle,
                    offers,
                    savedPrice: i.savedPrice ?? total,
                    imageUrl: i.imageUrl ?? foundImage,
                    history: [point],
                  }
                : i
            )
          );
          const nextImage = item.imageUrl ?? foundImage;
          const enriched: WishlistItem = {
            ...item,
            title: nextTitle,
            offers,
            savedPrice: total,
            imageUrl: nextImage,
            history: [point],
          };
          const patch: Partial<WishlistItem> = { savedPrice: total, imageUrl: nextImage };
          if (nextTitle !== item.title) patch.title = nextTitle;
          pushRemote(() =>
            insertDone.then(() =>
              Promise.all([sync.replaceOffers(enriched), sync.patchItem(id, patch)])
            )
          );
        } catch (e) {
          console.warn("background price lookup failed:", e);
        } finally {
          setResolvingIds((prev) => {
            const next = { ...prev };
            delete next[id];
            return next;
          });
        }
      })();
    }
    return item;
  }, [pushRemote]);

  const updateItem = useCallback((id: string, patch: Partial<WishlistItem>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    pushRemote(() => sync.patchItem(id, patch));
  }, [pushRemote]);

  const deleteItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    pushRemote(() => sync.deleteItem(id));
  }, [pushRemote]);

  const setTargetPrice = useCallback((id: string, target: number | null) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, targetPrice: target } : i)));
    pushRemote(() => sync.patchItem(id, { targetPrice: target }));
  }, [pushRemote]);

  const toggleMustHave = useCallback((id: string) => {
    const current = itemsRef.current.find((i) => i.id === id);
    if (!current) return;
    const next = !current.mustHave;
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, mustHave: next } : i)));
    pushRemote(() => sync.patchItem(id, { mustHave: next }));
  }, [pushRemote]);

  const togglePurchased = useCallback((id: string) => {
    const current = itemsRef.current.find((i) => i.id === id);
    if (!current) return;
    const next = !current.purchased;
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, purchased: next } : i)));
    pushRemote(() => sync.patchItem(id, { purchased: next }));
  }, [pushRemote]);

  const applyRefresh = useCallback(
    async (item: WishlistItem): Promise<{ item: WishlistItem; alerts: Alert[] }> => {
      const matched = await priceProvider.matchOffers({
        upc: item.upc,
        title: item.title,
        url: item.sourceUrl,
        currency: item.currency,
      });
      const prevBest = cheapestOffer(item);
      const offers: Offer[] = matched.map((m) => ({
        id: uid("offer"),
        itemId: item.id,
        retailer: m.retailer,
        url: m.url,
        price: m.price,
        currency: m.currency,
        inStock: m.inStock,
        shipping: m.shipping,
        fetchedAt: new Date().toISOString(),
      }));
      const bestMatched = matched.length
        ? matched.reduce((b, m) => (m.price + m.shipping < b.price + b.shipping ? m : b))
        : null;
      const foundImage = bestMatched?.image || matched.find((m) => m.image)?.image || null;
      // Self-heal a placeholder name (item saved before its first price lookup
      // returned offers) with the canonical product title; keep any real name.
      const canonicalTitle = bestMatched?.title || matched.find((m) => m.title)?.title || null;
      const isPlaceholder = !item.title || item.title === "Saved item";
      const nextTitle = isPlaceholder && canonicalTitle ? canonicalTitle : item.title;
      const updated: WishlistItem = {
        ...item,
        title: nextTitle,
        offers,
        imageUrl: item.imageUrl ?? foundImage,
      };
      const newBest = cheapestOffer(updated);
      const newAlerts: Alert[] = [];
      if (newBest) {
        const newTotal = newBest.price + newBest.shipping;
        updated.history = [
          ...item.history,
          { price: newTotal, capturedAt: new Date().toISOString() },
        ].slice(-60);
        const prevTotal = prevBest ? prevBest.price + prevBest.shipping : null;
        const dropThreshold =
          prevTotal != null ? prevTotal * (1 - sensitivityRef.current / 100) - 0.01 : null;
        if (prevTotal != null && dropThreshold != null && newTotal <= dropThreshold) {
          newAlerts.push(
            makeAlert(updated, "price_drop", newBest.retailer, prevTotal, newTotal)
          );
        }
        if (item.targetPrice != null && newTotal <= item.targetPrice) {
          newAlerts.push(
            makeAlert(updated, "target_hit", newBest.retailer, prevTotal, newTotal)
          );
        }
      }
      return { item: updated, alerts: newAlerts };
    },
    []
  );

  const refreshItem = useCallback(
    async (id: string) => {
      const current = items.find((i) => i.id === id);
      if (!current) return;
      setBusy(true);
      try {
        const { item, alerts: a } = await applyRefresh(current);
        setItems((prev) => prev.map((i) => (i.id === id ? item : i)));
        if (a.length) setAlerts((prev) => [...a, ...prev]);
        const patch: Partial<WishlistItem> = {};
        if (item.imageUrl !== current.imageUrl) patch.imageUrl = item.imageUrl;
        if (item.title !== current.title) patch.title = item.title;
        pushRemote((uidNow) =>
          Promise.all([
            sync.replaceOffers(item),
            sync.insertAlerts(a, uidNow),
            ...(Object.keys(patch).length ? [sync.patchItem(id, patch)] : []),
          ])
        );
      } finally {
        setBusy(false);
      }
    },
    [items, applyRefresh, pushRemote]
  );

  const refreshAll = useCallback(async () => {
    setBusy(true);
    try {
      const before = new Map(items.map((i) => [i.id, i]));
      const results = await Promise.all(items.map((i) => applyRefresh(i)));
      setItems(results.map((r) => r.item));
      const fresh = results.flatMap((r) => r.alerts);
      if (fresh.length) setAlerts((prev) => [...fresh, ...prev]);
      pushRemote((uidNow) =>
        Promise.all([
          ...results.map((r) => sync.replaceOffers(r.item)),
          ...results.flatMap((r) => {
            const orig = before.get(r.item.id);
            const patch: Partial<WishlistItem> = {};
            if (orig && r.item.imageUrl !== orig.imageUrl) patch.imageUrl = r.item.imageUrl;
            if (orig && r.item.title !== orig.title) patch.title = r.item.title;
            return Object.keys(patch).length ? [sync.patchItem(r.item.id, patch)] : [];
          }),
          sync.insertAlerts(fresh, uidNow),
        ])
      );
    } finally {
      setBusy(false);
    }
  }, [items, applyRefresh, pushRemote]);

  const markAlertsSeen = useCallback(() => {
    setAlerts((prev) => prev.map((a) => ({ ...a, seen: true })));
    pushRemote((uidNow) => sync.markAlertsSeen(uidNow));
  }, [pushRemote]);

  const totalSavings = useMemo(
    () =>
      items.reduce((sum, i) => {
        const best = cheapestOffer(i);
        if (!best || i.savedPrice == null) return sum;
        const diff = i.savedPrice - (best.price + best.shipping);
        return diff > 0 ? sum + diff : sum;
      }, 0),
    [items]
  );

  const unseenAlerts = useMemo(() => alerts.filter((a) => !a.seen).length, [alerts]);

  // All items the user has marked bought, newest first — powers the Purchased tab.
  const purchasedItems = useMemo(
    () =>
      items
        .filter((i) => i.purchased)
        .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [items]
  );

  const sortedLists = useMemo(
    () => [...lists].sort((a, b) => a.sortOrder - b.sortOrder),
    [lists]
  );
  const topLevelLists = useMemo(
    () => sortedLists.filter((l) => l.parentId == null),
    [sortedLists]
  );

  const value: StoreValue = {
    lists: sortedLists,
    items,
    alerts,
    ready,
    busy,
    resolvingIds,
    totalSavings,
    unseenAlerts,
    purchasedItems,
    topLevelLists,
    createList,
    renameList,
    deleteList,
    toggleShare,
    sublistsFor,
    itemsForList,
    aggregateItemCount,
    getItem,
    addItem,
    updateItem,
    deleteItem,
    setTargetPrice,
    toggleMustHave,
    togglePurchased,
    refreshItem,
    refreshAll,
    markAlertsSeen,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}

function makeAlert(
  item: WishlistItem,
  type: Alert["type"],
  retailer: string,
  oldPrice: number | null,
  newPrice: number
): Alert {
  return {
    id: uid("alert"),
    itemId: item.id,
    itemTitle: item.title,
    imageUrl: item.imageUrl,
    type,
    retailer,
    oldPrice,
    newPrice,
    currency: item.currency,
    createdAt: new Date().toISOString(),
    seen: false,
  };
}

