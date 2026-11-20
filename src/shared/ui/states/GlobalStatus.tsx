import React, { useCallback, useEffect, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "@/shared/theme/colors";
import { buildUrl } from "@/services/api/buildUrl";
import { onAppEvent } from "@/services/appEvents";
import { showToast } from "./Toast";

/**
 * App-wide states, mounted once in app/_layout.tsx:
 *  - Reconnecting (attempt N, backoff, "Retry now") → Back online
 *  - Maintenance (HTTP 503) bar with "Check again"
 *  - Rate limited (429) / Timeout toasts
 *  - "Still working…" pill for requests over 8s
 *
 * Connectivity is detected from failed requests plus a probe of the API host,
 * so no extra native module (NetInfo) is needed.
 */

const BACKOFF = [2, 4, 8, 15, 30];

const probe = async () => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    // Any HTTP answer (even 404) means the server is reachable.
    await fetch(buildUrl("api/"), { method: "GET", signal: ctrl.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
};

type NetState = "online" | "reconnecting" | "restored";

export const GlobalStatus = () => {
  const insets = useSafeAreaInsets();
  const [net, setNet] = useState<NetState>("online");
  const [attempt, setAttempt] = useState(0);
  const [nextIn, setNextIn] = useState(0);
  const [maintenance, setMaintenance] = useState<{ retryAfter?: number | null; message?: string } | null>(null);
  const [slow, setSlow] = useState<Set<string>>(new Set());

  const netRef = useRef(net);
  netRef.current = net;
  const attemptRef = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimers = () => {
    if (timer.current) clearTimeout(timer.current);
    if (tick.current) clearInterval(tick.current);
  };

  const markRestored = useCallback(() => {
    if (netRef.current !== "reconnecting") return;
    clearTimers();
    attemptRef.current = 0;
    setAttempt(0);
    setNet("restored");
    timer.current = setTimeout(() => setNet("online"), 2500);
  }, []);

  const schedule = useCallback(
    (n: number) => {
      clearTimers();
      const wait = BACKOFF[Math.min(n, BACKOFF.length - 1)];
      setNextIn(wait);
      tick.current = setInterval(() => setNextIn((s) => Math.max(0, s - 1)), 1000);
      timer.current = setTimeout(async () => {
        attemptRef.current = n + 1;
        setAttempt(n + 1);
        if (await probe()) markRestored();
        else schedule(n + 1);
      }, wait * 1000);
    },
    [markRestored]
  );

  const startReconnecting = useCallback(() => {
    if (netRef.current === "reconnecting") return;
    setNet("reconnecting");
    attemptRef.current = 0;
    setAttempt(0);
    schedule(0);
  }, [schedule]);

  const retryNow = useCallback(async () => {
    clearTimers();
    attemptRef.current += 1;
    setAttempt(attemptRef.current);
    setNextIn(0);
    if (await probe()) markRestored();
    else schedule(attemptRef.current);
  }, [markRestored, schedule]);

  useEffect(() => {
    const offs = [
      onAppEvent("network-error", startReconnecting),
      onAppEvent("request-ok", () => {
        markRestored();
        setMaintenance(null);
      }),
      onAppEvent("maintenance", (p) => setMaintenance(p || {})),
      onAppEvent("rate-limited", (p) =>
        showToast(`Too many requests. Please wait ${p?.retryAfter ? `${p.retryAfter}s` : "a moment"} and try again.`, { kind: "warning", id: "rate-limited" })
      ),
      onAppEvent("timeout", () =>
        showToast("The server is taking too long. Your request may still complete — refresh before trying again.", { kind: "warning", id: "timeout" })
      ),
      onAppEvent("request-slow", ({ id }) => setSlow((s) => new Set(s).add(id))),
      onAppEvent("request-settled", ({ id }) =>
        setSlow((s) => {
          if (!s.has(id)) return s;
          const n = new Set(s);
          n.delete(id);
          return n;
        })
      ),
    ];
    // Coming back to the app while reconnecting → check right away.
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active" && netRef.current === "reconnecting") retryNow();
    });
    return () => {
      offs.forEach((off) => off());
      sub.remove();
      clearTimers();
    };
  }, [startReconnecting, markRestored, retryNow]);

  const showBar = net !== "online" || maintenance;

  return (
    <>
      {showBar && (
        <View pointerEvents="box-none" style={[styles.barWrap, { paddingTop: insets.top }]}>
          {net === "reconnecting" && (
            <View style={[styles.bar, { backgroundColor: "#FBEFD8" }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
              <ActivityIndicator size="small" color="#B45309" />
              <Text style={styles.barText} numberOfLines={2}>
                <Text style={{ fontWeight: "700" }}>No connection — reconnecting…</Text>
                {attempt > 0 ? ` Attempt ${attempt}.` : ""}
                {nextIn > 0 ? ` Next try in ${nextIn}s.` : ""}
              </Text>
              <Pressable onPress={retryNow} hitSlop={10}>
                <Text style={styles.barAction}>Retry</Text>
              </Pressable>
            </View>
          )}
          {net === "restored" && (
            <View style={[styles.bar, { backgroundColor: "#E3F3EA" }]} accessibilityLiveRegion="polite">
              <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
              <Text style={styles.barText}>
                <Text style={{ fontWeight: "700" }}>Back online.</Text>
              </Text>
            </View>
          )}
          {maintenance && (
            <View style={[styles.bar, { backgroundColor: "#E4ECFB" }]} accessibilityRole="alert">
              <Ionicons name="construct" size={18} color={COLORS.info} />
              <Text style={styles.barText} numberOfLines={2}>
                <Text style={{ fontWeight: "700" }}>Scheduled maintenance. </Text>
                {maintenance.message || "Some features are briefly unavailable."}
                {maintenance.retryAfter ? ` Back in ~${Math.ceil(maintenance.retryAfter / 60)} min.` : ""}
              </Text>
              <Pressable onPress={() => probe().then((ok) => ok && setMaintenance(null))} hitSlop={10}>
                <Text style={styles.barAction}>Check</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {slow.size > 0 && net === "online" && (
        <View pointerEvents="none" style={[styles.pill, { bottom: insets.bottom + 100 }]} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={COLORS.white} />
          <Text style={styles.pillText}>Still working… this can take a minute.</Text>
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  barWrap: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 999 },
  bar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  barText: { flex: 1, fontSize: 13, color: COLORS.text },
  barAction: { fontSize: 13, fontWeight: "700", color: COLORS.primary, textDecorationLine: "underline" },
  pill: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.text,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    zIndex: 998,
  },
  pillText: { color: COLORS.white, fontSize: 13 },
});

export default GlobalStatus;
