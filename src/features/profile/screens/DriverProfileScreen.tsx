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

interface DriverProfileData {
  id?: number;
  username?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  contact_number?: string;
  gender?: string;
  date_of_birth?: string;
  blood_group?: string;
  staff_id?: string;
  assigned_route?: string;
  bus_number?: string;
  driving_license?: string;
  [key: string]: any;
}

export const DriverProfileScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [profile, setProfile] = useState<DriverProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Edit contact modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [newContactNumber, setNewContactNumber] = useState("");
  const [updatingContact, setUpdatingContact] = useState(false);

  // Full Screen QR Modal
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
      logError(err, "DriverProfileScreen:fetchProfile");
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

  const driverName = useMemo(() => {
    const fn = profile?.first_name || user?.first_name;
    const ln = profile?.last_name || user?.last_name;
    if (fn || ln) {
      return `${fn || ""} ${ln || ""}`.trim();
    }
    return user?.username || "Ramesh Kumar";
  }, [profile, user]);

  const staffId = useMemo(() => {
    return (
      profile?.staff_id ||
      profile?.username ||
      user?.username ||
      "DRV-012"
    ).toUpperCase();
  }, [profile, user]);

  const contactNumber = useMemo(() => {
    return profile?.contact_number || "9876543210";
  }, [profile]);

  const emailAddress = useMemo(() => {
    return (
      profile?.email ||
      user?.email ||
      "transport.staff@campus.edu"
    );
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
      logError(err, "DriverProfileScreen:handleSaveContact");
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

      {/* Top Header — STRICTLY DRIVER & STAFF */}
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
                router.replace(ROUTES.APP.DRIVER_DASHBOARD);
              }
            }}
            style={styles.backButton}
            activeOpacity={0.7}
            accessibilityLabel="Back"
          >
            <MaterialIcons name="arrow-back" size={20} color="#1A1C1D" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Staff Profile
          </Text>
        </View>

        <View style={styles.staffBadge}>
          <Text style={styles.staffBadgeText}>Staff ID: {staffId}</Text>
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
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#006C4A"]} />
        }
      >
        {/* SECTION 1: Digital Staff & Driver ID Card */}
        <View style={styles.idCard}>
          <View style={styles.idCardTopRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.idCardLabel}>CAMPUS TRANSPORT & STAFF ID</Text>
              <Text style={styles.idCardDriverName}>{driverName}</Text>
              <Text style={styles.idCardDesignation}>
                Senior Bus Driver · Campus Logistics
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

          {/* Driver Meta Row */}
          <View style={styles.idCardBottomRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.idCardMetaLabel}>ROUTE ASSIGNED</Text>
              <Text style={styles.idCardMetaValue}>Route #4 · North Express</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.idCardMetaLabel}>VEHICLE NO.</Text>
              <Text style={styles.idCardMetaValue}>MH-31-AZ-4521</Text>
            </View>
          </View>
        </View>

        {/* SECTION 2: Transport & Shift Details */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionTitle}>Shift & Route Details</Text>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Morning Shift</Text>
            <Text style={styles.detailValue}>07:00 AM – 10:30 AM (Pickup)</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Evening Shift</Text>
            <Text style={styles.detailValue}>04:30 PM – 08:00 PM (Drop)</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Live GPS Telematics</Text>
            <Text style={styles.detailValueGreen}>Active · 40 km/h Limit</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Heavy Vehicle License</Text>
            <Text style={styles.detailValueMono}>DL-MH31-2015-88392</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>License Validity</Text>
            <Text style={styles.detailValue}>Nov 2028 (Valid)</Text>
          </View>
        </View>

        {/* SECTION 3: Staff Services */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionTitle}>Staff Services</Text>

          <TouchableOpacity
            style={styles.serviceLinkRow}
            onPress={() => router.push(ROUTES.APP.DRIVER_PAYSLIPS)}
            activeOpacity={0.7}
          >
            <View style={styles.serviceIconContainer}>
              <MaterialIcons name="receipt-long" size={20} color="#006C4A" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serviceTitle}>My Payslips</Text>
              <Text style={styles.serviceSubtitle}>View monthly salary records</Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#7B7486" />
          </TouchableOpacity>

          <View style={styles.thinDivider} />

          <TouchableOpacity
            style={styles.serviceLinkRow}
            onPress={() => router.push(ROUTES.APP.DRIVER_LEAVE)}
            activeOpacity={0.7}
          >
            <View style={styles.serviceIconContainer}>
              <MaterialIcons name="event-available" size={20} color="#5300B7" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serviceTitle}>Leave Applications</Text>
              <Text style={styles.serviceSubtitle}>Apply for duty leave or time off</Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#7B7486" />
          </TouchableOpacity>

          <View style={styles.thinDivider} />

          <TouchableOpacity
            style={styles.serviceLinkRow}
            onPress={() => router.push(ROUTES.APP.DRIVER_PASSENGERS)}
            activeOpacity={0.7}
          >
            <View style={styles.serviceIconContainer}>
              <MaterialIcons name="people" size={20} color="#6B3000" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serviceTitle}>Passenger Manifest</Text>
              <Text style={styles.serviceSubtitle}>Registered students on Route #4</Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#7B7486" />
          </TouchableOpacity>
        </View>

        {/* SECTION 4: Personal & Contact */}
        <View style={styles.cardSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Personal & Contact</Text>
            <TouchableOpacity onPress={handleEditContact} activeOpacity={0.7}>
              <Text style={styles.sectionActionText}>Edit Contact</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Contact Phone</Text>
            <Text style={styles.detailValue}>{contactNumber}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Email Address</Text>
            <Text style={styles.detailValue} numberOfLines={1}>
              {emailAddress}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Transport Control SOS</Text>
            <Text style={styles.detailValue}>+91 712-2800100</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Blood Group</Text>
            <Text style={styles.detailValue}>O +ve</Text>
          </View>
        </View>

        {/* SECTION 5: Sign Out */}
        <TouchableOpacity
          style={styles.signOutBtn}
          onPress={handleLogout}
          activeOpacity={0.8}
        >
          <MaterialIcons name="logout" size={20} color="#BA1A1A" style={{ marginRight: 8 }} />
          <Text style={styles.signOutBtnText}>Sign Out of Staff Account</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* BOTTOMSHEET: Edit Contact Modal */}
      <BottomSheet
        visible={editModalVisible}
        onClose={() => setEditModalVisible(false)}
        title="Edit Contact Number"
        subtitle="Update your registered phone number"
      >
        <View style={{ paddingVertical: 12 }}>
          <Text style={styles.inputLabel}>Mobile Phone Number</Text>
          <TextInput
            placeholder="e.g. 9876543210"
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
        title="Driver Verification"
        subtitle="Present this QR code for gate clearance"
      >
        <View style={{ alignItems: "center", paddingVertical: 24 }}>
          <View style={styles.largeQrContainer}>
            <MaterialIcons name="qr-code-2" size={180} color="#006C4A" />
          </View>
          <Text style={styles.largeQrDriverName}>{driverName}</Text>
          <Text style={styles.largeQrStaffId}>Staff ID: {staffId}</Text>
          <Text style={styles.largeQrRoute}>Route #4 · Bus MH-31-AZ-4521</Text>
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
  staffBadge: {
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#82F5C1",
  },
  staffBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#006C4A",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  idCard: {
    backgroundColor: "#006C4A",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    elevation: 3,
    shadowColor: "#006C4A",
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
    color: "#82F5C1",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  idCardDriverName: {
    fontSize: 20,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.3,
  },
  idCardDesignation: {
    fontSize: 12,
    color: "#E6FAF0",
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
    color: "#82F5C1",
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
    color: "#006C4A",
  },
  serviceLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
  },
  serviceIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F4F3F5",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  serviceTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  serviceSubtitle: {
    fontSize: 11,
    color: "#7B7486",
    marginTop: 1,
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
  detailValueMono: {
    fontSize: 12,
    color: "#1A1C1D",
    fontWeight: "700",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  thinDivider: {
    height: 1,
    backgroundColor: "#EEEDEF",
    marginVertical: 6,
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
    backgroundColor: "#006C4A",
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
  largeQrDriverName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  largeQrStaffId: {
    fontSize: 12,
    color: "#006C4A",
    fontWeight: "600",
    marginTop: 2,
  },
  largeQrRoute: {
    fontSize: 11,
    color: "#7B7486",
    marginTop: 2,
  },
});
