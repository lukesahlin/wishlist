import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert as RNAlert,
  Image,
  Linking,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useStore } from "@/lib/store";
import { cheapestOffer, Offer, totalCost } from "@/lib/types";
import { money, timeAgo } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";
import {
  Badge,
  Body,
  Button,
  Card,
  EmptyState,
  H2,
  Icon,
  PressableScale,
} from "@/components/ui";
import { Sparkline } from "@/components/Sparkline";

export default function ItemDetail() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    getItem,
    deleteItem,
    refreshItem,
    setTargetPrice,
    toggleMustHave,
    togglePurchased,
    busy,
    resolvingIds,
  } = useStore();
  const item = getItem(id!);
  const pricing = !!id && !!resolvingIds[id];
  const [targetInput, setTargetInput] = useState(item?.targetPrice != null ? String(item.targetPrice) : "");

  if (!item) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, justifyContent: "center" }}>
        <EmptyState icon="search" title="Item not found" />
      </View>
    );
  }

  const best = cheapestOffer(item);
  const offers = [...item.offers].sort((a, b) => totalCost(a) - totalCost(b));
  const low = item.history.length ? Math.min(...item.history.map((h) => h.price)) : null;

  const confirmDelete = () => {
    RNAlert.alert("Remove item?", item.title, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          deleteItem(item.id);
          router.back();
        },
      },
    ]);
  };

  const saveTarget = () => {
    const n = parseFloat(targetInput.replace(/[^0-9.]/g, ""));
    setTargetPrice(item.id, isNaN(n) ? null : n);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{ paddingBottom: 60 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <Stack.Screen
        options={{
          title: "",
          headerRight: () => (
            <View style={{ flexDirection: "row", gap: spacing.lg }}>
              <PressableScale
                onPress={() => togglePurchased(item.id)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={item.purchased ? "Mark as not purchased" : "Mark as purchased"}
              >
                <Icon name="check-circle" size={20} color={item.purchased ? t.success : t.textMuted} />
              </PressableScale>
              <PressableScale
                onPress={() => toggleMustHave(item.id)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={item.mustHave ? "Remove must-have" : "Mark as must-have"}
              >
                <Icon name="star" size={20} color={item.mustHave ? t.amber : t.textMuted} />
              </PressableScale>
              <PressableScale
                onPress={confirmDelete}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Remove item"
              >
                <Icon name="trash-2" size={20} color={t.rose} />
              </PressableScale>
            </View>
          ),
        }}
      />

      <View style={{ padding: spacing.lg, gap: spacing.lg }}>
        {/* Hero */}
        <Animated.View
          entering={FadeInDown.springify().damping(16)}
          style={{ flexDirection: "row", gap: spacing.lg }}
        >
          <View
            style={{
              width: 96,
              height: 96,
              borderRadius: radius.md,
              overflow: "hidden",
              backgroundColor: t.cardAlt,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {item.imageUrl ? (
              <Image source={{ uri: item.imageUrl }} style={{ width: "100%", height: "100%" }} />
            ) : (
              <Icon name="image" size={34} color={t.textMuted} />
            )}
          </View>
          <View style={{ flex: 1, justifyContent: "center", gap: 6 }}>
            <H2>{item.title}</H2>
            {best ? (
              <Body muted>
                Best: <Body style={{ fontWeight: "800", color: t.text }}>{money(totalCost(best), item.currency)}</Body> at {best.retailer}
              </Body>
            ) : null}
            {item.purchased ? (
              <View style={{ alignItems: "flex-start" }}>
                <Badge label="Purchased" tone="success" iconName="check-circle" />
              </View>
            ) : null}
          </View>
        </Animated.View>

        {/* Price history */}
        {item.history.length > 1 ? (
          <Animated.View entering={FadeInDown.delay(60).springify().damping(16)}>
            <Card style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <H2>Price history</H2>
                {low != null ? <Badge label={`Low ${money(low, item.currency)}`} tone="success" /> : null}
              </View>
              <Sparkline data={item.history} />
              <Body muted style={{ fontSize: 12 }}>
                Tracking the cheapest in-stock total over time.
              </Body>
            </Card>
          </Animated.View>
        ) : null}

        {/* Where to buy */}
        <Animated.View entering={FadeInDown.delay(120).springify().damping(16)} style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <H2>Where to buy</H2>
            <PressableScale
              onPress={() => refreshItem(item.id)}
              hitSlop={8}
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Icon name="refresh-cw" size={15} color={t.accent} />
              <Body style={{ color: t.accent, fontWeight: "700" }}>{busy ? "Refreshing…" : "Refresh"}</Body>
            </PressableScale>
          </View>
          {offers.length === 0 ? (
            pricing ? (
              <Card style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <ActivityIndicator color={t.accent} />
                <Body muted>Comparing prices across stores…</Body>
              </Card>
            ) : (
              <Card>
                <Body muted>No offers found yet. Tap Refresh to check again.</Body>
              </Card>
            )
          ) : (
            offers.map((o, i) => (
              <OfferRow key={o.id} offer={o} cheapest={i === 0 && o.inStock} currency={item.currency} />
            ))
          )}
        </Animated.View>

        {/* Target price */}
        <Animated.View entering={FadeInDown.delay(180).springify().damping(16)}>
          <Card style={{ gap: spacing.md }}>
            <H2>Alert me when it drops</H2>
            <Body muted style={{ fontSize: 13 }}>
              We'll notify you when the best total falls to or below your target.
            </Body>
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <TextInput
                value={targetInput}
                onChangeText={setTargetInput}
                placeholder="Target price"
                placeholderTextColor={t.textMuted}
                keyboardType="decimal-pad"
                style={{
                  flex: 1,
                  backgroundColor: t.cardAlt,
                  color: t.text,
                  borderRadius: radius.sm,
                  padding: spacing.md,
                  fontSize: 16,
                }}
              />
              <Button title="Set" onPress={saveTarget} style={{ paddingHorizontal: spacing.xl }} />
            </View>
            {item.targetPrice != null ? (
              <Badge label={`Watching for ≤ ${money(item.targetPrice, item.currency)}`} tone="accent" />
            ) : null}
          </Card>
        </Animated.View>

        {item.sourceUrl ? (
          <Button
            title="Open original listing"
            variant="ghost"
            iconName="external-link"
            onPress={() => Linking.openURL(item.sourceUrl!)}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

function OfferRow({ offer, cheapest, currency }: { offer: Offer; cheapest: boolean; currency: string }) {
  const t = useTheme();
  return (
    <Card
      onPress={() => offer.url && Linking.openURL(offer.url)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.md,
        borderColor: cheapest ? t.success : t.border,
        borderWidth: cheapest ? 1.5 : undefined,
      }}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Body style={{ fontWeight: "700", fontSize: 15 }}>{offer.retailer}</Body>
          {cheapest ? <Badge label="Cheapest" tone="success" /> : null}
          {!offer.inStock ? <Badge label="Out of stock" tone="danger" /> : null}
        </View>
        <Body muted style={{ fontSize: 12 }}>
          {offer.shipping > 0 ? `+ ${money(offer.shipping, currency)} shipping` : "Free shipping"} · {timeAgo(offer.fetchedAt)}
        </Body>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Body style={{ fontWeight: "800", fontSize: 17 }}>{money(offer.price + offer.shipping, currency)}</Body>
      </View>
    </Card>
  );
}
