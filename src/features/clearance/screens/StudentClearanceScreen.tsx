import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { ScreenWrapper } from "@/shared/ui/ScreenWrapper";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { errorMessage } from "@/shared/ui/listStyles";
import { clearanceApi } from "../services/clearanceApi";
import type {
  ClearanceCertificate,
  ClearanceFlow,
  ClearanceItem,
  ClearanceStatus,
} from "../types";

type Cycle = "periodic" | "final_exit";

export const StudentClearanceScreen: React.FC = () => {
  const [cycle, setCycle] = useState<Cycle>("periodic");
  const [status, setStatus] = useState<ClearanceStatus | null>(null);
  const [flows, setFlows] = useState<ClearanceFlow[]>([]);
  const [certificate, setCertificate] = useState<ClearanceCertificate | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [resubmitTarget, setResubmitTarget] = useState<ClearanceItem | null>(null);
  const [resubmitNote, setResubmitNote] = useState("");
  const [submitModalVisible, setSubmitModalVisible] = useState(false);
  const [deptSubmitNote, setDeptSubmitNote] = useState("");

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const [statusRes, flowsRes] = await Promise.allSettled([
        clearanceApi.getMyStatus({ cycle }),
        clearanceApi.getMyFlows(),
      ]);

      if (statusRes.status === "fulfilled") {
        setStatus(statusRes.value);
      } else {
        setStatus(null);
        setError(errorMessage(statusRes.reason, "Couldn't load your clearance status."));
      }

      if (flowsRes.status === "fulfilled") {
        setFlows(flowsRes.value);
      } else {
        setFlows([]);
      }

      if (cycle === "final_exit") {
        const cert = await clearanceApi.getMyCertificate().catch(() => null);
        setCertificate(cert);
      } else {
        setCertificate(null);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cycle]);

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  const handleApplyToFlow = async (flowId: number) => {
    setActionBusy(true);
    try {
      await clearanceApi.applyToFlow(flowId);
      Alert.alert("Applied", "Your clearance request has been created.");
      await fetchData();
    } catch (err: any) {
      Alert.alert("Apply Failed", errorMessage(err, "Unable to apply to this flow."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRequestFinalExit = async () => {
    setActionBusy(true);
    try {
      await clearanceApi.requestFinalExit();
      Alert.alert("Requested", "Final-exit No-Dues clearance request submitted.");
      await fetchData();
    } catch (err: any) {
      Alert.alert("Request Failed", errorMessage(err, "Unable to request final-exit clearance."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmResubmit = async () => {
    if (!resubmitTarget) return;
    if (!resubmitNote.trim()) {
      Alert.alert("Note Required", "Please describe how the issue was resolved.");
      return;
    }
    setActionBusy(true);
    try {
      await clearanceApi.resubmitItem(resubmitTarget.id, resubmitNote.trim());
      setResubmitTarget(null);
      setResubmitNote("");
      Alert.alert("Resubmitted", "Your item has been sent back for desk review.");
      await fetchData();
    } catch (err: any) {
      Alert.alert("Resubmit Failed", errorMessage(err, "Unable to resubmit item."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmSubmitDept = async () => {
    if (!status?.request?.id) return;
    setActionBusy(true);
    try {
      await clearanceApi.submitRequest(status.request.id, deptSubmitNote.trim() || undefined);
      setSubmitModalVisible(false);
      setDeptSubmitNote("");
      Alert.alert("Submitted", "Completed clearance submitted to your department.");
      await fetchData();
    } catch (err: any) {
      Alert.alert("Submit Failed", errorMessage(err, "Unable to submit clearance."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenPdf = (requestId: number) => {
    const url = clearanceApi.getRequestPdfUrl(requestId);
    Linking.openURL(url).catch(() => {
      Alert.alert("PDF Unavailable", "Unable to open the No-Dues PDF right now.");
    });
  };

  const request = status?.request;
  const matchingFlows = flows.filter((f) => f.purpose === cycle);
  const canSubmitToDept =
    Boolean(status?.is_cleared && request?.id) &&
    !request?.submitted_at &&
    request?.status !== "submitted" &&
    request?.status !== "received";

  const renderBadge = (itemStatus: string) => {
    const s = itemStatus.toLowerCase();
    const isCleared = s === "cleared" || s === "approved";
    const isRejected = s === "rejected";
    return (
      <View
        style={[
          styles.badge,
          isCleared ? styles.badgeGreen : isRejected ? styles.badgeRed : styles.badgeAmber,
        ]}
      >
        <Text
          style={[
            styles.badgeText,
            isCleared
              ? styles.badgeTextGreen
              : isRejected
              ? styles.badgeTextRed
              : styles.badgeTextAmber,
          ]}
        >
          {itemStatus.toUpperCase()}
        </Text>
      </View>
    );
  };

  return (
    <ScreenWrapper title="Clearance (No Dues)" showHeader showBack style={styles.container}>
      {/* Cycle Segmented Switcher */}
      <View style={styles.tabBar}>
        {(["periodic", "final_exit"] as const).map((c) => {
          const active = cycle === c;
          return (
            <TouchableOpacity
              key={c}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
              onPress={() => setCycle(c)}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {c === "periodic" ? "This Term" : "Final Exit"}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#5300B7" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchData();
              }}
              tintColor="#5300B7"
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {error ? (
            <View style={styles.card}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : (
            <>
              {/* Overall Status Card */}
              <View
                style={[
                  styles.card,
                  status?.is_cleared ? styles.cardCleared : styles.cardPending,
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={styles.cardTitle}>
                      {status?.is_cleared ? "All Desks Cleared" : "Clearance In Progress"}
                    </Text>
                    <Text style={styles.metaText}>
                      {request
                        ? `${request.flow_name || request.academic_year_name || "No-Dues"}${
                            request.term_name ? ` · ${request.term_name}` : ""
                          }`
                        : "No active clearance request found for this cycle."}
                    </Text>
                  </View>
                  <MaterialIcons
                    name={status?.is_cleared ? "verified" : "hourglass-top"}
                    size={24}
                    color={status?.is_cleared ? "#006C4A" : "#B45309"}
                  />
                </View>

                {!status?.is_cleared && request && (
                  <Text style={[styles.metaText, { marginTop: 8 }]}>
                    Clear any pending or rejected desks below. Resubmit rejected items once dues are settled.
                  </Text>
                )}

                {cycle === "final_exit" && !request && (
                  <TouchableOpacity
                    onPress={handleRequestFinalExit}
                    disabled={actionBusy}
                    activeOpacity={0.85}
                    style={[styles.primaryBtn, { marginTop: 12 }]}
                  >
                    {actionBusy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Request Final-Exit Clearance</Text>
                    )}
                  </TouchableOpacity>
                )}

                {(canSubmitToDept || (status?.is_cleared && request?.id)) && (
                  <View style={styles.actionRow}>
                    {canSubmitToDept && (
                      <TouchableOpacity
                        onPress={() => setSubmitModalVisible(true)}
                        disabled={actionBusy}
                        activeOpacity={0.85}
                        style={[styles.primaryBtn, { flex: 1 }]}
                      >
                        <Text style={styles.primaryBtnText}>Submit to Dept</Text>
                      </TouchableOpacity>
                    )}
                    {request?.id && status?.is_cleared && (
                      <TouchableOpacity
                        onPress={() => handleOpenPdf(request.id)}
                        activeOpacity={0.85}
                        style={[styles.secondaryBtn, { flex: 1 }]}
                      >
                        <MaterialIcons name="picture-as-pdf" size={16} color="#5300B7" />
                        <Text style={styles.secondaryBtnText}>No-Dues PDF</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>

              {/* Applicable Flows (Student Self-Apply) */}
              {matchingFlows.length > 0 && (
                <View style={styles.sectionBlock}>
                  <Text style={styles.sectionLabel}>Applicable Clearance Flows</Text>
                  {matchingFlows.map((flow) => {
                    const applied = Boolean(flow.is_applied || flow.has_applied || flow.request_id);
                    return (
                      <View key={flow.id} style={styles.card}>
                        <View style={styles.rowBetween}>
                          <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={styles.itemTitle}>{flow.name}</Text>
                            {!!flow.description && (
                              <Text style={styles.metaText}>{flow.description}</Text>
                            )}
                            <Text style={styles.subtleMeta}>
                              Mode: {flow.approval_mode === "sequential" ? "Sequential" : "Parallel"}
                            </Text>
                          </View>
                          {applied ? (
                            <View style={[styles.badge, styles.badgeGreen]}>
                              <Text style={[styles.badgeText, styles.badgeTextGreen]}>APPLIED</Text>
                            </View>
                          ) : flow.allow_student_apply ? (
                            <TouchableOpacity
                              onPress={() => handleApplyToFlow(flow.id)}
                              disabled={actionBusy}
                              style={styles.smallPrimaryBtn}
                            >
                              <Text style={styles.smallPrimaryBtnText}>Apply</Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Desk Checklist Items */}
              {request?.items && request.items.length > 0 && (
                <View style={styles.sectionBlock}>
                  <Text style={styles.sectionLabel}>Clearance Desks</Text>
                  {request.items.map((item) => {
                    const isRejected = item.status?.toLowerCase() === "rejected";
                    return (
                      <View key={item.id} style={styles.card}>
                        <View style={styles.rowBetween}>
                          <View style={{ flex: 1, paddingRight: 8 }}>
                            <Text style={styles.itemTitle}>
                              {item.step_title || item.desk_name}
                            </Text>
                            {item.step_title && item.desk_name && item.step_title !== item.desk_name ? (
                              <Text style={styles.subtleMeta}>{item.desk_name}</Text>
                            ) : null}
                          </View>
                          {renderBadge(item.status)}
                        </View>

                        {item.remarks ? (
                          <Text style={[styles.metaText, isRejected && { color: "#B91C1C" }]}>
                            Remarks: {item.remarks}
                          </Text>
                        ) : null}

                        {item.cleared_at ? (
                          <Text style={styles.subtleMeta}>
                            Cleared {new Date(item.cleared_at).toLocaleDateString()}
                            {item.cleared_by_name ? ` by ${item.cleared_by_name}` : ""}
                          </Text>
                        ) : null}

                        {isRejected && (
                          <TouchableOpacity
                            onPress={() => {
                              setResubmitTarget(item);
                              setResubmitNote("");
                            }}
                            style={[styles.secondaryBtn, { marginTop: 10 }]}
                            activeOpacity={0.8}
                          >
                            <MaterialIcons name="refresh" size={16} color="#5300B7" />
                            <Text style={styles.secondaryBtnText}>Resubmit for Review</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Final-Exit Certificate */}
              {cycle === "final_exit" && certificate && (
                <View style={[styles.card, styles.cardCleared]}>
                  <Text style={styles.cardTitle}>No-Dues Certificate</Text>
                  <Text style={styles.metaText}>
                    {certificate.student_name} ({certificate.student_id})
                    {certificate.department ? ` · ${certificate.department}` : ""}
                  </Text>
                  <Text style={styles.subtleMeta}>
                    Cleared on {new Date(certificate.cleared_on).toLocaleDateString()}
                  </Text>
                  <View style={styles.divider} />
                  {certificate.desks.map((d) => (
                    <Text key={d.desk} style={styles.metaText}>
                      ✓ {d.desk}
                      {d.cleared_by ? ` — ${d.cleared_by}` : ""}
                    </Text>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      )}

      {/* Resubmit Rejected Item BottomSheet */}
      <BottomSheet
        visible={Boolean(resubmitTarget)}
        onClose={() => setResubmitTarget(null)}
        title="Resubmit Clearance Item"
        subtitle={resubmitTarget?.step_title || resubmitTarget?.desk_name}
      >
        <View style={{ paddingVertical: 8, gap: 12 }}>
          <TextInput
            value={resubmitNote}
            onChangeText={setResubmitNote}
            placeholder="e.g. Returned the book and paid late fine"
            placeholderTextColor="#94A3B8"
            multiline
            numberOfLines={3}
            style={styles.textarea}
          />
          <TouchableOpacity
            onPress={handleConfirmResubmit}
            disabled={actionBusy}
            style={styles.primaryBtn}
          >
            {actionBusy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Send Resubmission</Text>
            )}
          </TouchableOpacity>
        </View>
      </BottomSheet>

      {/* Submit Completed Clearance to Dept BottomSheet */}
      <BottomSheet
        visible={submitModalVisible}
        onClose={() => setSubmitModalVisible(false)}
        title="Submit to Department"
        subtitle="Forward completed No-Dues clearance for final receipt"
      >
        <View style={{ paddingVertical: 8, gap: 12 }}>
          <TextInput
            value={deptSubmitNote}
            onChangeText={setDeptSubmitNote}
            placeholder="Optional note (e.g. All desks cleared)"
            placeholderTextColor="#94A3B8"
            multiline
            numberOfLines={3}
            style={styles.textarea}
          />
          <TouchableOpacity
            onPress={handleConfirmSubmitDept}
            disabled={actionBusy}
            style={styles.primaryBtn}
          >
            {actionBusy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Confirm Submission</Text>
            )}
          </TouchableOpacity>
        </View>
      </BottomSheet>
    </ScreenWrapper>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#E8E6EE",
    borderRadius: 12,
    padding: 4,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 14,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: "center",
  },
  tabBtnActive: {
    backgroundColor: "#FFFFFF",
  },
  tabText: { fontSize: 13, fontWeight: "600", color: "#334155" },
  tabTextActive: { color: "#5300B7", fontWeight: "700" },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
  sectionBlock: { gap: 10 },
  sectionLabel: { fontSize: 13, fontWeight: "700", color: "#0F172A", marginTop: 4 },
  card: {
    backgroundColor: "#F4F3F6",
    borderWidth: 1,
    borderColor: "#DCD9E4",
    borderRadius: 14,
    padding: 14,
  },
  cardCleared: { borderColor: "#A7F3D0" },
  cardPending: { borderColor: "#FDE68A" },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  itemTitle: { fontSize: 14.5, fontWeight: "700", color: "#0F172A" },
  metaText: { fontSize: 12.5, color: "#334155", marginTop: 4, lineHeight: 18 },
  subtleMeta: { fontSize: 11.5, color: "#475569", marginTop: 4 },
  errorText: { fontSize: 13, color: "#B91C1C", fontWeight: "600" },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1 },
  badgeGreen: { backgroundColor: "#F0FDF4", borderColor: "#BBF7D0" },
  badgeAmber: { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" },
  badgeRed: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
  badgeText: { fontSize: 10.5, fontWeight: "700" },
  badgeTextGreen: { color: "#065F46" },
  badgeTextAmber: { color: "#B45309" },
  badgeTextRed: { color: "#B91C1C" },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  primaryBtn: {
    backgroundColor: "#5300B7",
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  secondaryBtnText: { color: "#5300B7", fontSize: 12.5, fontWeight: "600" },
  smallPrimaryBtn: {
    backgroundColor: "#5300B7",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  smallPrimaryBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
  divider: { height: 1, backgroundColor: "#E2E8F0", marginVertical: 10 },
  textarea: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12,
    fontSize: 13.5,
    color: "#0F172A",
    minHeight: 80,
    textAlignVertical: "top",
  },
});

export default StudentClearanceScreen;
