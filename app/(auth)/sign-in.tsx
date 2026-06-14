import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, TextInput, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useAuth } from "@/lib/auth";
import { radius, spacing, useTheme } from "@/lib/theme";
import { Body, Button, H1, Icon, IconCircle } from "@/components/ui";

export default function SignIn() {
  const t = useTheme();
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    setLoading(true);
    const fn = mode === "in" ? signIn : signUp;
    const res = await fn(email.trim(), password);
    setLoading(false);
    if (res.error) setError(res.error);
    else if (mode === "up") setError("Check your email to confirm, then sign in.");
    // On success the auth listener flips the route guard automatically.
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: t.bg }}
    >
      <View style={{ flex: 1, justifyContent: "center", padding: spacing.xl, gap: spacing.lg }}>
        <Animated.View
          entering={FadeInDown.springify().damping(16)}
          style={{ alignItems: "center", gap: spacing.md, marginBottom: spacing.lg }}
        >
          <IconCircle color={t.accent} size={72}>
            <Icon name="shopping-bag" size={34} color="#fff" />
          </IconCircle>
          <H1>Snag</H1>
          <Body muted style={{ textAlign: "center" }}>
            {mode === "in" ? "Sign in to sync your wishlists" : "Create an account"}
          </Body>
        </Animated.View>

        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          placeholderTextColor={t.textMuted}
          autoCapitalize="none"
          keyboardType="email-address"
          style={inputStyle(t)}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor={t.textMuted}
          secureTextEntry
          style={inputStyle(t)}
        />

        {error ? (
          <Body style={{ color: t.rose, textAlign: "center" }}>{error}</Body>
        ) : null}

        <Button
          title={mode === "in" ? "Sign in" : "Sign up"}
          onPress={submit}
          loading={loading}
          disabled={!email.trim() || password.length < 6}
        />
        <Button
          title={mode === "in" ? "Need an account? Sign up" : "Have an account? Sign in"}
          variant="ghost"
          onPress={() => {
            setError(null);
            setMode((m) => (m === "in" ? "up" : "in"));
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function inputStyle(t: ReturnType<typeof useTheme>) {
  return {
    backgroundColor: t.card,
    color: t.text,
    borderRadius: radius.sm,
    padding: spacing.lg,
    fontSize: 16,
  } as const;
}
