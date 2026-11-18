import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  RefreshControl,
} from "react-native";
import { payrollApi, Payslip } from "../api/payrollApi";
import { COLORS } from "@/shared/theme/colors";
import { ScreenWrapper } from "@/shared/ui/ScreenWrapper";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const rupees = (v: string | number) => `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const Line: React.FC<{ label: string; value: string; strong?: boolean; negative?: boolean }> = ({ label, value, strong, negative }) => (
  <View style={styles.line}>
    <Text style={[styles.lineLabel, strong && styles.strong]}>{label}</Text>
    <Text style={[styles.lineValue, strong && styles.strong, negative && styles.negative]}>{value}</Text>
  </View>
);

export const PayslipsScreen: React.FC = () => {
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await payrollApi.getMyPayslips();
      const sorted = [...data].sort((a, b) => b.year - a.year || b.month - a.month);
      setPayslips(sorted);
      setOpenId((prev) => prev ?? sorted[0]?.id ?? null);
    } catch (err: any) {
      setError(err?.message || "Could not load payslips.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const renderItem = ({ item }: { item: Payslip }) => {
    const open = openId === item.id;
    return (
      <TouchableOpacity activeOpacity={0.9} onPress={() => setOpenId(open ? null : item.id)} style={styles.card}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.month}>{MONTHS[item.month - 1]} {item.year}</Text>
            <Text style={styles.meta}>
              {item.present_days} present · {item.leave_days} leave · {item.absent_days} absent of {item.total_working_days} days
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.net}>{rupees(item.net_payable)}</Text>
            <Text style={styles.netLabel}>Net pay</Text>
          </View>
        </View>
        {open && (
          <View style={styles.breakdown}>
            <Line label="Gross salary" value={rupees(item.gross_salary)} />
            {Number(item.pf_deduction) > 0 && <Line label="Provident Fund" value={`- ${rupees(item.pf_deduction)}`} negative />}
            {Number(item.esi_deduction) > 0 && <Line label="ESI" value={`- ${rupees(item.esi_deduction)}`} negative />}
            {Number(item.tds_deduction) > 0 && <Line label="TDS" value={`- ${rupees(item.tds_deduction)}`} negative />}
            {Number(item.absence_deduction) > 0 && <Line label="Absence deduction" value={`- ${rupees(item.absence_deduction)}`} negative />}
            <View style={styles.divider} />
            <Line label="Total deductions" value={`- ${rupees(item.total_deductions)}`} negative />
            <Line label="Net payable" value={rupees(item.net_payable)} strong />
            <Text style={styles.footnote}>
              Status: {item.status} · Generated {new Date(item.generated_on).toLocaleDateString()}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <ScreenWrapper title="My Payslips" showHeader showBack style={styles.container}>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <FlatList
        data={payslips}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListEmptyComponent={<Text style={styles.emptyText}>No payslips have been generated for you yet.</Text>}
      />
    </ScreenWrapper>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#F8FAFC" },
  listContent: { padding: 16, paddingBottom: 24, gap: 12 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 12, padding: 16, borderWidth: 1, borderColor: "#E2E8F0" },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  month: { fontSize: 16, fontWeight: "bold", color: "#0F172A" },
  meta: { fontSize: 11, color: "#64748B", marginTop: 3, maxWidth: 210 },
  net: { fontSize: 18, fontWeight: "bold", color: COLORS.primary },
  netLabel: { fontSize: 11, color: "#64748B" },
  breakdown: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: "#F1F5F9", gap: 6 },
  line: { flexDirection: "row", justifyContent: "space-between" },
  lineLabel: { fontSize: 13, color: "#475569" },
  lineValue: { fontSize: 13, color: "#0F172A" },
  strong: { fontWeight: "bold", color: "#0F172A", fontSize: 14 },
  negative: { color: "#DC2626" },
  divider: { height: 1, backgroundColor: "#F1F5F9", marginVertical: 4 },
  footnote: { marginTop: 6, fontSize: 11, color: "#94A3B8", textTransform: "capitalize" },
  errorText: { paddingHorizontal: 16, paddingTop: 12, color: "#DC2626", fontSize: 13 },
  emptyText: { textAlign: "center", color: "#64748B", fontSize: 13, marginTop: 40 },
});

export default PayslipsScreen;
