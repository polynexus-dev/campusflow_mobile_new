import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  TextInput,
  Platform,
  StatusBar,
  Linking,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useAuthStore } from "@store/authStore";
import { ROUTES } from "@/constants/route";
import { attendanceApi } from "@/features/attendance/api/attendanceApi";
import { facultyApi } from "../api/facultyApi";
import { CameraCapture } from "@/features/attendance/components/CameraCapture";
import { useClassroomGeofence } from "@/features/geofence";

type LivenessChallenge = {
  challenge_id: string;
  challenge_type: "blink" | "nod" | "turn_left" | "turn_right";
};

type StaffCheckInResult = {
  success: boolean;
  message: string;
  locationName?: string;
  confidenceScore?: number;
};

export const FacultySelfAttendanceScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const deviceId = useAuthStore((state) => state.deviceId);
  const isFaceRegistered =
    user?.is_face_registered ?? user?.student_profile?.is_face_registered ?? false;

  const { location: gpsLocation, requestAndGetCurrentFix } = useClassroomGeofence(null);

  const [isCheckingGps, setIsCheckingGps] = useState(false);
  const [gpsVerified, setGpsVerified] = useState(false);
  const [gpsAccuracyLabel, setGpsAccuracyLabel] = useState<string | null>(null);
  const [locationId, setLocationId] = useState("");

  const [showCamera, setShowCamera] = useState(false);
  const [challenge, setChallenge] = useState<LivenessChallenge | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<StaffCheckInResult | null>(null);

  const handleCaptureGps = async () => {
    setIsCheckingGps(true);
    setResult(null);
    try {
      const fix = await requestAndGetCurrentFix();
      if (!fix) {
        setGpsVerified(false);
        Alert.alert(
          "Location Required",
          "Please enable device GPS and allow location access to mark your attendance.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Open Settings",
              onPress: () => {
                if (Platform.OS === "android") {
                  Linking.sendIntent("android.settings.LOCATION_SOURCE_SETTINGS").catch(() =>
                    Linking.openSettings()
                  );
                } else {
                  Linking.openSettings();
                }
              },
            },
          ]
        );
        return;
      }

      setGpsVerified(true);
      setGpsAccuracyLabel(
        fix.accuracyMeters != null ? `±${Math.round(fix.accuracyMeters)}m accuracy` : "GPS active"
      );
    } finally {
      setIsCheckingGps(false);
    }
  };

  const handleStartLiveness = async () => {
    if (!gpsVerified || !gpsLocation) {
      Alert.alert("Step 1 Required", "Please capture your live GPS location first.");
      return;
    }

    if (isFaceRegistered === false) {
      Alert.alert(
        "Face Not Enrolled",
        "Your face template is not registered yet. Please enroll your face first.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Enroll Face",
            onPress: () => router.push(ROUTES.FACULTY.REGISTER_FACE),
          },
        ]
      );
      return;
    }

    setIsSubmitting(true);
    setResult(null);
    try {
      const challengeRes = await attendanceApi.getLivenessChallenge();
      setChallenge(challengeRes);
      setShowCamera(true);
    } catch (err: any) {
      Alert.alert(
        "Liveness Unavailable",
        err?.response?.data?.detail ||
          err?.response?.data?.error ||
          "Unable to fetch liveness challenge from server."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePhotoCaptured = async (uri: string, prevUri?: string) => {
    setShowCamera(false);
    if (!gpsLocation) {
      Alert.alert("GPS Missing", "GPS coordinates were lost. Please capture GPS again.");
      return;
    }
    if (!challenge?.challenge_id) {
      Alert.alert("Challenge Missing", "Liveness challenge expired. Please try again.");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("photo", {
        uri,
        type: "image/jpeg",
        name: "live_selfie.jpg",
      } as any);

      if (prevUri) {
        formData.append("photo_prev", {
          uri: prevUri,
          type: "image/jpeg",
          name: "baseline_frame.jpg",
        } as any);
      }

      formData.append("challenge_id", challenge.challenge_id);
      formData.append("latitude", gpsLocation.lat.toFixed(6));
      formData.append("longitude", gpsLocation.lng.toFixed(6));

      const trimmedLocationId = locationId.trim();
      if (trimmedLocationId) {
        formData.append("location_id", trimmedLocationId);
      }

      if (deviceId) {
        formData.append("device_id", deviceId);
      }

      const response = await facultyApi.markStaffAttendance(formData);
      setResult({
        success: true,
        message: response?.message || "Faculty attendance marked successfully.",
        locationName: response?.location_name || response?.location_id || trimmedLocationId || undefined,
        confidenceScore:
          typeof response?.confidence_score === "number" ? response.confidence_score : undefined,
      });
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to mark faculty attendance. Please retry.";
      setResult({
        success: false,
        message: msg,
      });
      Alert.alert("Attendance Failed", msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (showCamera) {
    return (
      <CameraCapture
        onCapture={handlePhotoCaptured}
        onCancel={() => setShowCamera(false)}
        angleGuide="front"
        motionCapture={true}
        challenge={challenge}
      />
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAF9FB" />

      {/* Header */}
      <View
        style={[
          styles.header,
          { paddingTop: Platform.OS === "ios" ? insets.top + 8 : insets.top + 12 },
        ]}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.7}
          style={styles.backBtn}
          accessibilityLabel="Go back"
        >
          <MaterialIcons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Faculty Check-In</Text>
          <Text style={styles.headerSub}>GPS & Live Face Verification</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {/* Step 1: GPS Location */}
          <View style={styles.stepCard}>
            <View style={styles.stepHeader}>
              <View style={styles.stepBadge}>
                <Text style={styles.stepBadgeText}>1</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>Live GPS Location</Text>
                <Text style={styles.stepSub}>
                  {gpsVerified && gpsLocation
                    ? `${gpsLocation.lat.toFixed(6)}, ${gpsLocation.lng.toFixed(6)} (${gpsAccuracyLabel})`
                    : "Capture your current campus coordinates"}
                </Text>
              </View>
              {gpsVerified && (
                <View style={styles.verifiedPill}>
                  <MaterialIcons name="check-circle" size={14} color="#006C4A" />
                  <Text style={styles.verifiedPillText}>Ready</Text>
                </View>
              )}
            </View>

            <TouchableOpacity
              onPress={handleCaptureGps}
              disabled={isCheckingGps}
              activeOpacity={0.85}
              style={[styles.secondaryBtn, gpsVerified && styles.secondaryBtnDone]}
            >
              {isCheckingGps ? (
                <ActivityIndicator size="small" color="#5300B7" />
              ) : (
                <>
                  <MaterialIcons
                    name={gpsVerified ? "refresh" : "my-location"}
                    size={16}
                    color={gpsVerified ? "#065F46" : "#5300B7"}
                  />
                  <Text style={[styles.secondaryBtnText, gpsVerified && { color: "#065F46" }]}>
                    {gpsVerified ? "Refresh GPS Location" : "Capture GPS Location"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Optional Location ID */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Campus Location ID (Optional)</Text>
            <TextInput
              value={locationId}
              onChangeText={setLocationId}
              placeholder="e.g. MAIN-GATE (leave blank for nearest)"
              placeholderTextColor="#94A3B8"
              autoCapitalize="characters"
              style={styles.input}
            />
          </View>

          {/* Step 2: Live Liveness Selfie */}
          <View style={styles.stepCard}>
            <View style={styles.stepHeader}>
              <View style={styles.stepBadge}>
                <Text style={styles.stepBadgeText}>2</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>Live Liveness Verification</Text>
                <Text style={styles.stepSub}>
                  Complete a quick face challenge to mark your attendance
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={handleStartLiveness}
              disabled={isSubmitting || !gpsVerified}
              activeOpacity={0.85}
              style={[styles.primaryBtn, (!gpsVerified || isSubmitting) && styles.primaryBtnDisabled]}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <MaterialIcons name="face" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Verify Face & Mark Attendance</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Result Banner */}
        {result && (
          <View style={[styles.resultCard, !result.success && styles.resultCardError]}>
            <MaterialIcons
              name={result.success ? "check-circle" : "error-outline"}
              size={22}
              color={result.success ? "#006C4A" : "#BA1A1A"}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.resultTitle, !result.success && { color: "#BA1A1A" }]}>
                {result.success ? "Attendance Recorded" : "Verification Failed"}
              </Text>
              <Text style={styles.resultMessage}>{result.message}</Text>
              {result.locationName && (
                <Text style={styles.resultMeta}>Location: {result.locationName}</Text>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9FB",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#0F172A",
  },
  headerSub: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    padding: 16,
    gap: 16,
  },
  stepCard: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  stepHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#5300B7",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  stepSub: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
    lineHeight: 17,
  },
  verifiedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  verifiedPillText: {
    color: "#065F46",
    fontSize: 11,
    fontWeight: "600",
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    borderRadius: 10,
    paddingVertical: 11,
  },
  secondaryBtnDone: {
    borderColor: "#A7F3D0",
    backgroundColor: "#ECFDF5",
  },
  secondaryBtnText: {
    color: "#5300B7",
    fontSize: 13,
    fontWeight: "600",
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  input: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: "#0F172A",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#5300B7",
    borderRadius: 10,
    paddingVertical: 13,
  },
  primaryBtnDisabled: {
    opacity: 0.5,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  resultCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 12,
    padding: 14,
  },
  resultCardError: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  resultTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#065F46",
  },
  resultMessage: {
    fontSize: 12.5,
    color: "#334155",
    marginTop: 2,
  },
  resultMeta: {
    fontSize: 11.5,
    color: "#64748B",
    marginTop: 4,
  },
});

export default FacultySelfAttendanceScreen;
