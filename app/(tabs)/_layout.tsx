import React, { useEffect } from "react";
import { ColorValue } from "react-native";
import { Tabs } from "expo-router";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useTheme } from "@/lib/theme";
import { useStore } from "@/lib/store";
import { Icon, IconName } from "@/components/ui";

function TabIcon({ name, color, focused }: { name: IconName; color: ColorValue; focused: boolean }) {
  const v = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    v.value = withSpring(focused ? 1 : 0, { damping: 14, stiffness: 220 });
  }, [focused]);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + v.value * 0.18 }, { translateY: -v.value * 2 }],
  }));
  return (
    <Animated.View style={style}>
      <Icon name={name} size={23} color={color} />
    </Animated.View>
  );
}

export default function TabsLayout() {
  const t = useTheme();
  const { unseenAlerts } = useStore();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.textMuted,
        tabBarLabelStyle: { fontWeight: "600", fontSize: 11 },
        tabBarStyle: {
          backgroundColor: t.card,
          borderTopColor: t.border,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Lists",
          tabBarIcon: ({ focused, color }) => (
            <TabIcon name="shopping-bag" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="deals"
        options={{
          title: "Deals",
          tabBarIcon: ({ focused, color }) => (
            <TabIcon name="trending-down" color={color} focused={focused} />
          ),
          tabBarBadge: unseenAlerts > 0 ? unseenAlerts : undefined,
        }}
      />
      <Tabs.Screen
        name="purchased"
        options={{
          title: "Purchased",
          tabBarIcon: ({ focused, color }) => (
            <TabIcon name="check-circle" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ focused, color }) => (
            <TabIcon name="settings" color={color} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}
