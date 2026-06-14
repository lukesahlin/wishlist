import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AuthProvider } from "@/lib/auth";
import { PreferencesProvider } from "@/lib/prefs";
import { StoreProvider, useStore } from "@/lib/store";

// Real provider stack, no Supabase env → local (demo) mode. Mirrors the setup in
// store.sublists.test.tsx so sharing is exercised through the actual store.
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

// Replicates the lookup the read-only share page uses (app/share/[slug].tsx):
//   store.lists.find((l) => l.shareSlug === slug && l.isShared)
function findShared(lists: { shareSlug: string | null; isShared: boolean; id: string }[], slug: string) {
  return lists.find((l) => l.shareSlug === slug && l.isShared);
}

describe("store sharing", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("toggleShare turns a list shared and mints a slug", async () => {
    const store = await mountStore();
    let listId = "";
    act(() => {
      listId = store.current.createList("Gifts").id;
    });

    let shared: ReturnType<typeof store.current.toggleShare>;
    act(() => {
      shared = store.current.toggleShare(listId);
    });

    expect(shared!.isShared).toBe(true);
    expect(shared!.shareSlug).toMatch(/^[a-z0-9]+$/);

    await waitFor(() => {
      const l = store.current.lists.find((x) => x.id === listId)!;
      expect(l.isShared).toBe(true);
      expect(l.shareSlug).toBe(shared!.shareSlug);
    });
  });

  it("the share-page lookup resolves a shared list by slug, and stops when unshared", async () => {
    const store = await mountStore();
    let listId = "";
    act(() => {
      listId = store.current.createList("Birthday").id;
    });

    let slug = "";
    act(() => {
      slug = store.current.toggleShare(listId)!.shareSlug!;
    });
    await waitFor(() => expect(findShared(store.current.lists, slug)?.id).toBe(listId));

    // Turn sharing off — the public lookup must no longer resolve.
    act(() => {
      store.current.toggleShare(listId);
    });
    await waitFor(() => expect(findShared(store.current.lists, slug)).toBeUndefined());
  });

  it("re-sharing reuses the original slug (stable gift links)", async () => {
    const store = await mountStore();
    let listId = "";
    act(() => {
      listId = store.current.createList("Tech").id;
    });

    let firstSlug = "";
    act(() => {
      firstSlug = store.current.toggleShare(listId)!.shareSlug!;
    });
    act(() => {
      store.current.toggleShare(listId); // off (slug retained)
    });

    let reShared: ReturnType<typeof store.current.toggleShare>;
    act(() => {
      reShared = store.current.toggleShare(listId); // on again
    });

    expect(reShared!.isShared).toBe(true);
    expect(reShared!.shareSlug).toBe(firstSlug);
  });

  it("a shared parent exposes its sublist items for the gift view", async () => {
    const store = await mountStore();
    let parentId = "";
    let subId = "";
    act(() => {
      parentId = store.current.createList("Holiday").id;
    });
    act(() => {
      subId = store.current.createList("For Dad", parentId).id;
    });
    await act(async () => {
      await store.current.addItem({ listId: parentId, title: "Direct gift", matchNow: false });
      await store.current.addItem({ listId: subId, title: "Sub gift", matchNow: false });
    });

    let slug = "";
    act(() => {
      slug = store.current.toggleShare(parentId)!.shareSlug!;
    });

    // The share page composes: parent + its direct items + each sublist's items.
    const shared = findShared(store.current.lists, slug);
    expect(shared?.id).toBe(parentId);
    expect(store.current.itemsForList(parentId).map((i) => i.title)).toEqual(["Direct gift"]);
    const subs = store.current.sublistsFor(parentId);
    expect(subs.map((s) => s.id)).toContain(subId);
    expect(store.current.itemsForList(subId).map((i) => i.title)).toEqual(["Sub gift"]);
  });
});
