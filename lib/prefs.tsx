// User preferences: default currency for new items + how sensitive price-drop
// alerts are. Persisted to AsyncStorage always, and mirrored to the Supabase
// `profiles` row when signed in (so the server-side refresh-prices honors the
// same alert threshold). See supabase/migrations/0003_prefs.sql.
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

const PREFS_KEY = "snag.prefs.v1";

export const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "JPY"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Minimum drop (percent of previous price) that raises a price_drop alert. */
export const SENSITIVITY_OPTIONS = [
  { label: "Any drop", value: 0 },
  { label: "1% or more", value: 1 },
  { label: "5% or more", value: 5 },
  { label: "10% or more", value: 10 },
] as const;

export interface Preferences {
  currency: Currency;
  alertSensitivity: number;
}

const DEFAULTS: Preferences = { currency: "USD", alertSensitivity: 0 };

interface PrefsValue extends Preferences {
  ready: boolean;
  setCurrency: (c: Currency) => void;
  setAlertSensitivity: (pct: number) => void;
}

const PrefsContext = createContext<PrefsValue | null>(null);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const { userId } = useAuth();
  const userIdRef = useRef<string | null>(userId);
  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  // Load: prefer the signed-in profile row, fall back to local storage.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setReady(false);
      try {
        let next: Preferences | null = null;
        if (isSupabaseConfigured && userId && supabase) {
          const { data } = await supabase
            .from("profiles")
            .select("currency, alert_sensitivity")
            .eq("id", userId)
            .maybeSingle();
          if (data) {
            next = {
              currency: normalizeCurrency(data.currency),
              alertSensitivity: Number(data.alert_sensitivity ?? 0),
            };
          }
        }
        if (!next) {
          const raw = await AsyncStorage.getItem(PREFS_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<Preferences>;
            next = {
              currency: normalizeCurrency(parsed.currency),
              alertSensitivity: Number(parsed.alertSensitivity ?? 0),
            };
          }
        }
        if (!cancelled && next) setPrefs(next);
      } catch (e) {
        console.warn("[prefs] load failed", e);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const persist = useCallback((next: Preferences) => {
    setPrefs(next);
    AsyncStorage.setItem(PREFS_KEY, JSON.stringify(next)).catch(() => {});
    const uidNow = userIdRef.current;
    if (isSupabaseConfigured && uidNow && supabase) {
      supabase
        .from("profiles")
        .update({ currency: next.currency, alert_sensitivity: next.alertSensitivity })
        .eq("id", uidNow)
        .then(({ error }) => {
          if (error) console.warn("[prefs] save failed", error);
        });
    }
  }, []);

  const setCurrency = useCallback(
    (c: Currency) => persist({ ...prefsRef.current, currency: c }),
    [persist]
  );
  const setAlertSensitivity = useCallback(
    (pct: number) => persist({ ...prefsRef.current, alertSensitivity: pct }),
    [persist]
  );

  // Keep a ref so the setters above don't need prefs in their dep array.
  const prefsRef = useRef(prefs);
  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  const value: PrefsValue = {
    ...prefs,
    ready,
    setCurrency,
    setAlertSensitivity,
  };
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePreferences(): PrefsValue {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePreferences must be used inside PreferencesProvider");
  return ctx;
}

function normalizeCurrency(c: unknown): Currency {
  return (CURRENCIES as readonly string[]).includes(c as string) ? (c as Currency) : "USD";
}
