import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  RefreshControl,
} from "react-native";
import { examsApi, Exam, ExamResult } from "../api/examsApi";
import { COLORS } from "@/shared/theme/colors";
import { ScreenWrapper } from "@/shared/ui/ScreenWrapper";

const toDate = (exam: Exam) => new Date(`${exam.date}T${exam.start_time || "00:00:00"}`);
const fmtTime = (t?: string) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m || 0, 0, 0);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};
const num = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? null : Number(v));

export const ExamsScreen: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"upcoming" | "results">("upcoming");
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [examData, resultData] = await Promise.all([examsApi.getExams(), examsApi.getMyResults()]);
      setExams(examData || []);
      setResults(resultData || []);
    } catch (err: any) {
      setError(err?.message || "Could not load exams.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const upcoming = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return exams
      .filter((e) => toDate(e) >= startOfToday && e.status !== "cancelled")
      .sort((a, b) => toDate(a).getTime() - toDate(b).getTime());
  }, [exams]);

  const sortedResults = useMemo(() => [...results].sort((a, b) => b.id - a.id), [results]);
  const passed = results.filter((r) => r.is_pass).length;

  const renderExam = ({ item }: { item: Exam }) => {
    const d = toDate(item);
    const blocked = item.is_detained || item.is_clearance_blocked;
    return (
      <View style={[styles.card, blocked && styles.cardBlocked]}>
        <View style={styles.row}>
          <View style={styles.dateBox}>
            <Text style={styles.dateDay}>{d.getDate()}</Text>
            <Text style={styles.dateMonth}>{d.toLocaleDateString([], { month: "short" })}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{item.course || item.name}</Text>
            <Text style={styles.meta}>
              {item.exam_type}{item.course_code ? ` · ${item.course_code}` : ""}
            </Text>
            <Text style={styles.meta}>
              {d.toLocaleDateString([], { weekday: "long" })} · {fmtTime(item.start_time)} – {fmtTime(item.end_time)}
              {item.classroom ? ` · ${item.classroom}` : ""}
            </Text>
            <Text style={styles.meta}>Max marks {item.total_marks} · pass {item.passing_marks}</Text>
          </View>
        </View>
        {item.is_detained && (
          <Text style={styles.warn}>You are detained for this exam because of low attendance. Please meet your HoD.</Text>
        )}
        {!item.is_detained && item.is_clearance_blocked && (
          <Text style={styles.warn}>Your clearance (no-dues) for this term is incomplete. Clear it before the exam.</Text>
        )}
        {!!item.instructions && <Text style={styles.instructions}>{item.instructions}</Text>}
      </View>
    );
  };

  const renderResult = ({ item }: { item: ExamResult }) => {
    const marks = num(item.marks_obtained);
    const pct = num(item.percentage);
    return (
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{item.course_name || item.exam_name}</Text>
            <Text style={styles.meta}>{item.exam_name}{item.semester ? ` · Sem ${item.semester}` : ""}</Text>
          </View>
          {item.grade ? (
            <View style={[styles.gradeBadge, item.is_pass === false && styles.gradeFail]}>
              <Text style={[styles.gradeText, item.is_pass === false && styles.gradeTextFail]}>{item.grade}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.marks}>
            {marks === null ? "—" : marks} <Text style={styles.meta}>/ {item.total_marks}</Text>
          </Text>
          <Text style={[styles.status, item.is_pass === false ? styles.fail : styles.pass]}>
            {item.is_pass === null ? "" : item.is_pass ? "Pass" : "Fail"}{pct !== null ? ` · ${pct.toFixed(1)}%` : ""}
          </Text>
        </View>
        {!!item.remarks && <Text style={styles.instructions}>{item.remarks}</Text>}
      </View>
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
    <ScreenWrapper title="Exams & Results" showHeader showBack style={styles.container}>
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === "upcoming" && styles.activeTabButton]}
          onPress={() => setActiveTab("upcoming")}
        >
          <Text style={[styles.tabText, activeTab === "upcoming" && styles.activeTabText]}>Upcoming ({upcoming.length})</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === "results" && styles.activeTabButton]}
          onPress={() => setActiveTab("results")}
        >
          <Text style={[styles.tabText, activeTab === "results" && styles.activeTabText]}>Results ({results.length})</Text>
        </TouchableOpacity>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {activeTab === "results" && results.length > 0 && (
        <Text style={styles.summary}>Passed {passed} of {results.length} published result{results.length === 1 ? "" : "s"}</Text>
      )}

      <FlatList
        data={activeTab === "upcoming" ? upcoming : (sortedResults as any[])}
        keyExtractor={(item: any) => item.id.toString()}
        renderItem={activeTab === "upcoming" ? (renderExam as any) : (renderResult as any)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            {activeTab === "upcoming" ? "No upcoming exams scheduled." : "No results published yet."}
          </Text>
        }
      />
    </ScreenWrapper>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#F8FAFC" },
  tabContainer: { flexDirection: "row", padding: 16, paddingBottom: 8, gap: 12 },
  tabButton: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: "#E2E8F0", alignItems: "center" },
  activeTabButton: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: "bold", color: "#475569" },
  activeTabText: { color: "#FFFFFF" },
  summary: { paddingHorizontal: 16, paddingBottom: 6, fontSize: 12, color: "#475569", fontWeight: "600" },
  listContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 12, padding: 16, borderWidth: 1, borderColor: "#E2E8F0" },
  cardBlocked: { borderColor: "#FCD34D", backgroundColor: "#FFFBEB" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, justifyContent: "space-between" },
  dateBox: { width: 52, paddingVertical: 8, borderRadius: 10, backgroundColor: "#F3E8FF", alignItems: "center" },
  dateDay: { fontSize: 18, fontWeight: "bold", color: COLORS.primary },
  dateMonth: { fontSize: 11, fontWeight: "600", color: COLORS.primary, textTransform: "uppercase" },
  title: { fontSize: 15, fontWeight: "bold", color: "#0F172A" },
  meta: { fontSize: 12, color: "#64748B", marginTop: 2 },
  warn: { marginTop: 10, fontSize: 12, color: "#B45309", fontWeight: "600" },
  instructions: { marginTop: 8, fontSize: 12, color: "#475569" },
  divider: { height: 1, backgroundColor: "#F1F5F9", marginVertical: 10 },
  marks: { fontSize: 20, fontWeight: "bold", color: "#0F172A" },
  status: { fontSize: 13, fontWeight: "bold" },
  pass: { color: "#16A34A" },
  fail: { color: "#DC2626" },
  gradeBadge: { minWidth: 40, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: "#DCFCE7", alignItems: "center" },
  gradeFail: { backgroundColor: "#FEE2E2" },
  gradeText: { fontSize: 15, fontWeight: "bold", color: "#16A34A" },
  gradeTextFail: { color: "#DC2626" },
  errorText: { paddingHorizontal: 16, color: "#DC2626", fontSize: 13 },
  emptyText: { textAlign: "center", color: "#64748B", fontSize: 13, marginTop: 40 },
});

export default ExamsScreen;
