import React, { useCallback, useEffect, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, FlatList, RefreshControl, Alert } from "react-native";
import { COLORS } from "@/shared/theme/colors";
import { ScreenWrapper } from "@/shared/ui/ScreenWrapper";
import { listStyles as s, badgeStyle, errorMessage } from "@/shared/ui/listStyles";
import { clearanceApi, InboxItem, STATUS_LABEL, STATUS_TONE } from "../api/clearanceApi";
import { NoteModal } from "../components/NoteModal";

type Tab = "pending" | "cleared" | "rejected";
const TABS: { key: Tab; label: string }[] = [
  { key: "pending", label: "To approve" },
  { key: "rejected", label: "Sent back" },
  { key: "cleared", label: "Cleared" },
];

/**
 * Sign-offs routed to this staff member: their subjects, mentees, HOD steps,
 * their office, or steps naming them. Approve, or reject with remarks (the
 * student fixes it and resubmits back to this inbox).
 */
export const ClearanceInboxScreen: React.FC = () => {
  const [tab, setTab] = useState<Tab>("pending");
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState<{ item: InboxItem; decision: "clear" | "reject" } | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      setItems(await clearanceApi.getInbox(tab));
    } catch (err) {
      setError(errorMessage(err, "Couldn't load your clearance inbox."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab]);

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  const act = async (remarks: string) => {
    if (!acting) return;
    setBusy(true);
    try {
      if (acting.decision === "clear") await clearanceApi.clear(acting.item.id, remarks);
      else await clearanceApi.reject(acting.item.id, remarks);
      setItems((prev) => prev.filter((i) => i.id !== acting.item.id));
      setActing(null);
    } catch (err) {
      Alert.alert("Couldn't save", errorMessage(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const renderItem = ({ item }: { item: InboxItem }) => {
    const tone = STATUS_TONE[item.status] ?? "gray";
    return (
      <View style={s.card}>
        <View style={s.row}>
          <Text style={s.title}>{item.student_name || item.student_display_id}</Text>
          <View style={badgeStyle(tone).container}>
            <Text style={badgeStyle(tone).text}>{STATUS_LABEL[item.status] ?? item.status.toUpperCase()}</Text>
          </View>
        </View>
        <Text style={s.meta}>
          {item.student_display_id}{item.department_name ? ` · ${item.department_name}` : ""}
        </Text>
        <View style={s.divider} />
        <Text style={[s.title, { fontSize: 13 }]}>{item.title || item.desk_name}</Text>
        <Text style={s.meta}>{item.flow_name}{item.term_name ? ` · ${item.term_name}` : ""}</Text>
        {item.instructions ? <Text style={s.meta}>Check: {item.instructions}</Text> : null}
        {item.student_note ? (
          <Text style={[s.meta, { color: "#1D4ED8" }]}>
            Student{item.resubmit_count ? ` (resubmitted ×${item.resubmit_count})` : ""}: {item.student_note}
          </Text>
        ) : null}
        {item.remarks ? <Text style={s.meta}>Remarks: {item.remarks}</Text> : null}

        {item.status === "pending" && (
          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            <TouchableOpacity
              onPress={() => setActing({ item, decision: "reject" })}
              style={{ flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: "#DC2626", alignItems: "center" }}
            >
              <Text style={{ color: "#DC2626", fontWeight: "bold" }}>Reject</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setActing({ item, decision: "clear" })}
              style={{ flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: "#16A34A", alignItems: "center" }}
            >
              <Text style={{ color: "#fff", fontWeight: "bold" }}>Approve</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <ScreenWrapper title="Clearance to approve" showHeader showBack style={s.container}>
      <View style={s.tabContainer}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.key} style={[s.tabButton, tab === t.key && s.activeTabButton]} onPress={() => setTab(t.key)}>
            <Text style={[s.tabText, tab === t.key && s.activeTabText]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => String(i.id)}
          renderItem={renderItem}
          contentContainerStyle={[s.listContent, { paddingTop: 8 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}
          ListEmptyComponent={
            <Text style={error ? s.errorText : s.emptyText}>
              {error || (tab === "pending" ? "Nothing waiting for your sign-off." : "Nothing here yet.")}
            </Text>
          }
        />
      )}

      <NoteModal
        visible={!!acting}
        title={acting?.decision === "clear" ? `Approve: ${acting?.item.student_name}` : `Reject: ${acting?.item.student_name}`}
        placeholder={acting?.decision === "clear" ? "Remarks (optional)" : "What must the student fix? (required)"}
        confirmLabel={acting?.decision === "clear" ? "Approve" : "Reject"}
        danger={acting?.decision === "reject"}
        required={acting?.decision === "reject"}
        busy={busy}
        onCancel={() => setActing(null)}
        onConfirm={act}
      />
    </ScreenWrapper>
  );
};

export default ClearanceInboxScreen;
