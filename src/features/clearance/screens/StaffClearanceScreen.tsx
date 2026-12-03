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
  ClearanceCadence,
  ClearanceDesk,
  ClearanceFlow,
  ClearanceItem,
  ClearanceSubmission,
} from "../types";

type HubTab = "inbox" | "submissions" | "manage";
type InboxFilter = "pending" | "cleared" | "rejected";

export const StaffClearanceScreen: React.FC = () => {
  const [activeTab, setActiveTab] = useState<HubTab>("inbox");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Inbox state
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("pending");
  const [inboxQuery, setInboxQuery] = useState("");
  const [pendingCount, setPendingCount] = useState(0);
  const [inboxItems, setInboxItems] = useState<ClearanceItem[]>([]);

  // Submissions state
  const [submissions, setSubmissions] = useState<ClearanceSubmission[]>([]);

  // Manage (Desks, Flows, Settings) state
  const [cadence, setCadence] = useState<ClearanceCadence>("semester_end");
  const [desks, setDesks] = useState<ClearanceDesk[]>([]);
  const [flows, setFlows] = useState<ClearanceFlow[]>([]);

  // Modals / Actions
  const [actionBusy, setActionBusy] = useState(false);
  const [actionItem, setActionItem] = useState<ClearanceItem | null>(null);
  const [actionMode, setActionMode] = useState<"clear" | "reject">("clear");
  const [actionRemarks, setActionRemarks] = useState("");

  // Create Desk modal
  const [deskModalVisible, setDeskModalVisible] = useState(false);
  const [deskName, setDeskName] = useState("");
  const [deskCode, setDeskCode] = useState("");
  const [deskGroup, setDeskGroup] = useState("");

  // Student Status Lookup
  const [lookupStudentId, setLookupStudentId] = useState("");
  const [lookupResult, setLookupResult] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      if (activeTab === "inbox") {
        const [itemsRes, summaryRes] = await Promise.allSettled([
          clearanceApi.getInbox({
            status: inboxFilter,
            q: inboxQuery.trim() || undefined,
          }),
          clearanceApi.getInboxSummary(),
        ]);
        if (itemsRes.status === "fulfilled") setInboxItems(itemsRes.value);
        if (summaryRes.status === "fulfilled") {
          setPendingCount(summaryRes.value.pending_count);
        }
      } else if (activeTab === "submissions") {
        const subs = await clearanceApi.getSubmissions().catch(() => []);
        setSubmissions(subs);
      } else {
        const [settingsRes, desksRes, flowsRes] = await Promise.allSettled([
          clearanceApi.getSettings(),
          clearanceApi.getDesks(),
          clearanceApi.getFlows(),
        ]);
        if (settingsRes.status === "fulfilled" && settingsRes.value?.cadence) {
          setCadence(settingsRes.value.cadence);
        }
        if (desksRes.status === "fulfilled") setDesks(desksRes.value);
        if (flowsRes.status === "fulfilled") setFlows(flowsRes.value);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeTab, inboxFilter, inboxQuery]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  const handleOpenItemAction = (item: ClearanceItem, mode: "clear" | "reject") => {
    setActionItem(item);
    setActionMode(mode);
    setActionRemarks(mode === "clear" ? "All dues cleared" : "");
  };

  const handleSubmitItemAction = async () => {
    if (!actionItem) return;
    if (actionMode === "reject" && !actionRemarks.trim()) {
      Alert.alert("Remarks Required", "Please provide a reason before rejecting.");
      return;
    }

    setActionBusy(true);
    try {
      if (actionMode === "clear") {
        await clearanceApi.clearItem(
          actionItem.id,
          actionRemarks.trim() || "All dues cleared"
        );
      } else {
        await clearanceApi.rejectItem(actionItem.id, actionRemarks.trim());
      }
      setActionItem(null);
      setActionRemarks("");
      await loadData();
    } catch (err: any) {
      Alert.alert("Action Failed", errorMessage(err, "Unable to update clearance item."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleReceiveSubmission = async (sub: ClearanceSubmission) => {
    const reqId = sub.request_id || sub.id;
    setActionBusy(true);
    try {
      await clearanceApi.receiveRequest(reqId);
      Alert.alert("Received", "Clearance submission marked as received.");
      await loadData();
    } catch (err: any) {
      Alert.alert("Receive Failed", errorMessage(err, "Unable to receive submission."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleCadence = async (nextCadence: ClearanceCadence) => {
    setActionBusy(true);
    try {
      const updated = await clearanceApi.updateSettings(nextCadence);
      setCadence(updated?.cadence || nextCadence);
      Alert.alert("Updated", `Clearance cadence set to ${nextCadence.replace("_", " ")}.`);
    } catch (err: any) {
      Alert.alert("Update Failed", errorMessage(err, "Only admins can update settings."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateDesk = async () => {
    if (!deskName.trim() || !deskCode.trim() || !deskGroup.trim()) {
      Alert.alert("Required", "Enter desk name, code, and responsible role/group.");
      return;
    }
    setActionBusy(true);
    try {
      await clearanceApi.createDesk({
        name: deskName.trim(),
        code: deskCode.trim().toUpperCase(),
        responsible_group: deskGroup.trim(),
        order: desks.length + 1,
        is_active: true,
      });
      setDeskModalVisible(false);
      setDeskName("");
      setDeskCode("");
      setDeskGroup("");
      await loadData();
    } catch (err: any) {
      Alert.alert("Create Failed", errorMessage(err, "Unable to create clearance desk."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleLaunchFlow = async (flow: ClearanceFlow) => {
    setActionBusy(true);
    try {
      await clearanceApi.launchFlow(flow.id, {});
      Alert.alert("Flow Launched", `Generated student requests for "${flow.name}".`);
      await loadData();
    } catch (err: any) {
      Alert.alert("Launch Failed", errorMessage(err, "Unable to launch flow."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleViewProgress = async (flow: ClearanceFlow) => {
    setActionBusy(true);
    try {
      const prog = await clearanceApi.getFlowProgress(flow.id);
      const summary =
        typeof prog === "object"
          ? JSON.stringify(prog, null, 2).slice(0, 400)
          : String(prog);
      Alert.alert(`${flow.name} Progress`, summary || "No progress data.");
    } catch (err: any) {
      Alert.alert("Progress Unavailable", errorMessage(err, "Unable to load flow progress."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleBulkGenerate = async () => {
    setActionBusy(true);
    try {
      await clearanceApi.bulkGenerateRequests({});
      Alert.alert("Generated", "Periodic clearance requests bulk-generated.");
    } catch (err: any) {
      Alert.alert("Bulk Generate Failed", errorMessage(err, "Unable to bulk-generate requests."));
    } finally {
      setActionBusy(false);
    }
  };

  const handleLookupStudent = async () => {
    if (!lookupStudentId.trim()) return;
    setActionBusy(true);
    try {
      const st = await clearanceApi.getStudentStatus(lookupStudentId.trim());
      const itemCount = st?.request?.items?.length ?? 0;
      const clearedCount =
        st?.request?.items?.filter((i) => i.status?.toLowerCase() === "cleared").length ?? 0;
      setLookupResult(
        st?.request
          ? `${st.is_cleared ? "Cleared" : "Pending"} · ${clearedCount}/${itemCount} desks cleared (${st.cycle_type})`
          : "No clearance request found for this student."
      );
    } catch (err: any) {
      setLookupResult(errorMessage(err, "Student clearance status unavailable."));
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <ScreenWrapper title="Clearance Approvals" showHeader showBack style={styles.container}>
      {/* Top Tabs */}
      <View style={styles.tabBar}>
        {(
          [
            { key: "inbox", label: `Inbox${pendingCount > 0 ? ` (${pendingCount})` : ""}` },
            { key: "submissions", label: "Submissions" },
            { key: "manage", label: "Manage" },
          ] as const
        ).map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setActiveTab(t.key)}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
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
                loadData();
              }}
              tintColor="#5300B7"
            />
          }
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* TAB 1: APPROVER INBOX */}
          {activeTab === "inbox" && (
            <>
              <View style={styles.filterRow}>
                {(["pending", "cleared", "rejected"] as const).map((st) => {
                  const active = inboxFilter === st;
                  return (
                    <TouchableOpacity
                      key={st}
                      onPress={() => setInboxFilter(st)}
                      style={[styles.pill, active && styles.pillActive]}
                    >
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>
                        {st.charAt(0).toUpperCase() + st.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TextInput
                value={inboxQuery}
                onChangeText={setInboxQuery}
                onSubmitEditing={loadData}
                placeholder="Search student or desk..."
                placeholderTextColor="#94A3B8"
                style={styles.searchInput}
              />

              {inboxItems.length === 0 ? (
                <View style={styles.emptyCard}>
                  <MaterialIcons name="verified" size={32} color="#CBD5E1" />
                  <Text style={styles.emptyTitle}>No {inboxFilter} items</Text>
                  <Text style={styles.emptySub}>
                    Clearance items assigned to your desk or department appear here.
                  </Text>
                </View>
              ) : (
                inboxItems.map((item) => {
                  const isPending = item.status?.toLowerCase() === "pending";
                  return (
                    <View key={item.id} style={styles.card}>
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={styles.cardTitle}>
                            {item.student_name || `Item #${item.id}`}
                          </Text>
                          <Text style={styles.metaText}>
                            {item.step_title || item.desk_name}
                            {item.student_id ? ` · ${item.student_id}` : ""}
                          </Text>
                          {!!item.flow_name && (
                            <Text style={styles.subtleMeta}>{item.flow_name}</Text>
                          )}
                        </View>
                        <View style={styles.statusPill}>
                          <Text style={styles.statusPillText}>{item.status.toUpperCase()}</Text>
                        </View>
                      </View>

                      {!!item.resubmission_note && (
                        <Text style={[styles.metaText, { color: "#5300B7", marginTop: 6 }]}>
                          Student note: {item.resubmission_note}
                        </Text>
                      )}
                      {!!item.remarks && (
                        <Text style={styles.subtleMeta}>Remarks: {item.remarks}</Text>
                      )}

                      {isPending && (
                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            onPress={() => handleOpenItemAction(item, "clear")}
                            style={[styles.primaryBtn, { flex: 1 }]}
                          >
                            <Text style={styles.primaryBtnText}>Clear / Approve</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => handleOpenItemAction(item, "reject")}
                            style={[styles.dangerOutlineBtn, { flex: 1 }]}
                          >
                            <Text style={styles.dangerOutlineBtnText}>Reject</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </>
          )}

          {/* TAB 2: DEPARTMENT SUBMISSIONS */}
          {activeTab === "submissions" && (
            <>
              {submissions.length === 0 ? (
                <View style={styles.emptyCard}>
                  <MaterialIcons name="inbox" size={32} color="#CBD5E1" />
                  <Text style={styles.emptyTitle}>No Submitted Clearances</Text>
                  <Text style={styles.emptySub}>
                    Completed clearances submitted by students to the department appear here.
                  </Text>
                </View>
              ) : (
                submissions.map((sub) => {
                  const reqId = sub.request_id || sub.id;
                  const isWaiting = sub.status?.toLowerCase() === "waiting" || !sub.received_at;
                  return (
                    <View key={sub.id} style={styles.card}>
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={styles.cardTitle}>
                            {sub.student_name || `Request #${reqId}`}
                          </Text>
                          <Text style={styles.metaText}>
                            {sub.student_id || ""}
                            {sub.flow_name ? ` · ${sub.flow_name}` : ""}
                          </Text>
                          {!!sub.note && <Text style={styles.subtleMeta}>Note: {sub.note}</Text>}
                        </View>
                        <View style={styles.statusPill}>
                          <Text style={styles.statusPillText}>{sub.status.toUpperCase()}</Text>
                        </View>
                      </View>

                      <View style={styles.actionRow}>
                        {isWaiting && (
                          <TouchableOpacity
                            onPress={() => handleReceiveSubmission(sub)}
                            disabled={actionBusy}
                            style={[styles.primaryBtn, { flex: 1 }]}
                          >
                            <Text style={styles.primaryBtnText}>Mark Received</Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          onPress={() =>
                            Linking.openURL(clearanceApi.getRequestPdfUrl(reqId)).catch(() =>
                              Alert.alert("PDF Unavailable", "Could not open clearance PDF.")
                            )
                          }
                          style={[styles.secondaryBtn, { flex: 1 }]}
                        >
                          <Text style={styles.secondaryBtnText}>Open PDF</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </>
          )}

          {/* TAB 3: MANAGE (ADMIN / HOD) */}
          {activeTab === "manage" && (
            <>
              {/* Cadence Settings */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Clearance Cadence</Text>
                <Text style={styles.subtleMeta}>Configure how periodic clearances run</Text>
                <View style={[styles.filterRow, { marginTop: 10 }]}>
                  {(["semester_end", "year_end"] as const).map((c) => {
                    const active = cadence === c;
                    return (
                      <TouchableOpacity
                        key={c}
                        onPress={() => handleToggleCadence(c)}
                        disabled={actionBusy}
                        style={[styles.pill, active && styles.pillActive]}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>
                          {c === "semester_end" ? "Semester End" : "Year End"}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity
                  onPress={handleBulkGenerate}
                  disabled={actionBusy}
                  style={[styles.secondaryBtn, { marginTop: 10 }]}
                >
                  <Text style={styles.secondaryBtnText}>Bulk-Generate Periodic Requests</Text>
                </TouchableOpacity>
              </View>

              {/* Student Status Lookup */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Lookup Student Status</Text>
                <View style={[styles.actionRow, { marginTop: 10 }]}>
                  <TextInput
                    value={lookupStudentId}
                    onChangeText={setLookupStudentId}
                    placeholder="Student ID (numeric)"
                    keyboardType="numeric"
                    placeholderTextColor="#94A3B8"
                    style={[styles.searchInput, { flex: 1, marginBottom: 0 }]}
                  />
                  <TouchableOpacity
                    onPress={handleLookupStudent}
                    disabled={actionBusy}
                    style={styles.primaryBtn}
                  >
                    <Text style={styles.primaryBtnText}>Check</Text>
                  </TouchableOpacity>
                </View>
                {lookupResult && <Text style={[styles.metaText, { marginTop: 8 }]}>{lookupResult}</Text>}
              </View>

              {/* Clearance Desks */}
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>Desks ({desks.length})</Text>
                  <TouchableOpacity onPress={() => setDeskModalVisible(true)}>
                    <Text style={styles.linkText}>+ Add Desk</Text>
                  </TouchableOpacity>
                </View>
                {desks.map((d) => (
                  <View key={d.id} style={styles.listRow}>
                    <View>
                      <Text style={styles.rowTitle}>
                        {d.name} ({d.code})
                      </Text>
                      <Text style={styles.subtleMeta}>Group: {d.responsible_group}</Text>
                    </View>
                  </View>
                ))}
              </View>

              {/* Clearance Flows */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Flows ({flows.length})</Text>
                {flows.map((f) => (
                  <View key={f.id} style={styles.listRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{f.name}</Text>
                      <Text style={styles.subtleMeta}>
                        {f.purpose} · {f.approval_mode} · {f.status}
                      </Text>
                    </View>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <TouchableOpacity
                        onPress={() => handleViewProgress(f)}
                        style={styles.smallBtnOutline}
                      >
                        <Text style={styles.smallBtnOutlineText}>Progress</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleLaunchFlow(f)}
                        style={styles.smallBtn}
                      >
                        <Text style={styles.smallBtnText}>Launch</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}
        </ScrollView>
      )}

      {/* Clear / Reject BottomSheet */}
      <BottomSheet
        visible={Boolean(actionItem)}
        onClose={() => setActionItem(null)}
        title={actionMode === "clear" ? "Clear Desk Item" : "Reject Desk Item"}
        subtitle={`${actionItem?.student_name || ""} · ${actionItem?.step_title || actionItem?.desk_name || ""}`}
      >
        <View style={{ paddingVertical: 8, gap: 12 }}>
          <TextInput
            value={actionRemarks}
            onChangeText={setActionRemarks}
            placeholder={
              actionMode === "clear"
                ? "Optional remarks (e.g. All dues cleared)"
                : "Required reason (e.g. 1 library book overdue)"
            }
            placeholderTextColor="#94A3B8"
            multiline
            numberOfLines={3}
            style={styles.textarea}
          />
          <TouchableOpacity
            onPress={handleSubmitItemAction}
            disabled={actionBusy}
            style={actionMode === "clear" ? styles.primaryBtn : styles.dangerBtn}
          >
            {actionBusy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {actionMode === "clear" ? "Confirm Clear" : "Confirm Reject"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </BottomSheet>

      {/* Add Desk BottomSheet */}
      <BottomSheet
        visible={deskModalVisible}
        onClose={() => setDeskModalVisible(false)}
        title="Create Clearance Desk"
      >
        <View style={{ paddingVertical: 8, gap: 10 }}>
          <TextInput
            value={deskName}
            onChangeText={setDeskName}
            placeholder="Desk Name (e.g. Central Library)"
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
          />
          <TextInput
            value={deskCode}
            onChangeText={setDeskCode}
            placeholder="Desk Code (e.g. LIB)"
            autoCapitalize="characters"
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
          />
          <TextInput
            value={deskGroup}
            onChangeText={setDeskGroup}
            placeholder="Responsible Role/Group (e.g. Librarian)"
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
          />
          <TouchableOpacity
            onPress={handleCreateDesk}
            disabled={actionBusy}
            style={styles.primaryBtn}
          >
            {actionBusy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Create Desk</Text>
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
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: "center" },
  tabBtnActive: { backgroundColor: "#FFFFFF" },
  tabText: { fontSize: 12.5, fontWeight: "600", color: "#334155" },
  tabTextActive: { color: "#5300B7", fontWeight: "700" },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
  filterRow: { flexDirection: "row", gap: 8 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#F4F3F6",
    borderWidth: 1,
    borderColor: "#DCD9E4",
  },
  pillActive: { backgroundColor: "#5300B7", borderColor: "#5300B7" },
  pillText: { fontSize: 12, fontWeight: "600", color: "#334155" },
  pillTextActive: { color: "#FFFFFF" },
  searchInput: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCD9E4",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: "#0F172A",
  },
  card: {
    backgroundColor: "#F4F3F6",
    borderWidth: 1,
    borderColor: "#DCD9E4",
    borderRadius: 14,
    padding: 14,
  },
  emptyCard: {
    backgroundColor: "#F4F3F6",
    borderWidth: 1,
    borderColor: "#DCD9E4",
    borderRadius: 14,
    padding: 28,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  emptySub: { fontSize: 12.5, color: "#334155", textAlign: "center" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  cardTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  metaText: { fontSize: 12.5, color: "#334155", marginTop: 3 },
  subtleMeta: { fontSize: 11.5, color: "#475569", marginTop: 2 },
  statusPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusPillText: { fontSize: 10.5, fontWeight: "700", color: "#475569" },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  primaryBtn: {
    backgroundColor: "#5300B7",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  dangerBtn: {
    backgroundColor: "#BA1A1A",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerOutlineBtn: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerOutlineBtnText: { color: "#BA1A1A", fontSize: 13, fontWeight: "600" },
  secondaryBtn: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { color: "#5300B7", fontSize: 12.5, fontWeight: "600" },
  linkText: { color: "#5300B7", fontSize: 13, fontWeight: "600" },
  listRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    marginTop: 8,
  },
  rowTitle: { fontSize: 13.5, fontWeight: "600", color: "#0F172A" },
  smallBtn: {
    backgroundColor: "#5300B7",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  smallBtnText: { color: "#FFFFFF", fontSize: 11.5, fontWeight: "600" },
  smallBtnOutline: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  smallBtnOutlineText: { color: "#475569", fontSize: 11.5, fontWeight: "600" },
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

export default StaffClearanceScreen;
