import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Platform,
  StatusBar,
  TextInput,
  StyleSheet,
  RefreshControl,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useAuthStore } from "@store/authStore";
import { ROUTES } from "@/constants/route";
import httpClient from "@services/api/httpClient";
import { logError } from "@/errors/errorHandler";
import { MaterialIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheet } from "@/shared/ui/BottomSheet";

interface GuardianProfileData {
  id?: number;
  username?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  contact_number?: string;
  ward_name?: string;
  ward_roll?: string;
  ward_program?: string;
  [key: string]: any;
}

export const GuardianProfileScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [profile, setProfile] = useState<GuardianProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Edit contact modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [newContactNumber, setNewContactNumber] = useState("");
  const [updatingContact, setUpdatingContact] = useState(false);

  // QR Modal
  const [qrModalVisible, setQrModalVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle("dark-content");
      if (Platform.OS === "android") {
        StatusBar.setBackgroundColor("transparent");
        StatusBar.setTranslucent(true);
      }
    }, [])
  );

  const fetchProfile = useCallback(async () => {
    try {
      const response = await httpClient.get("/user/");
      setProfile(response.data);
    } catch (err: any) {
      logError(err, "GuardianProfileScreen:fetchProfile");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchProfile();
  };

  const guardianName = useMemo(() => {
    const fn = profile?.first_name || user?.first_name;
    const ln = profile?.last_name || user?.last_name;
    if (fn || ln) {
      return `${fn || ""} ${ln || ""}`.trim();
    }
    return user?.username || "Rajesh Patel";
  }, [profile, user]);

  const contactNumber = useMemo(() => {
    return profile?.contact_number || "9823456789";
  }, [profile]);

  const emailAddress = useMemo(() => {
    return profile?.email || user?.email || "rajesh.patel@gmail.com";
  }, [profile, user]);

  // Handle Edit Contact
  const handleEditContact = () => {
    setNewContactNumber(contactNumber);
    setEditModalVisible(true);
  };

  const handleSaveContact = async () => {
    setUpdatingContact(true);
    try {
      await httpClient.put("/user/", {
        contact_number: newContactNumber,
      });
      setProfile((prev) => (prev ? { ...prev, contact_number: newContactNumber } : null));
      setEditModalVisible(false);
      Alert.alert("Success", "Contact number updated successfully.");
    } catch (err: any) {
      logError(err, "GuardianProfileScreen:handleSaveContact");
      Alert.alert(
        "Error",
        err.response?.data?.detail || err.message || "Failed to update contact number."
      );
    } finally {
      setUpdatingContact(false);
    }
  };

  // Sign out handler
  const handleLogout = async () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await logout();
          router.replace(ROUTES.AUTH.LOGIN);
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAF9FB" />

      {/* Top Header — STRICTLY GUARDIAN */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Platform.OS === "ios" ? insets.top + 8 : insets.top + 12,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <TouchableOpacity
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace(ROUTES.APP.GUARDIAN_HOME);
              }
            }}
            style={styles.backButton}
            activeOpacity={0.7}
            accessibilityLabel="Back"
          >
            <MaterialIcons name="arrow-back" size={20} color="#1A1C1D" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Guardian Profile
          </Text>
        </View>

        <View style={styles.guardianBadge}>
          <Text style={styles.guardianBadgeText}>Parent ID: G-2024</Text>
        </View>
      </View>

      {/* Main Content */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 90 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#6B3000"]} />
        }
      >
        {/* SECTION 1: Digital Guardian ID Card */}
        <View style={styles.idCard}>
          <View style={styles.idCardTopRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.idCardLabel}>CAMPUS GUARDIAN PORTAL</Text>
              <Text style={styles.idCardGuardianName}>{guardianName}</Text>
              <Text style={styles.idCardDesignation}>
                Primary Guardian / Parent
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => setQrModalVisible(true)}
              activeOpacity={0.8}
              accessibilityLabel="View enlarged QR code"
            >
              <MaterialIcons name="qr-code-2" size={44} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* Divider */}
          <View style={styles.idCardDivider} />

          {/* Ward Meta Row */}
          <View style={styles.idCardBottomRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.idCardMetaLabel}>REGISTERED WARD</Text>
              <Text style={styles.idCardMetaValue}>Student</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.idCardMetaLabel}>PROGRAM & ROLL</Text>
              <Text style={styles.idCardMetaValue}>B.Tech CSE · Roll —</Text>
            </View>
          </View>
        </View>

        {/* SECTION 2: Ward Academic Summary */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionTitle}>Ward Overview & Status</Text>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Ward Name</Text>
            <Text style={styles.detailValue}>Student</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Overall Attendance</Text>
            <Text style={styles.detailValueGreen}>82.5% (Eligible for Exams)</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Current Semester</Text>
            <Text style={styles.detailValue}>Semester 3 (Year 2)</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Tuition Fee Balance</Text>
            <Text style={styles.detailValueAmber}>₹45,000 due Dec 15</Text>
          </View>
        </View>

        {/* SECTION 3: Communication & Contact */}
        <View style={styles.cardSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Personal & Contact</Text>
            <TouchableOpacity onPress={handleEditContact} activeOpacity={0.7}>
              <Text style={styles.sectionActionText}>Edit Contact</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Registered Mobile</Text>
            <Text style={styles.detailValue}>{contactNumber}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Email Address</Text>
            <Text style={styles.detailValue} numberOfLines={1}>
              {emailAddress}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Emergency Alerts</Text>
            <Text style={styles.detailValueGreen}>SMS & WhatsApp Active</Text>
          </View>
        </View>

        {/* SECTION 4: Sign Out */}
        <TouchableOpacity
          style={styles.signOutBtn}
          onPress={handleLogout}
          activeOpacity={0.8}
        >
          <MaterialIcons name="logout" size={20} color="#BA1A1A" style={{ marginRight: 8 }} />
          <Text style={styles.signOutBtnText}>Sign Out of Guardian Account</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* BOTTOMSHEET: Edit Contact Modal */}
      <BottomSheet
        visible={editModalVisible}
        onClose={() => setEditModalVisible(false)}
        title="Edit Contact Number"
        subtitle="Update your registered mobile phone number"
      >
        <View style={{ paddingVertical: 12 }}>
          <Text style={styles.inputLabel}>Mobile Phone Number</Text>
          <TextInput
            placeholder="e.g. 9823456789"
            value={newContactNumber}
            onChangeText={setNewContactNumber}
            keyboardType="phone-pad"
            maxLength={15}
            style={styles.textInput}
            placeholderTextColor="#7B7486"
          />

          <TouchableOpacity
            onPress={handleSaveContact}
            disabled={updatingContact}
            activeOpacity={0.8}
            style={styles.submitModalBtn}
          >
            {updatingContact ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.submitModalBtnText}>Save Contact Number</Text>
            )}
          </TouchableOpacity>
        </View>
      </BottomSheet>

      {/* BOTTOMSHEET: Enlarged QR Modal */}
      <BottomSheet
        visible={qrModalVisible}
        onClose={() => setQrModalVisible(false)}
        title="Guardian Verification"
        subtitle="Parent QR identity code"
      >
        <View style={{ alignItems: "center", paddingVertical: 24 }}>
          <View style={styles.largeQrContainer}>
            <MaterialIcons name="qr-code-2" size={180} color="#6B3000" />
          </View>
          <Text style={styles.largeQrGuardianName}>{guardianName}</Text>
          <Text style={styles.largeQrWard}>Ward: Student (Roll —)</Text>
        </View>
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9FB",
  },
  header: {
    backgroundColor: "#FAF9FB",
    borderBottomWidth: 1,
    borderBottomColor: "#E3E2E4",
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 10,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#EEEDEF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1C1D",
    letterSpacing: -0.2,
  },
  guardianBadge: {
    backgroundColor: "#FFF2EB",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#FFC19E",
  },
  guardianBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6B3000",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  idCard: {
    backgroundColor: "#6B3000",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    elevation: 3,
    shadowColor: "#6B3000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  idCardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  idCardLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#FFC19E",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  idCardGuardianName: {
    fontSize: 20,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.3,
  },
  idCardDesignation: {
    fontSize: 12,
    color: "#FFF2EB",
    marginTop: 2,
    fontWeight: "500",
  },
  idCardDivider: {
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    marginVertical: 14,
  },
  idCardBottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  idCardMetaLabel: {
    fontSize: 9,
    fontWeight: "600",
    color: "#FFC19E",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  idCardMetaValue: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  cardSection: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E3E2E4",
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1C1D",
    marginBottom: 12,
  },
  sectionActionText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6B3000",
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 9,
  },
  detailLabel: {
    fontSize: 13,
    color: "#7B7486",
    fontWeight: "500",
  },
  detailValue: {
    fontSize: 13,
    color: "#1A1C1D",
    fontWeight: "600",
    maxWidth: "60%",
    textAlign: "right",
  },
  detailValueGreen: {
    fontSize: 13,
    color: "#006C4A",
    fontWeight: "700",
  },
  detailValueAmber: {
    fontSize: 13,
    color: "#6B3000",
    fontWeight: "700",
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFDAD6",
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 6,
    marginBottom: 20,
  },
  signOutBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#BA1A1A",
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4A4455",
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1,
    borderColor: "#CCC3D7",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#1A1C1D",
    backgroundColor: "#FAF9FB",
    marginBottom: 16,
  },
  submitModalBtn: {
    backgroundColor: "#6B3000",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  submitModalBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  largeQrContainer: {
    padding: 16,
    backgroundColor: "#FAF9FB",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E3E2E4",
    marginBottom: 12,
  },
  largeQrGuardianName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  largeQrWard: {
    fontSize: 12,
    color: "#6B3000",
    fontWeight: "600",
    marginTop: 2,
  },
});
