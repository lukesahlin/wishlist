import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { Platform } from "react-native";
import type { Alert } from "@/lib/types";
import { money } from "@/lib/format";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/** Ask for permission and return the Expo push token (for server-sent alerts). */
export async function registerForPush(): Promise<string | null> {
  if (!Device.isDevice) return null;
  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    let status = existing;
    if (existing !== "granted") {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== "granted") return null;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("deals", {
        name: "Price drops & deals",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const token = await Notifications.getExpoPushTokenAsync();
    return token.data;
  } catch {
    return null;
  }
}

/** Fire a local notification (used when a refresh detects a drop on-device). */
export async function notifyAlert(alert: Alert): Promise<void> {
  const title =
    alert.type === "target_hit"
      ? `Target price hit: ${alert.itemTitle}`
      : `Price drop: ${alert.itemTitle}`;
  const body =
    alert.oldPrice != null
      ? `Now ${money(alert.newPrice, alert.currency)} at ${alert.retailer} (was ${money(alert.oldPrice, alert.currency)})`
      : `Now ${money(alert.newPrice, alert.currency)} at ${alert.retailer}`;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { itemId: alert.itemId } },
      trigger: null,
    });
  } catch {
    // ignore on simulators / web
  }
}
