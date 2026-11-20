import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { COLORS } from "@/shared/theme/colors";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
export type Tone = "neutral" | "info" | "success" | "warning" | "error";

export const TONE_COLORS: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: "#F3E8F4", fg: COLORS.secondary },
  info: { bg: "#E4ECFB", fg: COLORS.info },
  success: { bg: "#E3F3EA", fg: COLORS.success },
  warning: { bg: "#FBEFD8", fg: "#B45309" },
  error: { bg: "#FBE5E3", fg: COLORS.error },
};

type Action = { label: string; onPress: () => void; disabled?: boolean };

export type StateViewProps = {
  icon?: IconName;
  tone?: Tone;
  title?: string;
  description?: string;
  primaryAction?: Action | false | null;
  secondaryAction?: Action | false | null;
  children?: React.ReactNode;
  /** Fill the screen (centered) instead of sitting inline in a list/card. */
  fullScreen?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Building block for every full-panel state: icon, title, plain-language
 * explanation, at most two actions. Use it as a FlatList ListEmptyComponent
 * or in place of the screen body.
 */
export const StateView: React.FC<StateViewProps> = ({
  icon = "file-tray-outline",
  tone = "neutral",
  title,
  description,
  primaryAction,
  secondaryAction,
  children,
  fullScreen = false,
  style,
}) => {
  const c = TONE_COLORS[tone];
  return (
    <View
      style={[styles.container, fullScreen && styles.fullScreen, style]}
      accessibilityRole={tone === "error" ? "alert" : "summary"}
    >
      <View style={[styles.iconWrap, { backgroundColor: c.bg }]}>
        <Ionicons name={icon} size={28} color={c.fg} />
      </View>
      {!!title && <Text style={styles.title}>{title}</Text>}
      {!!description && <Text style={styles.description}>{description}</Text>}
      {children && <View style={styles.children}>{children}</View>}
      {(primaryAction || secondaryAction) && (
        <View style={styles.actions}>
          {primaryAction && (
            <Pressable
              accessibilityRole="button"
              onPress={primaryAction.onPress}
              disabled={primaryAction.disabled}
              style={({ pressed }) => [styles.primaryBtn, (pressed || primaryAction.disabled) && { opacity: 0.7 }]}
            >
              <Text style={styles.primaryText}>{primaryAction.label}</Text>
            </Pressable>
          )}
          {secondaryAction && (
            <Pressable
              accessibilityRole="button"
              onPress={secondaryAction.onPress}
              disabled={secondaryAction.disabled}
              style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.secondaryText}>{secondaryAction.label}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
};

// ── Presets (wording + icon only; every prop can be overridden) ───────────

type P = Partial<StateViewProps>;

export const EmptyState = ({ actionLabel, onAction, ...rest }: P & { actionLabel?: string; onAction?: () => void }) => (
  <StateView
    icon="file-tray-outline"
    title="Nothing here yet"
    description="Items will show up here once they're added."
    primaryAction={onAction && { label: actionLabel || "Add new", onPress: onAction }}
    {...rest}
  />
);

export const NoResultsState = ({ query, onClear, ...rest }: P & { query?: string; onClear?: () => void }) => (
  <StateView
    icon="search-outline"
    title={query ? `No results for "${query}"` : "No matching results"}
    description="Try a different search or clear the filters."
    primaryAction={onClear && { label: "Clear filters", onPress: onClear }}
    {...rest}
  />
);

export const ErrorState = ({ onRetry, retrying, ...rest }: P & { onRetry?: () => void; retrying?: boolean }) => (
  <StateView
    icon="alert-circle-outline"
    tone="error"
    title="Couldn't load this"
    description="Something went wrong on our side. Your data is safe — please try again."
    primaryAction={onRetry && { label: retrying ? "Retrying…" : "Try again", onPress: onRetry, disabled: retrying }}
    {...rest}
  />
);

export const PermissionDeniedState = ({
  feature = "this",
  requiredRole,
  onRequestAccess,
  onBack,
  ...rest
}: P & { feature?: string; requiredRole?: string; onRequestAccess?: () => void; onBack?: () => void }) => (
  <StateView
    icon="lock-closed-outline"
    tone="warning"
    title={`You don't have access to ${feature}`}
    description={`${requiredRole ? `This needs the ${requiredRole} role. ` : ""}Ask your college administrator if you need it.`}
    primaryAction={onRequestAccess && { label: "Request access", onPress: onRequestAccess }}
    secondaryAction={onBack && { label: "Go back", onPress: onBack }}
    {...rest}
  />
);

export const NotFoundState = ({ thing = "page", onHome, ...rest }: P & { thing?: string; onHome?: () => void }) => (
  <StateView
    icon="compass-outline"
    title={`We couldn't find that ${thing}`}
    description="It may have been moved or deleted."
    primaryAction={onHome && { label: "Go to home", onPress: onHome }}
    {...rest}
  />
);

export const OfflineState = ({ onRetry, ...rest }: P & { onRetry?: () => void }) => (
  <StateView
    icon="cloud-offline-outline"
    tone="warning"
    title="You're offline"
    description="Check your Wi-Fi or mobile data. We'll reload as soon as you're back."
    primaryAction={onRetry && { label: "Retry now", onPress: onRetry }}
    {...rest}
  />
);

export const TimeoutState = ({ isPayment, onCheckStatus, onRetry, ...rest }: P & { isPayment?: boolean; onCheckStatus?: () => void; onRetry?: () => void }) => (
  <StateView
    icon="time-outline"
    tone="warning"
    title="This is taking longer than expected"
    description={
      isPayment
        ? "The payment gateway didn't answer in time. Don't pay again — check the status first. If money was deducted it will appear here."
        : "The server didn't respond in time. Your request may still finish."
    }
    primaryAction={
      isPayment ? onCheckStatus && { label: "Check payment status", onPress: onCheckStatus } : onRetry && { label: "Try again", onPress: onRetry }
    }
    {...rest}
  />
);

export const MaintenanceState = ({ until, onCheck, ...rest }: P & { until?: string; onCheck?: () => void }) => (
  <StateView
    icon="construct-outline"
    tone="info"
    title="Scheduled maintenance"
    description={`We're upgrading CampusNexus${until ? ` until about ${until}` : ""}. Nothing you saved is lost.`}
    primaryAction={onCheck && { label: "Check again", onPress: onCheck }}
    {...rest}
  />
);

export const FeatureUnavailableState = ({ feature = "This feature", ...rest }: P & { feature?: string }) => (
  <StateView
    icon="apps-outline"
    title={`${feature} isn't turned on`}
    description="Your college hasn't enabled this module for your role yet."
    {...rest}
  />
);

export const ExpiredState = ({ onRenew, renewLabel = "Get a new one", ...rest }: P & { onRenew?: () => void; renewLabel?: string }) => (
  <StateView
    icon="hourglass-outline"
    tone="warning"
    title="This has expired"
    description="For your security this only works for a limited time."
    primaryAction={onRenew && { label: renewLabel, onPress: onRenew }}
    {...rest}
  />
);

export const PendingState = ({ submittedAt, ...rest }: P & { submittedAt?: string }) => (
  <StateView
    icon="hourglass-outline"
    tone="info"
    title="Waiting for approval"
    description={`We'll notify you as soon as it's reviewed.${submittedAt ? ` Submitted ${submittedAt}.` : ""}`}
    {...rest}
  />
);

export const ArchivedState = ({ thing = "record", ...rest }: P & { thing?: string }) => (
  <StateView icon="archive-outline" title={`This ${thing} is archived`} description="It's kept for your records but can't be changed." {...rest} />
);

export const SuccessState = ({ nextLabel, onNext, ...rest }: P & { nextLabel?: string; onNext?: () => void }) => (
  <StateView
    icon="checkmark-circle-outline"
    tone="success"
    title="Done!"
    primaryAction={onNext && { label: nextLabel || "Continue", onPress: onNext }}
    {...rest}
  />
);

export const RateLimitedState = ({ seconds, ...rest }: P & { seconds?: number }) => (
  <StateView
    icon="timer-outline"
    tone="warning"
    title="Too many attempts"
    description={`Please wait ${seconds ? `${seconds} seconds` : "a moment"} before trying again.`}
    {...rest}
  />
);

export const NotYetAvailableState = (rest: P) => (
  <StateView icon="document-text-outline" title="Not published yet" description="This will appear here once it's released." {...rest} />
);

const styles = StyleSheet.create({
  container: { alignItems: "center", justifyContent: "center", paddingVertical: 40, paddingHorizontal: 24 },
  fullScreen: { flex: 1 },
  iconWrap: { width: 56, height: 56, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  title: { fontSize: 17, fontWeight: "700", color: COLORS.text, textAlign: "center", marginBottom: 6 },
  description: { fontSize: 14, lineHeight: 20, color: COLORS.textSecondary, textAlign: "center", maxWidth: 320 },
  children: { marginTop: 16, alignSelf: "stretch" },
  actions: { marginTop: 20, flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" },
  primaryBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 20, height: 44, borderRadius: 12, justifyContent: "center" },
  primaryText: { color: COLORS.white, fontWeight: "600", fontSize: 15 },
  secondaryBtn: { borderWidth: 1.5, borderColor: COLORS.border, paddingHorizontal: 20, height: 44, borderRadius: 12, justifyContent: "center", backgroundColor: COLORS.surface },
  secondaryText: { color: COLORS.primary, fontWeight: "600", fontSize: 15 },
});

export default StateView;
