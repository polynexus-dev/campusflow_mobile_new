import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { facultyApi } from "../api/facultyApi";
import type {
  FacultyLeaveRecord,
  LeaveApprovalRequest,
  LeaveBalanceItem,
  LeaveTypeItem,
} from "../types";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getTodayIso(): string {
  return new Date().toISOString().split("T")[0];
}

function getStatusBadgeStyle(status?: string) {
  const normalized = (status || "pending").toLowerCase();
  if (normalized === "approved") {
    return {
      bg: "#ECFDF5",
      border: "#A7F3D0",
      text: "#047857",
      label: "Approved",
    };
  }
  if (normalized === "rejected") {
    return {
      bg: "#FFF1F2",
      border: "#FECDD3",
      text: "#BE123C",
      label: "Rejected",
    };
  }
  return {
    bg: "#FFFBEB",
    border: "#FDE68A",
    text: "#B45309",
    label: status || "Pending",
  };
}

function extractApiError(err: any, fallback: string): string {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data?.detail) return String(data.detail);
  if (data?.error) return String(data.error);
  if (data?.message) return String(data.message);
  if (data && typeof data === "object") {
    const firstKey = Object.keys(data)[0];
    const val = firstKey ? data[firstKey] : null;
    if (Array.isArray(val) && val[0]) return `${firstKey}: ${val[0]}`;
    if (typeof val === "string") return `${firstKey}: ${val}`;
  }
  return err?.message || fallback;
}

export const FacultyLeaveHubScreen = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<"my" | "approvals">("my");

  const [balances, setBalances] = useState<LeaveBalanceItem[]>([]);
  const [myLeaves, setMyLeaves] = useState<FacultyLeaveRecord[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeItem[]>([]);
  const [approvalRequests, setApprovalRequests] = useState<LeaveApprovalRequest[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  // Apply Modal state
  const [applyModalVisible, setApplyModalVisible] = useState(false);
  const [selectedTypeId, setSelectedTypeId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState(getTodayIso());
  const [endDate, setEndDate] = useState(getTodayIso());
  const [reason, setReason] = useState("");
  const [applying, setApplying] = useState(false);

  const loadLeaveData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const [summaryRes, typesRes, approvalsRes] = await Promise.allSettled([
        facultyApi.getMyLeavesSummary(),
        facultyApi.getLeaveTypes(),
        facultyApi.getLeaveApprovals(),
      ]);

      if (summaryRes.status === "fulfilled") {
        setBalances(summaryRes.value.balances);
        setMyLeaves(summaryRes.value.requests);
      }

      if (typesRes.status === "fulfilled") {
        const types = typesRes.value;
        setLeaveTypes(types);
        setSelectedTypeId((prev) => {
          if (prev && types.some((t) => t.id === prev)) return prev;
          return types[0]?.id ?? null;
        });
      }

      if (approvalsRes.status === "fulfilled") {
        setApprovalRequests(approvalsRes.value);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadLeaveData();
  }, [loadLeaveData]);

  const actionableCount = useMemo(
    () =>
      approvalRequests.filter(
        (item) => item.can_act && (item.status || "").toLowerCase() === "pending"
      ).length,
    [approvalRequests]
  );

  const openApplyModal = () => {
    const today = getTodayIso();
    setStartDate(today);
    setEndDate(today);
    setReason("");
    if (!selectedTypeId && leaveTypes.length > 0) {
      setSelectedTypeId(leaveTypes[0].id);
    }
    setApplyModalVisible(true);
  };

  const handleApplyLeave = async () => {
    if (!selectedTypeId) {
      Alert.alert("Leave Type Required", "Please select a leave type.");
      return;
    }
    const cleanStart = startDate.trim();
    const cleanEnd = endDate.trim();
    const cleanReason = reason.trim();

    if (!DATE_REGEX.test(cleanStart) || !DATE_REGEX.test(cleanEnd)) {
      Alert.alert("Invalid Date Format", "Please enter dates in YYYY-MM-DD format.");
      return;
    }
    if (cleanEnd < cleanStart) {
      Alert.alert("Invalid Range", "End date cannot be earlier than start date.");
      return;
    }
    if (!cleanReason) {
      Alert.alert("Reason Required", "Please provide a reason for your leave request.");
      return;
    }

    setApplying(true);
    try {
      await facultyApi.applyLeave({
        leave_type_id: selectedTypeId,
        start_date: cleanStart,
        end_date: cleanEnd,
        reason: cleanReason,
      });
      Alert.alert("Submitted", "Your leave request has been submitted.");
      setApplyModalVisible(false);
      setReason("");
      loadLeaveData(true);
    } catch (err: any) {
      Alert.alert("Submission Failed", extractApiError(err, "Unable to apply for leave."));
    } finally {
      setApplying(false);
    }
  };

  const handleLeaveAction = async (requestId: number, action: "approve" | "reject") => {
    setActionLoadingId(requestId);
    try {
      await facultyApi.actionLeaveRequest(requestId, action);
      Alert.alert(
        action === "approve" ? "Approved" : "Rejected",
        `Leave request has been ${action === "approve" ? "approved" : "rejected"}.`
      );
      loadLeaveData(true);
    } catch (err: any) {
      Alert.alert("Action Failed", extractApiError(err, "Unable to process leave action."));
    } finally {
      setActionLoadingId(null);
    }
  };

  const renderBalanceSection = () => {
    if (balances.length > 0) {
      return (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10 }}
        >
          {balances.map((item, idx) => {
            const label = item.leave_type || item.leave_type_name || "Leave";
            const code = item.leave_code || item.code;
            const remaining =
              item.remaining ?? item.remaining_days ?? item.balance ?? 0;
            const total = item.allocated ?? item.total_days ?? item.max_days;

            return (
              <View
                key={`${code || label}-${idx}`}
                style={{
                  backgroundColor: "#F4F3F6",
                  borderColor: "#DCD9E4",
                  borderWidth: 1,
                }}
                className="min-w-[120px] rounded-2xl px-3.5 py-2.5"
              >
                <View className="flex-row items-center justify-between mb-1">
                  <Text
                    style={{ color: "#5300B7" }}
                    className="text-lg font-black"
                  >
                    {remaining}
                    {total !== undefined ? (
                      <Text style={{ color: "#64748B" }} className="text-xs font-semibold">
                        /{total}
                      </Text>
                    ) : null}
                  </Text>
                  {code ? (
                    <View
                      style={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#DCD9E4",
                        borderWidth: 1,
                      }}
                      className="px-1.5 py-0.5 rounded-md ml-2"
                    >
                      <Text style={{ color: "#334155" }} className="text-[10px] font-bold">
                        {code}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text
                  style={{ color: "#334155" }}
                  className="text-[11px] font-bold"
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      );
    }

    return (
      <View
        style={{
          backgroundColor: "#F4F3F6",
          borderColor: "#DCD9E4",
          borderWidth: 1,
        }}
        className="rounded-2xl px-3.5 py-2.5 flex-row items-center justify-between"
      >
        <View className="flex-row items-center flex-1 mr-2">
          <Feather name="info" size={14} color="#5300B7" />
          <Text style={{ color: "#334155" }} className="text-xs font-semibold ml-2">
            No leave balances allocated yet
          </Text>
        </View>
        {leaveTypes.length > 0 ? (
          <View
            style={{
              backgroundColor: "#FFFFFF",
              borderColor: "#DCD9E4",
              borderWidth: 1,
            }}
            className="px-2 py-0.5 rounded-lg"
          >
            <Text style={{ color: "#5300B7" }} className="text-[11px] font-bold">
              {leaveTypes.length} Leave {leaveTypes.length === 1 ? "Type" : "Types"}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#F8FAFC" }}>
      {/* Header */}
      <View
        style={{
          paddingTop: Math.max(insets.top + 8, 20),
          backgroundColor: "#FFFFFF",
          borderBottomWidth: 1,
          borderBottomColor: "#DCD9E4",
        }}
        className="px-5 pb-4"
      >
        <View className="flex-row items-center justify-between mb-3.5">
          <View className="flex-row items-center flex-1 mr-3">
            <TouchableOpacity
              onPress={() => router.back()}
              style={{
                backgroundColor: "#F4F3F6",
                borderColor: "#DCD9E4",
                borderWidth: 1,
              }}
              className="w-9 h-9 rounded-full items-center justify-center mr-3"
              accessibilityLabel="Go back"
            >
              <Feather name="chevron-left" size={20} color="#0F172A" />
            </TouchableOpacity>
            <View className="flex-1">
              <Text style={{ color: "#0F172A" }} className="text-xl font-black tracking-tight">
                Leave Management
              </Text>
              <Text style={{ color: "#64748B" }} className="text-xs font-medium mt-0.5">
                Apply for leave and review requests
              </Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={openApplyModal}
            activeOpacity={0.85}
            style={{ backgroundColor: "#5300B7" }}
            className="px-3.5 py-2 rounded-xl flex-row items-center"
          >
            <Feather name="plus" size={14} color="#FFFFFF" />
            <Text className="text-white text-xs font-extrabold ml-1">Apply</Text>
          </TouchableOpacity>
        </View>

        {/* Live Leave Balances */}
        <View className="mb-3.5">{renderBalanceSection()}</View>

        {/* Segment Tab Toggle */}
        <View
          style={{
            backgroundColor: "#F4F3F6",
            borderColor: "#DCD9E4",
            borderWidth: 1,
          }}
          className="flex-row p-1 rounded-xl"
        >
          <TouchableOpacity
            onPress={() => setActiveTab("my")}
            style={
              activeTab === "my"
                ? { backgroundColor: "#FFFFFF", borderColor: "#DCD9E4", borderWidth: 1 }
                : undefined
            }
            className="flex-1 py-2 rounded-lg items-center justify-center"
          >
            <Text
              style={{ color: activeTab === "my" ? "#5300B7" : "#475569" }}
              className="text-xs font-extrabold"
            >
              My Leaves ({myLeaves.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveTab("approvals")}
            style={
              activeTab === "approvals"
                ? { backgroundColor: "#FFFFFF", borderColor: "#DCD9E4", borderWidth: 1 }
                : undefined
            }
            className="flex-1 py-2 rounded-lg items-center justify-center flex-row"
          >
            <Text
              style={{ color: activeTab === "approvals" ? "#5300B7" : "#475569" }}
              className="text-xs font-extrabold"
            >
              Approvals ({approvalRequests.length})
            </Text>
            {actionableCount > 0 ? (
              <View
                style={{ backgroundColor: "#5300B7" }}
                className="w-4 h-4 rounded-full items-center justify-center ml-1.5"
              >
                <Text className="text-white text-[9px] font-black">{actionableCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>
      </View>

      {/* Body */}
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#5300B7" />
          <Text style={{ color: "#64748B" }} className="text-xs font-bold mt-2.5">
            Loading leave records...
          </Text>
        </View>
      ) : activeTab === "my" ? (
        myLeaves.length === 0 ? (
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 32 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadLeaveData(true)}
                tintColor="#5300B7"
              />
            }
          >
            <View className="items-center">
              <View
                style={{ backgroundColor: "#F4F3F6", borderColor: "#DCD9E4", borderWidth: 1 }}
                className="w-16 h-16 rounded-2xl items-center justify-center mb-3"
              >
                <Feather name="calendar" size={28} color="#5300B7" />
              </View>
              <Text style={{ color: "#0F172A" }} className="text-base font-black">
                No Leave Applications
              </Text>
              <Text style={{ color: "#64748B" }} className="text-xs text-center mt-1 leading-5">
                Tap &quot;+ Apply&quot; above to submit a new faculty leave request.
              </Text>
            </View>
          </ScrollView>
        ) : (
          <FlatList
            data={myLeaves}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadLeaveData(true)}
                tintColor="#5300B7"
              />
            }
            renderItem={({ item }) => {
              const badge = getStatusBadgeStyle(item.status);
              return (
                <View
                  style={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#DCD9E4",
                    borderWidth: 1,
                  }}
                  className="rounded-2xl p-4 mb-3"
                >
                  <View className="flex-row items-center justify-between mb-2.5">
                    <View className="flex-row items-center flex-1 mr-2">
                      <View
                        style={{
                          backgroundColor: "#F5F0FF",
                          borderColor: "#E2D4F8",
                          borderWidth: 1,
                        }}
                        className="px-2.5 py-1 rounded-lg mr-2"
                      >
                        <Text style={{ color: "#5300B7" }} className="text-[11px] font-extrabold">
                          {item.leave_type}
                          {item.leave_code ? ` (${item.leave_code})` : ""}
                        </Text>
                      </View>
                      {item.num_days !== undefined ? (
                        <Text style={{ color: "#64748B" }} className="text-[11px] font-bold">
                          {item.num_days} {item.num_days === 1 ? "day" : "days"}
                        </Text>
                      ) : null}
                    </View>

                    <View
                      style={{
                        backgroundColor: badge.bg,
                        borderColor: badge.border,
                        borderWidth: 1,
                      }}
                      className="px-2.5 py-0.5 rounded-lg"
                    >
                      <Text
                        style={{ color: badge.text }}
                        className="text-[10px] font-black uppercase tracking-wider"
                      >
                        {badge.label}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={{
                      backgroundColor: "#F4F3F6",
                      borderColor: "#E8E6EE",
                      borderWidth: 1,
                    }}
                    className="rounded-xl p-3"
                  >
                    <View className="flex-row items-center mb-1">
                      <Feather name="calendar" size={12} color="#475569" />
                      <Text style={{ color: "#0F172A" }} className="text-xs font-extrabold ml-1.5">
                        {item.start_date} → {item.end_date}
                      </Text>
                    </View>
                    <Text style={{ color: "#334155" }} className="text-xs leading-4">
                      {item.reason}
                    </Text>
                  </View>

                  {item.approved_by || item.rejection_reason || item.applied_on ? (
                    <View className="flex-row items-center justify-between mt-2.5 pt-2 border-t border-slate-100">
                      <Text style={{ color: "#64748B" }} className="text-[11px] font-medium">
                        {item.applied_on ? `Applied ${item.applied_on.split("T")[0]}` : ""}
                      </Text>
                      {item.rejection_reason ? (
                        <Text style={{ color: "#BE123C" }} className="text-[11px] font-semibold">
                          Note: {item.rejection_reason}
                        </Text>
                      ) : item.approved_by ? (
                        <Text style={{ color: "#047857" }} className="text-[11px] font-semibold">
                          By {item.approved_by}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            }}
          />
        )
      ) : approvalRequests.length === 0 ? (
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadLeaveData(true)}
              tintColor="#5300B7"
            />
          }
        >
          <View className="items-center">
            <View
              style={{ backgroundColor: "#F4F3F6", borderColor: "#DCD9E4", borderWidth: 1 }}
              className="w-16 h-16 rounded-2xl items-center justify-center mb-3"
            >
              <Feather name="check-circle" size={28} color="#5300B7" />
            </View>
            <Text style={{ color: "#0F172A" }} className="text-base font-black">
              No Approval Requests
            </Text>
            <Text style={{ color: "#64748B" }} className="text-xs text-center mt-1 leading-5">
              Leave requests assigned for your review or visible to your role will appear here.
            </Text>
          </View>
        </ScrollView>
      ) : (
        <FlatList
          data={approvalRequests}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadLeaveData(true)}
              tintColor="#5300B7"
            />
          }
          renderItem={({ item }) => {
            const badge = getStatusBadgeStyle(item.status);
            const isPending = (item.status || "").toLowerCase() === "pending";
            const canAct = Boolean(item.can_act) && isPending;
            const isBusy = actionLoadingId === item.id;
            const displayName = item.full_name || item.username || "Staff Member";

            return (
              <View
                style={{
                  backgroundColor: "#FFFFFF",
                  borderColor: "#DCD9E4",
                  borderWidth: 1,
                }}
                className="rounded-2xl p-4 mb-3"
              >
                <View className="flex-row items-center justify-between mb-2.5">
                  <View className="flex-row items-center flex-1 mr-2">
                    <View
                      style={{
                        backgroundColor: "#F5F0FF",
                        borderColor: "#E2D4F8",
                        borderWidth: 1,
                      }}
                      className="w-9 h-9 rounded-full items-center justify-center mr-2.5"
                    >
                      <Text style={{ color: "#5300B7" }} className="text-xs font-black">
                        {displayName.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View className="flex-1">
                      <Text style={{ color: "#0F172A" }} className="text-sm font-black" numberOfLines={1}>
                        {displayName}
                      </Text>
                      <Text style={{ color: "#64748B" }} className="text-[11px] font-semibold">
                        {item.requester_role ? `${item.requester_role} • ` : ""}
                        {item.leave_type}
                        {item.leave_code ? ` (${item.leave_code})` : ""}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={{
                      backgroundColor: badge.bg,
                      borderColor: badge.border,
                      borderWidth: 1,
                    }}
                    className="px-2.5 py-0.5 rounded-lg"
                  >
                    <Text
                      style={{ color: badge.text }}
                      className="text-[10px] font-black uppercase"
                    >
                      {badge.label}
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    backgroundColor: "#F4F3F6",
                    borderColor: "#E8E6EE",
                    borderWidth: 1,
                  }}
                  className="rounded-xl p-3"
                >
                  <Text style={{ color: "#0F172A" }} className="text-xs font-extrabold mb-1">
                    {item.start_date} → {item.end_date}
                    {item.num_days !== undefined ? ` (${item.num_days}d)` : ""}
                  </Text>
                  <Text style={{ color: "#334155" }} className="text-xs leading-4">
                    {item.reason}
                  </Text>
                </View>

                {canAct ? (
                  <View className="flex-row gap-3 mt-3">
                    <TouchableOpacity
                      onPress={() => handleLeaveAction(item.id, "approve")}
                      disabled={isBusy}
                      style={{ backgroundColor: "#047857" }}
                      className="flex-1 py-2.5 rounded-xl items-center justify-center"
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text className="text-white text-xs font-extrabold">Approve</Text>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handleLeaveAction(item.id, "reject")}
                      disabled={isBusy}
                      style={{
                        backgroundColor: "#FFF1F2",
                        borderColor: "#FECDD3",
                        borderWidth: 1,
                      }}
                      className="flex-1 py-2.5 rounded-xl items-center justify-center"
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#BE123C" />
                      ) : (
                        <Text style={{ color: "#BE123C" }} className="text-xs font-extrabold">
                          Reject
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}

      {/* BOTTOMSHEET: Apply for Leave */}
      <BottomSheet
        visible={applyModalVisible}
        onClose={() => setApplyModalVisible(false)}
        title="Apply for Leave"
        maxHeight="85%"
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          <Text style={{ color: "#334155" }} className="text-xs font-bold mb-2">
            Leave Type *
          </Text>

          {leaveTypes.length === 0 ? (
            <View
              style={{
                backgroundColor: "#F4F3F6",
                borderColor: "#DCD9E4",
                borderWidth: 1,
              }}
              className="rounded-xl p-3 mb-4"
            >
              <Text style={{ color: "#64748B" }} className="text-xs font-medium">
                No leave types available from server.
              </Text>
            </View>
          ) : (
            <View className="flex-row flex-wrap gap-2 mb-4">
              {leaveTypes.map((type) => {
                const isSelected = selectedTypeId === type.id;
                return (
                  <TouchableOpacity
                    key={type.id}
                    onPress={() => setSelectedTypeId(type.id)}
                    style={{
                      backgroundColor: isSelected ? "#5300B7" : "#F4F3F6",
                      borderColor: isSelected ? "#5300B7" : "#DCD9E4",
                      borderWidth: 1,
                    }}
                    className="px-3.5 py-2.5 rounded-xl"
                  >
                    <Text
                      style={{ color: isSelected ? "#FFFFFF" : "#0F172A" }}
                      className="text-xs font-extrabold"
                    >
                      {type.name} ({type.code})
                    </Text>
                    {type.max_days !== undefined ? (
                      <Text
                        style={{ color: isSelected ? "#E9D5FF" : "#64748B" }}
                        className="text-[10px] font-semibold mt-0.5"
                      >
                        Max {type.max_days} days{type.is_paid ? " • Paid" : ""}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Dates */}
          <View className="flex-row gap-3 mb-3.5">
            <View className="flex-1">
              <Text style={{ color: "#334155" }} className="text-xs font-bold mb-1.5">
                Start Date *
              </Text>
              <TextInput
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94A3B8"
                value={startDate}
                onChangeText={setStartDate}
                autoCapitalize="none"
                style={{
                  backgroundColor: "#F4F3F6",
                  borderColor: "#DCD9E4",
                  borderWidth: 1,
                  color: "#0F172A",
                }}
                className="rounded-xl px-3.5 py-2.5 text-xs font-semibold"
              />
            </View>

            <View className="flex-1">
              <Text style={{ color: "#334155" }} className="text-xs font-bold mb-1.5">
                End Date *
              </Text>
              <TextInput
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94A3B8"
                value={endDate}
                onChangeText={setEndDate}
                autoCapitalize="none"
                style={{
                  backgroundColor: "#F4F3F6",
                  borderColor: "#DCD9E4",
                  borderWidth: 1,
                  color: "#0F172A",
                }}
                className="rounded-xl px-3.5 py-2.5 text-xs font-semibold"
              />
            </View>
          </View>

          {/* Reason */}
          <Text style={{ color: "#334155" }} className="text-xs font-bold mb-1.5">
            Reason for Leave *
          </Text>
          <TextInput
            placeholder="State your reason for leave..."
            placeholderTextColor="#94A3B8"
            multiline
            numberOfLines={3}
            value={reason}
            onChangeText={setReason}
            style={{
              textAlignVertical: "top",
              minHeight: 80,
              backgroundColor: "#F4F3F6",
              borderColor: "#DCD9E4",
              borderWidth: 1,
              color: "#0F172A",
            }}
            className="rounded-xl px-3.5 py-2.5 text-xs font-medium mb-4"
          />

          <TouchableOpacity
            onPress={handleApplyLeave}
            disabled={applying || leaveTypes.length === 0}
            activeOpacity={0.85}
            style={{
              backgroundColor:
                applying || leaveTypes.length === 0 ? "#94A3B8" : "#5300B7",
            }}
            className="py-3.5 rounded-xl items-center justify-center"
          >
            {applying ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text className="text-white font-extrabold text-sm">Submit Leave Request</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </BottomSheet>
    </View>
  );
};

export default FacultyLeaveHubScreen;
