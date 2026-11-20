import React, { useEffect, useRef } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { COLORS } from "@/shared/theme/colors";
import { TONE_COLORS, Tone } from "./StateView";

// ── Loading & skeleton ────────────────────────────────────────────────────

export const LoadingState = ({ label = "Loading…", fullScreen = false }: { label?: string; fullScreen?: boolean }) => (
  <View style={[styles.loading, fullScreen && { flex: 1 }]} accessibilityLiveRegion="polite">
    <ActivityIndicator size="large" color={COLORS.primary} />
    <Text style={styles.loadingText}>{label}</Text>
  </View>
);

/** A pulsing grey block. Compose to mirror the real layout. */
export const SkeletonBlock = ({ width = "100%", height = 14, radius = 6, style }: { width?: number | `${number}%`; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) => {
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: COLORS.surfaceDark, opacity }, style]} />;
};

export const SkeletonCard = ({ style }: { style?: StyleProp<ViewStyle> }) => (
  <View style={[styles.card, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}>
      <SkeletonBlock width={40} height={40} radius={20} />
      <View style={{ flex: 1, marginLeft: 12, gap: 8 }}>
        <SkeletonBlock width="60%" />
        <SkeletonBlock width="35%" height={12} />
      </View>
    </View>
    <View style={{ gap: 8 }}>
      <SkeletonBlock width="95%" />
      <SkeletonBlock width="80%" />
    </View>
  </View>
);

/** A few skeleton cards — drop-in replacement for a full-screen spinner on lists. */
export const SkeletonList = ({ count = 4 }: { count?: number }) => (
  <View style={{ padding: 16, gap: 12 }} accessibilityLabel="Loading" accessibilityRole="progressbar">
    {Array.from({ length: count }).map((_, i) => (
      <SkeletonCard key={i} />
    ))}
  </View>
);

// ── Progress ──────────────────────────────────────────────────────────────

export const formatBytes = (bytes?: number) => {
  if (bytes == null || Number.isNaN(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

type ProgressProps = {
  label: string;
  loaded?: number;
  total?: number;
  percent?: number;
  status?: "active" | "done" | "error";
  onCancel?: () => void;
};

/** Real progress from axios onUploadProgress/onDownloadProgress, never a fake timer. */
export const ProgressBar: React.FC<ProgressProps> = ({ label, loaded = 0, total, percent, status = "active", onCancel }) => {
  const pct = percent ?? (total ? Math.round((loaded / total) * 100) : null);
  const color = status === "error" ? COLORS.error : status === "done" ? COLORS.success : COLORS.secondary;
  return (
    <View style={{ width: "100%" }}>
      <View style={styles.progressHead}>
        <Text style={styles.progressLabel} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.progressMeta}>
          {total ? `${formatBytes(loaded)} / ${formatBytes(total)} · ` : ""}
          {pct != null ? `${pct}%` : "Working…"}
        </Text>
      </View>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={pct != null ? { min: 0, max: 100, now: pct } : undefined}
      >
        <View style={[styles.fill, { width: `${pct ?? 30}%`, backgroundColor: color }]} />
      </View>
      {onCancel && status === "active" && (
        <Pressable onPress={onCancel} hitSlop={8} style={{ marginTop: 6, alignSelf: "flex-start" }}>
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      )}
    </View>
  );
};

export type TransferItem = {
  id: string;
  name: string;
  loaded?: number;
  total?: number;
  status: "queued" | "active" | "done" | "error";
  error?: string | null;
};

/** Multi-file upload/download list with per-file progress, retry and cancel. */
export const TransferList = ({
  title = "Uploads",
  items,
  onRetry,
  onCancel,
}: {
  title?: string;
  items: TransferItem[];
  onRetry?: (i: TransferItem) => void;
  onCancel?: (i: TransferItem) => void;
}) => (
  <View style={styles.card}>
    <Text style={styles.transferTitle}>
      {title} · {items.filter((i) => i.status === "done").length} of {items.length} done
    </Text>
    {items.map((item) => (
      <View key={item.id} style={styles.transferRow}>
        <Ionicons name="document-outline" size={20} color={COLORS.secondary} />
        <View style={{ flex: 1, marginHorizontal: 10 }}>
          {item.status === "error" || item.status === "queued" ? (
            <>
              <Text style={styles.progressLabel} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={[styles.progressMeta, item.status === "error" && { color: COLORS.error }]}>
                {item.status === "error" ? item.error || "Failed" : "Waiting…"}
              </Text>
            </>
          ) : (
            <ProgressBar label={item.name} loaded={item.loaded} total={item.total} status={item.status} />
          )}
        </View>
        {item.status === "done" && <Ionicons name="checkmark-circle" size={20} color={COLORS.success} />}
        {item.status === "error" && onRetry && (
          <Pressable onPress={() => onRetry(item)} hitSlop={8} accessibilityLabel={`Retry ${item.name}`}>
            <Ionicons name="refresh" size={20} color={COLORS.primary} />
          </Pressable>
        )}
        {(item.status === "active" || item.status === "queued") && onCancel && (
          <Pressable onPress={() => onCancel(item)} hitSlop={8} accessibilityLabel={`Cancel ${item.name}`}>
            <Ionicons name="close" size={20} color={COLORS.textSecondary} />
          </Pressable>
        )}
      </View>
    ))}
  </View>
);

/** Batch finished with some failures: counts, reason per failure, retry only the failed ones. */
export const PartialSuccess = ({
  succeeded,
  failed,
  itemLabel = "items",
  onRetryFailed,
  retrying,
}: {
  succeeded: number;
  failed: { id?: string | number; name: string; reason?: string }[];
  itemLabel?: string;
  onRetryFailed?: () => void;
  retrying?: boolean;
}) => (
  <View style={[styles.banner, { backgroundColor: TONE_COLORS.warning.bg }]} accessibilityRole="alert">
    <Ionicons name="warning-outline" size={20} color={TONE_COLORS.warning.fg} />
    <View style={{ flex: 1, marginLeft: 10 }}>
      <Text style={styles.bannerTitle}>
        {succeeded} of {succeeded + failed.length} {itemLabel} done · {failed.length} failed
      </Text>
      <Text style={styles.bannerBody}>The successful ones are saved.</Text>
      {failed.map((f, i) => (
        <Text key={f.id ?? i} style={[styles.bannerBody, { marginTop: 4 }]}>
          • <Text style={{ fontWeight: "600", color: COLORS.text }}>{f.name}</Text>
          {f.reason ? ` — ${f.reason}` : ""}
        </Text>
      ))}
      {onRetryFailed && (
        <Pressable onPress={onRetryFailed} disabled={retrying} style={[styles.smallBtn, retrying && { opacity: 0.6 }]}>
          <Text style={styles.smallBtnText}>{retrying ? "Retrying…" : `Retry ${failed.length} failed`}</Text>
        </Pressable>
      )}
    </View>
  </View>
);

// ── Banners ───────────────────────────────────────────────────────────────

const BANNER_ICON: Record<Tone, React.ComponentProps<typeof Ionicons>["name"]> = {
  neutral: "information-circle-outline",
  info: "information-circle-outline",
  success: "checkmark-circle-outline",
  warning: "warning-outline",
  error: "alert-circle-outline",
};

export const InlineBanner = ({
  tone = "info",
  title,
  children,
  action,
  onDismiss,
  style,
}: {
  tone?: Tone;
  title?: string;
  children?: React.ReactNode;
  action?: { label: string; onPress: () => void };
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
}) => {
  const c = TONE_COLORS[tone];
  return (
    <View style={[styles.banner, { backgroundColor: c.bg }, style]} accessibilityRole={tone === "error" || tone === "warning" ? "alert" : "text"}>
      <Ionicons name={BANNER_ICON[tone]} size={20} color={c.fg} />
      <View style={{ flex: 1, marginLeft: 10 }}>
        {!!title && <Text style={styles.bannerTitle}>{title}</Text>}
        {typeof children === "string" ? <Text style={styles.bannerBody}>{children}</Text> : children}
        {action && (
          <Pressable onPress={action.onPress} hitSlop={6} style={{ marginTop: 6, alignSelf: "flex-start" }}>
            <Text style={[styles.link, { color: c.fg }]}>{action.label}</Text>
          </Pressable>
        )}
      </View>
      {onDismiss && (
        <Pressable onPress={onDismiss} hitSlop={8} accessibilityLabel="Dismiss">
          <Ionicons name="close" size={18} color={COLORS.textSecondary} />
        </Pressable>
      )}
    </View>
  );
};

export const ReadOnlyBanner = ({ reason = "This record is locked and can't be edited." }: { reason?: string }) => (
  <InlineBanner tone="info" title="View only">
    {reason}
  </InlineBanner>
);

// ── Validation & disabled ─────────────────────────────────────────────────

export const FieldError = ({ children }: { children?: React.ReactNode }) =>
  children ? (
    <View style={styles.fieldError} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle" size={14} color={COLORS.error} />
      <Text style={styles.fieldErrorText}>{children}</Text>
    </View>
  ) : null;

/** Style for an input in its invalid state. */
export const invalidInputStyle: ViewStyle = { borderColor: COLORS.error, borderWidth: 1.5 };

/** Shows *why* an action is disabled, under the button. */
export const DisabledReason = ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
  visible ? <Text style={styles.disabledReason}>{children}</Text> : null;

// ── Save status ───────────────────────────────────────────────────────────

export type SaveStatusValue = "idle" | "saving" | "saved" | "error" | "offline";

export const SaveStatus = ({ status, savedAt, onRetry }: { status: SaveStatusValue; savedAt?: string | null; onRetry?: () => void }) => {
  if (status === "idle") return null;
  const map = {
    saving: { icon: null, text: "Saving…", color: COLORS.textSecondary },
    saved: { icon: "checkmark-circle" as const, text: `All changes saved${savedAt ? ` · ${savedAt}` : ""}`, color: COLORS.success },
    error: { icon: "alert-circle" as const, text: "Couldn't save", color: COLORS.error },
    offline: { icon: "cloud-offline" as const, text: "Saved on this phone — will sync when online", color: "#B45309" },
  }[status];
  return (
    <View style={styles.saveRow} accessibilityLiveRegion="polite">
      {map.icon ? <Ionicons name={map.icon} size={14} color={map.color} /> : <ActivityIndicator size="small" color={map.color} />}
      <Text style={[styles.saveText, { color: map.color }]}>{map.text}</Text>
      {status === "error" && onRetry && (
        <Pressable onPress={onRetry} hitSlop={8}>
          <Text style={[styles.link, { color: COLORS.error }]}>Retry</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  loading: { alignItems: "center", justifyContent: "center", paddingVertical: 40, gap: 12 },
  loadingText: { color: COLORS.textSecondary, fontSize: 14 },
  card: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  progressHead: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6, gap: 8 },
  progressLabel: { flex: 1, fontSize: 13, fontWeight: "600", color: COLORS.text },
  progressMeta: { fontSize: 12, color: COLORS.textSecondary },
  track: { height: 8, borderRadius: 4, backgroundColor: COLORS.surfaceDark, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
  cancel: { fontSize: 13, fontWeight: "600", color: COLORS.textSecondary },
  transferTitle: { fontSize: 14, fontWeight: "700", color: COLORS.text, marginBottom: 8 },
  transferRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  banner: { flexDirection: "row", alignItems: "flex-start", borderRadius: 14, padding: 14 },
  bannerTitle: { fontSize: 14, fontWeight: "700", color: COLORS.text },
  bannerBody: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 18 },
  link: { fontSize: 13, fontWeight: "700", textDecorationLine: "underline" },
  smallBtn: { marginTop: 10, alignSelf: "flex-start", backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  smallBtnText: { color: COLORS.white, fontWeight: "600", fontSize: 13 },
  fieldError: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  fieldErrorText: { color: COLORS.error, fontSize: 12.5 },
  disabledReason: { marginTop: 6, fontSize: 12.5, color: COLORS.textSecondary, textAlign: "center" },
  saveRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  saveText: { fontSize: 12.5, fontWeight: "500" },
});
