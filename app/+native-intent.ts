import { getShareExtensionKey } from "expo-share-intent";

/**
 * When the OS hands us a shared URL, expo-share-intent deep-links into the app.
 * We send it to the home route; the useShareIntent hook in _layout.tsx reads the
 * payload and forwards it to the Add screen.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (path.includes(`dataUrl=${getShareExtensionKey()}`)) {
      return "/";
    }
  } catch {
    return "/";
  }
  return path;
}
