import React, { useState, useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { feeApi } from "../services/feeApi";
import type { FeeInvoice, FeePaymentReceipt, ScholarshipRecord } from "../types";
import { ScreenWrapper } from "@/shared/ui/ScreenWrapper";
import { ROUTES } from "@/constants/route";

export const StudentFeesScreen: React.FC = () => {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "due" | "paid" | "scholarships">("all");
  const [invoices, setInvoices] = useState<FeeInvoice[]>([]);
  const [payments, setPayments] = useState<FeePaymentReceipt[]>([]);
  const [scholarships, setScholarships] = useState<ScholarshipRecord[]>([]);
  const [payingInvoiceId, setPayingInvoiceId] = useState<number | null>(null);

  const fetchData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      const [invsRes, pmtsRes, schRes] = await Promise.allSettled([
        feeApi.getInvoices(),
        feeApi.getPayments(),
        feeApi.getScholarships(),
      ]);
      setInvoices(invsRes.status === "fulfilled" && Array.isArray(invsRes.value) ? invsRes.value : []);
      setPayments(pmtsRes.status === "fulfilled" && Array.isArray(pmtsRes.value) ? pmtsRes.value : []);
      setScholarships(schRes.status === "fulfilled" && Array.isArray(schRes.value) ? schRes.value : []);
    } catch (err: any) {
      console.error("Failed to load fee information:", err);
      setInvoices([]);
      setPayments([]);
      setScholarships([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const handlePayNow = async (invoiceId: number) => {
    setPayingInvoiceId(invoiceId);
    try {
      const order = await feeApi.createOrder(invoiceId);
      if (!order.key_id) {
        Alert.alert("Payments Unavailable", "Online payments are not configured for your college yet.");
        return;
      }
      router.push({
        pathname: ROUTES.APP.PAY_INVOICE,
        params: {
          transactionId: String(order.transaction_id),
          keyId: order.key_id,
          orderId: order.order_id,
          amount: order.total_amount,
          currency: order.currency,
        },
      });
    } catch (err: any) {
      Alert.alert("Could Not Start Payment", err.message || "Please try again.");
    } finally {
      setPayingInvoiceId(null);
    }
  };

  const handleViewReceipt = (invoiceNum: string) => {
    const realPayment = payments.find((p) => p.invoice_number === invoiceNum);
    if (realPayment) {
      Alert.alert(
        "Receipt Details",
        `Receipt: ${realPayment.receipt_number}\nAmount Paid: ₹${Number(realPayment.amount_paid).toLocaleString("en-IN")}\nMethod: ${realPayment.payment_method.toUpperCase()}\nDate: ${new Date(realPayment.payment_date).toLocaleDateString()}\nRef ID: ${realPayment.transaction_reference || "N/A"}`,
        [{ text: "Close", style: "cancel" }]
      );
    } else {
      Alert.alert(
        "Receipt Unavailable",
        `No payment receipt record was returned by the server for ${invoiceNum}.`,
        [{ text: "Close", style: "cancel" }]
      );
    }
  };

  const totalOutstanding = useMemo(() => {
    return invoices
      .filter((i) => i.status !== "paid")
      .reduce((sum, i) => sum + Number(i.remaining_balance || i.total_amount || 0), 0);
  }, [invoices]);

  const nextDueInvoice = useMemo(() => {
    const unpaid = invoices.filter((i) => i.status !== "paid" && i.due_date);
    if (unpaid.length === 0) return null;
    return unpaid.sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime())[0];
  }, [invoices]);

  const filteredItems = useMemo(() => {
    return invoices.filter((item) => {
      const isPaid = item.status === "paid";
      if (activeTab === "all") return true;
      if (activeTab === "due") return !isPaid;
      if (activeTab === "paid") return isPaid;
      return true;
    });
  }, [invoices, activeTab]);

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center bg-[#F8FAFC]">
        <ActivityIndicator size="large" color="#5300B7" />
      </View>
    );
  }

  return (
    <ScreenWrapper
      title="Fees"
      showHeader={true}
      showBack={true}
      scrollable={true}
      screenBgColor="#F8FAFC"
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingBottom: 40,
      }}
    >
      {/* Header section */}
      <View className="mb-4">
        <Text className="text-[13px] font-semibold text-slate-700">
          {invoices.length} {invoices.length === 1 ? "invoice" : "invoices"} · {payments.length}{" "}
          {payments.length === 1 ? "payment" : "payments"}
        </Text>
      </View>

      {/* Total Outstanding Card */}
      <View className="relative overflow-hidden bg-[#5300B7] rounded-2xl p-6 mb-5 shadow-md">
        {/* Radial concentric circle pattern overlays */}
        <View className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-white/[0.04] border border-white/[0.04]" />
        <View className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-white/[0.04] border border-white/[0.06]" />
        <View className="absolute -right-0 -top-0 w-24 h-24 rounded-full bg-white/[0.05] border border-white/[0.08]" />

        <Text className="text-white/80 text-[11px] font-black tracking-widest uppercase">TOTAL OUTSTANDING</Text>
        {payingInvoiceId !== null ? (
          <ActivityIndicator size="small" color="#FFFFFF" className="mt-3 self-start" />
        ) : (
          <Text className="text-white text-[32px] font-black mt-2 tracking-tight">
            ₹{totalOutstanding.toLocaleString("en-IN")}
          </Text>
        )}
        <Text className="text-purple-100 text-[12px] font-semibold mt-1">
          {invoices.filter((i) => i.status !== "paid").length} invoices ·{" "}
          {nextDueInvoice
            ? `next due ${new Date(nextDueInvoice.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
            : "no overdue fees"}
        </Text>

        <View className="flex-row mt-6 gap-3 items-center">
          {totalOutstanding > 0 && nextDueInvoice && (
            <TouchableOpacity 
              onPress={() => handlePayNow(nextDueInvoice.id)}
              activeOpacity={0.9}
              className="bg-white px-6 py-3 rounded-full shadow-sm"
            >
              <Text className="text-[#5300B7] font-black text-[13px]">Pay now</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity 
            onPress={() => setActiveTab("paid")}
            activeOpacity={0.8}
            className="px-4 py-3 justify-center"
          >
            <Text className="text-white/95 font-black text-[13px]">Payment history</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Tabs segment control capsule */}
      <View className="flex-row bg-[#E8E6EE] p-1 rounded-2xl mb-5">
        <TouchableOpacity
          key="tab-all"
          onPress={() => setActiveTab("all")}
          activeOpacity={0.9}
          className={`flex-1 py-2.5 rounded-xl items-center ${activeTab === "all" ? "bg-white shadow-sm" : "bg-transparent shadow-none"}`}
        >
          <Text className={`text-[13px] font-bold ${activeTab === "all" ? "text-[#5300B7]" : "text-slate-700"}`}>All</Text>
        </TouchableOpacity>
        <TouchableOpacity
          key="tab-due"
          onPress={() => setActiveTab("due")}
          activeOpacity={0.9}
          className={`flex-1 py-2.5 rounded-xl items-center ${activeTab === "due" ? "bg-white shadow-sm" : "bg-transparent shadow-none"}`}
        >
          <Text className={`text-[13px] font-bold ${activeTab === "due" ? "text-[#5300B7]" : "text-slate-700"}`}>Due</Text>
        </TouchableOpacity>
        <TouchableOpacity
          key="tab-paid"
          onPress={() => setActiveTab("paid")}
          activeOpacity={0.9}
          className={`flex-1 py-2.5 rounded-xl items-center ${activeTab === "paid" ? "bg-white shadow-sm" : "bg-transparent shadow-none"}`}
        >
          <Text className={`text-[13px] font-bold ${activeTab === "paid" ? "text-[#5300B7]" : "text-slate-700"}`}>Paid</Text>
        </TouchableOpacity>
        <TouchableOpacity
          key="tab-scholarships"
          onPress={() => setActiveTab("scholarships")}
          activeOpacity={0.9}
          className={`flex-1 py-2.5 rounded-xl items-center ${activeTab === "scholarships" ? "bg-white shadow-sm" : "bg-transparent shadow-none"}`}
        >
          <Text className={`text-[12px] font-bold ${activeTab === "scholarships" ? "text-[#5300B7]" : "text-slate-700"}`} numberOfLines={1}>
            Scholarships
          </Text>
        </TouchableOpacity>
      </View>

      {/* Invoices List */}
      {activeTab !== "scholarships" && (
        <View className="gap-3">
          {filteredItems.map((item: FeeInvoice) => {
            const isPaid = item.status === "paid";
            const isOverdue = !isPaid && item.due_date && new Date(item.due_date).getTime() < Date.now();
            const isDueSoon = !isPaid && !isOverdue;
            const displayAmount = `₹${Number(isPaid ? item.paid_amount || item.total_amount : item.remaining_balance || item.total_amount).toLocaleString("en-IN")}`;
            const dueDateStr = item.due_date
              ? `${isOverdue ? "Was due" : "Due"} ${new Date(item.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${item.invoice_number}`
              : item.invoice_number;

            return (
              <TouchableOpacity
                key={item.id}
                disabled={payingInvoiceId !== null}
                onPress={() => (isPaid ? handleViewReceipt(item.invoice_number) : handlePayNow(item.id))}
                activeOpacity={0.9}
                className="bg-[#F4F3F6] rounded-[14px] p-4 border border-[#DCD9E4] flex-row items-center justify-between"
              >
                <View className="flex-1 mr-4">
                  <Text className="text-slate-900 text-[15px] font-extrabold" numberOfLines={1}>
                    {item.invoice_number}
                  </Text>

                  {isPaid ? (
                    <View className="flex-row items-center mt-1 flex-wrap">
                      <Text className="text-slate-700 text-[12px] font-semibold">
                        Paid · {item.invoice_number}
                      </Text>
                    </View>
                  ) : (
                    <Text className="text-slate-700 text-[12px] font-semibold mt-1" numberOfLines={1}>
                      {dueDateStr}
                    </Text>
                  )}
                </View>

                <View className="items-end">
                  <Text className="text-slate-900 text-[16px] font-black">
                    {payingInvoiceId === item.id ? (
                      <ActivityIndicator size="small" color="#5300B7" />
                    ) : (
                      displayAmount
                    )}
                  </Text>
                  {isDueSoon && (
                    <View className="bg-orange-50 border border-orange-100 rounded-lg px-2.5 py-0.5 mt-2">
                      <Text className="text-[11px] font-bold text-orange-600">Due soon</Text>
                    </View>
                  )}
                  {isOverdue && (
                    <View className="bg-red-50 border border-red-100 rounded-lg px-2.5 py-0.5 mt-2">
                      <Text className="text-[11px] font-bold text-red-600">Overdue</Text>
                    </View>
                  )}
                  {isPaid && (
                    <View className="bg-emerald-50 border border-emerald-100 rounded-lg px-2.5 py-0.5 mt-2">
                      <Text className="text-[11px] font-bold text-emerald-600">Paid</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}

          {filteredItems.length === 0 && (
            <Text className="text-center text-slate-400 text-[13px] mt-10">No records found for this tab.</Text>
          )}
        </View>
      )}

      {/* Scholarship Records Section (always shown in Scholarships tab, or below invoices in All tab when available) */}
      {(activeTab === "scholarships" || (activeTab === "all" && scholarships.length > 0)) && (
        <View className={activeTab === "all" ? "mt-7 gap-3" : "gap-3"}>
          {activeTab === "all" && (
            <Text className="text-slate-800 text-[15px] font-extrabold mb-1">
              Scholarship Records
            </Text>
          )}
          {scholarships.length === 0 ? (
            <Text className="text-center text-slate-400 text-[13px] mt-10">
              No scholarship records available.
            </Text>
          ) : (
            scholarships.map((sch) => {
              const statusLower = String(sch.status || "").toLowerCase();
              const isDisbursed = statusLower === "disbursed" || statusLower === "sanctioned";
              const isRejected = statusLower === "rejected";
              const sanctionedAmt = Number(sch.sanctioned_amount || 0);
              const disbursedAmt = Number(sch.disbursed_amount || 0);
              const waiverAmt = Number(sch.applied_fee_waiver_amount || 0);

              return (
                <View
                  key={sch.id}
                  className="bg-[#F4F3F6] rounded-[14px] p-4 border border-[#DCD9E4]"
                >
                  <View className="flex-row justify-between items-start">
                    <View className="flex-1 mr-3">
                      <Text className="text-slate-900 text-[15px] font-extrabold">
                        {sch.scheme_name || "Scholarship"}
                      </Text>
                      <Text className="text-slate-700 text-[12px] font-semibold mt-0.5">
                        {[sch.financial_year_label, sch.application_reference]
                          .filter(Boolean)
                          .join(" · ") || "Scholarship Record"}
                      </Text>
                    </View>
                    <View
                      className={`px-2.5 py-1 rounded-lg border ${
                        isDisbursed
                          ? "bg-emerald-50 border-emerald-100"
                          : isRejected
                          ? "bg-red-50 border-red-100"
                          : "bg-amber-50 border-amber-100"
                      }`}
                    >
                      <Text
                        className={`text-[11px] font-bold uppercase ${
                          isDisbursed
                            ? "text-emerald-700"
                            : isRejected
                            ? "text-red-700"
                            : "text-amber-700"
                        }`}
                      >
                        {sch.status || "Applied"}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row justify-between mt-4 pt-3 border-t border-[#DCD9E4]">
                    <View>
                      <Text className="text-[11px] font-semibold text-slate-600">Sanctioned</Text>
                      <Text className="text-[13px] font-bold text-slate-900 mt-0.5">
                        ₹{sanctionedAmt.toLocaleString("en-IN")}
                      </Text>
                    </View>
                    <View>
                      <Text className="text-[11px] font-semibold text-slate-600">Disbursed</Text>
                      <Text className="text-[13px] font-bold text-[#006C4A] mt-0.5">
                        ₹{disbursedAmt.toLocaleString("en-IN")}
                      </Text>
                    </View>
                    <View className="items-end">
                      <Text className="text-[11px] font-semibold text-slate-600">Fee Waiver</Text>
                      <Text className="text-[13px] font-bold text-[#5300B7] mt-0.5">
                        ₹{waiverAmt.toLocaleString("en-IN")}
                      </Text>
                    </View>
                  </View>

                  {!!sch.remarks && (
                    <Text className="text-[12px] text-slate-700 mt-2.5">{sch.remarks}</Text>
                  )}
                </View>
              );
            })
          )}
        </View>
      )}
    </ScreenWrapper>
  );
};

export default StudentFeesScreen;
