import React from "react";
import {
  ActivityIndicator,
  ColorValue,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  PressableProps,
  StyleSheet,
  Text,
  TextProps,
  View,
  ViewProps,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { radius, shadows, spacing, type, useTheme } from "@/lib/theme";

export type IconName = keyof typeof Feather.glyphMap;

// Cap how far OS-level font scaling can stretch text. Several tiles/cards use
// fixed heights, so unbounded Dynamic Type / large Android fonts would overflow.
// We still honor accessibility scaling up to these multipliers.
const FONT_CAP = 1.4; // body / headings
const FONT_CAP_TIGHT = 1.2; // labels inside fixed-size chips, buttons, monograms

export function Icon({
  name,
  size = 20,
  color,
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
}) {
  const t = useTheme();
  return <Feather name={name} size={size} color={(color ?? t.text) as string} />;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable with a springy scale + opacity press response. */
export function PressableScale({
  children,
  style,
  scaleTo = 0.96,
  ...rest
}: PressableProps & { scaleTo?: number; children: React.ReactNode }) {
  const pressed = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: withSpring(1 - pressed.value * (1 - scaleTo), { damping: 18, stiffness: 240 }) }],
    opacity: withTiming(1 - pressed.value * 0.12, { duration: 90 }),
  }));
  return (
    <AnimatedPressable
      accessibilityRole={rest.onPress ? "button" : undefined}
      {...rest}
      onPressIn={(e) => {
        pressed.value = 1;
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.value = 0;
        rest.onPressOut?.(e);
      }}
      style={[animatedStyle, style as object]}
    >
      {children}
    </AnimatedPressable>
  );
}

export function Card({
  style,
  children,
  onPress,
  ...rest
}: ViewProps & { onPress?: () => void }) {
  const t = useTheme();
  const base = {
    backgroundColor: t.card,
    borderRadius: radius.md,
    padding: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.border,
    ...shadows(t).card,
  };
  if (onPress) {
    return (
      <PressableScale onPress={onPress} style={[base, style as object]}>
        {children}
      </PressableScale>
    );
  }
  return (
    <View {...rest} style={[base, style]}>
      {children}
    </View>
  );
}

type Variant = "primary" | "secondary" | "ghost";

export function Button({
  title,
  onPress,
  variant = "primary",
  loading,
  disabled,
  iconName,
  icon,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  iconName?: IconName;
  icon?: React.ReactNode;
  style?: PressableProps["style"];
}) {
  const t = useTheme();
  const bg =
    variant === "primary" ? t.accent : variant === "secondary" ? t.accentSoft : "transparent";
  const fg = variant === "primary" ? "#fff" : t.accent;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={[
        {
          backgroundColor: bg,
          opacity: disabled ? 0.5 : 1,
          paddingVertical: 14,
          paddingHorizontal: spacing.xl,
          borderRadius: radius.pill,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.sm,
          minHeight: 48,
        },
        style as object,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {iconName ? <Icon name={iconName} size={18} color={fg} /> : icon}
          <Text
            maxFontSizeMultiplier={FONT_CAP_TIGHT}
            style={{ color: fg, fontWeight: "700", fontSize: 16, letterSpacing: -0.2 }}
          >
            {title}
          </Text>
        </>
      )}
    </PressableScale>
  );
}

export function Badge({
  label,
  tone = "neutral",
  iconName,
}: {
  label: string;
  tone?: "neutral" | "success" | "accent" | "danger";
  iconName?: IconName;
}) {
  const t = useTheme();
  const map = {
    neutral: { bg: t.cardAlt, fg: t.textMuted },
    success: { bg: t.successSoft, fg: t.success },
    accent: { bg: t.accentSoft, fg: t.accent },
    danger: { bg: t.roseSoft, fg: t.rose },
  } as const;
  const c = map[tone];
  return (
    <View
      style={{
        backgroundColor: c.bg,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: 4,
        borderRadius: radius.pill,
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
      }}
    >
      {iconName ? <Icon name={iconName} size={12} color={c.fg} /> : null}
      <Text maxFontSizeMultiplier={FONT_CAP_TIGHT} style={{ color: c.fg, fontSize: 12, fontWeight: "700" }}>
        {label}
      </Text>
    </View>
  );
}

export function Display({ style, ...rest }: TextProps) {
  const t = useTheme();
  return <Text maxFontSizeMultiplier={FONT_CAP} {...rest} style={[{ color: t.text, ...type.display }, style]} />;
}

export function H1({ style, ...rest }: TextProps) {
  const t = useTheme();
  return <Text maxFontSizeMultiplier={FONT_CAP} {...rest} style={[{ color: t.text, ...type.h1 }, style]} />;
}

export function H2({ style, ...rest }: TextProps) {
  const t = useTheme();
  return <Text maxFontSizeMultiplier={FONT_CAP} {...rest} style={[{ color: t.text, ...type.h2 }, style]} />;
}

export function Body({ style, muted, ...rest }: TextProps & { muted?: boolean }) {
  const t = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={FONT_CAP}
      {...rest}
      style={[{ color: muted ? t.textMuted : t.text, ...type.body }, style]}
    />
  );
}

export function EmptyState({
  icon,
  title,
  subtitle,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
}) {
  const t = useTheme();
  return (
    <View style={{ alignItems: "center", padding: spacing.xxl, gap: spacing.md }}>
      <IconCircle color={t.accentSoft} size={72}>
        <Icon name={icon} size={30} color={t.accent} />
      </IconCircle>
      <H2 style={{ textAlign: "center" }}>{title}</H2>
      {subtitle ? (
        <Body muted style={{ textAlign: "center", maxWidth: 280, lineHeight: 21 }}>
          {subtitle}
        </Body>
      ) : null}
    </View>
  );
}

export function IconCircle({
  children,
  color,
  size = 44,
}: {
  children: React.ReactNode;
  color: string;
  size?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {children}
    </View>
  );
}

/** Colored rounded tile showing a name's first letter — replaces list emojis. */
export function Monogram({
  name,
  color,
  size = 48,
}: {
  name: string;
  color: string;
  size?: number;
}) {
  const letter = (name?.trim()?.[0] ?? "?").toUpperCase();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        backgroundColor: color,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        maxFontSizeMultiplier={FONT_CAP_TIGHT}
        style={{
          color: "#fff",
          fontSize: size * 0.42,
          fontWeight: "800",
          letterSpacing: -0.5,
        }}
      >
        {letter}
      </Text>
    </View>
  );
}

/** Centered spinner for first-load / hydration states. Fills its parent. */
export function Loading() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xxl }}>
      <ActivityIndicator color={t.accent} />
    </View>
  );
}

/**
 * Standard tab-screen header: a big title (brand = Display, else H1), an optional
 * subtitle, and an optional right-aligned action. Keeps Lists/Deals/Purchased
 * visually consistent.
 */
export function ScreenHeader({
  title,
  subtitle,
  right,
  brand,
}: {
  title: string;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  brand?: boolean;
}) {
  const Title = brand ? Display : H1;
  return (
    <View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing.md,
        }}
      >
        <Title style={{ flexShrink: 1 }}>{title}</Title>
        {right}
      </View>
      {subtitle == null ? null : typeof subtitle === "string" ? (
        <Body muted style={{ marginTop: 2 }}>
          {subtitle}
        </Body>
      ) : (
        subtitle
      )}
    </View>
  );
}

/**
 * Centered modal card over a dim backdrop, wrapped in a KeyboardAvoidingView so
 * the on-screen keyboard never covers the inputs/buttons inside. Tapping the
 * backdrop dismisses; taps on the card itself are swallowed.
 */
export function ModalSheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <Pressable
          onPress={onClose}
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.4)",
            justifyContent: "center",
            padding: spacing.xl,
          }}
        >
          <Pressable onPress={() => {}}>
            <Card style={{ gap: spacing.md }}>{children}</Card>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
