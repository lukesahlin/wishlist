import React, { useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { Wishlist } from "@/lib/types";
import { money } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";
import {
  Badge,
  Body,
  Button,
  Card,
  EmptyState,
  H2,
  Icon,
  IconCircle,
  Loading,
  ModalSheet,
  Monogram,
  ScreenHeader,
} from "@/components/ui";

export default function ListsHome() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { lists, topLevelLists, items, aggregateItemCount, sublistsFor, totalSavings, createList, busy, refreshAll, ready } = useStore();
  const { configured, signOut } = useAuth();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <Loading />
      </View>
    );
  }

  const onCreate = () => {
    if (!newName.trim()) return;
    const list = createList(newName);
    setNewName("");
    setShowCreate(false);
    router.push(`/list/${list.id}`);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <FlatList
        data={topLevelLists}
        keyExtractor={(l) => l.id}
        numColumns={2}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingHorizontal: spacing.lg,
          paddingBottom: 120,
        }}
        columnWrapperStyle={{ gap: spacing.md }}
        refreshControl={
          <RefreshControl refreshing={busy} onRefresh={refreshAll} tintColor={t.accent} />
        }
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.lg }}>
            <ScreenHeader
              brand
              title="Snag"
              subtitle={`${items.length} items watched across ${lists.length} lists`}
              right={
                configured ? (
                  <Pressable
                    onPress={signOut}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Sign out"
                  >
                    <Body muted style={{ fontWeight: "700" }}>
                      Sign out
                    </Body>
                  </Pressable>
                ) : null
              }
            />
            <SavingsBanner savings={totalSavings} />
          </View>
        }
        renderItem={({ item, index }) => (
          <Animated.View style={{ flex: 1 }} entering={FadeInDown.delay(index * 55).springify().damping(16)}>
            <ListCard
              list={item}
              count={aggregateItemCount(item.id)}
              sublistCount={sublistsFor(item.id).length}
            />
          </Animated.View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="shopping-bag"
            title="No lists yet"
            subtitle="Create your first wishlist, then add items by sharing a link from any store."
          />
        }
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      />

      {/* Floating actions — the tab bar already sits below this scene and handles
          the home-indicator inset, so a small gap above it is all we need. */}
      <View
        style={{
          position: "absolute",
          left: spacing.lg,
          right: spacing.lg,
          bottom: spacing.md,
          flexDirection: "row",
          gap: spacing.md,
        }}
      >
        <Button
          title="New list"
          variant="secondary"
          iconName="folder-plus"
          onPress={() => setShowCreate(true)}
          style={{ flex: 1 }}
        />
        <Button title="Add item" iconName="plus" onPress={() => router.push("/add")} style={{ flex: 1.3 }} />
      </View>

      <ModalSheet visible={showCreate} onClose={() => setShowCreate(false)}>
        <H2>New wishlist</H2>
        <TextInput
          value={newName}
          onChangeText={setNewName}
          placeholder="e.g. Birthday, Tech, Home…"
          placeholderTextColor={t.textMuted}
          autoFocus
          onSubmitEditing={onCreate}
          style={{
            backgroundColor: t.cardAlt,
            color: t.text,
            borderRadius: radius.sm,
            padding: spacing.md,
            fontSize: 16,
          }}
        />
        <Button title="Create" onPress={onCreate} />
      </ModalSheet>
    </View>
  );
}

function SavingsBanner({ savings }: { savings: number }) {
  const t = useTheme();
  if (savings <= 0) return null;
  return (
    <Animated.View
      entering={FadeInDown.springify().damping(16)}
      style={{
        marginTop: spacing.lg,
        backgroundColor: t.successSoft,
        borderRadius: radius.md,
        padding: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
      }}
    >
      <IconCircle color={t.success} size={44}>
        <Icon name="trending-down" size={22} color="#fff" />
      </IconCircle>
      <View style={{ flex: 1 }}>
        <Body style={{ color: t.success, fontWeight: "800", fontSize: 18 }}>
          {money(savings)} saved
        </Body>
        <Body muted style={{ fontSize: 13 }}>
          vs. the price when you saved these items
        </Body>
      </View>
    </Animated.View>
  );
}

function ListCard({
  list,
  count,
  sublistCount,
}: {
  list: Wishlist;
  count: number;
  sublistCount: number;
}) {
  return (
    <Card
      onPress={() => router.push(`/list/${list.id}`)}
      style={{ flex: 1, padding: spacing.lg, gap: spacing.md, minHeight: 150 }}
    >
      <Monogram name={list.name} color={list.color} size={48} />
      <View style={{ flex: 1, justifyContent: "flex-end", gap: spacing.sm }}>
        <Body style={{ fontWeight: "700", fontSize: 16 }} numberOfLines={1}>
          {list.name}
        </Body>
        <Body muted style={{ fontSize: 13 }}>
          {count} {count === 1 ? "item" : "items"}
        </Body>
        {sublistCount > 0 ? (
          <Badge
            label={`${sublistCount} ${sublistCount === 1 ? "list" : "lists"}`}
            tone="accent"
            iconName="layers"
          />
        ) : null}
      </View>
    </Card>
  );
}
