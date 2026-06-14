import { cheapestOffer, potentialSavings, totalCost, Offer, WishlistItem } from "@/lib/types";

function offer(partial: Partial<Offer>): Offer {
  return {
    id: partial.id ?? "o",
    itemId: "i",
    retailer: partial.retailer ?? "Store",
    url: "",
    price: partial.price ?? 0,
    currency: "USD",
    inStock: partial.inStock ?? true,
    shipping: partial.shipping ?? 0,
    fetchedAt: new Date().toISOString(),
  };
}

function item(offers: Offer[]): WishlistItem {
  return {
    id: "i",
    listId: "l",
    title: "Thing",
    imageUrl: null,
    sourceUrl: null,
    retailer: null,
    upc: null,
    category: null,
    notes: null,
    targetPrice: null,
    mustHave: false,
    currency: "USD",
    savedPrice: null,
    createdAt: new Date().toISOString(),
    sortOrder: 0,
    offers,
    history: [],
  };
}

describe("totalCost", () => {
  it("adds price and shipping", () => {
    expect(totalCost(offer({ price: 50, shipping: 7 }))).toBe(57);
  });
});

describe("cheapestOffer", () => {
  it("returns null when there are no offers", () => {
    expect(cheapestOffer(item([]))).toBeNull();
  });

  it("picks the lowest total among in-stock offers", () => {
    const best = offer({ id: "best", price: 40, shipping: 5 }); // 45
    const pricey = offer({ id: "pricey", price: 30, shipping: 20 }); // 50
    expect(cheapestOffer(item([pricey, best]))?.id).toBe("best");
  });

  it("ignores out-of-stock offers when an in-stock one exists", () => {
    const cheapOos = offer({ id: "oos", price: 10, inStock: false });
    const inStock = offer({ id: "ok", price: 30 });
    expect(cheapestOffer(item([cheapOos, inStock]))?.id).toBe("ok");
  });

  it("falls back to out-of-stock offers when nothing is in stock", () => {
    const oosA = offer({ id: "a", price: 99, inStock: false });
    const oosB = offer({ id: "b", price: 40, inStock: false });
    expect(cheapestOffer(item([oosA, oosB]))?.id).toBe("b");
  });
});

describe("potentialSavings", () => {
  it("is zero with fewer than two in-stock offers", () => {
    expect(potentialSavings(item([offer({ price: 10 })]))).toBe(0);
  });

  it("is the spread between cheapest and priciest in-stock totals", () => {
    const items = item([
      offer({ price: 20, shipping: 0 }), // 20
      offer({ price: 50, shipping: 5 }), // 55
    ]);
    expect(potentialSavings(items)).toBe(35);
  });
});
