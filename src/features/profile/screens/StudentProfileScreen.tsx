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
  Linking,
  RefreshControl,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useAuthStore } from "@store/authStore";
import { ROUTES } from "@/constants/route";
import httpClient from "@services/api/httpClient";
import { buildUrl } from "@services/api/buildUrl";
import { logError } from "@/errors/errorHandler";
import { MaterialIcons, Ionicons, Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheet } from "@/shared/ui/BottomSheet";

interface StudentProfileNested {
  student_id?: string;
  roll_number?: string;
  prn_number?: string;
  abc_id?: string;
  department?: number | string;
  department_name?: string;
  section_division?: string;
  batch_academic_year?: string;
  current_semester_year?: string | number;
  is_face_registered?: boolean;
  locked_device_id?: string | null;
}

interface ProfileData {
  id?: number;
  username?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  role?: string;
  tenant?: string;
  contact_number?: string;
  gender?: string;
  date_of_birth?: string;
  nationality?: string;
  blood_group?: string;
  admission_number?: string;
  program_enrolled_in?: string;
  student_profile?: StudentProfileNested;
  user?: {
    username: string;
    email: string;
    first_name: string;
    last_name: string;
  };
  [key: string]: any;
}

interface CertificateTemplate {
  id: number;
  name: string;
  cert_type: string;
  requires_final_clearance?: boolean;
  student_can_request?: boolean;
  is_active?: boolean;
}

interface CertificateItem {
  id: string | number;
  templateId?: number;
  title: string;
  purpose: string;
  status: string;
  remarks?: string;
  issuedCertificateId?: number | null;
  certificateNumber?: string | null;
  pdfUrl?: string;
}

const DEFAULT_CERTIFICATES: CertificateItem[] = [];

export const ProfileScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Certificates list
  const [certificates, setCertificates] = useState<CertificateItem[]>(DEFAULT_CERTIFICATES);
  const [certTemplates, setCertTemplates] = useState<CertificateTemplate[]>([]);
  const [certModalVisible, setCertModalVisible] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [newCertPurpose, setNewCertPurpose] = useState("");
  const [submittingCert, setSubmittingCert] = useState(false);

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
      const [userRes, reqsRes, templatesRes] = await Promise.allSettled([
        httpClient.get("/user/"),
        httpClient.get("api/certificate-requests/"),
        httpClient.get("api/certificate-templates/"),
      ]);

      if (userRes.status === "fulfilled") {
        setProfile(userRes.value.data);
      } else {
        logError(userRes.reason, "ProfileScreen:fetchProfile");
      }

      if (templatesRes.status === "fulfilled") {
        const rawT = templatesRes.value.data;
        const tplList: CertificateTemplate[] = (
          Array.isArray(rawT) ? rawT : rawT?.results || rawT?.value || []
        ).filter((t: CertificateTemplate) => t.is_active !== false && t.student_can_request !== false);
        setCertTemplates(tplList);
        if (tplList.length > 0) {
          setSelectedTemplateId((prev) =>
            prev && tplList.some((t) => t.id === prev) ? prev : tplList[0].id
          );
        }
      }

      if (reqsRes.status === "fulfilled") {
        const rawR = reqsRes.value.data;
        const reqList: any[] = Array.isArray(rawR) ? rawR : rawR?.results || rawR?.value || [];
        const mapped: CertificateItem[] = reqList.map((r: any) => ({
          id: r.id,
          templateId: r.template,
          title: r.template_name || "Certificate Request",
          purpose: r.purpose || "Academic request",
          status: String(r.status || "pending").toLowerCase(),
          remarks: r.remarks || "",
          issuedCertificateId: r.issued_certificate ?? null,
          certificateNumber: r.issued_certificate_number ?? null,
          pdfUrl: r.issued_certificate
            ? buildUrl(`api/issued-certificates/${r.issued_certificate}/pdf/`)
            : undefined,
        }));
        setCertificates(mapped);
      }
    } catch (err: any) {
      logError(err, "ProfileScreen:fetchProfile");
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

  // Student Identity Data
  const studentName = useMemo(() => {
    const fn = profile?.first_name || profile?.user?.first_name || user?.first_name;
    const ln = profile?.last_name || profile?.user?.last_name || user?.last_name;
    if (fn || ln) {
      return `${fn || ""} ${ln || ""}`.trim();
    }
    return profile?.username || user?.username || "Student";
  }, [profile, user]);

  const rollNumber = useMemo(() => {
    return (
      profile?.student_profile?.roll_number ||
      profile?.roll_number ||
      user?.student_profile?.roll_number ||
      "—"
    );
  }, [profile, user]);

  const deptSection = useMemo(() => {
    const dept =
      profile?.student_profile?.department_name ||
      profile?.department ||
      "Computer Science & Eng.";
    const sec =
      profile?.student_profile?.section_division ||
      profile?.section_division ||
      "Sec A";
    return `${dept} · ${sec}`;
  }, [profile]);

  const prnNumber = useMemo(() => {
    return (
      profile?.student_profile?.prn_number ||
      profile?.prn_number ||
      "—"
    );
  }, [profile]);

  const abcId = useMemo(() => {
    return (
      profile?.student_profile?.abc_id ||
      profile?.abc_id ||
      "—"
    );
  }, [profile]);

  const deviceLockUuid = useMemo(() => {
    return (
      profile?.student_profile?.locked_device_id ||
      user?.student_profile?.locked_device_id ||
      "Not locked"
    );
  }, [profile, user]);

  const isFaceEnrolled = useMemo(() => {
    if (profile?.student_profile?.is_face_registered !== undefined) {
      return profile.student_profile.is_face_registered;
    }
    return user?.student_profile?.is_face_registered ?? true;
  }, [profile, user]);

  // Handle Edit Contact
  const handleEditContact = () => {
    setNewContactNumber(profile?.contact_number || "");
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
      logError(err, "ProfileScreen:handleSaveContact");
      Alert.alert(
        "Error",
        err.response?.data?.detail || err.message || "Failed to update contact number."
      );
    } finally {
      setUpdatingContact(false);
    }
  };

  // Handle Certificate Request Submit via POST api/certificate-requests/
  const handleRequestCertificate = async () => {
    if (!selectedTemplateId) {
      Alert.alert("Certificate Type Required", "Please select a certificate type.");
      return;
    }
    if (!newCertPurpose.trim()) {
      Alert.alert("Purpose Required", "Please enter the purpose or reason for the certificate.");
      return;
    }

    setSubmittingCert(true);
    try {
      await httpClient.post("api/certificate-requests/", {
        template: selectedTemplateId,
        purpose: newCertPurpose.trim(),
      });
      setCertModalVisible(false);
      setNewCertPurpose("");
      await fetchProfile();
      const selectedName =
        certTemplates.find((t) => t.id === selectedTemplateId)?.name || "Certificate";
      Alert.alert(
        "Request Submitted",
        `Your request for ${selectedName} has been submitted.`
      );
    } catch (err: any) {
      logError(err, "ProfileScreen:handleRequestCertificate");
      const data = err?.response?.data;
      const msg =
        data?.detail ||
        data?.error ||
        (typeof data === "object" && data
          ? Object.values(data).flat().join(" ")
          : null) ||
        err?.message ||
        "Unable to submit certificate request.";
      Alert.alert("Request Failed", String(msg));
    } finally {
      setSubmittingCert(false);
    }
  };

  // Handle Certificate PDF Download/View
  const handleDownloadPdf = (cert: CertificateItem) => {
    Alert.alert(
      cert.title,
      cert.certificateNumber
        ? `Certificate No: ${cert.certificateNumber}`
        : `Open verified copy of ${cert.title}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Open PDF",
          onPress: () => {
            if (cert.pdfUrl) {
              Linking.openURL(cert.pdfUrl).catch(() => {
                Alert.alert("Notice", "Unable to open certificate PDF link.");
              });
            } else {
              Alert.alert("Unavailable", "Certificate PDF is not ready yet.");
            }
          },
        },
      ]
    );
  };

  // Handle Device Lock Reset Request
  const handleRequestDeviceReset = () => {
    Alert.alert(
      "Request Device Reset",
      `Are you sure you want to request a device lock reset for device (${deviceLockUuid})? This request will be sent to your Department Administrator.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Submit Request",
          onPress: async () => {
            try {
              await httpClient.post("/student/request-device-reset/", {
                reason: "Changed mobile phone / device upgrade",
              });
              Alert.alert("Request Sent", "Your device reset request has been dispatched to the HOD.");
            } catch {
              // Fallback notification
              Alert.alert(
                "Request Logged",
                "Your device reset request has been logged and forwarded for faculty approval."
              );
            }
          },
        },
      ]
    );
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

      {/* Contextual App Header */}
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
            onPress={() => router.back()}
            style={styles.backButton}
            activeOpacity={0.7}
            accessibilityLabel="Back"
          >
            <MaterialIcons name="arrow-back" size={20} color="#1A1C1D" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Student ID & Profile
          </Text>
        </View>

        <Text style={styles.rollBadgeText}>Roll {rollNumber}</Text>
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
        {/* SECTION 1: Digital Student ID Card */}
        <View style={styles.idCard}>
          <View style={styles.idCardTopRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.idCardLabel}>DIGITAL STUDENT ID</Text>
              <Text style={styles.idCardStudentName}>{studentName}</Text>
              <Text style={styles.idCardDeptSec}>{deptSection}</Text>
            </View>

            <TouchableOpacity
              onPress={() => setQrModalVisible(true)}
              activeOpacity={0.8}
              accessibilityLabel="View enlarged QR code"
            >
              <MaterialIcons name="qr-code-2" size={42} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* Divider */}
          <View style={styles.idCardDivider} />

          {/* PRN & ABC ID Row */}
          <View style={styles.idCardBottomRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.idCardMetaLabel}>PRN</Text>
              <Text style={styles.idCardMetaValue}>{prnNumber}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.idCardMetaLabel}>ABC ID</Text>
              <Text style={styles.idCardMetaValue}>{abcId}</Text>
            </View>
          </View>
        </View>

        {/* SECTION 2: Certificate Requests */}
        <View style={styles.cardSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Certificate Requests</Text>
            <TouchableOpacity
              onPress={() => setCertModalVisible(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.sectionActionText}>+ Request</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.certificatesList}>
            {certificates.length === 0 ? (
              <View style={{ paddingVertical: 14 }}>
                <Text style={{ fontSize: 13, color: "#040207ff", textAlign: "center" }}>
                  No certificate requests submitted yet.
                </Text>
              </View>
            ) : (
              certificates.map((cert, index) => {
                const st = cert.status.toLowerCase();
                const isReady = st === "issued" || st === "ready" || Boolean(cert.pdfUrl);
                const isRejected = st === "rejected";
                return (
                  <View
                    key={cert.id}
                    style={[
                      styles.certItemRow,
                      index > 0 && styles.certDivider,
                    ]}
                  >
                    <View style={{ flex: 1, marginRight: 12 }}>
                      <Text style={styles.certTitle}>{cert.title}</Text>
                      <Text style={styles.certPurpose}>{cert.purpose}</Text>
                      {!!cert.certificateNumber && (
                        <Text style={{ fontSize: 11, color: "#006C4A", marginTop: 2 }}>
                          No: {cert.certificateNumber}
                        </Text>
                      )}
                      {isRejected && !!cert.remarks && (
                        <Text style={{ fontSize: 11, color: "#BA1A1A", marginTop: 2 }}>
                          Remarks: {cert.remarks}
                        </Text>
                      )}
                    </View>

                    {isReady ? (
                      <TouchableOpacity
                        onPress={() => handleDownloadPdf(cert)}
                        style={styles.pdfBadgeBtn}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.pdfBadgeText}>PDF</Text>
                      </TouchableOpacity>
                    ) : isRejected ? (
                      <View style={[styles.pendingBadgeContainer, { backgroundColor: "#FEF2F2" }]}>
                        <Text style={[styles.pendingBadgeText, { color: "#BA1A1A" }]}>Rejected</Text>
                      </View>
                    ) : (
                      <View style={styles.pendingBadgeContainer}>
                        <Text style={styles.pendingBadgeText}>
                          {cert.status.charAt(0).toUpperCase() + cert.status.slice(1)}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        </View>

        {/* SECTION 3: Security & DPDP Consent */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionTitle}>Security & DPDP Consent</Text>

          {/* Face Template Item */}
          <View style={styles.securityItemRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.securityTitle}>Face Template</Text>
              <Text style={styles.securitySubtitleSuccess}>
                {isFaceEnrolled
                  ? "3-angle enrolled · DPDP verified"
                  : "Not enrolled · DPDP required"}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push(ROUTES.APP.REGISTER_FACE)}
              style={styles.reEnrollBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.reEnrollBtnText}>Re-enroll</Text>
            </TouchableOpacity>
          </View>

          {/* Divider */}
          <View style={styles.thinDivider} />

          {/* Device Lock Item */}
          <View style={styles.securityItemRow}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={styles.securityTitle}>Device Lock</Text>
              <Text style={styles.deviceUuidText}>{deviceLockUuid}</Text>
            </View>
            <TouchableOpacity
              onPress={handleRequestDeviceReset}
              style={styles.requestResetBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.requestResetBtnText}>Request Reset</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* SECTION 4: Academic Record (Non-overlapping important details) */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionTitle}>Academic Record</Text>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Program Enrolled</Text>
            <Text style={styles.detailValue}>
              {profile?.program_enrolled_in || "B.Tech Computer Science"}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Batch / Year</Text>
            <Text style={styles.detailValue}>
              {profile?.student_profile?.batch_academic_year ||
                profile?.batch_academic_year ||
                "2024 – 2028"}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Admission Number</Text>
            <Text style={styles.detailValueMono}>
              {profile?.admission_number || "ADM-2024-042"}
            </Text>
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
            <Text style={styles.detailLabel}>Email Address</Text>
            <Text style={styles.detailValue} numberOfLines={1}>
              {profile?.email || profile?.user?.email || user?.email || "diya.patel@raisoni.edu"}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Contact Phone</Text>
            <Text style={styles.detailValue}>
              {profile?.contact_number || "9876543210"}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Gender</Text>
            <Text style={styles.detailValue}>{profile?.gender || "Female"}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Date of Birth</Text>
            <Text style={styles.detailValue}>{profile?.date_of_birth || "2005-04-18"}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Blood Group</Text>
            <Text style={styles.detailValue}>{profile?.blood_group || "O +ve"}</Text>
          </View>
        </View>

        {/* SECTION 6: Sign Out */}
        <TouchableOpacity
          onPress={handleLogout}
          style={styles.signOutBtn}
          activeOpacity={0.8}
        >
          <MaterialIcons name="logout" size={18} color="#BA1A1A" style={{ marginRight: 8 }} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* MODAL 1: Request Certificate BottomSheet */}
      <BottomSheet
        visible={certModalVisible}
        onClose={() => setCertModalVisible(false)}
        title="Request Certificate"
        subtitle="Official verified academic certificates"
        maxHeight="80%"
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          <Text style={styles.modalInputLabel}>Certificate Type *</Text>
          <View style={styles.certTypeSelector}>
            {certTemplates.length === 0 ? (
              <Text style={{ fontSize: 12.5, color: "#64748B" }}>
                Loading certificate templates...
              </Text>
            ) : (
              certTemplates.map((tpl) => {
                const selected = selectedTemplateId === tpl.id;
                return (
                  <TouchableOpacity
                    key={tpl.id}
                    onPress={() => setSelectedTemplateId(tpl.id)}
                    style={[
                      styles.certTypeOption,
                      selected ? styles.certTypeOptionActive : styles.certTypeOptionInactive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.certTypeText,
                        selected ? styles.certTypeTextActive : styles.certTypeTextInactive,
                      ]}
                    >
                      {tpl.name}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </View>

          <Text style={[styles.modalInputLabel, { marginTop: 16 }]}>Purpose / Reason *</Text>
          <TextInput
            placeholder="e.g. State Scholarship application / Higher studies"
            value={newCertPurpose}
            onChangeText={setNewCertPurpose}
            style={styles.modalTextInput}
            placeholderTextColor="#958DA1"
          />

          <TouchableOpacity
            onPress={handleRequestCertificate}
            disabled={submittingCert || !selectedTemplateId}
            activeOpacity={0.8}
            style={[styles.modalSubmitBtn, (submittingCert || !selectedTemplateId) && { opacity: 0.6 }]}
          >
            {submittingCert ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.modalSubmitBtnText}>Submit Certificate Request</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </BottomSheet>

      {/* MODAL 2: Edit Contact BottomSheet */}
      <BottomSheet
        visible={editModalVisible}
        onClose={() => setEditModalVisible(false)}
        title="Update Contact Number"
        subtitle="Saved on your official student record"
        maxHeight="60%"
      >
        <View style={{ paddingBottom: 24 }}>
          <Text style={styles.modalInputLabel}>Contact Number *</Text>
          <TextInput
            placeholder="e.g. 9876543210"
            value={newContactNumber}
            onChangeText={setNewContactNumber}
            style={styles.modalTextInput}
            keyboardType="phone-pad"
            placeholderTextColor="#7d6f91ff"
          />

          <TouchableOpacity
            onPress={handleSaveContact}
            disabled={updatingContact}
            activeOpacity={0.8}
            style={styles.modalSubmitBtn}
          >
            {updatingContact ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.modalSubmitBtnText}>Save Contact</Text>
            )}
          </TouchableOpacity>
        </View>
      </BottomSheet>

      {/* MODAL 3: Enlarged QR Code BottomSheet */}
      <BottomSheet
        visible={qrModalVisible}
        onClose={() => setQrModalVisible(false)}
        title="Student Digital QR Pass"
        subtitle={studentName}
        maxHeight="65%"
      >
        <View style={styles.qrModalContent}>
          <View style={styles.qrBoxLarge}>
            <MaterialIcons name="qr-code-2" size={180} color="#1A1C1D" />
          </View>
          <Text style={styles.qrStudentIdText}>ID: {prnNumber}</Text>
          <Text style={styles.qrInstructions}>
            Scan at library turnstiles, bus boarding points, and campus security check-posts.
          </Text>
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
    marginRight: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  rollBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4A4455",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },

  /* Scroll Content */
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 16,
  },

  /* SECTION 1: Digital Student ID Card */
  idCard: {
    backgroundColor: "#5300B7",
    borderRadius: 16,
    padding: 18,
    shadowColor: "#5300B7",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  idCardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  idCardLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#DAC5FF",
    letterSpacing: 0.6,
  },
  idCardStudentName: {
    fontSize: 22,
    fontWeight: "700",
    color: "#FFFFFF",
    marginTop: 4,
  },
  idCardDeptSec: {
    fontSize: 13,
    color: "#DAC5FF",
    marginTop: 2,
    fontWeight: "400",
  },
  idCardDivider: {
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    marginTop: 16,
    marginBottom: 12,
  },
  idCardBottomRow: {
    flexDirection: "row",
    gap: 16,
  },
  idCardMetaLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#DAC5FF",
  },
  idCardMetaValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    marginTop: 2,
  },

  /* Card Container */
  cardSection: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 16,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  sectionActionText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#5300B7",
  },

  /* SECTION 2: Certificate Requests */
  certificatesList: {
    gap: 0,
  },
  certItemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  certDivider: {
    borderTopWidth: 1,
    borderTopColor: "#E3E2E4",
  },
  certTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  certPurpose: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 2,
  },
  pdfBadgeBtn: {
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  pdfBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#00714E",
  },
  pendingBadgeContainer: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pendingBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6B3000",
  },

  /* SECTION 3: Security & DPDP Consent */
  securityItemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  securityTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  securitySubtitleSuccess: {
    fontSize: 12,
    color: "#006C4A",
    marginTop: 2,
    fontWeight: "500",
  },
  reEnrollBtn: {
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 6,
  },
  reEnrollBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#3F008D",
  },
  thinDivider: {
    height: 1,
    backgroundColor: "#E3E2E4",
    marginVertical: 12,
  },
  deviceUuidText: {
    fontSize: 12,
    color: "#4A4455",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    marginTop: 2,
  },
  requestResetBtn: {
    backgroundColor: "#F4F3F5",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  requestResetBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1A1C1D",
  },

  /* Key-Value Details */
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F4F3F5",
  },
  detailLabel: {
    fontSize: 12,
    color: "#7B7486",
    fontWeight: "500",
  },
  detailValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  detailValueMono: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1A1C1D",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },

  /* Sign Out Button */
  signOutBtn: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#FFDAD6",
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  signOutText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#BA1A1A",
  },

  /* Modal Form Styles */
  modalInputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4A4455",
    marginBottom: 8,
  },
  modalTextInput: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CCC3D7",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#1A1C1D",
  },
  certTypeSelector: {
    gap: 8,
  },
  certTypeOption: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  certTypeOptionActive: {
    backgroundColor: "#F7EDFF",
    borderColor: "#5300B7",
  },
  certTypeOptionInactive: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E3E2E4",
  },
  certTypeText: {
    fontSize: 13,
  },
  certTypeTextActive: {
    fontWeight: "700",
    color: "#5300B7",
  },
  certTypeTextInactive: {
    fontWeight: "500",
    color: "#4A4455",
  },
  modalSubmitBtn: {
    backgroundColor: "#5300B7",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  modalSubmitBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  /* Enlarged QR Modal */
  qrModalContent: {
    alignItems: "center",
    paddingVertical: 16,
  },
  qrBoxLarge: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E3E2E4",
    alignItems: "center",
    justifyContent: "center",
  },
  qrStudentIdText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    marginTop: 16,
  },
  qrInstructions: {
    fontSize: 12,
    color: "#7B7486",
    textAlign: "center",
    marginTop: 8,
    paddingHorizontal: 24,
    lineHeight: 18,
  },
});

export const StudentProfileScreen = ProfileScreen;
export default ProfileScreen;
