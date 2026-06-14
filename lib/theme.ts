import { useColorScheme } from "react-native";

const palette = {
  indigo: "#5b5bf0",
  indigoSoft: "#ececff",
  mint: "#10b981",
  mintSoft: "#d1fae5",
  amber: "#f59e0b",
  rose: "#f43f5e",
  roseSoft: "#ffe4e6",
};

const light = {
  ...palette,
  bg: "#f6f6fb",
  card: "#ffffff",
  cardAlt: "#f2f2f8",
  text: "#15151f",
  textMuted: "#6b6b7b",
  border: "#e7e7f0",
  accent: palette.indigo,
  accentSoft: palette.indigoSoft,
  success: palette.mint,
  successSoft: palette.mintSoft,
  shadow: "rgba(20, 20, 40, 0.10)",
};

const dark: typeof light = {
  ...palette,
  bg: "#0e0e14",
  card: "#1a1a24",
  cardAlt: "#22222e",
  text: "#f4f4fa",
  textMuted: "#9a9aac",
  border: "#2a2a38",
  accent: "#8a8aff",
  accentSoft: "#23234a",
  success: palette.mint,
  successSoft: "#0d3b2e",
  shadow: "rgba(0, 0, 0, 0.4)",
};

export type Theme = typeof light;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
};

// Typography scale — consistent sizes/weights/tracking instead of ad-hoc values.
export const type = {
  display: { fontSize: 34, fontWeight: "800" as const, letterSpacing: -0.8 },
  h1: { fontSize: 28, fontWeight: "800" as const, letterSpacing: -0.6 },
  h2: { fontSize: 20, fontWeight: "700" as const, letterSpacing: -0.3 },
  title: { fontSize: 16, fontWeight: "700" as const, letterSpacing: -0.2 },
  body: { fontSize: 15, fontWeight: "500" as const, letterSpacing: 0 },
  label: { fontSize: 13, fontWeight: "600" as const, letterSpacing: 0.1 },
  caption: { fontSize: 12, fontWeight: "600" as const, letterSpacing: 0.2 },
};

// Soft, layered elevation. RN allows one native shadow per view, so we keep a
// gentle ambient shadow for cards and a stronger one for floating elements.
export function shadows(t: Theme) {
  return {
    card: {
      shadowColor: t.shadow,
      shadowOpacity: 1,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 3,
    },
    floating: {
      shadowColor: t.shadow,
      shadowOpacity: 1,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 12 },
      elevation: 8,
    },
  };
}

export const listColors = [
  "#5b5bf0",
  "#10b981",
  "#f59e0b",
  "#f43f5e",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
];

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === "dark" ? dark : light;
}
