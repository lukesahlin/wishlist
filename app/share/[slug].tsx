import React, { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Image, Linking, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Stack, useLocalSearchParams } from "expo-router";
import { useStore } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase";
import * as sync from "@/lib/sync";
import { cheapestOffer, totalCost, Wishlist, WishlistItem } from "@/lib/types";
import { money } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";
import { Badge, Body, Button, Card, EmptyState, H1, H2, Icon, Monogram } from "@/components/ui";
import { Sparkline } from "@/components/Sparkline";

type Sublist = { list: Wishlist; items: WishlistItem[] };

export default function SharedList() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const store = useStore();

  const [state, setState] = useState<{
    status: "loading" | "ready" | "missing";
    list: Wishlist | null;
    items: WishlistItem[];
    sublists: Sublist[];
  }>({ status: "loading", list: null, items: [], sublists: [] });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Prefer local data (your own shared list / demo mode); fall back to the
      // public Supabase read for links opened on another device.
      const local = store.lists.find((l) => l.shareSlug === slug && l.isShared);
      if (local) {
        if (!cancelled) {
          setState({
            status: "ready",
            list: local,
            items: store.itemsForList(local.id),
            sublists: store
              .sublistsFor(local.id)
              .map((s) => ({ list: s, items: store.itemsForList(s.id) })),
          });
        }
        return;
      }
      if (isSupabaseConfigured && slug) {
        try {
          const remote = await sync.loadSharedList(slug);
          if (!cancelled) {
            setState(
              remote
                ? { status: "ready", list: remote.list, items: remote.items, sublists: remote.sublists }
                : { status: "missing", list: null, items: [], sublists: [] }
            );
          }
          return;
        } catch {
          // fall through to missing
        }
      }
      if (!cancelled) setState({ status: "missing", list: null, items: [], sublists: [] });
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, store.lists]);

  if (state.status === "loading") {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, justifyContent: "center" }}>
        <ActivityIndicator color={t.accent} />
      </View>
    );
  }

  if (state.status === "missing" || !state.list) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, justifyContent: "center" }}>
        <Stack.Screen options={{ title: "Shared list" }} />
        <EmptyState
          icon="lock"
          title="List unavailable"
          subtitle="This shared link is invalid or sharing was turned off."
        />
      </View>
    );
  }

  const list = state.list;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen options={{ title: list.name }} />
      <FlatList
        data={state.items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingHorizontal: spacing.lg,
          paddingBottom: insets.bottom + spacing.xxl,
        }}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.lg }}>
            <Monogram name={list.name} color={list.color} size={52} />
            <H1 style={{ marginTop: spacing.md }}>{list.name}</H1>
            <View style={{ marginTop: spacing.sm }}>
              <Badge label="Read-only shared list" tone="accent" />
            </View>
          </View>
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(index * 45).springify().damping(16)}>
            <SharedItem item={item} />
          </Animated.View>
        )}
        ListEmptyComponent={
          state.sublists.length === 0 ? <EmptyState icon="gift" title="No items yet" /> : null
        }
        ListFooterComponent={
          state.sublists.length > 0 ? (
            <View style={{ marginTop: state.items.length ? spacing.xl : 0, gap: spacing.xl }}>
              {state.sublists.map((sub) => (
                <View key={sub.list.id} style={{ gap: spacing.md }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                    <Monogram name={sub.list.name} color={sub.list.color} size={32} />
                    <H2>{sub.list.name}</H2>
                    <Body muted style={{ fontWeight: "700" }}>
                      · {sub.items.length}
                    </Body>
                  </View>
                  {sub.items.length === 0 ? (
                    <Body muted style={{ fontSize: 13 }}>
                      No items yet
                    </Body>
                  ) : (
                    sub.items.map((it) => <SharedItem key={it.id} item={it} />)
                  )}
                </View>
              ))}
            </View>
          ) : null
        }
      />
    </View>
  );
}

function SharedItem({ item }: { item: WishlistItem }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const best = cheapestOffer(item);
  const offers = [...item.offers].sort((a, b) => totalCost(a) - totalCost(b));
  const low = item.history.length ? Math.min(...item.history.map((h) => h.price)) : null;
  const openUrl = (url?: string | null) => {
    if (url) Linking.openURL(url).catch(() => {});
  };

  return (
    <Card onPress={() => setOpen((o) => !o)} style={{ gap: open ? spacing.md : 0 }}>
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
        {item.imageUrl ? (
          <Image
            source={{ uri: item.imageUrl }}
            style={{ width: 64, height: 64, borderRadius: radius.sm, backgroundColor: t.cardAlt }}
          />
        ) : (
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.sm,
              backgroundColor: t.cardAlt,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="image" size={24} color={t.textMuted} />
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Body style={{ fontWeight: "700" }} numberOfLines={2}>
            {item.title}
          </Body>
          {best ? (
            <Body style={{ color: t.success, fontWeight: "800" }}>
              {money(totalCost(best), item.currency)}
              <Body muted style={{ fontWeight: "600" }}>
                {" "}
                at {best.retailer}
              </Body>
            </Body>
          ) : (
            <Body muted style={{ fontSize: 13 }}>
              Price unavailable
            </Body>
          )}
        </View>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={20} color={t.textMuted} />
      </View>

      {open ? (
        <View style={{ gap: spacing.md }}>
          {item.history.length > 1 ? (
            <View style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Body muted style={{ fontWeight: "700", fontSize: 13 }}>
                  Price history
                </Body>
                {low != null ? <Badge label={`Low ${money(low, item.currency)}`} tone="success" /> : null}
              </View>
              <Sparkline data={item.history} />
            </View>
          ) : null}

          <View style={{ gap: spacing.xs }}>
            <Body muted style={{ fontWeight: "700", fontSize: 13 }}>
              Where to buy
            </Body>
            {offers.length === 0 ? (
              <Body muted style={{ fontSize: 13 }}>
                No store prices yet.
              </Body>
            ) : (
              offers.map((o, i) => (
                <View
                  key={o.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingVertical: spacing.xs,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flex: 1 }}>
                    <Body style={{ fontWeight: "600", fontSize: 14 }}>{o.retailer}</Body>
                    {i === 0 && o.inStock ? <Badge label="Cheapest" tone="success" /> : null}
                    {!o.inStock ? <Badge label="Out of stock" tone="danger" /> : null}
                  </View>
                  <Body style={{ fontWeight: "800", fontSize: 15 }}>
                    {money(totalCost(o), item.currency)}
                  </Body>
                </View>
              ))
            )}
          </View>

          {best?.url || item.sourceUrl ? (
            <Button
              title="Open listing"
              variant="secondary"
              iconName="external-link"
              onPress={() => openUrl(best?.url || item.sourceUrl)}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
