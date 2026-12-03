import React, { useState } from "react";
import { StyleSheet, View, Text, ScrollView, ActivityIndicator, TouchableOpacity, StatusBar } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuthStore } from "@store/authStore";
import { authApi } from "../api/authApi";
import { COLORS } from "@/shared/theme/colors";
import { useRouter } from "expo-router";
import { ROUTES } from "@/constants/route";
import { Feather, MaterialIcons } from "@expo/vector-icons";
import { BottomSheet } from "@/shared/ui/BottomSheet";

export const ConsentScreen: React.FC = () => {
  const router = useRouter();
  const logout = useAuthStore((state) => state.logout);
  const updateConsentStatus = useAuthStore((state) => state.updateConsentStatus);
  const user = useAuthStore((state) => state.user);

  const [loading, setLoading] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [successVisible, setSuccessVisible] = useState(false);
  const [errorText, setErrorText] = useState("");

  const handleAgreeConsent = async () => {
    if (!agreed) {
      setErrorText("Please check the box to confirm you accept the terms.");
      return;
    }

    setLoading(true);
    setErrorText("");
    try {
      await authApi.grantConsent();
      setSuccessVisible(true);
    } catch (err: any) {
      console.error("Grant consent failed:", err);
      setErrorText(err.message || "Failed to submit consent. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace(ROUTES.AUTH.LOGIN);
  };

  const displayName = user
    ? `${user.first_name || ""} ${user.last_name || ""}`.trim() || user.username
    : "Member";

  // Faculty/Support Staff never enroll a face for attendance (that's a
  // Student-only flow), so their consent notice omits the biometric clause
  // instead of asking them to accept collection of data that isn't taken.
  const isBiometricRole =
    user?.role !== "Faculty" && user?.role !== "Support Staff" && user?.role !== "Principal";

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAF9FB" />

      <View style={styles.header}>
        <Text style={styles.title}>Data Consent</Text>
        <Text style={styles.subtitle}>Privacy Notice Verification</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.noticeHeader}>
          <View style={styles.noticeIconWrap}>
            <MaterialIcons name="verified-user" size={22} color="#5300B7" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.noticeTitle}>DPDP Act Compliance Notice</Text>
            <Text style={styles.noticeSubtitle}>Section 6 Information Form</Text>
          </View>
        </View>

        <ScrollView style={styles.scrollContent} contentContainerStyle={styles.scrollContentContainer}>
          <Text style={styles.greeting}>Dear {displayName},</Text>
          <Text style={styles.bodyText}>
            To continue providing secure, proxy-proof ERP and campus services (including digital attendance check-ins, class schedules, and module management), we require your explicit consent to process your educational and profile data in accordance with the <Text style={styles.boldText}>Digital Personal Data Protection (DPDP) Act, 2023</Text>.
          </Text>

          <Text style={styles.sectionTitle}>1. What Data We Process:</Text>
          <Text style={styles.bodyText}>
            • Basic Profile Details: Your name, email, official ID, and department mapping.{"\n"}
            • Geographical Location: Strictly logged only during location-verified check-ins or live tracking you actively start.
            {isBiometricRole ? "\n• Biometric Templates: Encrypted face models used only for face recognition attendance enrollment." : ""}
          </Text>

          <Text style={styles.sectionTitle}>2. Processing Purpose:</Text>
          <Text style={styles.bodyText}>
            All records are stored securely in this institution's dedicated database schema and processed exclusively for academic operations, payroll calculations, and attendance integrity.
          </Text>

          <Text style={styles.sectionTitle}>3. Your Privacy Rights:</Text>
          <Text style={styles.bodyText}>
            You have the right to request access to your logs, perform corrections, or request complete erasure of your data{isBiometricRole ? ", including biometrics" : ""}. You can also withdraw consent at any time from your profile settings on the web portal.
          </Text>
        </ScrollView>

        {errorText ? (
          <View style={styles.errorBanner}>
            <Feather name="alert-circle" size={16} color={COLORS.error} />
            <Text style={styles.errorBannerText}>{errorText}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.checkboxContainer}
          activeOpacity={0.8}
          onPress={() => setAgreed(!agreed)}
        >
          <View style={[styles.checkbox, agreed && styles.checkboxChecked]}>
            {agreed && <Feather name="check" size={12} color={COLORS.white} />}
          </View>
          <Text style={styles.checkboxLabel}>
            I hereby give clear, unconditional, and informed consent to {user?.tenant_name || "my institution"} and its technology partner, Polynexus Technologies, to process my personal data through the CampusNexus platform for campus ERP services.
          </Text>
        </TouchableOpacity>

        <View style={styles.buttonRow}>
          <TouchableOpacity style={styles.signOutButton} onPress={handleLogout} activeOpacity={0.8}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.agreeButton, (!agreed || loading) && styles.agreeButtonDisabled]}
            onPress={handleAgreeConsent}
            disabled={!agreed || loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.agreeButtonText}>Agree & Proceed</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Custom BottomSheet for Consent Success */}
      <BottomSheet
        visible={successVisible}
        onClose={() => {
          setSuccessVisible(false);
          updateConsentStatus(true);
          router.replace(ROUTES.APP.DASHBOARD);
        }}
        showCloseButton={false}
        dismissable={false}
      >
        <View style={styles.sheetCard}>
          <View style={styles.successIconCircle}>
            <Feather name="check" size={32} color={COLORS.success} />
          </View>
          
          <Text style={styles.modalTitle}>Consent Recorded</Text>
          <Text style={styles.modalDescription}>
            Thank you! Your privacy preferences have been successfully registered under the DPDP Act (2023).
          </Text>
          
          <TouchableOpacity 
            style={styles.modalProceedButton}
            activeOpacity={0.8}
            onPress={() => {
              setSuccessVisible(false);
              updateConsentStatus(true);
              router.replace(ROUTES.APP.DASHBOARD);
            }}
          >
            <Text style={styles.modalProceedButtonText}>Proceed to Dashboard</Text>
          </TouchableOpacity>
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9FB",
  },
  header: {
    alignItems: "center",
    paddingVertical: 18,
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12.5,
    color: "#64748B",
    marginTop: 4,
    fontWeight: "500",
  },
  card: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: "#E2E8F0",
    padding: 20,
  },
  noticeHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingBottom: 14,
    gap: 12,
  },
  noticeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F5F3FF",
    alignItems: "center",
    justifyContent: "center",
  },
  noticeTitle: {
    fontSize: 15.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  noticeSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  scrollContent: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  scrollContentContainer: {
    paddingBottom: 16,
  },
  greeting: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 8,
  },
  bodyText: {
    fontSize: 13,
    color: "#475569",
    lineHeight: 19,
    marginBottom: 12,
  },
  boldText: {
    fontWeight: "700",
    color: "#0F172A",
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 10,
    marginBottom: 6,
  },
  checkboxContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 16,
    marginBottom: 18,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#5300B7",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    marginTop: 2,
    backgroundColor: "#FFFFFF",
  },
  checkboxChecked: {
    backgroundColor: "#5300B7",
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 12,
    color: "#64748B",
    lineHeight: 17,
  },
  buttonRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  signOutButton: {
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  signOutText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#64748B",
  },
  agreeButton: {
    flex: 1,
    backgroundColor: "#5300B7",
    borderRadius: 10,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  agreeButtonDisabled: {
    opacity: 0.45,
  },
  agreeButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  sheetCard: {
    backgroundColor: "#FFFFFF",
    paddingVertical: 12,
    alignItems: "center",
  },
  successIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 8,
    textAlign: "center",
  },
  modalDescription: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 22,
  },
  modalProceedButton: {
    backgroundColor: "#5300B7",
    paddingVertical: 13,
    width: "100%",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  modalProceedButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
    gap: 8,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.error,
    fontWeight: "500",
  },
});

export default ConsentScreen;
