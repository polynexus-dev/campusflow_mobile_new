import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { ScreenWrapper } from "@/shared/ui/ScreenWrapper";
import { feeApi } from "../services/feeApi";
import type {
  FeeCounter,
  FeeInvoice,
  FeesDashboardKPIs,
  FeeStudentSummary,
} from "../types";

export const FeeCounterScreen: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState<FeesDashboardKPIs | null>(null);
  const [counters, setCounters] = useState<FeeCounter[]>([]);
  const [selectedCounterId, setSelectedCounterId] = useState<number | undefined>(
    undefined
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [students, setStudents] = useState<FeeStudentSummary[]>([]);
  const [selectedStudent, setSelectedStudent] =
    useState<FeeStudentSummary | null>(null);
  const [duesInvoices, setDuesInvoices] = useState<FeeInvoice[]>([]);
  const [loadingDues, setLoadingDues] = useState(false);
  const [collectAmount, setCollectAmount] = useState("");
  const [collectCategory, setCollectCategory] = useState("Tuition Fee");
  const [collectMethod, setCollectMethod] = useState("cash");
  const [collecting, setCollecting] = useState(false);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    try {
      const [dashboardRes, countersRes] = await Promise.allSettled([
        feeApi.getDashboardKPIs(),
        feeApi.getCounters(),
      ]);
      if (dashboardRes.status === "fulfilled") {
        setKpis(dashboardRes.value);
      }
      if (countersRes.status === "fulfilled") {
        setCounters(countersRes.value);
        if (countersRes.value.length > 0) {
          setSelectedCounterId(countersRes.value[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleSearchStudents = async () => {
    setSearching(true);
    try {
      const list = await feeApi.searchFeeStudents(searchQuery.trim() || undefined);
      setStudents(list);
    } catch (err: any) {
      Alert.alert("Search Failed", err?.message || "Unable to search students.");
    } finally {
      setSearching(false);
    }
  };

  const handleSelectStudent = async (student: FeeStudentSummary) => {
    setSelectedStudent(student);
    setLoadingDues(true);
    try {
      const userId = student.user_id ?? student.id;
      const dues = await feeApi.getStudentDues(userId);
      setDuesInvoices(dues.invoices || []);
      const totalDue =
        dues.total_due ??
        (dues.invoices || []).reduce(
          (sum, inv) => sum + Number(inv.remaining_balance || 0),
          0
        );
      setCollectAmount(totalDue ? String(totalDue) : "");
    } catch (err: any) {
      Alert.alert("Load Dues Failed", err?.message || "Unable to fetch student dues.");
      setDuesInvoices([]);
    } finally {
      setLoadingDues(false);
    }
  };

  const handleCollectDues = async () => {
    if (!selectedStudent) return;
    const numericAmount = Number(collectAmount);
    if (!numericAmount || numericAmount <= 0) {
      Alert.alert("Invalid Amount", "Enter a valid collection amount.");
      return;
    }

    setCollecting(true);
    try {
      const studentUserId = selectedStudent.user_id ?? selectedStudent.id;
      await feeApi.collectDues({
        student_user_id: studentUserId,
        category: collectCategory.trim() || "Fee Payment",
        amount: Number(numericAmount).toFixed(2),
        payment_method: collectMethod,
        remarks: selectedCounterId ? `Counter #${selectedCounterId}` : undefined,
      });
      Alert.alert("Payment Recorded", `Collected ₹${numericAmount.toLocaleString("en-IN")}.`);
      await Promise.all([handleSelectStudent(selectedStudent), loadInitialData()]);
    } catch (err: any) {
      Alert.alert("Collection Failed", err?.message || "Unable to record fee payment.");
    } finally {
      setCollecting(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center bg-[#F8FAFC]">
        <ActivityIndicator size="large" color="#5300B7" />
      </View>
    );
  }

  return (
    <ScreenWrapper
      title="Fee Counter"
      showHeader={true}
      showBack={true}
      scrollable={true}
      screenBgColor="#F8FAFC"
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
    >
      {/* Dashboard KPIs */}
      {kpis && (
        <View className="flex-row gap-2.5 mb-5">
          <View className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-200">
            <Text className="text-[11px] font-semibold text-slate-500">Billed</Text>
            <Text className="text-[16px] font-bold text-slate-900 mt-1">
              ₹{Number(kpis.total_billed || 0).toLocaleString("en-IN")}
            </Text>
          </View>
          <View className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-200">
            <Text className="text-[11px] font-semibold text-slate-500">Collected</Text>
            <Text className="text-[16px] font-bold text-emerald-700 mt-1">
              ₹{Number(kpis.total_collected || 0).toLocaleString("en-IN")}
            </Text>
          </View>
          <View className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-200">
            <Text className="text-[11px] font-semibold text-slate-500">Pending</Text>
            <Text className="text-[16px] font-bold text-[#5300B7] mt-1">
              ₹{Number(kpis.pending_dues || 0).toLocaleString("en-IN")}
            </Text>
          </View>
        </View>
      )}

      {/* Counters Selector */}
      {counters.length > 0 && (
        <View className="mb-4">
          <Text className="text-[12px] font-semibold text-slate-600 mb-2">
            Active Counter
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {counters.map((c) => {
              const active = selectedCounterId === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => setSelectedCounterId(c.id)}
                  className={`px-3 py-1.5 rounded-full border ${
                    active
                      ? "bg-[#5300B7] border-[#5300B7]"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <Text
                    className={`text-[12px] font-semibold ${
                      active ? "text-white" : "text-slate-700"
                    }`}
                  >
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Student Search */}
      <View className="flex-row gap-2 mb-4">
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search student name or roll no..."
          placeholderTextColor="#94A3B8"
          className="flex-1 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-[13px] text-slate-900"
          onSubmitEditing={handleSearchStudents}
        />
        <TouchableOpacity
          onPress={handleSearchStudents}
          disabled={searching}
          className="bg-[#5300B7] px-4 rounded-xl justify-center items-center"
        >
          {searching ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text className="text-white text-[13px] font-semibold">Search</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Search Results */}
      {students.length > 0 && (
        <View className="bg-white border border-slate-200 rounded-2xl mb-4 overflow-hidden">
          {students.map((st) => {
            const fullName =
              st.name ||
              `${st.first_name || ""} ${st.last_name || ""}`.trim() ||
              st.username ||
              `Student #${st.id}`;
            return (
              <TouchableOpacity
                key={st.id}
                onPress={() => handleSelectStudent(st)}
                className="px-4 py-3 border-b border-slate-100 flex-row justify-between items-center"
              >
                <View>
                  <Text className="text-[14px] font-semibold text-slate-900">
                    {fullName}
                  </Text>
                  <Text className="text-[12px] text-slate-500">
                    {st.roll_number || st.username || "—"}
                    {st.department ? ` · ${st.department}` : ""}
                  </Text>
                </View>
                {st.total_dues != null && (
                  <Text className="text-[13px] font-bold text-[#5300B7]">
                    ₹{Number(st.total_dues).toLocaleString("en-IN")}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Selected Student Dues & Collection */}
      {selectedStudent && (
        <View className="bg-white border border-slate-200 rounded-2xl p-4">
          <Text className="text-[14px] font-bold text-slate-900 mb-2">
            Pending Dues ({duesInvoices.length})
          </Text>
          {loadingDues ? (
            <ActivityIndicator size="small" color="#5300B7" />
          ) : duesInvoices.length === 0 ? (
            <Text className="text-[12.5px] text-slate-500">No pending dues.</Text>
          ) : (
            <>
              {duesInvoices.map((inv) => (
                <View
                  key={inv.id}
                  className="flex-row justify-between py-2 border-b border-slate-100"
                >
                  <Text className="text-[13px] text-slate-700 font-medium">
                    {inv.invoice_number}
                  </Text>
                  <Text className="text-[13px] text-slate-900 font-bold">
                    ₹{Number(inv.remaining_balance || 0).toLocaleString("en-IN")}
                  </Text>
                </View>
              ))}

              <View className="mt-4 gap-2">
                <TextInput
                  value={collectCategory}
                  onChangeText={setCollectCategory}
                  placeholder="Category (e.g. Library Fine, Tuition Fee)"
                  placeholderTextColor="#94A3B8"
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-[13px] text-slate-900"
                />
                <View className="flex-row gap-2">
                  {(["cash", "upi", "card"] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      onPress={() => setCollectMethod(m)}
                      className={`px-3 py-1.5 rounded-lg border ${
                        collectMethod === m
                          ? "bg-[#5300B7] border-[#5300B7]"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <Text
                        className={`text-[12px] font-semibold uppercase ${
                          collectMethod === m ? "text-white" : "text-slate-700"
                        }`}
                      >
                        {m}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View className="flex-row gap-2">
                  <TextInput
                    value={collectAmount}
                    onChangeText={setCollectAmount}
                    keyboardType="numeric"
                    placeholder="Amount (₹)"
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-[13px] text-slate-900"
                  />
                  <TouchableOpacity
                    onPress={handleCollectDues}
                    disabled={collecting}
                    className="bg-[#5300B7] px-4 rounded-xl justify-center items-center"
                  >
                    {collecting ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text className="text-white text-[13px] font-semibold">
                        Collect Dues
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}
        </View>
      )}
    </ScreenWrapper>
  );
};

export default FeeCounterScreen;
