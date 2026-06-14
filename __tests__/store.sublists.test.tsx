import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AuthProvider } from "@/lib/auth";
import { PreferencesProvider } from "@/lib/prefs";
import { StoreProvider, useStore } from "@/lib/store";

// Renders the real provider stack. With no Supabase env vars configured the
// store hydrates empty (no demo seed), so each test builds its own fixtures.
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

describe("store sublists", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("the store starts empty (no demo seed)", async () => {
    const store = await mountStore();
    expect(store.current.lists).toHaveLength(0);
    expect(store.current.items).toHaveLength(0);
  });

  it("createList(name, parentId) nests a sublist excluded from topLevelLists", async () => {
    const store = await mountStore();
    let parentId = "";
    let subId = "";
    act(() => {
      parentId = store.current.createList("Gifts").id;
    });
    act(() => {
      subId = store.current.createList("For Mom", parentId).id;
    });
    await waitFor(() =>
      expect(store.current.sublistsFor(parentId).map((s) => s.id)).toContain(subId)
    );
    // A sublist is never a top-level list; its parent is.
    expect(store.current.topLevelLists.some((l) => l.id === subId)).toBe(false);
    expect(store.current.topLevelLists.some((l) => l.id === parentId)).toBe(true);
  });

  it("aggregateItemCount sums direct + sublist items", async () => {
    const store = await mountStore();
    let parentId = "";
    let subId = "";
    act(() => {
      parentId = store.current.createList("Gifts").id;
    });
    act(() => {
      subId = store.current.createList("For Mom", parentId).id;
    });
    await act(async () => {
      await store.current.addItem({ listId: parentId, title: "Direct item", matchNow: false });
      await store.current.addItem({ listId: subId, title: "Sub item 1", matchNow: false });
      await store.current.addItem({ listId: subId, title: "Sub item 2", matchNow: false });
    });
    await waitFor(() => expect(store.current.itemsForList(subId)).toHaveLength(2));

    const direct = store.current.itemsForList(parentId).length;
    const inSub = store.current.itemsForList(subId).length;
    expect(direct).toBe(1);
    expect(inSub).toBe(2);
    // itemsForList stays DIRECT-only; aggregate adds the sublist's items.
    expect(store.current.aggregateItemCount(parentId)).toBe(direct + inSub);
  });

  it("togglePurchased flips an item's purchased flag", async () => {
    const store = await mountStore();
    let listId = "";
    act(() => {
      listId = store.current.createList("Gifts").id;
    });
    let itemId = "";
    await act(async () => {
      const it = await store.current.addItem({ listId, title: "Gift", matchNow: false });
      itemId = it.id;
    });
    expect(store.current.getItem(itemId)?.purchased).toBe(false);

    act(() => store.current.togglePurchased(itemId));
    await waitFor(() => expect(store.current.getItem(itemId)?.purchased).toBe(true));

    act(() => store.current.togglePurchased(itemId));
    await waitFor(() => expect(store.current.getItem(itemId)?.purchased).toBe(false));
  });

  it("deleteList(parent) cascades to sublists and their items", async () => {
    const store = await mountStore();
    let parentId = "";
    let subId = "";
    act(() => {
      parentId = store.current.createList("Gifts").id;
    });
    act(() => {
      subId = store.current.createList("For Mom", parentId).id;
    });
    await act(async () => {
      await store.current.addItem({ listId: subId, title: "Sub item", matchNow: false });
    });
    await waitFor(() => expect(store.current.itemsForList(subId)).toHaveLength(1));

    act(() => {
      store.current.deleteList(parentId);
    });

    await waitFor(() => {
      expect(store.current.lists.some((l) => l.id === parentId)).toBe(false);
      expect(store.current.lists.some((l) => l.id === subId)).toBe(false);
    });
    expect(store.current.sublistsFor(parentId)).toHaveLength(0);
    expect(store.current.itemsForList(subId)).toHaveLength(0);
  });
});
