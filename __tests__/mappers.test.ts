import {
  itemToRow,
  listToRow,
  itemPatchToRow,
  offerToRow,
  rowToAlert,
  rowToItem,
  rowToList,
  rowToOffer,
} from "@/lib/mappers";
import { Offer, Wishlist, WishlistItem } from "@/lib/types";

describe("list mappers", () => {
  const list: Wishlist = {
    id: "l1",
    name: "Tech",
    color: "#5b5bf0",
    createdAt: "2026-01-01T00:00:00.000Z",
    sortOrder: 5,
    isShared: true,
    shareSlug: "abc123",
    parentId: null,
  };

  it("round-trips list <-> row", () => {
    const row = listToRow(list, "user-1");
    expect(row.user_id).toBe("user-1");
    expect(row.is_shared).toBe(true);
    expect(row.share_slug).toBe("abc123");
    expect(row.parent_id).toBeNull();
    expect(rowToList(row)).toEqual(list);
  });

  it("round-trips a sublist's parentId", () => {
    const sub: Wishlist = { ...list, id: "l1a", name: "Mom", parentId: "l1" };
    const row = listToRow(sub, "user-1");
    expect(row.parent_id).toBe("l1");
    expect(rowToList(row)).toEqual(sub);
  });

  it("defaults share + parent fields when the row omits them", () => {
    const mapped = rowToList({
      id: "l2",
      name: "Home",
      color: "#10b981",
      created_at: "2026-01-01T00:00:00.000Z",
      sort_order: "3",
    });
    expect(mapped.isShared).toBe(false);
    expect(mapped.shareSlug).toBeNull();
    expect(mapped.parentId).toBeNull();
    expect(mapped.sortOrder).toBe(3);
  });
});

describe("offer mappers", () => {
  it("round-trips offer <-> row and coerces numeric strings", () => {
    const offer: Offer = {
      id: "o1",
      itemId: "i1",
      retailer: "Walmart",
      url: "https://walmart.com/p/1",
      price: 61.49,
      currency: "USD",
      inStock: true,
      shipping: 0,
      fetchedAt: "2026-01-02T00:00:00.000Z",
    };
    const row = { id: "o1", item_id: "i1", ...offerToRow(offer), price: "61.49", shipping: "0" };
    expect(rowToOffer(row)).toEqual(offer);
  });
});

describe("item mappers", () => {
  it("maps a nested item row with offers + sorted history", () => {
    const mapped = rowToItem({
      id: "i1",
      list_id: "l1",
      title: "Headphones",
      image_url: "http://img",
      source_url: "http://src",
      retailer: "Best Buy",
      upc: "700000000001",
      category: null,
      notes: null,
      target_price: "150.00",
      must_have: true,
      currency: "USD",
      saved_price: "199.99",
      created_at: "2026-01-01T00:00:00.000Z",
      sort_order: "10",
      offers: [
        { id: "o1", item_id: "i1", retailer: "BB", price: "180", currency: "USD", in_stock: true, shipping: "0", fetched_at: "x" },
      ],
      price_history: [
        { price: "190", captured_at: "2026-01-03T00:00:00.000Z" },
        { price: "200", captured_at: "2026-01-01T00:00:00.000Z" },
      ],
    });
    expect(mapped.targetPrice).toBe(150);
    expect(mapped.savedPrice).toBe(199.99);
    expect(mapped.mustHave).toBe(true);
    expect(mapped.offers).toHaveLength(1);
    // history sorted ascending by capturedAt
    expect(mapped.history.map((h) => h.price)).toEqual([200, 190]);
  });

  it("keeps null target/saved prices null", () => {
    const mapped = rowToItem({ id: "i", list_id: "l", title: "x", sort_order: 0 });
    expect(mapped.targetPrice).toBeNull();
    expect(mapped.savedPrice).toBeNull();
    expect(mapped.offers).toEqual([]);
    expect(mapped.history).toEqual([]);
  });

  it("itemToRow carries the user id and snake_case fields", () => {
    const item = { id: "i", listId: "l", title: "x", imageUrl: null, sourceUrl: null, retailer: null, upc: null, category: null, notes: null, targetPrice: 10, mustHave: false, currency: "USD", savedPrice: null, createdAt: "c", sortOrder: 1, offers: [], history: [] } as WishlistItem;
    const row = itemToRow(item, "u1");
    expect(row.user_id).toBe("u1");
    expect(row.list_id).toBe("l");
    expect(row.target_price).toBe(10);
  });
});

describe("itemPatchToRow", () => {
  it("only includes provided fields", () => {
    expect(itemPatchToRow({ mustHave: true })).toEqual({ must_have: true });
    expect(itemPatchToRow({ targetPrice: null })).toEqual({ target_price: null });
  });

  it("is empty for an empty patch", () => {
    expect(itemPatchToRow({})).toEqual({});
  });
});

describe("rowToAlert", () => {
  it("maps joined item title/image and numeric prices", () => {
    const a = rowToAlert({
      id: "a1",
      item_id: "i1",
      item_title: "Sneakers",
      image_url: "http://img",
      type: "price_drop",
      retailer: "Nike",
      old_price: "120",
      new_price: "99.99",
      currency: "USD",
      created_at: "2026-01-01T00:00:00.000Z",
      seen: false,
    });
    expect(a.itemTitle).toBe("Sneakers");
    expect(a.oldPrice).toBe(120);
    expect(a.newPrice).toBe(99.99);
  });
});
