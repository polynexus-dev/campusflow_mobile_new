import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  TextInput,
  StatusBar,
  Platform,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { facultyApi } from "../api/facultyApi";
import type { SubstitutionRequest } from "../types";
import { BottomSheet } from "@/shared/ui/BottomSheet";

export const FacultyLeaveHubScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<"my_leaves" | "substitutions">("my_leaves");

  // My Leaves state
  const [myLeaves, setMyLeaves] = useState<any[]>([]);
  const [loadingLeaves, setLoadingLeaves] = useState(true);

  // Substitutions state
  const [substitutions, setSubstitutions] = useState<SubstitutionRequest[]>([]);
  const [loadingSubstitutions, setLoadingSubstitutions] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  // Apply Leave Modal
  const [applyModalVisible, setApplyModalVisible] = useState(false);
  const [applying, setApplying] = useState(false);
  const [leaveType, setLeaveType] = useState("Casual Leave");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [substituteId, setSubstituteId] = useState("");

  const fetchMyLeaves = useCallback(async () => {
    setLoadingLeaves(true);
    try {
      const data = await facultyApi.getMyLeaves();
      const list = Array.isArray(data) ? data : data?.results || [];
      setMyLeaves(list);
    } catch (err: any) {
      console.error("Failed to load my leaves:", err);
    } finally {
      setLoadingLeaves(false);
    }
  }, []);

  const fetchSubstitutions = useCallback(async () => {
    setLoadingSubstitutions(true);
    try {
      const data = await facultyApi.getSubstitutionRequests();
      setSubstitutions(data);
    } catch (err: any) {
      console.error("Failed to load substitution requests:", err);
    } finally {
      setLoadingSubstitutions(false);
    }
  }, []);

  useEffect(() => {
    fetchMyLeaves();
    fetchSubstitutions();
  }, [fetchMyLeaves, fetchSubstitutions]);

  const handleApplyLeave = async () => {
    if (!startDate.trim() || !endDate.trim() || !reason.trim()) {
      Alert.alert("Missing Fields", "Start date, end date, and reason are required.");
      return;
    }

    setApplying(true);
    try {
      await facultyApi.applyLeave({
        leave_type: leaveType,
        start_date: startDate.trim(),
        end_date: endDate.trim(),
        reason: reason.trim(),
        substitute_faculty_id: substituteId.trim() ? Number(substituteId.trim()) : undefined,
      });

      Alert.alert("Application Submitted", "Your leave application has been routed for approval.");
      setApplyModalVisible(false);
      setStartDate("");
      setEndDate("");
      setReason("");
      setSubstituteId("");
      fetchMyLeaves();
    } catch (err: any) {
      Alert.alert(
        "Application Failed",
        err.response?.data?.error || err.message || "Failed to submit leave application."
      );
    } finally {
      setApplying(false);
    }
  };

  const handleRespondSubstitution = async (id: number, status: "approved" | "rejected") => {
    setActionLoadingId(id);
    try {
      await facultyApi.respondToSubstitution(id, status);
      Alert.alert("Response Recorded", `You have ${status} the peer substitution request.`);
      setSubstitutions((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status } : s))
      );
    } catch (err: any) {
      Alert.alert("Action Failed", err.message || "Failed to respond to substitution.");
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <View className="flex-1 bg-[#F8FAFC]">
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      {/* Header */}
      <View
        style={{
          paddingTop: Platform.OS === "ios" ? insets.top + 10 : insets.top + 14,
          paddingBottom: 14,
        }}
        className="bg-white border-b border-slate-100 px-6 flex-row items-center justify-between"
      >
        <View className="flex-row items-center">
          <TouchableOpacity
            onPress={() => router.back()}
            activeOpacity={0.7}
            className="w-10 h-10 rounded-full bg-slate-50 border border-slate-100 items-center justify-center mr-3"
          >
            <Feather name="arrow-left" size={18} color="#1e293b" />
          </TouchableOpacity>
          <View>
            <Text className="text-slate-800 font-black text-lg">Leave Hub</Text>
            <Text className="text-slate-400 text-xs font-semibold">Leaves & peer substitutions</Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => setApplyModalVisible(true)}
          activeOpacity={0.8}
          className="bg-[#5300B7] px-3.5 py-2 rounded-xl flex-row items-center shadow-sm"
        >
          <Feather name="plus" size={14} color="#FFF" className="mr-1" />
          <Text className="text-white text-xs font-black">Apply</Text>
        </TouchableOpacity>
      </View>

      {/* Segmented Switcher Tabs */}
      <View className="bg-white px-6 py-2.5 border-b border-slate-100">
        <View className="bg-slate-100 p-1 rounded-xl flex-row">
          <TouchableOpacity
            onPress={() => setActiveTab("my_leaves")}
            activeOpacity={0.8}
            className={`flex-1 py-2 rounded-lg items-center justify-center ${
              activeTab === "my_leaves" ? "bg-white shadow-sm" : ""
            }`}
          >
            <Text
              className={`text-xs font-black ${
                activeTab === "my_leaves" ? "text-[#5300B7]" : "text-slate-500"
              }`}
            >
              My Leaves
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveTab("substitutions")}
            activeOpacity={0.8}
            className={`flex-1 py-2 rounded-lg items-center justify-center flex-row ${
              activeTab === "substitutions" ? "bg-white shadow-sm" : ""
            }`}
          >
            <Text
              className={`text-xs font-black ${
                activeTab === "substitutions" ? "text-[#5300B7]" : "text-slate-500"
              }`}
            >
              Substitution Requests
            </Text>
            {substitutions.filter((s) => s.status === "pending").length > 0 && (
              <View className="ml-1.5 w-4 h-4 rounded-full bg-rose-500 items-center justify-center">
                <Text className="text-white text-[9px] font-black">
                  {substitutions.filter((s) => s.status === "pending").length}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Content for Tab 1: My Leaves */}
      {activeTab === "my_leaves" && (
        <View className="flex-1">
          {/* Quick Balance Cards */}
          <View className="p-6 pb-2 flex-row gap-3">
            <View className="flex-1 bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm">
              <Text className="text-slate-400 text-[10px] font-bold uppercase">Casual</Text>
              <Text className="text-[#5300B7] text-xl font-black mt-0.5">8</Text>
              <Text className="text-slate-400 text-[10px] font-semibold mt-0.5">days left</Text>
            </View>

            <View className="flex-1 bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm">
              <Text className="text-slate-400 text-[10px] font-bold uppercase">Sick</Text>
              <Text className="text-emerald-600 text-xl font-black mt-0.5">12</Text>
              <Text className="text-slate-400 text-[10px] font-semibold mt-0.5">days left</Text>
            </View>

            <View className="flex-1 bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm">
              <Text className="text-slate-400 text-[10px] font-bold uppercase">Earned</Text>
              <Text className="text-blue-600 text-xl font-black mt-0.5">15</Text>
              <Text className="text-slate-400 text-[10px] font-semibold mt-0.5">days left</Text>
            </View>
          </View>

          {loadingLeaves ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color="#5300B7" />
              <Text className="text-slate-400 text-xs font-bold mt-2">Loading leave history...</Text>
            </View>
          ) : myLeaves.length === 0 ? (
            <View className="flex-1 items-center justify-center px-8">
              <Feather name="calendar" size={40} color="#cbd5e1" />
              <Text className="text-slate-700 font-extrabold text-base mt-3">No Leave Applications</Text>
              <Text className="text-slate-400 text-xs text-center mt-1">
                You haven't submitted any leave applications yet.
              </Text>
            </View>
          ) : (
            <FlatList
              data={myLeaves}
              keyExtractor={(item) => item.id?.toString() || Math.random().toString()}
              contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
              renderItem={({ item }) => {
                const status = (item.status || "Pending").toLowerCase();
                const isApproved = status === "approved";
                const isRejected = status === "rejected";

                return (
                  <View className="bg-white rounded-2xl p-4 mb-3 border border-slate-100 shadow-sm">
                    <View className="flex-row items-center justify-between mb-2">
                      <View className="bg-purple-50 px-2.5 py-1 rounded-md">
                        <Text className="text-[#5300B7] text-xs font-extrabold">
                          {item.leave_type || "Leave"}
                        </Text>
                      </View>
                      <View
                        className={`px-2.5 py-0.5 rounded-md ${
                          isApproved
                            ? "bg-emerald-50"
                            : isRejected
                            ? "bg-rose-50"
                            : "bg-amber-50"
                        }`}
                      >
                        <Text
                          className={`text-xs font-black uppercase tracking-wider ${
                            isApproved
                              ? "text-emerald-700"
                              : isRejected
                              ? "text-rose-700"
                              : "text-amber-800"
                          }`}
                        >
                          {item.status || "Pending"}
                        </Text>
                      </View>
                    </View>

                    <Text className="text-slate-800 font-bold text-sm mb-1">
                      {item.start_date} → {item.end_date}
                    </Text>
                    <Text className="text-slate-500 text-xs italic">
                      "{item.reason}"
                    </Text>
                  </View>
                );
              }}
            />
          )}
        </View>
      )}

      {/* Content for Tab 2: Substitution Requests */}
      {activeTab === "substitutions" && (
        <View className="flex-1">
          {loadingSubstitutions ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color="#5300B7" />
              <Text className="text-slate-400 text-xs font-bold mt-2">Loading peer requests...</Text>
            </View>
          ) : substitutions.length === 0 ? (
            <View className="flex-1 items-center justify-center px-8">
              <Feather name="user-check" size={40} color="#cbd5e1" />
              <Text className="text-slate-700 font-extrabold text-base mt-3">No Substitution Requests</Text>
              <Text className="text-slate-400 text-xs text-center mt-1">
                Colleagues who designate you as substitute will appear here for your confirmation.
              </Text>
            </View>
          ) : (
            <FlatList
              data={substitutions}
              keyExtractor={(item) => item.id.toString()}
              contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
              renderItem={({ item }) => {
                const isPending = item.status === "pending";
                const isBusy = actionLoadingId === item.id;

                return (
                  <View className="bg-white rounded-2xl p-4 mb-3 border border-slate-100 shadow-sm">
                    <View className="flex-row items-center justify-between mb-2">
                      <View className="flex-row items-center flex-1 mr-2">
                        <View className="w-8 h-8 rounded-full bg-purple-100 items-center justify-center mr-2.5">
                          <Text className="text-[#5300B7] text-xs font-black">
                            {item.applicant_name[0]?.toUpperCase() || "P"}
                          </Text>
                        </View>
                        <View className="flex-1">
                          <Text className="text-slate-800 font-black text-sm" numberOfLines={1}>
                            {item.applicant_name}
                          </Text>
                          <Text className="text-slate-400 text-[11px] font-semibold">
                            {item.applicant_department || "Department Colleague"}
                          </Text>
                        </View>
                      </View>

                      <View
                        className={`px-2 py-0.5 rounded-md ${
                          item.status === "approved"
                            ? "bg-emerald-50"
                            : item.status === "rejected"
                            ? "bg-rose-50"
                            : "bg-amber-50"
                        }`}
                      >
                        <Text
                          className={`text-[10px] font-black uppercase ${
                            item.status === "approved"
                              ? "text-emerald-700"
                              : item.status === "rejected"
                              ? "text-rose-700"
                              : "text-amber-800"
                          }`}
                        >
                          {item.status}
                        </Text>
                      </View>
                    </View>

                    <View className="bg-slate-50 p-2.5 rounded-xl my-2">
                      <Text className="text-slate-700 text-xs font-bold mb-0.5">
                        Dates: {item.date_from} → {item.date_to}
                      </Text>
                      {item.course_details ? (
                        <Text className="text-[#5300B7] text-xs font-semibold mb-0.5">
                          Class: {item.course_details}
                        </Text>
                      ) : null}
                      <Text className="text-slate-500 text-[11px] italic">
                        "{item.reason}"
                      </Text>
                    </View>

                    {isPending && (
                      <View className="flex-row gap-3 mt-2">
                        <TouchableOpacity
                          onPress={() => handleRespondSubstitution(item.id, "approved")}
                          disabled={isBusy}
                          className="flex-1 bg-emerald-600 py-2.5 rounded-xl items-center justify-center"
                        >
                          {isBusy ? (
                            <ActivityIndicator size="small" color="#FFF" />
                          ) : (
                            <Text className="text-white text-xs font-extrabold">Accept ✓</Text>
                          )}
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => handleRespondSubstitution(item.id, "rejected")}
                          disabled={isBusy}
                          className="flex-1 bg-rose-600 py-2.5 rounded-xl items-center justify-center"
                        >
                          {isBusy ? (
                            <ActivityIndicator size="small" color="#FFF" />
                          ) : (
                            <Text className="text-white text-xs font-extrabold">Decline ✕</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}
        </View>
      )}

      {/* BOTTOMSHEET: Apply Leave */}
      <BottomSheet
        visible={applyModalVisible}
        onClose={() => setApplyModalVisible(false)}
        title="Apply for Leave"
        maxHeight="85%"
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          {/* Leave Type */}
          <Text className="text-slate-600 text-xs font-bold mb-1">Leave Type</Text>
          <View className="flex-row gap-2 mb-3">
            {["Casual Leave", "Medical Leave", "Earned Leave"].map((t) => (
              <TouchableOpacity
                key={t}
                onPress={() => setLeaveType(t)}
                className={`flex-1 py-2 rounded-xl border items-center justify-center ${
                  leaveType === t ? "bg-[#5300B7] border-[#5300B7]" : "bg-slate-50 border-slate-200"
                }`}
              >
                <Text
                  className={`text-[11px] font-bold ${
                    leaveType === t ? "text-white" : "text-slate-700"
                  }`}
                >
                  {t.split(" ")[0]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Dates */}
          <View className="flex-row gap-3 mb-3">
            <View className="flex-1">
              <Text className="text-slate-600 text-xs font-bold mb-1">Start Date *</Text>
              <TextInput
                placeholder="YYYY-MM-DD"
                value={startDate}
                onChangeText={setStartDate}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800"
              />
            </View>

            <View className="flex-1">
              <Text className="text-slate-600 text-xs font-bold mb-1">End Date *</Text>
              <TextInput
                placeholder="YYYY-MM-DD"
                value={endDate}
                onChangeText={setEndDate}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800"
              />
            </View>
          </View>

          {/* Substitute Faculty ID */}
          <Text className="text-slate-600 text-xs font-bold mb-1">Substitute Faculty Colleague ID</Text>
          <TextInput
            placeholder="e.g. 45 (Colleague Faculty ID)"
            keyboardType="numeric"
            value={substituteId}
            onChangeText={setSubstituteId}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 mb-3"
          />

          {/* Reason */}
          <Text className="text-slate-600 text-xs font-bold mb-1">Reason for Leave *</Text>
          <TextInput
            placeholder="State your reason for leave..."
            multiline
            numberOfLines={3}
            value={reason}
            onChangeText={setReason}
            style={{ textAlignVertical: "top", minHeight: 70 }}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 mb-4"
          />

          <TouchableOpacity
            onPress={handleApplyLeave}
            disabled={applying}
            activeOpacity={0.8}
            className="bg-[#5300B7] py-3.5 rounded-xl items-center justify-center shadow-sm"
          >
            {applying ? (
              <ActivityIndicator size="small" color="#FFF" />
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
