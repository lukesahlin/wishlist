import React from "react";
import { FlatList, View } from "react-native";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "@/lib/store";
import { cheapestOffer } from "@/lib/types";
import { money } from "@/lib/format";
import { usePreferences } from "@/lib/prefs";
import { spacing, useTheme } from "@/lib/theme";
import { EmptyState, Loading, ScreenHeader } from "@/components/ui";
import { ItemCard } from "@/components/ItemCard";

export default function Purchased() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { purchasedItems, ready } = useStore();
  const { currency } = usePreferences();

  // Rough total of what these cost (cheapest tracked total, else the saved price).
  const total = purchasedItems.reduce((sum, i) => {
    const best = cheapestOffer(i);
    const value = best ? best.price + best.shipping : i.savedPrice ?? 0;
    return sum + value;
  }, 0);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <Loading />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <FlatList
        data={purchasedItems}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingHorizontal: spacing.lg,
          paddingBottom: 40,
        }}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.lg }}>
            <ScreenHeader
              title="Purchased"
              subtitle={
                purchasedItems.length === 0
                  ? "Items you mark as bought land here."
                  : `${purchasedItems.length} ${purchasedItems.length === 1 ? "item" : "items"} bought · ${money(total, currency)} total`
              }
            />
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
            icon="check-circle"
            title="Nothing bought yet"
            subtitle="Swipe an item right (or use the check in its detail) to mark it as purchased."
          />
        }
      />
    </View>
  );
}
