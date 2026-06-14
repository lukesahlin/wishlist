import React, { useRef } from "react";
import { Image, View } from "react-native";
import { router } from "expo-router";
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import { cheapestOffer, potentialSavings, WishlistItem } from "@/lib/types";
import { useStore } from "@/lib/store";
import { money } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";
import { Badge, Body, Card, Icon } from "@/components/ui";

/**
 * A wishlist item row with swipe actions:
 *   • swipe LEFT  → reveals Delete (removes the item)
 *   • swipe RIGHT → reveals Bought (toggles the purchased state)
 * Tapping the card still opens the item detail.
 */
export function ItemCard({ item }: { item: WishlistItem }) {
  const t = useTheme();
  const { deleteItem, togglePurchased } = useStore();
  const swipeRef = useRef<SwipeableMethods>(null);

  // Right-side action (revealed by swiping left): delete.
  const renderRightActions = () => (
    <View
      style={{
        width: 92,
        backgroundColor: t.rose,
        alignItems: "center",
        justifyContent: "center",
        borderTopRightRadius: radius.md,
        borderBottomRightRadius: radius.md,
      }}
    >
      <Icon name="trash-2" size={22} color="#fff" />
      <Body style={{ color: "#fff", fontWeight: "700", fontSize: 12, marginTop: 4 }}>Delete</Body>
    </View>
  );

  // Left-side action (revealed by swiping right): mark bought / undo.
  const renderLeftActions = () => (
    <View
      style={{
        width: 110,
        backgroundColor: t.success,
        alignItems: "center",
        justifyContent: "center",
        borderTopLeftRadius: radius.md,
        borderBottomLeftRadius: radius.md,
      }}
    >
      <Icon name={item.purchased ? "rotate-ccw" : "check-circle"} size={22} color="#fff" />
      <Body style={{ color: "#fff", fontWeight: "700", fontSize: 12, marginTop: 4 }}>
        {item.purchased ? "Undo" : "Bought"}
      </Body>
    </View>
  );

  const onOpen = (direction: "left" | "right") => {
    if (direction === "right") {
      // Right actions opened → delete. The row is removed from the list.
      deleteItem(item.id);
    } else {
      // Left actions opened → toggle purchased, then snap the card back.
      togglePurchased(item.id);
      swipeRef.current?.close();
    }
  };

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      friction={2}
      leftThreshold={48}
      rightThreshold={48}
      overshootLeft={false}
      overshootRight={false}
      renderRightActions={renderRightActions}
      renderLeftActions={renderLeftActions}
      onSwipeableOpen={onOpen}
    >
      <CardBody item={item} />
    </ReanimatedSwipeable>
  );
}

function CardBody({ item }: { item: WishlistItem }) {
  const t = useTheme();
  const best = cheapestOffer(item);
  const savings = potentialSavings(item);
  const target = item.targetPrice;
  const bestTotal = best ? best.price + best.shipping : null;
  const targetHit = target != null && bestTotal != null && bestTotal <= target;

  return (
    <Card
      onPress={() => router.push(`/item/${item.id}`)}
      style={{
        flexDirection: "row",
        gap: spacing.md,
        padding: spacing.md,
        opacity: item.purchased ? 0.6 : 1,
      }}
    >
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: radius.sm,
          backgroundColor: t.cardAlt,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={{ width: "100%", height: "100%" }} />
        ) : (
          <Icon name="image" size={26} color={t.textMuted} />
        )}
      </View>

      <View style={{ flex: 1, gap: 6, justifyContent: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {item.purchased ? (
            <Icon name="check-circle" size={14} color={t.success} />
          ) : item.mustHave ? (
            <Icon name="star" size={14} color={t.amber} />
          ) : null}
          <Body
            style={{
              fontWeight: "700",
              fontSize: 15,
              flex: 1,
              textDecorationLine: item.purchased ? "line-through" : "none",
              color: item.purchased ? t.textMuted : t.text,
            }}
            numberOfLines={2}
          >
            {item.title}
          </Body>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Body style={{ fontWeight: "800", fontSize: 17, color: t.text }}>
            {money(bestTotal, item.currency)}
          </Body>
          {best ? (
            <Body muted style={{ fontSize: 12 }}>
              at {best.retailer}
            </Body>
          ) : null}
        </View>

        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          {item.purchased ? (
            <Badge label="Purchased" tone="success" iconName="check-circle" />
          ) : targetHit ? (
            <Badge label="Target hit" tone="success" iconName="target" />
          ) : savings > 0 ? (
            <Badge label={`Save ${money(savings, item.currency)} vs priciest`} tone="success" />
          ) : null}
          {best && !best.inStock ? <Badge label="Out of stock" tone="danger" /> : null}
        </View>
      </View>
    </Card>
  );
}
