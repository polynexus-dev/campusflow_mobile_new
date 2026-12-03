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
import { MaterialIcons, Ionicons, Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheet } from "@/shared/ui/BottomSheet";

interface FacultyProfileData {
  id?: number;
  username?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  department?: string;
  contact_number?: string;
  gender?: string;
  date_of_birth?: string;
  blood_group?: string;
  qualification?: string;
  employee_id?: string;
  cabin_number?: string;
  date_of_joining?: string;
  [key: string]: any;
}

export const FacultyProfileScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [profile, setProfile] = useState<FacultyProfileData | null>(null);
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
      logError(err, "FacultyProfileScreen:fetchProfile");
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

  // Faculty details
  const facultyName = useMemo(() => {
    const fn = profile?.first_name || user?.first_name;
    const ln = profile?.last_name || user?.last_name;
    if (fn || ln) {
      const raw = `${fn || ""} ${ln || ""}`.trim();
      return raw.startsWith("Prof.") ? raw : `Prof. ${raw}`;
    }
    return user?.username ? `Prof. ${user.username}` : "Prof. Atharva Wagh";
  }, [profile, user]);

  const employeeId = useMemo(() => {
    return (
      profile?.employee_id ||
      profile?.username ||
      user?.username ||
      "FAC-104"
    ).toUpperCase();
  }, [profile, user]);

  const departmentName = useMemo(() => {
    return (
      profile?.department ||
      user?.department ||
      "Computer Science & Engineering"
    );
  }, [profile, user]);

  const designation = useMemo(() => {
    const r = profile?.role || user?.role;
    if (r && r.toLowerCase().includes("head")) return "Head of Department";
    if (r && r.toLowerCase().includes("principal")) return "Principal";
    return "Associate Professor";
  }, [profile, user]);

  const contactNumber = useMemo(() => {
    return profile?.contact_number || "9876543210";
  }, [profile]);

  const emailAddress = useMemo(() => {
    return (
      profile?.email ||
      user?.email ||
      "atharva.wagh@campus.edu"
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
      logError(err, "FacultyProfileScreen:handleSaveContact");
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
    Alert.alert("Sign Out", "Are you sure you want to sign out of CampusNexus?", [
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

      {/* Contextual App Header — STRICTLY FACULTY */}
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
                router.replace(ROUTES.FACULTY.DASHBOARD);
              }
            }}
            style={styles.backButton}
            activeOpacity={0.7}
            accessibilityLabel="Back"
          >
            <MaterialIcons name="arrow-back" size={20} color="#1A1C1D" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Faculty Profile
          </Text>
        </View>

        <View style={styles.empBadge}>
          <Text style={styles.empBadgeText}>Emp ID: {employeeId}</Text>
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
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#5300B7"]} />
        }
      >
        {/* SECTION 1: Digital Faculty ID Card */}
        <View style={styles.idCard}>
          <View style={styles.idCardTopRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.idCardLabel}>DIGITAL FACULTY ID</Text>
              <Text style={styles.idCardFacultyName}>{facultyName}</Text>
              <Text style={styles.idCardDesignation}>
                {designation} · {departmentName}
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

          {/* Faculty Meta Row */}
          <View style={styles.idCardBottomRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.idCardMetaLabel}>EMPLOYEE CODE</Text>
              <Text style={styles.idCardMetaValue}>{employeeId}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.idCardMetaLabel}>OFFICE / CABIN</Text>
              <Text style={styles.idCardMetaValue}>Block A · Cabin 304</Text>
            </View>
          </View>
        </View>

        {/* SECTION 2: Academic & Teaching Responsibilities */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionTitle}>Academic & Teaching Roles</Text>

          <View style={styles.roleCard}>
            <View style={styles.roleHeaderRow}>
              <View style={styles.courseBadge}>
                <Text style={styles.courseBadgeText}>CS201 · Active Course</Text>
              </View>
              <Text style={styles.roleTimeText}>Mon, Tue, Thu</Text>
            </View>
            <Text style={styles.roleCourseTitle}>Data Structures & Algorithms</Text>
            <Text style={styles.roleCourseMeta}>
              Semester 3 · Section A (60 Students) · Room 101
            </Text>
          </View>

          <View style={[styles.roleCard, { marginTop: 10 }]}>
            <View style={styles.roleHeaderRow}>
              <View style={styles.courseBadge}>
                <Text style={styles.courseBadgeText}>CS202 · Active Course</Text>
              </View>
              <Text style={styles.roleTimeText}>Tue, Wed, Fri</Text>
            </View>
            <Text style={styles.roleCourseTitle}>Object Oriented Programming</Text>
            <Text style={styles.roleCourseMeta}>
              Semester 3 · Section A & B · Google Meet / Lab 3
            </Text>
          </View>

          <View style={styles.thinDivider} />

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Mentor / Class Counselor</Text>
            <Text style={styles.detailValue}>B.Tech CSE · Section A</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Valuation Assignment</Text>
            <Text style={styles.detailValue}>Chief Examiner · Mid-Sem Scripts</Text>
          </View>
        </View>

        {/* SECTION 3: Staff Administration Services */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionTitle}>Staff Services & Records</Text>

          <TouchableOpacity
            style={styles.serviceLinkRow}
            onPress={() => router.push(ROUTES.FACULTY.PAYSLIPS)}
            activeOpacity={0.7}
          >
            <View style={styles.serviceIconContainer}>
              <MaterialIcons name="receipt-long" size={20} color="#5300B7" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serviceTitle}>My Payslips & Tax Documents</Text>
              <Text style={styles.serviceSubtitle}>View monthly salary slips & Form 16</Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#7B7486" />
          </TouchableOpacity>

          <View style={styles.thinDivider} />

          <TouchableOpacity
            style={styles.serviceLinkRow}
            onPress={() => router.push(ROUTES.FACULTY.LEAVE)}
            activeOpacity={0.7}
          >
            <View style={styles.serviceIconContainer}>
              <MaterialIcons name="event-available" size={20} color="#006C4A" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serviceTitle}>Leave Management & Balance</Text>
              <Text style={styles.serviceSubtitle}>Casual, sick & duty leaves tracking</Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#7B7486" />
          </TouchableOpacity>

          <View style={styles.thinDivider} />

          <TouchableOpacity
            style={styles.serviceLinkRow}
            onPress={() => router.push(ROUTES.FACULTY.LECTURER_HISTORY)}
            activeOpacity={0.7}
          >
            <View style={styles.serviceIconContainer}>
              <MaterialIcons name="history-edu" size={20} color="#6B3000" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serviceTitle}>Teaching History & Attendance</Text>
              <Text style={styles.serviceSubtitle}>Past lecture attendance log & archives</Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#7B7486" />
          </TouchableOpacity>
        </View>

        {/* SECTION 4: Security & DPDP Consent */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionTitle}>Security & Credentials</Text>

          <View style={styles.securityItemRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.securityTitle}>Classroom Geofencing</Text>
              <Text style={styles.securitySubtitleSuccess}>
                Active · Campus Boundary Verified
              </Text>
            </View>
            <View style={styles.verifiedBadge}>
              <Text style={styles.verifiedBadgeText}>Verified</Text>
            </View>
          </View>

          <View style={styles.thinDivider} />

          <View style={styles.securityItemRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.securityTitle}>Device Lock Authentication</Text>
              <Text style={styles.deviceUuidText}>device_faculty_auth_91a0</Text>
            </View>
            <TouchableOpacity
              onPress={() =>
                Alert.alert("Device Lock", "Your faculty session is securely locked to this phone.")
              }
              style={styles.manageDeviceBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.manageDeviceBtnText}>Manage</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* SECTION 5: Personal & Contact Information */}
        <View style={styles.cardSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Personal & Contact</Text>
            <TouchableOpacity onPress={handleEditContact} activeOpacity={0.7}>
              <Text style={styles.sectionActionText}>Edit Contact</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Official Email</Text>
            <Text style={styles.detailValue} numberOfLines={1}>
              {emailAddress}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Phone Number</Text>
            <Text style={styles.detailValue}>{contactNumber}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Qualification</Text>
            <Text style={styles.detailValue}>Ph.D in CS, M.Tech (IIT)</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Date of Joining</Text>
            <Text style={styles.detailValue}>Aug 15, 2021</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Blood Group</Text>
            <Text style={styles.detailValue}>B +ve</Text>
          </View>
        </View>

        {/* SECTION 6: Sign Out */}
        <TouchableOpacity
          style={styles.signOutBtn}
          onPress={handleLogout}
          activeOpacity={0.8}
        >
          <MaterialIcons name="logout" size={20} color="#BA1A1A" style={{ marginRight: 8 }} />
          <Text style={styles.signOutBtnText}>Sign Out of Faculty Account</Text>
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
        title="Faculty Digital Verification"
        subtitle="Present this QR code for campus security clearance"
      >
        <View style={{ alignItems: "center", paddingVertical: 24 }}>
          <View style={styles.largeQrContainer}>
            <MaterialIcons name="qr-code-2" size={180} color="#5300B7" />
          </View>
          <Text style={styles.largeQrFacultyName}>{facultyName}</Text>
          <Text style={styles.largeQrEmpId}>Employee ID: {employeeId}</Text>
          <Text style={styles.largeQrDept}>{departmentName}</Text>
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
  /* Header */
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
  empBadge: {
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DAC5FF",
  },
  empBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#5300B7",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  /* ID Card */
  idCard: {
    backgroundColor: "#5300B7",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    elevation: 3,
    shadowColor: "#5300B7",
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
    color: "#DAC5FF",
    letterSpacing: 1.1,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  idCardFacultyName: {
    fontSize: 20,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.3,
  },
  idCardDesignation: {
    fontSize: 12,
    color: "#EBDDFF",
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
    color: "#DAC5FF",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  idCardMetaValue: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  /* Card Section */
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
    color: "#5300B7",
  },
  /* Teaching Roles */
  roleCard: {
    backgroundColor: "#FAF9FB",
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E3E2E4",
  },
  roleHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  courseBadge: {
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  courseBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#5300B7",
  },
  roleTimeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#7B7486",
  },
  roleCourseTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  roleCourseMeta: {
    fontSize: 11,
    color: "#4A4455",
    marginTop: 2,
  },
  /* Service Links */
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
  /* Security */
  securityItemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  securityTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  securitySubtitleSuccess: {
    fontSize: 11,
    color: "#006C4A",
    fontWeight: "500",
    marginTop: 1,
  },
  verifiedBadge: {
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#006C4A",
  },
  deviceUuidText: {
    fontSize: 11,
    color: "#7B7486",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    marginTop: 2,
  },
  manageDeviceBtn: {
    backgroundColor: "#EEEDEF",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  manageDeviceBtnText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  /* Details rows */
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
  thinDivider: {
    height: 1,
    backgroundColor: "#EEEDEF",
    marginVertical: 6,
  },
  /* Sign Out */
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
  /* Inputs */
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
    backgroundColor: "#5300B7",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  submitModalBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  /* QR Modal */
  largeQrContainer: {
    padding: 16,
    backgroundColor: "#FAF9FB",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E3E2E4",
    marginBottom: 12,
  },
  largeQrFacultyName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  largeQrEmpId: {
    fontSize: 12,
    color: "#5300B7",
    fontWeight: "600",
    marginTop: 2,
  },
  largeQrDept: {
    fontSize: 11,
    color: "#7B7486",
    marginTop: 2,
  },
});
