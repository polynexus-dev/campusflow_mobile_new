import React, { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { COLORS } from "@/shared/theme/colors";

export type OnboardingStep = { id: string; label: string; route: string };

/** Short, role-specific first steps (3 max). Routes match app/(student). */
export const STUDENT_ONBOARDING: OnboardingStep[] = [
  { id: "profile", label: "Check your profile details", route: "/(student)/my-profile" },
  { id: "face", label: "Register your face for attendance", route: "/(student)/register-face" },
  { id: "fees", label: "Review your fee status", route: "/(student)/student-fees" },
];

export const LECTURER_ONBOARDING: OnboardingStep[] = [
  { id: "attendance", label: "Take your first attendance", route: "/(student)/mark-attendance" },
  { id: "announcements", label: "Read campus notices", route: "/(student)/announcements" },
  { id: "leave", label: "See your leave balance", route: "/(student)/leave" },
];

const key = (userId: string | number) => `cn_onboarding_${userId}`;

/**
 * First-time user state: greeting, short checklist, one obvious next step.
 * Remembered per user; disappears when done or dismissed.
 */
export const OnboardingChecklist = ({ userId, name, steps, style }: { userId?: string | number; name?: string; steps: OnboardingStep[]; style?: StyleProp<ViewStyle> }) => {
  const router = useRouter();
  const [state, setState] = useState<{ done: string[]; dismissed: boolean } | null>(null);

  useEffect(() => {
    if (userId == null) return;
    AsyncStorage.getItem(key(userId))
      .then((raw) => setState(raw ? JSON.parse(raw) : { done: [], dismissed: false }))
      .catch(() => setState({ done: [], dismissed: false }));
  }, [userId]);

  if (userId == null || !state || state.dismissed) return null;
  const doneCount = steps.filter((s) => state.done.includes(s.id)).length;
  if (doneCount === steps.length) return null;

  const persist = (next: typeof state) => {
    setState(next);
    AsyncStorage.setItem(key(userId), JSON.stringify(next)).catch(() => {});
  };

  const go = (s: OnboardingStep) => {
    persist({ ...state, done: Array.from(new Set([...state.done, s.id])) });
    router.push(s.route as any);
  };

  const next = steps.find((s) => !state.done.includes(s.id));

  return (
    <View style={[styles.card, style]}>
      <Pressable style={styles.close} onPress={() => persist({ ...state, dismissed: true })} hitSlop={10} accessibilityLabel="Hide getting started">
        <Ionicons name="close" size={18} color={COLORS.textSecondary} />
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={styles.icon}>
          <Ionicons name="sparkles" size={20} color={COLORS.secondary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Welcome{name ? `, ${name}` : ""}! Let's get you set up</Text>
          <Text style={styles.sub}>
            {doneCount} of {steps.length} done
          </Text>
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${(doneCount / steps.length) * 100}%` }]} />
      </View>
      {steps.map((s) => {
        const done = state.done.includes(s.id);
        return (
          <Pressable key={s.id} onPress={() => go(s)} style={styles.row} accessibilityRole="button">
            <Ionicons name={done ? "checkmark-circle" : "ellipse-outline"} size={20} color={done ? COLORS.success : COLORS.textMuted} />
            <Text style={[styles.rowText, done && styles.rowDone]}>{s.label}</Text>
          </Pressable>
        );
      })}
      {next && (
        <Pressable onPress={() => go(next)} style={styles.cta} accessibilityRole="button">
          <Text style={styles.ctaText}>{next.label}</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.surface, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: COLORS.border, marginHorizontal: 16, marginBottom: 16 },
  close: { position: "absolute", top: 12, right: 12, zIndex: 1 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: "#F3E8F4", alignItems: "center", justifyContent: "center" },
  title: { fontSize: 15.5, fontWeight: "700", color: COLORS.text, paddingRight: 20 },
  sub: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
  track: { height: 6, borderRadius: 3, backgroundColor: COLORS.surfaceDark, marginVertical: 14, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: COLORS.secondary },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  rowText: { fontSize: 14.5, color: COLORS.text },
  rowDone: { color: COLORS.textMuted, textDecorationLine: "line-through" },
  cta: { marginTop: 12, backgroundColor: COLORS.primary, borderRadius: 12, height: 46, alignItems: "center", justifyContent: "center" },
  ctaText: { color: COLORS.white, fontWeight: "600", fontSize: 15 },
});

export default OnboardingChecklist;
