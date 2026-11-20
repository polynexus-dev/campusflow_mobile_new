import React, { useEffect } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";
import { COLORS } from "@/shared/theme/colors";

/**
 * Lightweight in-app toast (snackbar) with an optional action — used for
 * Undo, rate-limit / timeout notices and "ready" messages from background
 * jobs. Call `showToast()` from anywhere; <ToastHost /> is mounted once in
 * app/_layout.tsx.
 */

type ToastKind = "info" | "success" | "warning" | "error";
type Toast = {
  id: string;
  message: string;
  kind: ToastKind;
  durationMs: number;
  action?: { label: string; onPress: () => void };
  onClose?: () => void;
};

type ToastState = { toasts: Toast[]; push: (t: Toast) => void; remove: (id: string) => void };

const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (t) =>
    set((s) => ({
      // keyed toasts replace earlier ones with the same id
      toasts: [...s.toasts.filter((x) => x.id !== t.id), t].slice(-3),
    })),
  remove: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

export const showToast = (
  message: string,
  opts: { kind?: ToastKind; durationMs?: number; action?: Toast["action"]; onClose?: () => void; id?: string } = {}
) => {
  const id = opts.id || `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  useToastStore.getState().push({ id, message, kind: opts.kind || "info", durationMs: opts.durationMs ?? 4000, action: opts.action, onClose: opts.onClose });
  return id;
};

/**
 * Undo instead of "Are you sure?" for low-risk deletes: apply immediately,
 * offer Undo, and only `commit()` (the real API call) after the toast goes.
 */
export const undoableAction = ({
  message,
  apply,
  revert,
  commit,
  delayMs = 5000,
}: {
  message: string;
  apply?: () => void;
  revert?: () => void;
  commit: () => Promise<unknown>;
  delayMs?: number;
}) => {
  let undone = false;
  apply?.();
  showToast(message, {
    durationMs: delayMs,
    action: {
      label: "Undo",
      onPress: () => {
        undone = true;
        revert?.();
      },
    },
    onClose: async () => {
      if (undone) return;
      try {
        await commit();
      } catch {
        revert?.();
        showToast("Couldn't complete that — it has been restored.", { kind: "error" });
      }
    },
  });
};

const ICON: Record<ToastKind, React.ComponentProps<typeof Ionicons>["name"]> = {
  info: "information-circle",
  success: "checkmark-circle",
  warning: "warning",
  error: "alert-circle",
};
const ICON_COLOR: Record<ToastKind, string> = { info: "#93C5FD", success: "#6EE7B7", warning: "#FCD34D", error: "#FCA5A5" };

const ToastItem = ({ toast }: { toast: Toast }) => {
  const remove = useToastStore((s) => s.remove);
  useEffect(() => {
    const t = setTimeout(() => {
      remove(toast.id);
      toast.onClose?.();
    }, toast.durationMs);
    return () => clearTimeout(t);
  }, [toast, remove]);

  return (
    <View style={styles.toast} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name={ICON[toast.kind]} size={18} color={ICON_COLOR[toast.kind]} />
      <Text style={styles.text}>{toast.message}</Text>
      {toast.action && (
        <Pressable
          hitSlop={10}
          onPress={() => {
            toast.action!.onPress();
            remove(toast.id);
            toast.onClose?.();
          }}
        >
          <Text style={styles.action}>{toast.action.label}</Text>
        </Pressable>
      )}
    </View>
  );
};

export const ToastHost = () => {
  const toasts = useToastStore((s) => s.toasts);
  const insets = useSafeAreaInsets();
  if (!toasts.length) return null;
  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: insets.bottom + 90 }]}>
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  host: { position: "absolute", left: 16, right: 16, gap: 8, zIndex: 1000 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.text,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: { flex: 1, color: COLORS.white, fontSize: 14, lineHeight: 19 },
  action: { color: "#E9D5FF", fontWeight: "700", fontSize: 14 },
});
