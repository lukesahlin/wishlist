import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AuthProvider } from "@/lib/auth";
import { PreferencesProvider } from "@/lib/prefs";
import { StoreProvider, useStore } from "@/lib/store";
import { priceProvider } from "@/lib/priceProvider";

// Mock the price provider so we can feed deterministic cross-store offers and
// assert how the store adopts the canonical name + image from them.
jest.mock("@/lib/priceProvider", () => ({
  priceProvider: { matchOffers: jest.fn(), resolveFromUrl: jest.fn() },
  isLivePricing: false,
}));

const mockMatch = priceProvider.matchOffers as jest.Mock;

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>
    <PreferencesProvider>
      <StoreProvider>{children}</StoreProvider>
    </PreferencesProvider>
  </AuthProvider>
);

async function mountStore() {
  const { result } = renderHook(() => useStore(), { wrapper });
  await waitFor(() => expect(result.current.ready).toBe(true));
  return result;
}

async function addList(store: Awaited<ReturnType<typeof mountStore>>) {
  let listId = "";
  act(() => {
    listId = store.current.createList("Tech").id;
  });
  return listId;
}

describe("store pricing — name + image adoption", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockMatch.mockReset();
  });

  it("adopts the cheapest offer's canonical title + image when no title was typed", async () => {
    mockMatch.mockResolvedValue([
      { retailer: "Walmart", url: "w", price: 90, currency: "USD", inStock: true, shipping: 0, image: "img-walmart", title: "Sony WH-1000XM5 Headphones" },
      { retailer: "Target", url: "t", price: 80, currency: "USD", inStock: true, shipping: 0, image: "img-target", title: "Sony WH-1000XM5 Wireless" },
    ]);
    const store = await mountStore();
    const listId = await addList(store);

    let itemId = "";
    await act(async () => {
      const it = await store.current.addItem({
        listId,
        sourceUrl: "https://www.amazon.com/dp/B09XS7JWHH", // opaque slug → bad guess
        currency: "USD",
      });
      itemId = it.id;
    });

    await waitFor(() => {
      const it = store.current.getItem(itemId)!;
      expect(it.offers).toHaveLength(2);
      // Cheapest is Target (80) → its title + image win.
      expect(it.title).toBe("Sony WH-1000XM5 Wireless");
      expect(it.imageUrl).toBe("img-target");
      expect(it.savedPrice).toBe(80);
    });
  });

  it("never overrides a title the user typed, but still adopts the image", async () => {
    mockMatch.mockResolvedValue([
      { retailer: "Walmart", url: "w", price: 90, currency: "USD", inStock: true, shipping: 0, image: "img-walmart", title: "Canonical Product Name" },
    ]);
    const store = await mountStore();
    const listId = await addList(store);

    let itemId = "";
    await act(async () => {
      const it = await store.current.addItem({
        listId,
        title: "Mom's birthday gift",
        sourceUrl: "https://store.example/p/thing",
        currency: "USD",
      });
      itemId = it.id;
    });

    await waitFor(() => {
      const it = store.current.getItem(itemId)!;
      expect(it.title).toBe("Mom's birthday gift");
      expect(it.imageUrl).toBe("img-walmart");
    });
  });

  it("keeps the placeholder gracefully when no offers come back", async () => {
    mockMatch.mockResolvedValue([]);
    const store = await mountStore();
    const listId = await addList(store);

    let itemId = "";
    await act(async () => {
      const it = await store.current.addItem({ listId, title: "Mystery box", currency: "USD" });
      itemId = it.id;
    });

    // Give the background lookup a tick to settle.
    await waitFor(() => expect(mockMatch).toHaveBeenCalled());
    const it = store.current.getItem(itemId)!;
    expect(it.title).toBe("Mystery box");
    expect(it.offers).toEqual([]);
  });
});
