import React, { useEffect, useRef } from "react";
import { FlatList, Image, RefreshControl, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { useStore } from "@/lib/store";
import { Alert, AlertType } from "@/lib/types";
import { money, timeAgo } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";
import { Badge, Body, Card, EmptyState, Icon, IconCircle, IconName, Loading, ScreenHeader } from "@/components/ui";
import { notifyAlert } from "@/lib/notifications";

const META: Record<
  AlertType,
  { icon: IconName; label: string; tone: "success" | "accent" | "neutral" }
> = {
  price_drop: { icon: "trending-down", label: "Price drop", tone: "success" },
  target_hit: { icon: "target", label: "Target hit", tone: "accent" },
};

export default function Deals() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { alerts, busy, ready, refreshAll, markAlertsSeen } = useStore();
  // Null until the store has hydrated: the first populated batch is existing
  // history (which must NOT each fire a notification). We baseline those ids
  // silently, then notify only for alerts that appear afterwards.
  const seenIds = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (seenIds.current === null) {
      seenIds.current = new Set(alerts.map((a) => a.id));
      return;
    }
    for (const a of alerts) {
      if (!seenIds.current.has(a.id)) {
        seenIds.current.add(a.id);
        notifyAlert(a);
      }
    }
  }, [alerts, ready]);

  // Clear the unread badge when this tab is focused.
  useFocusEffect(
    React.useCallback(() => {
      const timer = setTimeout(markAlertsSeen, 600);
      return () => clearTimeout(timer);
    }, [markAlertsSeen])
  );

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
        data={alerts}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingHorizontal: spacing.lg,
          paddingBottom: 40,
        }}
        refreshControl={
          <RefreshControl refreshing={busy} onRefresh={refreshAll} tintColor={t.accent} />
        }
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.lg }}>
            <ScreenHeader
              title="Deals"
              subtitle="Price drops and target hits across your lists. Pull to check prices now."
            />
          </View>
        }
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(index * 45).springify().damping(16)}>
            <AlertRow alert={item} />
          </Animated.View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="bell"
            title="No deals yet"
            subtitle="When a saved item drops in price or hits your target, it'll show up here."
          />
        }
      />
    </View>
  );
}

function AlertRow({ alert }: { alert: Alert }) {
  const t = useTheme();
  const meta = META[alert.type];
  const drop =
    alert.oldPrice != null ? Math.max(0, alert.oldPrice - alert.newPrice) : 0;

  return (
    <Card
      onPress={() => router.push(`/item/${alert.itemId}`)}
      style={{ flexDirection: "row", gap: spacing.md, padding: spacing.md, opacity: alert.seen ? 0.72 : 1 }}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.sm,
          backgroundColor: t.cardAlt,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {alert.imageUrl ? (
          <Image source={{ uri: alert.imageUrl }} style={{ width: "100%", height: "100%" }} />
        ) : (
          <IconCircle color={t.accentSoft} size={40}>
            <Icon name={meta.icon} size={20} color={t.accent} />
          </IconCircle>
        )}
      </View>
      <View style={{ flex: 1, gap: 4, justifyContent: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Badge label={meta.label} tone={meta.tone} iconName={meta.icon} />
          {!alert.seen ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.accent }} /> : null}
        </View>
        <Body style={{ fontWeight: "700" }} numberOfLines={1}>
          {alert.itemTitle}
        </Body>
        <Body muted style={{ fontSize: 13 }}>
          {alert.oldPrice != null ? (
            <>
              <Body muted style={{ textDecorationLine: "line-through", fontSize: 13 }}>
                {money(alert.oldPrice, alert.currency)}
              </Body>{" "}
              → <Body style={{ fontWeight: "800", color: t.success, fontSize: 13 }}>{money(alert.newPrice, alert.currency)}</Body>
              {drop > 0 ? `  (−${money(drop, alert.currency)})` : ""} · {alert.retailer}
            </>
          ) : (
            <>
              {money(alert.newPrice, alert.currency)} at {alert.retailer}
            </>
          )}
        </Body>
        <Body muted style={{ fontSize: 11 }}>
          {timeAgo(alert.createdAt)}
        </Body>
      </View>
    </Card>
  );
}
