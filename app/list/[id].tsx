import React, { useMemo, useState } from "react";
import { Alert as RNAlert, FlatList, Share, TextInput, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Linking from "expo-linking";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useStore } from "@/lib/store";
import { cheapestOffer, potentialSavings, Wishlist, WishlistItem } from "@/lib/types";
import { radius, spacing, useTheme } from "@/lib/theme";
import { Body, Button, Card, EmptyState, H1, H2, Icon, ModalSheet, Monogram, PressableScale } from "@/components/ui";
import { ItemCard } from "@/components/ItemCard";

type SortKey = "recent" | "cheapest" | "musthave";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "recent", label: "Recent" },
  { key: "cheapest", label: "Cheapest" },
  { key: "musthave", label: "Must-have" },
];

export default function ListDetail() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { lists, itemsForList, deleteList, toggleShare, sublistsFor, createList } = useStore();
  const [sort, setSort] = useState<SortKey>("recent");
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [showNewSublist, setShowNewSublist] = useState(false);
  const [newSublistName, setNewSublistName] = useState("");

  const list = lists.find((l) => l.id === id);
  const raw = itemsForList(id!);
  const sublists = sublistsFor(id!);
  const parent = list?.parentId ? lists.find((l) => l.id === list.parentId) : undefined;

  const onCreateSublist = () => {
    if (!list) return;
    const name = newSublistName.trim();
    if (!name) return;
    const sub = createList(name, list.id);
    setNewSublistName("");
    setShowNewSublist(false);
    router.push(`/list/${sub.id}`);
  };

  const data = useMemo(() => {
    let arr = [...raw];
    if (onSaleOnly) arr = arr.filter(isOnSale);
    arr.sort((a, b) => {
      if (sort === "cheapest") return bestTotal(a) - bestTotal(b);
      if (sort === "musthave") return Number(b.mustHave) - Number(a.mustHave) || b.sortOrder - a.sortOrder;
      return b.sortOrder - a.sortOrder;
    });
    return arr;
  }, [raw, sort, onSaleOnly]);

  if (!list) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, justifyContent: "center" }}>
        <EmptyState icon="search" title="List not found" />
      </View>
    );
  }

  const onShare = async () => {
    if (!list) return;
    const updated = list.isShared ? list : toggleShare(list.id);
    const slug = updated?.shareSlug;
    if (!slug) return;
    const link = Linking.createURL(`/share/${slug}`);
    await Share.share({ message: `Check out my "${list.name}" wishlist on Snag: ${link}`, url: link });
  };

  const confirmDelete = () => {
    RNAlert.alert("Delete list?", `"${list.name}" and its items will be removed.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteList(list.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen
        options={{
          title: "",
          headerRight: () => (
            <View style={{ flexDirection: "row", gap: spacing.lg, alignItems: "center" }}>
              <PressableScale
                onPress={onShare}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={list.isShared ? "Sharing options" : "Share list"}
              >
                <Icon name={list.isShared ? "link" : "share-2"} size={20} color={t.text} />
              </PressableScale>
              <PressableScale
                onPress={confirmDelete}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Delete list"
              >
                <Icon name="trash-2" size={20} color={t.rose} />
              </PressableScale>
            </View>
          ),
        }}
      />
      <FlatList
        data={data}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 110 }}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.lg }}>
            {parent ? (
              <PressableScale
                onPress={() => router.push(`/list/${parent.id}`)}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: spacing.sm }}
              >
                <Icon name="chevron-left" size={16} color={t.textMuted} />
                <Body muted style={{ fontWeight: "700", fontSize: 13 }}>
                  in {parent.name}
                </Body>
              </PressableScale>
            ) : null}
            <Monogram name={list.name} color={list.color} size={52} />
            <H1 style={{ marginTop: spacing.md }}>{list.name}</H1>
            <Body muted style={{ marginTop: 2 }}>
              {raw.length} {raw.length === 1 ? "item" : "items"}
            </Body>

            {list.isShared ? (
              <PressableScale
                onPress={() => toggleShare(list.id)}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.sm }}
              >
                <Icon name="link" size={14} color={t.success} />
                <Body style={{ color: t.success, fontWeight: "700", fontSize: 13 }}>
                  Shared link active
                </Body>
                <Body muted style={{ fontSize: 13 }}>· Tap to stop sharing</Body>
              </PressableScale>
            ) : null}

            {/* Sublists — only top-level lists can hold sublists (one level deep). */}
            {list.parentId == null ? (
              <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Icon name="layers" size={16} color={t.textMuted} />
                    <H2>Sublists</H2>
                    {sublists.length > 0 ? (
                      <Body muted style={{ fontWeight: "700" }}>· {sublists.length}</Body>
                    ) : null}
                  </View>
                  <PressableScale
                    onPress={() => setShowNewSublist(true)}
                    style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                    hitSlop={10}
                  >
                    <Icon name="plus" size={16} color={t.accent} />
                    <Body style={{ color: t.accent, fontWeight: "700", fontSize: 13 }}>New</Body>
                  </PressableScale>
                </View>
                {sublists.map((s) => (
                  <SublistRow key={s.id} sublist={s} count={itemsForList(s.id).length} />
                ))}
              </View>
            ) : null}

            <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.xl, flexWrap: "wrap" }}>
              {SORTS.map((s) => (
                <Chip key={s.key} label={s.label} active={sort === s.key} onPress={() => setSort(s.key)} />
              ))}
              <Chip label="On sale" active={onSaleOnly} onPress={() => setOnSaleOnly((v) => !v)} />
            </View>
          </View>
        }
        renderItem={({ item, index }) => (
          <Animated.View
            layout={LinearTransition.springify().damping(18)}
            entering={FadeInDown.delay(index * 45).springify().damping(16)}
          >
            <ItemCard item={item} />
          </Animated.View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="gift"
            title={onSaleOnly ? "Nothing on sale right now" : "This list is empty"}
            subtitle={onSaleOnly ? undefined : "Add an item to start tracking prices across stores."}
          />
        }
      />

      <View
        style={{
          position: "absolute",
          left: spacing.lg,
          right: spacing.lg,
          bottom: insets.bottom + spacing.md,
        }}
      >
        <Button
          title="Add item"
          iconName="plus"
          onPress={() => router.push({ pathname: "/add", params: { listId: list.id } })}
        />
      </View>

      <ModalSheet visible={showNewSublist} onClose={() => setShowNewSublist(false)}>
        <H2>New sublist</H2>
        <Body muted style={{ fontSize: 13 }}>
          A list inside "{list.name}" — e.g. a person or occasion.
        </Body>
        <TextInput
          value={newSublistName}
          onChangeText={setNewSublistName}
          placeholder="e.g. Mom, Dad, Stocking…"
          placeholderTextColor={t.textMuted}
          autoFocus
          onSubmitEditing={onCreateSublist}
          style={{
            backgroundColor: t.cardAlt,
            color: t.text,
            borderRadius: radius.sm,
            padding: spacing.md,
            fontSize: 16,
          }}
        />
        <Button title="Create & open" onPress={onCreateSublist} />
      </ModalSheet>
    </View>
  );
}

function SublistRow({ sublist, count }: { sublist: Wishlist; count: number }) {
  const t = useTheme();
  return (
    <Card
      onPress={() => router.push(`/list/${sublist.id}`)}
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md }}
    >
      <Monogram name={sublist.name} color={sublist.color} size={38} />
      <View style={{ flex: 1 }}>
        <Body style={{ fontWeight: "700" }} numberOfLines={1}>
          {sublist.name}
        </Body>
        <Body muted style={{ fontSize: 13 }}>
          {count} {count === 1 ? "item" : "items"}
        </Body>
      </View>
      <Icon name="chevron-right" size={18} color={t.textMuted} />
    </Card>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.pill,
        backgroundColor: active ? t.accent : t.cardAlt,
      }}
    >
      <Body style={{ color: active ? "#fff" : t.textMuted, fontWeight: "700", fontSize: 13 }}>
        {label}
      </Body>
    </PressableScale>
  );
}

function bestTotal(item: WishlistItem): number {
  const b = cheapestOffer(item);
  return b ? b.price + b.shipping : Number.MAX_SAFE_INTEGER;
}

function isOnSale(item: WishlistItem): boolean {
  const b = cheapestOffer(item);
  if (!b) return false;
  const total = b.price + b.shipping;
  if (item.targetPrice != null && total <= item.targetPrice) return true;
  return potentialSavings(item) > 0;
}
