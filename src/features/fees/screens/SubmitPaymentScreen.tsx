import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, Alert, StatusBar, ActivityIndicator } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { ScreenWrapper } from "@/shared/ui/ScreenWrapper";
import { ROUTES } from "@/constants/route";
import { feeApi } from "../services/feeApi";
import type { FeeInvoice } from "../types";

export const SubmitPaymentScreen: React.FC = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{ invoiceId?: string; invoiceNum?: string }>();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [invoice, setInvoice] = useState<FeeInvoice | null>(null);

  useEffect(() => {
    let active = true;
    const loadInvoice = async () => {
      try {
        setLoading(true);
        const list = await feeApi.getInvoices();
        if (!active) return;
        const matched =
          (params.invoiceId && list.find((i) => String(i.id) === String(params.invoiceId))) ||
          (params.invoiceNum && list.find((i) => i.invoice_number === params.invoiceNum)) ||
          list.find((i) => i.status !== "paid") ||
          null;
        setInvoice(matched);
      } catch {
        if (active) setInvoice(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadInvoice();
    return () => {
      active = false;
    };
  }, [params.invoiceId, params.invoiceNum]);

  const handlePayPress = async () => {
    if (!invoice) return;
    setSubmitting(true);
    try {
      const order = await feeApi.createOrder(invoice.id);
      if (!order.key_id) {
        Alert.alert("Payments Unavailable", "Online payments are not configured for your college yet.");
        return;
      }
      router.replace({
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
      Alert.alert("Could Not Start Payment", err?.message || "Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center bg-[#F8FAFC]">
        <ActivityIndicator size="large" color="#5300B7" />
      </View>
    );
  }

  if (!invoice) {
    return (
      <ScreenWrapper
        title="Pay invoice"
        showHeader={true}
        showBack={true}
        scrollable={true}
        screenBgColor="#F8FAFC"
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
      >
        <View className="bg-white rounded-[20px] p-6 border border-slate-100 items-center mt-4">
          <Text className="text-slate-800 text-[15px] font-bold">No Pending Invoice Found</Text>
          <Text className="text-slate-400 text-[13px] text-center mt-1">
            All invoices are settled or no matching invoice was returned by the server.
          </Text>
        </View>
      </ScreenWrapper>
    );
  }

  const totalAmount = Number(invoice.total_amount || 0);
  const discountAmount = Number(invoice.discount_amount || 0);
  const paidAmount = Number(invoice.paid_amount || 0);
  const remainingAmount = Number(invoice.remaining_balance || invoice.total_amount || 0);

  return (
    <ScreenWrapper
      title="Pay invoice"
      showHeader={true}
      showBack={true}
      scrollable={true}
      screenBgColor="#F8FAFC"
      contentContainerStyle={{
        paddingHorizontal: 24,
        paddingBottom: 40,
      }}
    >
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      {/* Invoice Subtitle */}
      <View className="mb-4">
        <Text className="text-[13.5px] font-semibold text-slate-700">
          {invoice.invoice_number}
          {invoice.due_date
            ? ` · Due ${new Date(invoice.due_date).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}`
            : ""}
        </Text>
      </View>

      {/* Invoice Summary Card */}
      <View className="bg-[#F4F3F6] rounded-[14px] p-5 border border-[#DCD9E4] mb-6">
        <Text className="text-slate-700 text-[11px] font-black tracking-widest uppercase mb-4">
          INVOICE SUMMARY
        </Text>

        <View className="gap-3">
          <View className="flex-row justify-between items-center pb-2 border-b border-[#DCD9E4]">
            <Text className="text-slate-700 text-[14px] font-semibold">Total amount</Text>
            <Text className="text-slate-900 text-[14px] font-bold">
              ₹{totalAmount.toLocaleString("en-IN")}
            </Text>
          </View>
          {discountAmount > 0 && (
            <View className="flex-row justify-between items-center pb-2 border-b border-[#DCD9E4]">
              <Text className="text-slate-700 text-[14px] font-semibold">Discount</Text>
              <Text className="text-[#006C4A] text-[14px] font-bold">
                -₹{discountAmount.toLocaleString("en-IN")}
              </Text>
            </View>
          )}
          {paidAmount > 0 && (
            <View className="flex-row justify-between items-center pb-2 border-b border-[#DCD9E4]">
              <Text className="text-slate-700 text-[14px] font-semibold">Already paid</Text>
              <Text className="text-slate-900 text-[14px] font-bold">
                ₹{paidAmount.toLocaleString("en-IN")}
              </Text>
            </View>
          )}
        </View>

        <View className="flex-row justify-between items-center pt-4 mt-2 border-t border-[#DCD9E4]">
          <Text className="text-slate-900 text-[15px] font-extrabold">Balance Due</Text>
          <Text className="text-slate-900 text-[17px] font-black">
            ₹{remainingAmount.toLocaleString("en-IN")}
          </Text>
        </View>
      </View>

      {/* Secured gateway indicator */}
      <View className="flex-row justify-center items-center gap-1.5 mb-6">
        <Feather name="lock" size={13} color="#006C4A" />
        <Text className="text-slate-700 text-[11.5px] font-semibold">
          Secured payment gateway · Razorpay Checkout
        </Text>
      </View>

      {/* Pay Button */}
      <TouchableOpacity
        onPress={handlePayPress}
        disabled={submitting || remainingAmount <= 0}
        activeOpacity={0.9}
        className="bg-[#5300B7] rounded-xl py-4 items-center"
      >
        {submitting ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text className="text-white font-black text-[15px]">
            Pay ₹{remainingAmount.toLocaleString("en-IN")}
          </Text>
        )}
      </TouchableOpacity>
    </ScreenWrapper>
  );
};

export default SubmitPaymentScreen;
