import React, { useEffect, useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet } from "react-native";
import { COLORS } from "@/shared/theme/colors";

interface Props {
  visible: boolean;
  title: string;
  hint?: string;
  placeholder: string;
  confirmLabel: string;
  danger?: boolean;
  required?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (text: string) => void;
}

/** Small bottom sheet asking for a note or remarks before an action. */
export const NoteModal: React.FC<Props> = ({
  visible, title, hint, placeholder, confirmLabel, danger, required, busy, onCancel, onConfirm,
}) => {
  const [text, setText] = useState("");
  useEffect(() => {
    if (visible) setText("");
  }, [visible]);
  const disabled = busy || (required && !text.trim());

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={st.backdrop}>
        <View style={st.sheet}>
          <Text style={st.title}>{title}</Text>
          {hint ? <Text style={st.hint}>{hint}</Text> : null}
          <TextInput
            style={st.input}
            value={text}
            onChangeText={setText}
            placeholder={placeholder}
            placeholderTextColor="#94A3B8"
            multiline
          />
          <View style={st.row}>
            <TouchableOpacity style={[st.btn, st.ghost]} onPress={onCancel}>
              <Text style={st.ghostText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[st.btn, { backgroundColor: danger ? "#DC2626" : COLORS.primary, opacity: disabled ? 0.5 : 1 }]}
              disabled={disabled}
              onPress={() => onConfirm(text.trim())}
            >
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.btnText}>{confirmLabel}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const st = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 },
  title: { fontSize: 16, fontWeight: "bold", color: "#0F172A" },
  hint: { fontSize: 12, color: "#DC2626", marginTop: 6 },
  input: {
    marginTop: 12, minHeight: 80, borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 12, padding: 12,
    fontSize: 14, color: "#0F172A", textAlignVertical: "top",
  },
  row: { flexDirection: "row", gap: 12, marginTop: 16 },
  btn: { flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: "center" },
  ghost: { backgroundColor: "#F1F5F9" },
  ghostText: { color: "#475569", fontWeight: "bold" },
  btnText: { color: "#fff", fontWeight: "bold" },
});
