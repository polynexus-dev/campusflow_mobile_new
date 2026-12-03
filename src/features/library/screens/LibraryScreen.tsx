import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  Alert,
  RefreshControl,
} from "react-native";
import { libraryApi } from "../api/libraryApi";
import type { BookIssue } from "../types";
import { COLORS } from "@/shared/theme/colors";
import { ScreenWrapper } from "@/shared/ui/ScreenWrapper";

export const LibraryScreen: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [issues, setIssues] = useState<BookIssue[]>([]);
  const [renewingId, setRenewingId] = useState<number | null>(null);

  const fetchData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      const issuesData = await libraryApi.getMyIssuedBooks();
      setIssues(Array.isArray(issuesData) ? issuesData : []);
    } catch (err) {
      console.error("Failed to load issued books:", err);
      setIssues([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const isOverdue = (issue: BookIssue) => {
    if (issue.returned_date) return false;
    if (String(issue.status || "").toLowerCase() === "overdue") return true;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(issue.due_date) < today;
  };

  const getDueStatusText = (issue: BookIssue) => {
    if (issue.returned_date) {
      return `Returned on ${new Date(issue.returned_date).toLocaleDateString()}`;
    }
    const dueDate = new Date(issue.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDay = new Date(dueDate);
    dueDay.setHours(0, 0, 0, 0);
    const diffDays = Math.round((dueDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    const dateLabel = dueDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    if (diffDays < 0) {
      return `Return overdue by ${Math.abs(diffDays)} day${Math.abs(diffDays) === 1 ? "" : "s"} (Due ${dateLabel})`;
    }
    if (diffDays === 0) {
      return `Due to return today (${dateLabel})`;
    }
    if (diffDays === 1) {
      return `Due to return tomorrow (${dateLabel})`;
    }
    return `Due to return on ${dateLabel} (in ${diffDays} days)`;
  };

  const renew = async (issue: BookIssue) => {
    try {
      setRenewingId(issue.id);
      const updated = await libraryApi.renewBook(issue.id);
      setIssues((prev) => prev.map((i) => (i.id === issue.id ? { ...i, ...updated } : i)));
      Alert.alert(
        "Renewed",
        `"${issue.book_title}" is now due on ${new Date(updated.due_date).toLocaleDateString()}.`
      );
    } catch (err: any) {
      Alert.alert(
        "Could not renew",
        err?.message || "Please try again or visit the library desk."
      );
    } finally {
      setRenewingId(null);
    }
  };

  const renderIssueItem = ({ item }: { item: BookIssue }) => {
    const overdue = isOverdue(item);
    const returned = Boolean(item.returned_date);
    return (
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.bookTitle}>{item.book_title}</Text>
          {returned ? (
            <View style={styles.badgeReturned}>
              <Text style={styles.textReturned}>RETURNED</Text>
            </View>
          ) : overdue ? (
            <View style={styles.badgeOverdue}>
              <Text style={styles.textOverdue}>OVERDUE</Text>
            </View>
          ) : (
            <View style={styles.badgeIssued}>
              <Text style={styles.textIssued}>ISSUED</Text>
            </View>
          )}
        </View>

        <View style={styles.divider} />

        <Text style={styles.metaText}>
          Issued: {new Date(item.issued_date).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </Text>
        <Text style={[styles.dueText, overdue && styles.dueTextOverdue]}>
          {getDueStatusText(item)}
        </Text>

        {Number(item.fine_amount) > 0 && (
          <Text style={styles.fineText}>Fine due: ₹{item.fine_amount}</Text>
        )}

        {!returned &&
          (overdue ? (
            <Text style={styles.renewHint}>
              Overdue books can&apos;t be renewed in the app. Please return it at the library desk.
            </Text>
          ) : (item.renewals_left ?? 0) > 0 ? (
            <TouchableOpacity
              style={[styles.renewButton, renewingId === item.id && styles.renewButtonBusy]}
              disabled={renewingId === item.id}
              onPress={() => renew(item)}
            >
              {renewingId === item.id ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.renewText}>
                  Renew for 14 days ({item.renewals_left} left)
                </Text>
              )}
            </TouchableOpacity>
          ) : (
            <Text style={styles.renewHint}>
              Renewal limit reached. Please return or re-issue at the library desk.
            </Text>
          ))}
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
    <ScreenWrapper title="My Books" showHeader showBack style={styles.container}>
      <FlatList
        data={issues}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderIssueItem}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchData(true)}
            tintColor="#5300B7"
          />
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>No issued books found.</Text>
        }
      />
    </ScreenWrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 12,
  },
  card: {
    backgroundColor: "#F4F3F6",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#DCD9E4",
  },
  bookTitle: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#0F172A",
    flex: 1,
    marginRight: 8,
  },
  metaText: {
    fontSize: 12.5,
    color: "#334155",
    marginTop: 2,
  },
  dueText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
    marginTop: 4,
  },
  dueTextOverdue: {
    color: "#B91C1C",
  },
  divider: {
    height: 1,
    backgroundColor: "#DCD9E4",
    marginVertical: 10,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  badgeOverdue: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  textOverdue: {
    color: "#B91C1C",
    fontSize: 10,
    fontWeight: "bold",
  },
  badgeIssued: {
    backgroundColor: "#FAF5FF",
    borderWidth: 1,
    borderColor: "#E9D5FF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  textIssued: {
    color: "#5300B7",
    fontSize: 10,
    fontWeight: "bold",
  },
  badgeReturned: {
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  textReturned: {
    color: "#006C4A",
    fontSize: 10,
    fontWeight: "bold",
  },
  fineText: {
    fontSize: 12,
    color: "#DC2626",
    fontWeight: "600",
    marginTop: 6,
  },
  renewButton: {
    marginTop: 12,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  renewButtonBusy: {
    opacity: 0.7,
  },
  renewText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "bold",
  },
  renewHint: {
    marginTop: 10,
    fontSize: 12,
    color: "#B45309",
  },
  emptyText: {
    textAlign: "center",
    color: "#64748B",
    fontSize: 13,
    marginTop: 40,
  },
});

export default LibraryScreen;
