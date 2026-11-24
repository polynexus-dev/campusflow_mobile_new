import React, { useCallback, useEffect, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, RefreshControl, Alert } from "react-native";
import { COLORS } from "@/shared/theme/colors";
import { ScreenWrapper } from "@/shared/ui/ScreenWrapper";
import { listStyles as s, badgeStyle, errorMessage } from "@/shared/ui/listStyles";
import {
  clearanceApi, ClearanceCertificate, ClearanceGate, ClearanceRequest, ClearanceStep, OpenFlow,
  STATUS_LABEL, STATUS_TONE,
} from "../api/clearanceApi";
import { NoteModal } from "../components/NoteModal";

const cycleLabel = (r: ClearanceRequest) =>
  [r.academic_year_name, r.term_name].filter(Boolean).join(" · ") ||
  (r.cycle_type === "final_exit" ? "Final exit" : r.cycle_type === "periodic" ? "This term" : "One-time");

/**
 * The student's clearances: every flow they're in (college-wide and
 * department), step by step. Rejected steps are resubmitted after fixing;
 * flows that allow it (e.g. TC) can be applied for here.
 */
export const ClearanceScreen: React.FC = () => {
  const [requests, setRequests] = useState<ClearanceRequest[]>([]);
  const [gate, setGate] = useState<ClearanceGate | null>(null);
  const [openFlows, setOpenFlows] = useState<OpenFlow[]>([]);
  const [certificate, setCertificate] = useState<ClearanceCertificate | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resubmitting, setResubmitting] = useState<ClearanceStep | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState<ClearanceRequest | null>(null);
  const [downloading, setDownloading] = useState<number | null>(null);

  const downloadPdf = async (req: ClearanceRequest) => {
    setDownloading(req.id);
    try {
      const result = await clearanceApi.downloadPdf(req.id, req.flow_name);
      if (result.status === "saved") {
        Alert.alert("Downloaded", `No-Dues PDF saved to "${result.folderName}".`, [
          { text: "OK", style: "cancel" },
          { text: "Open", onPress: () => result.open().catch(() => Alert.alert("No PDF viewer", "Install a PDF viewer to open the file.")) },
        ]);
      }
    } catch (err) {
      Alert.alert("Couldn't download", errorMessage(err, "Please try again."));
    } finally {
      setDownloading(null);
    }
  };

  const submitToDepartment = async (note: string) => {
    if (!submitting) return;
    setBusy(true);
    try {
      await clearanceApi.submitToDepartment(submitting.id, note);
      setSubmitting(null);
      Alert.alert("Submitted", "Your department will confirm once they receive it.");
      fetchData();
    } catch (err) {
      Alert.alert("Couldn't submit", errorMessage(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const [reqs, gateRes, flows, cert] = await Promise.allSettled([
        clearanceApi.getMyRequests(),
        clearanceApi.getMyGate(),
        clearanceApi.getOpenFlows(),
        clearanceApi.getCertificate(),
      ]);
      if (reqs.status === "fulfilled") setRequests(reqs.value);
      else setError(errorMessage(reqs.reason, "Couldn't load your clearances."));
      setGate(gateRes.status === "fulfilled" ? gateRes.value : null);
      setOpenFlows(flows.status === "fulfilled" ? flows.value : []);
      setCertificate(cert.status === "fulfilled" ? cert.value : null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const apply = (flow: OpenFlow) =>
    Alert.alert(`Apply for ${flow.name}?`, "Each office will be asked to sign off.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Apply",
        onPress: async () => {
          try {
            await clearanceApi.apply(flow.id);
            fetchData();
          } catch (err) {
            Alert.alert("Couldn't apply", errorMessage(err, "Please try again."));
          }
        },
      },
    ]);

  const resubmit = async (note: string) => {
    if (!resubmitting) return;
    setBusy(true);
    try {
      await clearanceApi.resubmit(resubmitting.id, note);
      setResubmitting(null);
      Alert.alert("Sent back for review", "The same approver will check it again.");
      fetchData();
    } catch (err) {
      Alert.alert("Couldn't resubmit", errorMessage(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const active = requests.filter((r) => r.status !== "cleared");
  const done = requests.filter((r) => r.status === "cleared");

  return (
    <ScreenWrapper title="Clearance (No Dues)" showHeader showBack style={s.container}>
      {loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[s.listContent, { paddingTop: 16 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}
        >
          {error ? <Text style={s.errorText}>{error}</Text> : null}

          {gate && (
            <View style={[s.card, { borderColor: gate.is_cleared ? "#86EFAC" : "#FCD34D" }]}>
              <Text style={s.title}>{gate.is_cleared ? "You're cleared for this term" : "Clearance pending for this term"}</Text>
              <Text style={s.meta}>
                {gate.is_cleared
                  ? "Exams and promotion aren't blocked by clearance."
                  : gate.not_started_flows?.length
                    ? `Not started yet: ${gate.not_started_flows.map((f) => f.name).join(", ")}. Your college will start it.`
                    : "Finish the steps below. Pending clearance can block exams and promotion."}
              </Text>
            </View>
          )}

          {openFlows.length > 0 && (
            <>
              <Text style={s.sectionTitle}>You can apply for</Text>
              {openFlows.map((flow) => (
                <View key={flow.id} style={s.card}>
                  <View style={s.row}>
                    <Text style={s.title}>{flow.name}</Text>
                    {flow.already_applied ? (
                      <Text style={s.meta}>Applied</Text>
                    ) : (
                      <TouchableOpacity
                        onPress={() => apply(flow)}
                        style={{ backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 }}
                      >
                        <Text style={{ color: "#fff", fontWeight: "bold", fontSize: 12 }}>Apply</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {flow.description ? <Text style={s.meta}>{flow.description}</Text> : null}
                </View>
              ))}
            </>
          )}

          {!error && requests.length === 0 && (
            <Text style={s.emptyText}>
              No clearances yet. When your college or department starts one, each sign-off you need shows up here.
            </Text>
          )}

          {active.map((req) => (
            <View key={req.id} style={s.card}>
              <View style={s.row}>
                <Text style={s.title}>{req.flow_name}</Text>
                <View style={badgeStyle(STATUS_TONE[req.status]).container}>
                  <Text style={badgeStyle(STATUS_TONE[req.status]).text}>{STATUS_LABEL[req.status]}</Text>
                </View>
              </View>
              <Text style={s.meta}>
                {cycleLabel(req)} · {req.approval_mode === "sequential" ? "Steps open one after another" : "All steps open together"}
              </Text>
              <View style={s.divider} />
              {[...req.items].sort((a, b) => a.step_order - b.step_order || a.id - b.id).map((item) => (
                <StepRow key={item.id} item={item} sequential={req.approval_mode === "sequential"} onResubmit={() => setResubmitting(item)} />
              ))}
            </View>
          ))}

          {certificate && (
            <View style={[s.card, { borderColor: "#86EFAC" }]}>
              <Text style={s.title}>No-dues certificate</Text>
              <Text style={s.meta}>
                {certificate.student_name} ({certificate.student_id}){certificate.department ? ` · ${certificate.department}` : ""}
              </Text>
              <Text style={s.meta}>Cleared on {new Date(certificate.cleared_on).toLocaleDateString()}</Text>
              <View style={s.divider} />
              {certificate.desks.map((d, i) => (
                <Text key={`${d.desk}-${i}`} style={s.meta}>
                  ✓ {d.desk}{d.cleared_by ? ` — ${d.cleared_by}` : ""}
                </Text>
              ))}
            </View>
          )}

          {done.length > 0 && (
            <>
              <Text style={s.sectionTitle}>Completed</Text>
              <Text style={[s.meta, { marginTop: -4 }]}>Download your No-Dues PDF, then submit it to your department.</Text>
              {done.map((req) => (
                <View key={req.id} style={s.card}>
                  <View style={s.row}>
                    <Text style={s.title}>{req.flow_name}</Text>
                    <View style={badgeStyle("green").container}>
                      <Text style={badgeStyle("green").text}>CLEARED</Text>
                    </View>
                  </View>
                  <Text style={s.meta}>
                    {cycleLabel(req)}
                    {req.completed_at ? ` · ${new Date(req.completed_at).toLocaleDateString()}` : ""}
                  </Text>
                  <Text
                    style={[
                      s.meta,
                      { marginTop: 6, fontWeight: "600", color: req.received_at ? "#16A34A" : req.submitted_at ? "#B45309" : "#64748B" },
                    ]}
                  >
                    {req.received_at
                      ? `Received by department${req.received_by_name ? ` (${req.received_by_name})` : ""} on ${new Date(req.received_at).toLocaleDateString()}`
                      : req.submitted_at
                        ? `Submitted ${new Date(req.submitted_at).toLocaleDateString()}: waiting for the department`
                        : "Not submitted to your department yet"}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                    <TouchableOpacity
                      onPress={() => downloadPdf(req)}
                      disabled={downloading === req.id}
                      style={{ flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: COLORS.primary, alignItems: "center" }}
                    >
                      {downloading === req.id ? (
                        <ActivityIndicator color={COLORS.primary} />
                      ) : (
                        <Text style={{ color: COLORS.primary, fontWeight: "bold" }}>Download PDF</Text>
                      )}
                    </TouchableOpacity>
                    {!req.submitted_at && (
                      <TouchableOpacity
                        onPress={() => setSubmitting(req)}
                        style={{ flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: COLORS.primary, alignItems: "center" }}
                      >
                        <Text style={{ color: "#fff", fontWeight: "bold" }}>Submit to dept.</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))}
            </>
          )}
        </ScrollView>
      )}

      <NoteModal
        visible={!!submitting}
        title={`Submit to department: ${submitting?.flow_name ?? ""}`}
        placeholder="Note for the department (optional)"
        confirmLabel="Submit"
        busy={busy}
        onCancel={() => setSubmitting(null)}
        onConfirm={submitToDepartment}
      />

      <NoteModal
        visible={!!resubmitting}
        title={`Resubmit: ${resubmitting?.title ?? ""}`}
        hint={resubmitting?.remarks ? `Rejected: ${resubmitting.remarks}` : undefined}
        placeholder="What did you fix? e.g. Returned the book on 20 Nov"
        confirmLabel="Send for review"
        busy={busy}
        onCancel={() => setResubmitting(null)}
        onConfirm={resubmit}
      />
    </ScreenWrapper>
  );
};

const StepRow: React.FC<{ item: ClearanceStep; sequential: boolean; onResubmit: () => void }> = ({ item, sequential, onResubmit }) => {
  const tone = STATUS_TONE[item.status] ?? "gray";
  return (
    <View style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#F1F5F9" }}>
      <View style={s.row}>
        <Text style={[s.title, { fontSize: 13 }]}>
          {sequential ? `${item.step_order}. ` : ""}{item.title || item.desk_name}
        </Text>
        <View style={badgeStyle(tone).container}>
          <Text style={badgeStyle(tone).text}>{STATUS_LABEL[item.status] ?? item.status.toUpperCase()}</Text>
        </View>
      </View>
      {item.approver_name ? <Text style={s.meta}>Approver: {item.approver_name}</Text> : null}
      {item.status === "waiting" ? <Text style={s.meta}>Opens when the previous step is cleared.</Text> : null}
      {item.instructions && item.status !== "cleared" ? <Text style={s.meta}>Needs: {item.instructions}</Text> : null}
      {item.remarks ? (
        <Text style={[s.meta, item.status === "rejected" && { color: "#DC2626" }]}>Remarks: {item.remarks}</Text>
      ) : null}
      {item.cleared_at ? (
        <Text style={s.meta}>
          Cleared {new Date(item.cleared_at).toLocaleDateString()}
          {item.cleared_by_name ? ` by ${item.cleared_by_name}` : ""}
        </Text>
      ) : null}
      {item.status === "rejected" && (
        <TouchableOpacity
          onPress={onResubmit}
          style={{ alignSelf: "flex-start", marginTop: 8, borderWidth: 1, borderColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }}
        >
          <Text style={{ color: COLORS.primary, fontWeight: "bold", fontSize: 12 }}>Resubmit after fixing</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

export default ClearanceScreen;
