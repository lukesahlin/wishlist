import React, { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useStore } from "@/lib/store";
import { usePreferences } from "@/lib/prefs";
import { radius, spacing, useTheme } from "@/lib/theme";
import { Body, Button, Card, H2, Icon, ModalSheet, Monogram, PressableScale } from "@/components/ui";

export default function AddItem() {
  const t = useTheme();
  const params = useLocalSearchParams<{ sharedUrl?: string; listId?: string }>();
  const { lists, topLevelLists, sublistsFor, createList, addItem } = useStore();
  const { currency } = usePreferences();

  const [submitting, setSubmitting] = useState(false);
  const [url, setUrl] = useState(params.sharedUrl ?? "");
  const [title, setTitle] = useState("");
  const [upc, setUpc] = useState("");
  const [listId, setListId] = useState<string | null>(params.listId ?? lists[0]?.id ?? null);
  const [scanning, setScanning] = useState(false);
  const [showNewList, setShowNewList] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [permission, requestPermission] = useCameraPermissions();

  useEffect(() => {
    if (params.sharedUrl) setUrl(params.sharedUrl);
  }, [params.sharedUrl]);

  useEffect(() => {
    if (!listId && lists[0]) setListId(lists[0].id);
  }, [lists, listId]);

  const canSubmit = useMemo(
    () => (url.trim().length > 0 || title.trim().length > 0 || upc.trim().length > 0),
    [url, title, upc]
  );

  // Flatten lists into display order: each top-level list followed by its
  // sublists, so an item can target a sublist directly.
  const destinations = useMemo(
    () =>
      topLevelLists.flatMap((l) => [
        { list: l, parent: null as null | string },
        ...sublistsFor(l.id).map((s) => ({ list: s, parent: l.name })),
      ]),
    [topLevelLists, sublistsFor]
  );

  const onScan = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) return;
    }
    setScanning(true);
  };

  const handleBarcode = (data: string) => {
    setUpc(data);
    setScanning(false);
  };

  const onCreateList = () => {
    const name = newListName.trim();
    if (!name) return;
    const list = createList(name);
    setListId(list.id);
    setNewListName("");
    setShowNewList(false);
  };

  const onSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      let targetList = listId;
      if (!targetList) targetList = createList("My Wishlist").id;
      const item = await addItem({
        listId: targetList,
        sourceUrl: url.trim() || null,
        upc: upc.trim() || null,
        title: title.trim() || undefined,
        currency,
      });
      router.replace(`/item/${item.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (scanning) {
    return (
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <CameraView
          style={{ flex: 1 }}
          barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "qr"] }}
          onBarcodeScanned={({ data }) => handleBarcode(data)}
        />
        <View style={{ position: "absolute", bottom: 48, left: spacing.lg, right: spacing.lg }}>
          <Body style={{ color: "#fff", textAlign: "center", marginBottom: spacing.md }}>
            Point at a product barcode
          </Body>
          <Button title="Cancel" variant="secondary" onPress={() => setScanning(false)} />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: t.bg }}
    >
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
      keyboardShouldPersistTaps="handled"
    >
      <Card style={{ gap: spacing.md }}>
        <H2>Paste a product link</H2>
        <Body muted style={{ fontSize: 13 }}>
          From any store. Or share a link to Snag straight from your browser.
        </Body>
        <TextInput
          value={url}
          onChangeText={setUrl}
          placeholder="https://…"
          placeholderTextColor={t.textMuted}
          autoCapitalize="none"
          keyboardType="url"
          style={inputStyle(t)}
        />
        <Button title="Scan barcode instead" iconName="camera" variant="ghost" onPress={onScan} />
      </Card>

      <Card style={{ gap: spacing.md }}>
        <H2>Details (optional)</H2>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Item name"
          placeholderTextColor={t.textMuted}
          style={inputStyle(t)}
        />
        <TextInput
          value={upc}
          onChangeText={setUpc}
          placeholder="UPC / barcode — finds it at more stores"
          placeholderTextColor={t.textMuted}
          keyboardType="number-pad"
          style={inputStyle(t)}
        />
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Body style={{ fontWeight: "700" }}>Add to list</Body>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {destinations.map(({ list: l, parent }) => {
            const active = listId === l.id;
            return (
              <PressableScale
                key={l.id}
                onPress={() => setListId(l.id)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                  paddingLeft: parent ? spacing.sm : spacing.sm + 2,
                  paddingRight: spacing.sm + 2,
                  paddingVertical: spacing.sm - 2,
                  borderRadius: radius.pill,
                  backgroundColor: active ? t.accent : t.cardAlt,
                }}
              >
                {parent ? (
                  <Icon name="corner-down-right" size={13} color={active ? "#fff" : t.textMuted} />
                ) : null}
                <Monogram name={l.name} color={l.color} size={22} />
                <View style={{ paddingRight: 4 }}>
                  <Body style={{ color: active ? "#fff" : t.textMuted, fontWeight: "700", fontSize: 13 }}>
                    {l.name}
                  </Body>
                  {parent ? (
                    <Body style={{ color: active ? "rgba(255,255,255,0.8)" : t.textMuted, fontSize: 10 }}>
                      in {parent}
                    </Body>
                  ) : null}
                </View>
              </PressableScale>
            );
          })}

          <PressableScale
            onPress={() => setShowNewList(true)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: t.accent,
              backgroundColor: t.accentSoft,
            }}
          >
            <Icon name="plus" size={14} color={t.accent} />
            <Body style={{ color: t.accent, fontWeight: "700", fontSize: 13 }}>New list</Body>
          </PressableScale>
        </View>
      </View>

      <Button
        title="Find best price & save"
        onPress={onSubmit}
        loading={submitting}
        disabled={!canSubmit}
      />

      <ModalSheet visible={showNewList} onClose={() => setShowNewList(false)}>
        <H2>New wishlist</H2>
        <TextInput
          value={newListName}
          onChangeText={setNewListName}
          placeholder="e.g. Birthday, Tech, Home…"
          placeholderTextColor={t.textMuted}
          autoFocus
          onSubmitEditing={onCreateList}
          style={inputStyle(t)}
        />
        <Button title="Create & select" onPress={onCreateList} />
      </ModalSheet>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

function inputStyle(t: ReturnType<typeof useTheme>) {
  return {
    backgroundColor: t.cardAlt,
    color: t.text,
    borderRadius: radius.sm,
    padding: spacing.md,
    fontSize: 16,
  } as const;
}
