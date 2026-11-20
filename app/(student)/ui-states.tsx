import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ScreenWrapper } from "@/shared/ui/ScreenWrapper";
import { COLORS } from "@/shared/theme/colors";
import {
  ArchivedState,
  EmptyState,
  ErrorState,
  ExpiredState,
  FeatureUnavailableState,
  MaintenanceState,
  NoResultsState,
  NotFoundState,
  NotYetAvailableState,
  OfflineState,
  PendingState,
  PermissionDeniedState,
  RateLimitedState,
  SuccessState,
  TimeoutState,
} from "@/shared/ui/states/StateView";
import {
  DisabledReason,
  FieldError,
  InlineBanner,
  invalidInputStyle,
  LoadingState,
  PartialSuccess,
  ProgressBar,
  ReadOnlyBanner,
  SaveStatus,
  SaveStatusValue,
  SkeletonCard,
  TransferList,
} from "@/shared/ui/states/Feedback";
import { ConfirmDialog, ConflictDialog, UnsavedChangesDialog } from "@/shared/ui/states/Dialogs";
import { showToast, undoableAction } from "@/shared/ui/states/Toast";
import { OnboardingChecklist, LECTURER_ONBOARDING } from "@/shared/ui/states/OnboardingChecklist";
import { Button } from "@/shared/ui/Button";
import { emitAppEvent } from "@/services/appEvents";

/** Living reference for the 35 UI states, built from the shared components. */

const Section = ({ n, name, children }: { n: number; name: string; children: React.ReactNode }) => (
  <View style={styles.section}>
    <Text style={styles.num}>{String(n).padStart(2, "0")} / 35</Text>
    <Text style={styles.name}>{name}</Text>
    <View style={{ marginTop: 10 }}>{children}</View>
  </View>
);

export default function UiStatesScreen() {
  const [dialog, setDialog] = useState<null | "warning" | "confirm" | "conflict" | "unsaved">(null);
  const [email, setEmail] = useState("rahul@");
  const [pct, setPct] = useState(30);
  const [save, setSave] = useState<SaveStatusValue>("saving");
  const [rows, setRows] = useState(["Holiday notice", "Exam schedule"]);
  useEffect(() => {
    const id = setInterval(() => setPct((p) => (p >= 100 ? 10 : p + 5)), 600);
    return () => clearInterval(id);
  }, []);
  const emailBad = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const close = () => setDialog(null);

  return (
    <ScreenWrapper title="UI states" showHeader showBack>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Section n={1} name="Loading"><LoadingState label="Loading timetable…" /></Section>
        <Section n={2} name="Skeleton"><SkeletonCard /></Section>
        <Section n={3} name="Empty"><EmptyState title="No assignments yet" actionLabel="Post assignment" onAction={() => showToast("Opens form")} /></Section>
        <Section n={4} name="No results"><NoResultsState query="Rahul S" onClear={() => showToast("Cleared")} /></Section>
        <Section n={5} name="Error"><ErrorState onRetry={() => showToast("Retrying…")} /></Section>
        <Section n={6} name="Permission denied"><PermissionDeniedState feature="Payroll" requiredRole="Accountant" onRequestAccess={() => showToast("Request sent", { kind: "success" })} /></Section>
        <Section n={7} name="Not found"><NotFoundState thing="student" /></Section>
        <Section n={8} name="Offline"><OfflineState onRetry={() => emitAppEvent("network-error")} /></Section>
        <Section n={9} name="Validation">
          <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" style={[styles.input, emailBad && invalidInputStyle]} />
          <FieldError>{emailBad && "Enter a full email, like rahul@college.edu"}</FieldError>
        </Section>
        <Section n={10} name="Warning"><Button title="Delete department" variant="danger" onPress={() => setDialog("warning")} /></Section>
        <Section n={11} name="Success"><SuccessState title="Fee paid" description="Receipt #4821 sent to your email." /></Section>
        <Section n={12} name="Reconnecting"><Button title="Simulate connection loss" variant="outline" onPress={() => emitAppEvent("network-error")} /></Section>
        <Section n={13} name="Session expired">
          <InlineBanner tone="info" title="Your session has expired">Shown on the login screen after an automatic sign-out.</InlineBanner>
        </Section>
        <Section n={14} name="Unsaved changes"><Button title="Leave leave-request form" variant="outline" onPress={() => setDialog("unsaved")} /></Section>
        <Section n={15} name="Partial success">
          <PartialSuccess succeeded={8} itemLabel="files" failed={[{ name: "marks.xlsx", reason: "Too large" }, { name: "photo.heic", reason: "Unsupported format" }]} onRetryFailed={() => {}} />
        </Section>
        <Section n={16} name="Disabled">
          <Button title="Submit marks" disabled onPress={() => {}} />
          <DisabledReason visible>Fill in all subject marks to submit</DisabledReason>
        </Section>
        <Section n={17} name="Confirmation"><Button title="Publish results" onPress={() => setDialog("confirm")} /></Section>
        <Section n={18} name="Timeout"><TimeoutState isPayment onCheckStatus={() => showToast("Checking…")} /></Section>
        <Section n={19} name="Conflict"><Button title="Save attendance" variant="outline" onPress={() => setDialog("conflict")} /></Section>
        <Section n={20} name="Upload / download">
          <TransferList
            items={[
              { id: "1", name: "assignment.pdf", loaded: 2e6, total: 2e6, status: "done" },
              { id: "2", name: "project.zip", loaded: (pct / 100) * 8e6, total: 8e6, status: "active" },
              { id: "3", name: "video.mp4", status: "error", error: "Larger than 25 MB" },
            ]}
            onRetry={() => {}}
            onCancel={() => {}}
          />
        </Section>
        <Section n={21} name="Background processing"><ProgressBar label="Generating hall ticket" percent={pct} /></Section>
        <Section n={22} name="Maintenance"><MaintenanceState until="11:30 PM" onCheck={() => emitAppEvent("maintenance", { retryAfter: 900 })} /></Section>
        <Section n={23} name="Progress"><ProgressBar label="report.pdf" loaded={(pct / 100) * 21e6} total={21e6} onCancel={() => {}} /></Section>
        <Section n={24} name="First-time user"><OnboardingChecklist userId="gallery-demo" name="Vikas" steps={LECTURER_ONBOARDING} style={{ marginHorizontal: 0 }} /></Section>
        <Section n={25} name="Rate limited"><RateLimitedState seconds={42} /></Section>
        <Section n={26} name="Pending approval"><PendingState title="Leave request pending" submittedAt="today, 10:15 AM" /></Section>
        <Section n={27} name="Read-only"><ReadOnlyBanner reason="Semester 4 marks were locked by the Exam Cell." /></Section>
        <Section n={28} name="Expired"><ExpiredState title="OTP expired" renewLabel="Send a new OTP" onRenew={() => {}} /></Section>
        <Section n={29} name="Undo">
          {rows.map((r) => (
            <Pressable
              key={r}
              style={styles.row}
              onPress={() =>
                undoableAction({
                  message: `"${r}" deleted`,
                  apply: () => setRows((x) => x.filter((y) => y !== r)),
                  revert: () => setRows((x) => (x.includes(r) ? x : [...x, r])),
                  commit: async () => {},
                })
              }
            >
              <Text style={{ color: COLORS.text }}>{r}</Text>
              <Text style={{ color: COLORS.error, fontWeight: "600" }}>Delete</Text>
            </Pressable>
          ))}
        </Section>
        <Section n={30} name="Saving / autosave">
          <SaveStatus status={save} savedAt="10:42 AM" onRetry={() => setSave("saving")} />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
            {(["saving", "saved", "error", "offline"] as const).map((s) => (
              <Pressable key={s} onPress={() => setSave(s)} style={styles.chip}>
                <Text style={{ fontSize: 12 }}>{s}</Text>
              </Pressable>
            ))}
          </View>
        </Section>
        <Section n={31} name="Feature unavailable"><FeatureUnavailableState feature="Hostel" /></Section>
        <Section n={32} name="Archived"><ArchivedState thing="batch (2021–25)" /></Section>
        <Section n={33} name="Not yet published"><NotYetAvailableState title="Results not published yet" /></Section>
        <Section n={34} name="Slow request">
          <InlineBanner tone="info" title="Still working…">A pill appears automatically for any request over 8 seconds.</InlineBanner>
        </Section>
        <Section n={35} name="Update available">
          <InlineBanner tone="info" title="A new version is available" action={{ label: "Update", onPress: () => {} }}>
            Live: UpdatePrompt checks /api/app-version/ on launch — a banner when a newer version exists, a blocking screen below the minimum supported version.
          </InlineBanner>
        </Section>
      </ScrollView>

      <ConfirmDialog
        visible={dialog === "warning"}
        danger
        title="Delete Mechanical Engineering?"
        consequences={["42 staff will be unassigned", "6 timetables will be deleted"]}
        confirmLabel="Yes, delete"
        onCancel={close}
        onConfirm={close}
      />
      <ConfirmDialog
        visible={dialog === "confirm"}
        title="Publish Semester 4 results?"
        description="Students and parents will be notified and marks will be locked."
        confirmText="PUBLISH"
        confirmLabel="Publish results"
        onCancel={close}
        onConfirm={close}
      />
      <ConflictDialog
        visible={dialog === "conflict"}
        editedBy="Prof. Kulkarni"
        editedAt="10:41 AM"
        diff={[{ field: "r12", label: "Roll 12 – Sneha", mine: "Present", theirs: "Absent" }]}
        onKeepMine={close}
        onUseTheirs={close}
        onClose={close}
      />
      <UnsavedChangesDialog visible={dialog === "unsaved"} itemName="your leave request" onSave={close} onDiscard={close} onStay={close} />
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  section: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  num: { fontSize: 11, color: COLORS.secondary, fontWeight: "600" },
  name: { fontSize: 16, fontWeight: "700", color: COLORS.text },
  input: { height: 46, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 14, color: COLORS.text },
  row: { flexDirection: "row", justifyContent: "space-between", padding: 12, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, marginBottom: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
});
