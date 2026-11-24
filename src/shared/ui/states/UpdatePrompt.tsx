import React, { useCallback, useEffect, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { AppState, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "@/shared/theme/colors";
import { buildUrl } from "@/services/api/buildUrl";

/**
 * "Update available" / "Update required" states, driven by the backend's
 * GET /api/app-version/ (env-configured, see views/app_version.py):
 *  - below min_supported_version → full-screen, non-dismissible update screen
 *  - below latest_version        → dismissible banner (once per version)
 * Checked on launch and whenever the app returns to the foreground (max
 * every 6h). Network failures are ignored — never block the app on this.
 */

type VersionInfo = {
  latest_version: string;
  min_supported_version: string;
  message?: string;
  android_url?: string;
  ios_url?: string;
};

/** -1 if a < b, 0 if equal, 1 if a > b. Compares "1.10.2" numerically. */
export const compareVersions = (a: string, b: string) => {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
};

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const currentVersion = Constants.expoConfig?.version || "0.0.0";

export const UpdatePrompt = () => {
  const insets = useSafeAreaInsets();
  const [info, setInfo] = useState<VersionInfo | null>(null);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  // Refs, not state: throttle bookkeeping must not re-create `check`, or the
  // effect below re-runs on every check and loops forever.
  const lastCheck = useRef(0);
  const hasInfo = useRef(false);
  const inFlight = useRef(false);

  const check = useCallback(async () => {
    if (inFlight.current) return;
    if (hasInfo.current && Date.now() - lastCheck.current < CHECK_EVERY_MS) return;
    inFlight.current = true;
    lastCheck.current = Date.now();
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(buildUrl("api/app-version/"), { signal: ctrl.signal });
      if (res.ok) {
        setInfo(await res.json());
        hasInfo.current = true;
      }
    } catch {
      /* offline or old backend — try again on next foreground */
    } finally {
      clearTimeout(t);
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, [check]);

  if (!info) return null;
  const storeUrl = Platform.OS === "ios" ? info.ios_url : info.android_url;
  const openStore = () => storeUrl && Linking.openURL(storeUrl);

  const required = compareVersions(currentVersion, info.min_supported_version) < 0;
  const available = compareVersions(currentVersion, info.latest_version) < 0;

  if (required) {
    return (
      <Modal visible animationType="fade" onRequestClose={() => {}}>
        <View style={[styles.full, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.iconWrap}>
            <Ionicons name="cloud-download-outline" size={36} color={COLORS.secondary} />
          </View>
          <Text style={styles.title}>Update required</Text>
          <Text style={styles.body}>
            {info.message ||
              `This version of CampusNexus (${currentVersion}) is no longer supported. Please update to version ${info.latest_version} to keep using the app.`}
          </Text>
          {storeUrl ? (
            <Pressable onPress={openStore} style={styles.cta} accessibilityRole="button">
              <Text style={styles.ctaText}>Update now</Text>
            </Pressable>
          ) : (
            <Text style={[styles.body, { marginTop: 20 }]}>Update the app from your app store.</Text>
          )}
        </View>
      </Modal>
    );
  }

  if (!available || dismissedFor === info.latest_version) return null;

  return (
    <View style={[styles.banner, { bottom: insets.bottom + 90 }]} accessibilityRole="alert">
      <Ionicons name="sparkles" size={18} color="#E9D5FF" />
      <Text style={styles.bannerText}>
        {info.message || `Version ${info.latest_version} is available.`}
      </Text>
      {!!storeUrl && (
        <Pressable onPress={openStore} hitSlop={10}>
          <Text style={styles.bannerAction}>Update</Text>
        </Pressable>
      )}
      <Pressable onPress={() => setDismissedFor(info.latest_version)} hitSlop={10} accessibilityLabel="Dismiss">
        <Ionicons name="close" size={18} color={COLORS.white} />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: COLORS.background, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  iconWrap: { width: 76, height: 76, borderRadius: 24, backgroundColor: "#F3E8F4", alignItems: "center", justifyContent: "center", marginBottom: 20 },
  title: { fontSize: 22, fontWeight: "700", color: COLORS.text, marginBottom: 10 },
  body: { fontSize: 15, lineHeight: 22, color: COLORS.textSecondary, textAlign: "center" },
  cta: { marginTop: 28, backgroundColor: COLORS.primary, borderRadius: 14, height: 52, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
  ctaText: { color: COLORS.white, fontSize: 16, fontWeight: "600" },
  banner: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    zIndex: 997,
  },
  bannerText: { flex: 1, color: COLORS.white, fontSize: 14 },
  bannerAction: { color: "#E9D5FF", fontWeight: "700", fontSize: 14 },
});

export default UpdatePrompt;
