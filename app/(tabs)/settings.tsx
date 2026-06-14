import React from "react";
import { Linking, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { useAuth } from "@/lib/auth";
import {
  CURRENCIES,
  Currency,
  SENSITIVITY_OPTIONS,
  usePreferences,
} from "@/lib/prefs";
import { isLivePricing } from "@/lib/priceProvider";
import { radius, spacing, useTheme } from "@/lib/theme";
import { Body, Button, Card, H1, H2, Icon, IconName, PressableScale } from "@/components/ui";

export default function Settings() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { configured, session, signOut } = useAuth();
  const { currency, alertSensitivity, setCurrency, setAlertSensitivity } = usePreferences();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingHorizontal: spacing.lg,
        paddingBottom: insets.bottom + spacing.xxl,
        gap: spacing.lg,
      }}
    >
      <H1>Settings</H1>

      <Card style={{ gap: spacing.md }}>
        <SectionHeader icon="dollar-sign" title="Currency" />
        <Body muted style={{ fontSize: 13 }}>
          Used when saving new items and showing prices.
        </Body>
        <SegmentGrid
          options={CURRENCIES.map((c) => ({ label: c, value: c }))}
          selected={currency}
          onSelect={(v) => setCurrency(v as Currency)}
        />
      </Card>

      <Card style={{ gap: spacing.md }}>
        <SectionHeader icon="bell" title="Deal alerts" />
        <Body muted style={{ fontSize: 13 }}>
          How big a price drop must be before we notify you.
        </Body>
        <SegmentGrid
          options={SENSITIVITY_OPTIONS.map((o) => ({ label: o.label, value: String(o.value) }))}
          selected={String(alertSensitivity)}
          onSelect={(v) => setAlertSensitivity(Number(v))}
        />
      </Card>

      <Card style={{ gap: spacing.md }}>
        <SectionHeader icon="user" title="Account" />
        {configured ? (
          <>
            <Body muted style={{ fontSize: 13 }}>
              Signed in as {session?.user.email ?? "your account"}. Lists sync across your devices.
            </Body>
            <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
          </>
        ) : (
          <Body muted style={{ fontSize: 13 }}>
            Running locally on this device. Add Supabase keys to enable accounts, cloud sync, and
            live price tracking.
          </Body>
        )}
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <SectionHeader icon="info" title="About" />
        <Row label="App" value={Constants.expoConfig?.name ?? "Snag"} />
        <Row label="Version" value={Constants.expoConfig?.version ?? "1.0.0"} />
        <Row label="Price data" value={isLivePricing ? "Live" : "Off"} />
        <PressableScale onPress={() => Linking.openURL("https://expo.dev")}>
          <Body style={{ color: t.accent, fontWeight: "700", marginTop: spacing.xs }}>
            Built with Expo
          </Body>
        </PressableScale>
      </Card>
    </ScrollView>
  );
}

function SegmentGrid({
  options,
  selected,
  onSelect,
}: {
  options: { label: string; value: string }[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {options.map((o) => {
        const active = o.value === selected;
        return (
          <PressableScale
            key={o.value}
            onPress={() => onSelect(o.value)}
            style={{
              paddingVertical: spacing.sm + 2,
              paddingHorizontal: spacing.lg,
              borderRadius: radius.pill,
              backgroundColor: active ? t.accent : t.cardAlt,
            }}
          >
            <Body style={{ color: active ? "#fff" : t.text, fontWeight: "700", fontSize: 14 }}>
              {o.label}
            </Body>
          </PressableScale>
        );
      })}
    </View>
  );
}

function SectionHeader({ icon, title }: { icon: IconName; title: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <Icon name={icon} size={18} color={t.accent} />
      <H2>{title}</H2>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Body muted>{label}</Body>
      <Body style={{ fontWeight: "600" }}>{value}</Body>
    </View>
  );
}
