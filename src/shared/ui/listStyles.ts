import { StyleSheet } from "react-native";
import { COLORS } from "@/shared/theme/colors";

// Shared look for secondary list screens (grey cards, segmented tabs, status badges),
// matching the new Student Home / Sidebar design system.
export const listStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    padding: 24,
  },
  tabContainer: { flexDirection: "row", padding: 16, paddingBottom: 8, gap: 10 },
  tabButton: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#E8E6EE",
    alignItems: "center",
  },
  activeTabButton: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: "700", color: "#334155" },
  activeTabText: { color: "#FFFFFF" },
  listContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  card: {
    backgroundColor: "#F4F3F6",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#DCD9E4",
  },
  title: { fontSize: 15, fontWeight: "700", color: "#0F172A", flex: 1 },
  meta: { fontSize: 12.5, color: "#334155", marginTop: 2 },
  divider: { height: 1, backgroundColor: "#DCD9E4", marginVertical: 10 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  badgeText: { fontSize: 10.5, fontWeight: "700" },
  badgeGreen: { backgroundColor: "#F0FDF4", borderColor: "#BBF7D0" },
  textGreen: { color: "#006C4A" },
  badgeRed: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
  textRed: { color: "#B91C1C" },
  badgeAmber: { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" },
  textAmber: { color: "#B45309" },
  badgeGray: { backgroundColor: "#F8FAFC", borderColor: "#CBD5E1" },
  textGray: { color: "#334155" },
  emptyText: { textAlign: "center", color: "#334155", fontSize: 13, marginTop: 40 },
  errorText: {
    textAlign: "center",
    color: "#B91C1C",
    fontSize: 13,
    marginTop: 40,
    paddingHorizontal: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 8,
    marginBottom: 4,
  },
  statRow: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  statCard: {
    flex: 1,
    backgroundColor: "#F4F3F6",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#DCD9E4",
  },
  statLabel: { fontSize: 11.5, color: "#334155", fontWeight: "600" },
  statValue: { fontSize: 20, fontWeight: "700", color: "#0F172A", marginTop: 4 },
});

export type BadgeTone = "green" | "red" | "amber" | "gray";

export const badgeStyle = (tone: BadgeTone) => ({
  container: [
    listStyles.badge,
    tone === "green"
      ? listStyles.badgeGreen
      : tone === "red"
      ? listStyles.badgeRed
      : tone === "amber"
      ? listStyles.badgeAmber
      : listStyles.badgeGray,
  ],
  text: [
    listStyles.badgeText,
    tone === "green"
      ? listStyles.textGreen
      : tone === "red"
      ? listStyles.textRed
      : tone === "amber"
      ? listStyles.textAmber
      : listStyles.textGray,
  ],
});

// Pull the most useful message out of an ApiError (see errors/ApiError.ts) or anything else.
export const errorMessage = (err: unknown, fallback: string): string =>
  (err as { message?: string })?.message || fallback;
