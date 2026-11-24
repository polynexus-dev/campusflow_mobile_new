import React, { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { COLORS } from "@/shared/theme/colors";
import { TONE_COLORS } from "./StateView";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

/** Bottom sheet used by all dialogs below. */
export const Sheet = ({
  visible,
  onClose,
  dismissable = true,
  children,
}: {
  visible: boolean;
  onClose?: () => void;
  dismissable?: boolean;
  children: React.ReactNode;
}) => (
  <Modal visible={visible} transparent animationType="slide" onRequestClose={() => { if (dismissable) onClose?.(); }}>
    <Pressable style={styles.backdrop} onPress={() => { if (dismissable) onClose?.(); }}>
      <Pressable style={styles.sheet} onPress={() => {}} accessibilityViewIsModal>
        <View style={styles.handle} />
        {children}
      </Pressable>
    </Pressable>
  </Modal>
);

const Header = ({ icon, tone, title, body }: { icon: IconName; tone: keyof typeof TONE_COLORS; title: string; body?: string }) => (
  <View style={{ alignItems: "center" }}>
    <View style={[styles.iconWrap, { backgroundColor: TONE_COLORS[tone].bg }]}>
      <Ionicons name={icon} size={26} color={TONE_COLORS[tone].fg} />
    </View>
    <Text style={styles.title} accessibilityRole="header">
      {title}
    </Text>
    {!!body && <Text style={styles.body}>{body}</Text>}
  </View>
);

const Btn = ({ label, onPress, kind = "primary", disabled }: { label: string; onPress?: () => void; kind?: "primary" | "danger" | "ghost" | "outline"; disabled?: boolean }) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    disabled={disabled}
    style={({ pressed }) => [styles.btn, styles[kind], (pressed || disabled) && { opacity: disabled ? 0.45 : 0.75 }]}
  >
    <Text style={[styles.btnText, (kind === "ghost" || kind === "outline") && { color: kind === "ghost" ? COLORS.error : COLORS.text }]}>{label}</Text>
  </Pressable>
);

/**
 * Warning + Confirmation. `danger` for destructive actions, `consequences`
 * to spell out what happens, `confirmText` to require typing a word for
 * high-risk actions. The safe option is always visible and listed last
 * (closest to the thumb).
 */
export const ConfirmDialog = ({
  visible,
  title,
  description,
  consequences = [],
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger,
  confirmText,
  loading,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  description?: string;
  consequences?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  confirmText?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) => {
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (visible) setTyped("");
  }, [visible]);
  const blocked = !!confirmText && typed.trim() !== confirmText;
  return (
    <Sheet visible={visible} onClose={onCancel} dismissable={!loading}>
      <Header icon={danger ? "warning-outline" : "help-circle-outline"} tone={danger ? "error" : "neutral"} title={title} body={description} />
      {consequences.length > 0 && (
        <View style={styles.list}>
          {consequences.map((c, i) => (
            <Text key={i} style={styles.listItem}>
              • {c}
            </Text>
          ))}
        </View>
      )}
      {danger && <Text style={styles.irreversible}>This can't be undone.</Text>}
      {!!confirmText && (
        <View style={{ marginTop: 14 }}>
          <Text style={styles.body}>
            Type <Text style={{ fontWeight: "700", color: COLORS.text }}>{confirmText}</Text> to confirm
          </Text>
          <TextInput value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} style={styles.input} />
        </View>
      )}
      <View style={styles.actions}>
        <Btn label={loading ? "Working…" : confirmLabel} kind={danger ? "danger" : "primary"} onPress={onConfirm} disabled={blocked || loading} />
        <Btn label={cancelLabel} kind="outline" onPress={onCancel} disabled={loading} />
      </View>
    </Sheet>
  );
};

/** Someone else edited the same record (HTTP 409). */
export const ConflictDialog = ({
  visible,
  editedBy,
  editedAt,
  diff = [],
  onKeepMine,
  onUseTheirs,
  onClose,
}: {
  visible: boolean;
  editedBy?: string;
  editedAt?: string;
  diff?: { field: string; label?: string; mine: any; theirs: any }[];
  onKeepMine?: () => void;
  onUseTheirs?: () => void;
  onClose: () => void;
}) => (
  <Sheet visible={visible} onClose={onClose}>
    <Header
      icon="git-compare-outline"
      tone="warning"
      title="Changed while you were editing"
      body={`${editedBy || "Someone else"} saved a newer version${editedAt ? ` at ${editedAt}` : ""}. Nothing has been overwritten yet.`}
    />
    {diff.length > 0 && (
      <ScrollView style={{ maxHeight: 220, marginTop: 14 }}>
        {diff.map((d) => (
          <View key={d.field} style={styles.diffRow}>
            <Text style={styles.diffLabel}>{d.label || d.field}</Text>
            <Text style={styles.diffVal}>
              You: <Text style={{ fontWeight: "700" }}>{String(d.mine ?? "—")}</Text>
              {"   "}Them: <Text style={{ fontWeight: "700" }}>{String(d.theirs ?? "—")}</Text>
            </Text>
          </View>
        ))}
      </ScrollView>
    )}
    <View style={styles.actions}>
      {onKeepMine && <Btn label="Overwrite with mine" onPress={onKeepMine} />}
      {onUseTheirs && <Btn label="Use their version" kind="outline" onPress={onUseTheirs} />}
    </View>
  </Sheet>
);

/** Leaving a screen with unsaved edits. */
export const UnsavedChangesDialog = ({
  visible,
  itemName,
  saving,
  onSave,
  onDiscard,
  onStay,
}: {
  visible: boolean;
  itemName?: string;
  saving?: boolean;
  onSave?: () => void;
  onDiscard: () => void;
  onStay: () => void;
}) => (
  <Sheet visible={visible} onClose={onStay}>
    <Header icon="save-outline" tone="warning" title="You have unsaved changes" body={`Your edits${itemName ? ` to ${itemName}` : ""} will be lost if you leave now.`} />
    <View style={styles.actions}>
      {onSave && <Btn label={saving ? "Saving…" : "Save & leave"} onPress={onSave} disabled={saving} />}
      <Btn label="Discard changes" kind="ghost" onPress={onDiscard} />
      <Btn label="Keep editing" kind="outline" onPress={onStay} />
    </View>
  </Sheet>
);

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(17, 12, 20, 0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: COLORS.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 36 },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, marginBottom: 18 },
  iconWrap: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  title: { fontSize: 18, fontWeight: "700", color: COLORS.text, textAlign: "center" },
  body: { fontSize: 14, color: COLORS.textSecondary, textAlign: "center", marginTop: 6, lineHeight: 20 },
  list: { marginTop: 14, backgroundColor: COLORS.background, borderRadius: 12, padding: 12, gap: 4 },
  listItem: { fontSize: 13.5, color: COLORS.text },
  irreversible: { marginTop: 12, fontSize: 13, fontWeight: "600", color: COLORS.error, textAlign: "center" },
  input: { marginTop: 8, height: 46, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.border, paddingHorizontal: 14, fontSize: 15, color: COLORS.text },
  actions: { marginTop: 20, gap: 10 },
  btn: { height: 50, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  primary: { backgroundColor: COLORS.primary },
  danger: { backgroundColor: COLORS.error },
  ghost: { backgroundColor: "transparent" },
  outline: { borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  btnText: { color: COLORS.white, fontSize: 15.5, fontWeight: "600" },
  diffRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  diffLabel: { fontSize: 13.5, fontWeight: "600", color: COLORS.text },
  diffVal: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
});
