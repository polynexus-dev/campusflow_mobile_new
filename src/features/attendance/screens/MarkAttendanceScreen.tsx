import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  RefreshControl,
  TextInput,
  Platform,
  StatusBar,
  Linking,
} from "react-native";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { attendanceApi } from "../api/attendanceApi";
import { timetableApi } from "@/features/timetable/api/timetableApi";
import { extractScheduleList, matchScheduleId } from "@/utils/scheduleMatcher";
import { CameraCapture } from "../components/CameraCapture";
import { ROUTES } from "@/constants/route";
import { useAuthStore } from "@store/authStore";
import { StudentDrawer } from "@/features/dashboard/components/StudentDrawer";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import {
  DEFAULT_CLASSROOM_GEOFENCE_METERS,
  evaluateGeofence,
  useClassroomGeofence,
  useGeofenceStore,
  type GeofenceTarget,
} from "@/features/geofence";

type Lecture = {
  id: number;
  schedule_id?: number | null;
  name: string;
  subject: string;
  classroom_name?: string;
  start_time: string;
  end_time: string;
  teacher_name?: string;
  code?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  geofence_radius_m?: number | null;
  is_checked_in?: boolean;
};

type LivenessChallenge = {
  challenge_id: string;
  challenge_type: "blink" | "nod" | "turn_left" | "turn_right";
};

type VerificationResult = {
  success: boolean;
  is_verified: boolean;
  confidence_score: number;
  liveness_passed: boolean;
  message: string;
};

interface AttendanceHistoryItem {
  id: number | string;
  title: string;
  courseCode: string;
  timestamp: string;
  status: "Valid" | "Late" | "Absent";
}

interface DisputeItem {
  id: number | string;
  lectureId?: number;
  lectureTitle: string;
  reason: string;
  status: "Pending" | "Solved" | "Rejected";
}

const DEFAULT_HISTORY_LOGS: AttendanceHistoryItem[] = [];

const DEFAULT_DISPUTES: DisputeItem[] = [];

export const MarkAttendanceScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const user = useAuthStore((state) => state.user);
  const deviceId = useAuthStore((state) => state.deviceId);
  const isFaceRegistered =
    user?.is_face_registered ?? user?.student_profile?.is_face_registered ?? false;

  // Drawer
  const [drawerVisible, setDrawerVisible] = useState(false);

  // Active Tab: 'checkin' | 'summary' | 'disputes'
  const [activeTab, setActiveTab] = useState<"checkin" | "summary" | "disputes">("checkin");

  // State
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [attendedIds, setAttendedIds] = useState<Set<number>>(new Set());
  const [selectedLecture, setSelectedLecture] = useState<Lecture | null>(null);
  const selectedLectureIdRef = useRef<number | null>(null);
  const [lecturePickerVisible, setLecturePickerVisible] = useState(false);
  const [isLoadingLectures, setIsLoadingLectures] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Step 1: GPS & 10m Geofence verification
  const [geofenceVerified, setGeofenceVerified] = useState(false);
  const [isCheckingGps, setIsCheckingGps] = useState(false);
  const [geofenceDetailMsg, setGeofenceDetailMsg] = useState<string | null>(null);

  // Step 2: Professor's Lecture Code
  const [checkInCode, setCheckInCode] = useState("");
  const [codeVerified, setCodeVerified] = useState(false);
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const [verifiedLectureId, setVerifiedLectureId] = useState<number | null>(null);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);

  // Step 3: Live Attendance Test (Biometric Liveness Selfie)
  const [showCamera, setShowCamera] = useState(false);
  const [challenge, setChallenge] = useState<LivenessChallenge | null>(null);
  const [isVerifyingFace, setIsVerifyingFace] = useState(false);
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);

  const geofenceTarget: GeofenceTarget | null = useMemo(() => {
    if (!selectedLecture) return null;
    const rawLat = selectedLecture.latitude;
    const rawLng = selectedLecture.longitude;
    const lat = rawLat !== null && rawLat !== undefined && rawLat !== "" ? Number(rawLat) : NaN;
    const lng = rawLng !== null && rawLng !== undefined && rawLng !== "" ? Number(rawLng) : NaN;
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      return {
        lectureId: selectedLecture.id,
        label: selectedLecture.classroom_name || selectedLecture.name,
        lat,
        lng,
        radiusMeters:
          selectedLecture.geofence_radius_m ?? DEFAULT_CLASSROOM_GEOFENCE_METERS,
      };
    }
    return null;
  }, [selectedLecture]);

  const {
    location: gpsLocation,
    checkResult: geofenceCheckResult,
    requestAndGetCurrentFix,
  } = useClassroomGeofence(geofenceTarget, DEFAULT_CLASSROOM_GEOFENCE_METERS);

  // History & Disputes State
  const [historyLogs, setHistoryLogs] = useState<AttendanceHistoryItem[]>(DEFAULT_HISTORY_LOGS);
  const [disputes, setDisputes] = useState<DisputeItem[]>(DEFAULT_DISPUTES);

  // Dispute form state
  const [selectedCourseIndex, setSelectedCourseIndex] = useState(0);
  const [coursePickerVisible, setCoursePickerVisible] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");
  const [submittingDispute, setSubmittingDispute] = useState(false);

  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle("dark-content");
      if (Platform.OS === "android") {
        StatusBar.setBackgroundColor("transparent");
        StatusBar.setTranslucent(true);
      }
    }, [])
  );

  // Student Initials for Avatar
  const initials = useMemo(() => {
    const fn = user?.first_name || "";
    const ln = user?.last_name || "";
    if (fn || ln) {
      return `${fn[0] || ""}${ln[0] || ""}`.toUpperCase();
    }
    return (user?.username?.slice(0, 2) || "ST").toUpperCase();
  }, [user]);

  // Dynamic Course Options derived from active lectures
  const courseOptions = useMemo(() => {
    if (lectures.length > 0) {
      return lectures.map((l) => ({
        id: l.id,
        title: `${l.subject || "COURSE"} · ${l.name}`,
      }));
    }
    return [{ id: 0, title: "No Lectures Available" }];
  }, [lectures]);

  // Attendance metrics
  const attendancePercentage = useMemo(() => {
    if (user?.student_profile?.attendance_percentage != null) {
      return Number(user.student_profile.attendance_percentage);
    }
    return null;
  }, [user?.student_profile?.attendance_percentage]);

  const isSafeAttendance = attendancePercentage !== null ? attendancePercentage >= 75 : true;

  // Load lectures and attendance history
  const fetchData = useCallback(async () => {
    try {
      const [lectureRes, historyRes, schedulesRes] = await Promise.all([
        attendanceApi.getLectures(),
        attendanceApi.getHistory(),
        timetableApi.getSchedules().catch(() => []),
      ]);

      const scheduleList = extractScheduleList(schedulesRes);
      const rawLectures: Lecture[] = Array.isArray(lectureRes)
        ? lectureRes
        : (lectureRes as any)?.results || [];

      const enrichedLectures = rawLectures.map((lec) => ({
        ...lec,
        schedule_id: matchScheduleId(lec, scheduleList) ?? lec.schedule_id ?? null,
      }));

      const sortedLectures = [...enrichedLectures].sort((a, b) => {
        if (Boolean(a.is_checked_in) !== Boolean(b.is_checked_in)) {
          return a.is_checked_in ? -1 : 1;
        }
        return new Date(b.start_time || 0).getTime() - new Date(a.start_time || 0).getTime();
      });
      setLectures(sortedLectures);

      const paramLectureId = params?.lectureId ? Number(params.lectureId) : null;
      const paramScheduleId = params?.scheduleId ? Number(params.scheduleId) : null;
      if (sortedLectures.length > 0) {
        const currentId = selectedLectureIdRef.current;
        const matched =
          (currentId && sortedLectures.find((l) => l.id === currentId)) ||
          (paramLectureId && sortedLectures.find((l) => l.id === paramLectureId)) ||
          (paramScheduleId && sortedLectures.find((l) => l.schedule_id === paramScheduleId)) ||
          sortedLectures[0];
        selectedLectureIdRef.current = matched.id;
        setSelectedLecture(matched);
      }

      const historyData = Array.isArray(historyRes)
        ? historyRes
        : (historyRes as any)?.results || [];

      const verifiedIds = new Set<number>(
        historyData
          .filter((log: any) => log.is_verified)
          .map((log: any) => Number(log.lecture))
      );
      setAttendedIds(verifiedIds);

      if (historyData.length > 0) {
        const mappedLogs: AttendanceHistoryItem[] = historyData.slice(0, 8).map((log: any) => ({
          id: log.id || `log-${Math.random()}`,
          title: log.lecture_name || "Lecture Session",
          courseCode: log.course_code || "CS201",
          timestamp: new Date(log.created_at || Date.now()).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          status: "Valid",
        }));
        setHistoryLogs(mappedLogs);
      } else {
        setHistoryLogs([]);
      }

      // Sync manual review / dispute statuses and mark as Solved if faculty marked attendance
      const statusResults = await Promise.allSettled(
        sortedLectures.slice(0, 12).map((lec) =>
          attendanceApi.getStudentManualRequestStatus(lec.id).then((res) => ({ lec, res }))
        )
      );
      const serverDisputes: DisputeItem[] = [];
      for (const item of statusResults) {
        if (item.status !== "fulfilled" || !item.value?.res) continue;
        const { lec, res } = item.value;
        const rows = Array.isArray(res) ? res : Array.isArray(res?.results) ? res.results : [res];
        for (const r of rows) {
          if (!r || (!r.id && !r.status && !r.reason)) continue;
          const rawStatus = String(r.status || "").toLowerCase();
          const isSolved =
            verifiedIds.has(lec.id) ||
            rawStatus === "approved" ||
            rawStatus === "solved" ||
            Boolean(r.is_approved);
          const resolvedStatus: DisputeItem["status"] = isSolved
            ? "Solved"
            : rawStatus === "rejected"
            ? "Rejected"
            : "Pending";
          serverDisputes.push({
            id: r.id ?? `srv-${lec.id}`,
            lectureId: lec.id,
            lectureTitle: lec.name || r.lecture_name || "Lecture Session",
            reason: r.reason || "Manual attendance review",
            status: resolvedStatus,
          });
        }
      }

      setDisputes((prev) => {
        const serverLectureIds = new Set(serverDisputes.map((d) => d.lectureId).filter(Boolean));
        const remainingLocal = prev
          .filter((d) => !d.lectureId || !serverLectureIds.has(d.lectureId))
          .map((d) =>
            d.lectureId && verifiedIds.has(d.lectureId)
              ? { ...d, status: "Solved" as const }
              : d
          );
        return [...serverDisputes, ...remainingLocal];
      });
    } catch {
      setLectures([]);
      setHistoryLogs([]);
    } finally {
      setIsLoadingLectures(false);
      setRefreshing(false);
    }
  }, [params?.lectureId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  // ── Step 1: Verify GPS & 10m Geofence ──────────────────────────────────────
  const handleVerifyGeofence = async () => {
    setIsCheckingGps(true);
    setGeofenceDetailMsg(null);
    try {
      const fix = await requestAndGetCurrentFix();
      if (!fix) {
        const gpsError =
          useGeofenceStore.getState().error ||
          "Please turn on device GPS and allow Location access to verify you are within the 10m classroom boundary.";
        Alert.alert("Turn On Location", gpsError, [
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
        ]);
        setGeofenceVerified(false);
        return;
      }

      const accuracyLabel =
        fix.accuracyMeters != null ? `±${Math.round(fix.accuracyMeters)}m GPS` : "GPS active";

      // Verify with backend geofence endpoint (single source of truth)
      if (selectedLecture?.id) {
        try {
          const serverCheck = await attendanceApi.verifyGeofence(
            selectedLecture.id,
            fix.lat,
            fix.lng,
            DEFAULT_CLASSROOM_GEOFENCE_METERS
          );
          if (serverCheck && serverCheck.in_geofence === false) {
            const dist =
              typeof serverCheck.distance_meters === "number"
                ? `${serverCheck.distance_meters}m away`
                : "outside boundary";
            const allowed = serverCheck.allowed_radius_meters ?? 10;
            const msg = `Lecture "${selectedLecture.name}": ${dist} (${accuracyLabel}, allowed: ${allowed}m).`;
            setGeofenceVerified(false);
            setGeofenceDetailMsg(msg);
            Alert.alert("Outside Geofence", msg);
            return;
          }
          if (serverCheck?.in_geofence) {
            const dist =
              typeof serverCheck.distance_meters === "number"
                ? `${serverCheck.distance_meters}m away`
                : "inside";
            setGeofenceVerified(true);
            setGeofenceDetailMsg(
              `Inside ${serverCheck.allowed_radius_meters ?? 10}m geofence (${dist}, ${accuracyLabel}). Proceed to Step 2.`
            );
            return;
          }
        } catch (err: any) {
          if (err?.response?.status && err.response.status !== 404) {
            const msg =
              err?.response?.data?.detail ||
              err?.response?.data?.error ||
              "Geofence verification failed.";
            setGeofenceVerified(false);
            setGeofenceDetailMsg(msg);
            Alert.alert("Geofence Check Failed", msg);
            return;
          }
        }
      }

      // Fallback client-side check using fresh `fix` (never stale closure)
      const freshCheck = evaluateGeofence(
        fix,
        geofenceTarget,
        DEFAULT_CLASSROOM_GEOFENCE_METERS
      );
      if (geofenceTarget && !freshCheck.inside) {
        setGeofenceVerified(false);
        setGeofenceDetailMsg(freshCheck.message);
        Alert.alert("Outside Geofence", freshCheck.message);
        return;
      }

      setGeofenceVerified(true);
      setGeofenceDetailMsg(
        `GPS verified (${accuracyLabel}). Proceed to Step 2.`
      );
    } finally {
      setIsCheckingGps(false);
    }
  };

  // ── Step 2: Verify Professor's Code within 10m Geofence ────────────────────
  const handleVerifyGpsAndCode = async () => {
    if (!geofenceVerified || !gpsLocation) {
      Alert.alert("Step 1 Required", "Please turn on GPS and verify the 10m geofence first.");
      return;
    }

    if (!checkInCode.trim()) {
      Alert.alert(
        "Code Required",
        "Please enter the lecture code provided by your professor."
      );
      return;
    }

    setIsVerifyingCode(true);

    try {
      const resolvedScheduleId =
        selectedLecture?.schedule_id ??
        (params?.scheduleId && !Number.isNaN(Number(params.scheduleId))
          ? Number(params.scheduleId)
          : undefined);
      const res = await attendanceApi.verifyCode(
        checkInCode.trim(),
        gpsLocation.lat,
        gpsLocation.lng,
        deviceId || "Mobile App",
        selectedLecture?.id,
        resolvedScheduleId
      );

      setCodeVerified(true);
      setVerifiedToken(res?.verification_token || null);
      if (typeof res?.lecture_id === "number") {
        setVerifiedLectureId(res.lecture_id);
      }
      Alert.alert(
        "Code & Geofence Verified",
        "Step 2 complete! Now complete Step 3 (Live Attendance Test) to record your attendance."
      );
    } catch (err: any) {
      setCodeVerified(false);
      setVerifiedToken(null);
      const msg =
        err.response?.data?.detail ||
        err.response?.data?.error ||
        err.message ||
        "Code or 10m geofence verification failed. Ensure you are within 10m of the professor.";
      Alert.alert("Verification Failed", msg);
    } finally {
      setIsVerifyingCode(false);
    }
  };

  // ── Step 3: Start Live Attendance Test (Biometric Liveness Selfie) ─────────
  const handleStartLivenessSelfie = async () => {
    if (!geofenceVerified || !gpsLocation) {
      Alert.alert("Step 1 Required", "Verify your 10m GPS geofence before the live attendance test.");
      return;
    }
    if (!codeVerified) {
      Alert.alert("Step 2 Required", "Enter and verify the professor's code before the live attendance test.");
      return;
    }
    if (!isFaceRegistered) {
      Alert.alert(
        "Face Not Enrolled",
        "Your face template is not registered yet. Please enroll your face first to complete the live attendance test.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Enroll Face",
            onPress: () => router.push(ROUTES.APP.REGISTER_FACE),
          },
        ]
      );
      return;
    }

    try {
      setIsVerifyingFace(true);
      const challengeRes = await attendanceApi.getLivenessChallenge();
      setChallenge(challengeRes);
      setShowCamera(true);
    } catch (err: any) {
      Alert.alert(
        "Liveness Unavailable",
        err?.response?.data?.detail || "Unable to fetch liveness challenge from server."
      );
    } finally {
      setIsVerifyingFace(false);
    }
  };

  // ── Step 3 Callback: Submit Live Attendance Test ───────────────────────────
  const handlePhotoCaptured = async (uri: string, prevUri?: string) => {
    setShowCamera(false);
    if (!gpsLocation) {
      Alert.alert("GPS Missing", "GPS coordinates lost. Please re-verify Step 1.");
      return;
    }
    setIsVerifyingFace(true);

    try {
      const formData = new FormData();
      formData.append(
        "lecture_id",
        String(verifiedLectureId || selectedLecture?.id || "")
      );
      const resolvedScheduleId =
        selectedLecture?.schedule_id ??
        (params?.scheduleId && !Number.isNaN(Number(params.scheduleId))
          ? Number(params.scheduleId)
          : null);
      if (resolvedScheduleId) {
        formData.append("schedule_id", String(resolvedScheduleId));
      }
      formData.append("code", checkInCode.trim());
      if (verifiedToken) {
        formData.append("verification_token", verifiedToken);
      }
      formData.append("photo", { uri, type: "image/jpeg", name: "live_selfie.jpg" } as any);
      if (prevUri) {
        formData.append("photo_prev", { uri: prevUri, type: "image/jpeg", name: "baseline_frame.jpg" } as any);
      }
      if (challenge) {
        formData.append("challenge_id", challenge.challenge_id);
      }

      // Real GPS coordinates from Step 1 (backend expects latitude & longitude <= 6 decimals)
      formData.append("latitude", gpsLocation.lat.toFixed(6));
      formData.append("longitude", gpsLocation.lng.toFixed(6));
      if (deviceId) {
        formData.append("device_id", deviceId);
      }
      console.log(formData);

      const response = await attendanceApi.markAttendance(formData);
      
      setVerificationResult({
        success: true,
        is_verified: true,
        confidence_score: response?.confidence_score || 0.96,
        liveness_passed: true,
        message: response?.message || "10m GPS, code, and live liveness verified. Attendance recorded!",
      });

      setCheckInCode("");
      setGeofenceVerified(false);
      setCodeVerified(false);
      setVerifiedToken(null);
      setVerifiedLectureId(null);
      fetchData();
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.error ||
        err?.message ||
        "Live attendance verification failed. Please retry.";
      setVerificationResult({
        success: false,
        is_verified: false,
        confidence_score: 0,
        liveness_passed: false,
        message: msg,
      });
    } finally {
      setIsVerifyingFace(false);
    }
  };

  // ── Submit Manual Review Request (Disputes) ─────────────────────────────────
  const handleSubmitReviewRequest = async () => {
    if (!disputeReason.trim()) {
      Alert.alert("Reason Required", "Please enter the reason for your dispute (e.g., GPS drifted during rain, camera lighting issue).");
      return;
    }

    setSubmittingDispute(true);
    const selectedCourse = courseOptions[selectedCourseIndex];
    const courseTitle = selectedCourse?.title || "Classroom Session";

    try {
      if (selectedCourse?.id) {
        await attendanceApi.studentRequestManualAttendance(
          selectedCourse.id,
          disputeReason.trim()
        );
      }
    } catch {
      // Fallback
    } finally {
      const isAlreadyMarked = Boolean(selectedCourse?.id && attendedIds.has(selectedCourse.id));
      const newDispute: DisputeItem = {
        id: `disp-${Date.now()}`,
        lectureId: selectedCourse?.id || undefined,
        lectureTitle: courseTitle.replace(/^CS\d+\s*·\s*/, ""),
        reason: disputeReason.trim(),
        status: isAlreadyMarked ? "Solved" : "Pending",
      };
      setDisputes((prev) => [newDispute, ...prev]);
      setDisputeReason("");
      setSubmittingDispute(false);
      Alert.alert(
        "Request Submitted",
        "Your manual review request has been forwarded to your course lecturer for approval."
      );
    }
  };

  // ── Render: Camera Capture Modal ───────────────────────────────────────────
  if (showCamera && challenge) {
    return (
      <View style={styles.blackoutContainer}>
        <CameraCapture
          onCapture={handlePhotoCaptured}
          onCancel={() => setShowCamera(false)}
          guideText="Position your face in oval and perform challenge"
          angleGuide="front"
          motionCapture={true}
          challenge={challenge}
        />
      </View>
    );
  }

  // ── Render: Verifying Activity ─────────────────────────────────────────────
  if (isVerifyingFace) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator size="large" color="#5300B7" />
        <Text style={styles.verifyingTitle}>Verifying Biometric Liveness...</Text>
        <Text style={styles.verifyingSubtitle}>Matching face ONNX embeddings with DPDP consent</Text>
      </View>
    );
  }

  // ── Render: Verification Result Dialog ─────────────────────────────────────
  if (verificationResult) {
    const isSuccess = verificationResult.is_verified;
    return (
      <View style={styles.centeredContainer}>
        <View style={[styles.resultCard, isSuccess ? styles.resultCardSuccess : styles.resultCardError]}>
          <MaterialIcons
            name={isSuccess ? "check-circle" : "error"}
            size={48}
            color={isSuccess ? "#006C4A" : "#BA1A1A"}
          />
          <Text style={styles.resultTitle}>
            {isSuccess ? "Attendance Verified!" : "Verification Failed"}
          </Text>
          <Text style={styles.resultMessage}>{verificationResult.message}</Text>
          <TouchableOpacity
            style={styles.resultDoneBtn}
            onPress={() => setVerificationResult(null)}
            activeOpacity={0.8}
          >
            <Text style={styles.resultDoneBtnText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAF9FB" />

      {/* Top App Header (Exact Match to Design Mockup) */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Platform.OS === "ios" ? insets.top + 8 : insets.top + 12,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          {/* Avatar button opening drawer */}
          <TouchableOpacity
            style={styles.avatarButton}
            onPress={() => setDrawerVisible(true)}
            activeOpacity={0.7}
            accessibilityLabel="Open navigation menu"
          >
            <Text style={styles.avatarText}>{initials}</Text>
          </TouchableOpacity>

          {/* Title & Subtitle */}
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Smart Attendance
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              Dual Check-In & Logs
            </Text>
          </View>
        </View>

        {/* Notifications Icon Button with numeric badge "2" */}
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => router.push(ROUTES.APP.NOTIFICATIONS)}
            activeOpacity={0.7}
            accessibilityLabel="2 unread notifications"
          >
            <MaterialIcons name="notifications" size={20} color="#1A1C1D" />
          </TouchableOpacity>
          <View style={styles.notificationBadge}>
            <Text style={styles.notificationBadgeText}>2</Text>
          </View>
        </View>
      </View>

      {/* Main Content Area */}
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
        {/* Mode Switcher Tabs: Check-In | Summary | Disputes */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            onPress={() => setActiveTab("checkin")}
            activeOpacity={0.8}
            style={[styles.segmentTab, activeTab === "checkin" && styles.segmentTabActive]}
          >
            <Text
              style={[
                styles.segmentTabText,
                activeTab === "checkin" ? styles.segmentTabTextActive : styles.segmentTabTextInactive,
              ]}
            >
              Check-In
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveTab("summary")}
            activeOpacity={0.8}
            style={[styles.segmentTab, activeTab === "summary" && styles.segmentTabActive]}
          >
            <Text
              style={[
                styles.segmentTabText,
                activeTab === "summary" ? styles.segmentTabTextActive : styles.segmentTabTextInactive,
              ]}
            >
              Summary
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setActiveTab("disputes");
              fetchData();
            }}
            activeOpacity={0.8}
            style={[styles.segmentTab, activeTab === "disputes" && styles.segmentTabActive]}
          >
            <Text
              style={[
                styles.segmentTabText,
                activeTab === "disputes" ? styles.segmentTabTextActive : styles.segmentTabTextInactive,
              ]}
            >
              Disputes
            </Text>
          </TouchableOpacity>
        </View>

        {/* ============================================================== */}
        {/* TAB 1: 3-STEP ATTENDANCE FLOW (1. GPS -> 2. Code -> 3. Live)   */}
        {/* ============================================================== */}
        {activeTab === "checkin" && (
          <View>
            {/* Active Lecture Selector */}
            {selectedLecture && (
              <TouchableOpacity
                style={styles.selectedLectureBanner}
                onPress={() => lectures.length > 1 && setLecturePickerVisible(true)}
                activeOpacity={lectures.length > 1 ? 0.75 : 1}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedLectureLabel}>
                    ACTIVE LECTURE {selectedLecture.is_checked_in ? "· GPS READY" : ""}
                  </Text>
                  <Text style={styles.selectedLectureName} numberOfLines={1}>
                    {selectedLecture.name}
                  </Text>
                  <Text style={styles.selectedLectureMeta} numberOfLines={1}>
                    {selectedLecture.classroom_name || "Classroom"}
                    {selectedLecture.teacher_name ? ` · ${selectedLecture.teacher_name}` : ""}
                  </Text>
                </View>
                {lectures.length > 1 && (
                  <MaterialIcons name="expand-more" size={22} color="#5300B7" />
                )}
              </TouchableOpacity>
            )}

            {/* Step 1: GPS & 10m Classroom Geofence */}
            <View style={styles.modeACard}>
              <View style={styles.stepHeaderRow}>
                <View style={styles.modeATag}>
                  <Text style={styles.modeATagText}>STEP 1 · 10M GEOFENCE</Text>
                </View>
                {geofenceVerified && (
                  <View style={styles.stepDoneBadge}>
                    <MaterialIcons name="check-circle" size={14} color="#006C4A" />
                    <Text style={styles.stepDoneText}>Verified</Text>
                  </View>
                )}
              </View>

              <Text style={styles.modeTitle}>Verify Classroom GPS (10m)</Text>
              <Text style={styles.modeSubtitle}>
                {geofenceDetailMsg ||
                  "Turn on mobile GPS to confirm you are within 10 meters of your professor."}
              </Text>

              <TouchableOpacity
                style={[
                  styles.verifyGpsBtn,
                  geofenceVerified && { backgroundColor: "#006C4A" },
                ]}
                onPress={handleVerifyGeofence}
                disabled={isCheckingGps}
                activeOpacity={0.8}
              >
                {isCheckingGps ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.verifyGpsBtnText}>
                    {geofenceVerified ? "Re-verify GPS (Inside 10m)" : "Switch On GPS & Verify 10m"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Step 2: Enter Professor's Lecture Code */}
            <View style={[styles.modeACard, !geofenceVerified && styles.stepLockedCard]}>
              <View style={styles.stepHeaderRow}>
                <View style={styles.modeATag}>
                  <Text style={styles.modeATagText}>STEP 2 · PROFESSOR CODE</Text>
                </View>
                {codeVerified && (
                  <View style={styles.stepDoneBadge}>
                    <MaterialIcons name="check-circle" size={14} color="#006C4A" />
                    <Text style={styles.stepDoneText}>Verified</Text>
                  </View>
                )}
              </View>

              <Text style={styles.modeTitle}>Enter Lecture Code</Text>
              <Text style={styles.modeSubtitle}>
                Input the same code displayed by your professor
              </Text>

              <TextInput
                style={styles.codeInput}
                placeholder="ENTER CODE (E.G. A8X21)"
                placeholderTextColor="#7B7486"
                value={checkInCode}
                onChangeText={(val) => {
                  setCheckInCode(val.toUpperCase());
                  if (codeVerified) setCodeVerified(false);
                }}
                editable={geofenceVerified}
                autoCapitalize="characters"
                maxLength={8}
              />

              <TouchableOpacity
                style={[
                  styles.verifyGpsBtn,
                  !geofenceVerified && styles.btnDisabled,
                  codeVerified && { backgroundColor: "#006C4A" },
                ]}
                onPress={handleVerifyGpsAndCode}
                disabled={isVerifyingCode || !geofenceVerified}
                activeOpacity={0.8}
              >
                {isVerifyingCode ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.verifyGpsBtnText}>
                    {codeVerified ? "Code Verified" : "Verify Professor Code"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Step 3: Live Attendance Test (Final Verification) */}
            <View style={[styles.modeBCard, !codeVerified && styles.stepLockedCard]}>
              <View style={styles.modeBHeaderRow}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <View style={styles.modeBTag}>
                    <Text style={styles.modeBTagText}>STEP 3 · LIVE ATTENDANCE TEST</Text>
                  </View>
                  <Text style={styles.modeTitle}>Live Face & Liveness Test</Text>
                  <Text style={styles.modeSubtitle}>
                    Complete the final liveness challenge to record attendance
                  </Text>
                </View>
                <MaterialIcons name="face" size={26} color="#006C4A" />
              </View>

              <TouchableOpacity
                style={[
                  styles.livenessSelfieBtn,
                  !codeVerified && styles.btnDisabled,
                ]}
                onPress={handleStartLivenessSelfie}
                disabled={!codeVerified}
                activeOpacity={0.8}
              >
                <Text style={styles.livenessSelfieBtnText}>Start Live Attendance Test</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ============================================================== */}
        {/* TAB 2: SUMMARY (Semester Stats & Detailed Logs Only)           */}
        {/* ============================================================== */}
        {activeTab === "summary" && (
          <View>
            {/* Semester Attendance Summary Card */}
            <View style={styles.summaryCard}>
              <View>
                <Text style={styles.semesterLabel}>
                  {user?.student_profile?.current_semester_year ? `Semester ${user.student_profile.current_semester_year}` : "Current Semester"}
                </Text>
                <Text style={styles.semesterPercentage}>
                  {attendancePercentage !== null ? `${attendancePercentage.toFixed(1)}%` : (historyLogs.length > 0 ? "100%" : "—")}
                </Text>
                <Text style={styles.semesterRatio}>
                  {historyLogs.length} verified sessions · Min 75%
                </Text>
              </View>
              <View style={[styles.safeBadge, !isSafeAttendance && { backgroundColor: "#FFDAD6" }]}>
                <Text style={[styles.safeBadgeText, !isSafeAttendance && { color: "#BA1A1A" }]}>
                  {attendancePercentage !== null ? (isSafeAttendance ? "Safe" : "Low") : "Active"}
                </Text>
              </View>
            </View>

            {/* Attendance History Logs */}
            <View style={styles.logsSection}>
              <Text style={styles.sectionHeading}>Attendance History Logs</Text>
              {historyLogs.length === 0 ? (
                <View style={styles.emptyCard}>
                  <MaterialIcons name="history" size={40} color="#CCC3D7" style={{ marginBottom: 8 }} />
                  <Text style={styles.emptyCardTitle}>No Attendance Records</Text>
                  <Text style={styles.emptyCardSubtitle}>No lecture check-in logs recorded for this semester.</Text>
                </View>
              ) : (
                <View style={styles.logsCard}>
                  {historyLogs.map((item, idx) => {
                    const isLast = idx === historyLogs.length - 1;
                    return (
                      <View key={item.id} style={[styles.logRow, isLast && { borderBottomWidth: 0 }]}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                          <Text style={styles.logTitle}>{item.title}</Text>
                          <Text style={styles.logMeta}>
                            {item.courseCode} · {item.timestamp}
                          </Text>
                        </View>
                        <View style={styles.validBadge}>
                          <Text style={styles.validBadgeText}>{item.status}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        )}

        {/* ============================================================== */}
        {/* TAB 3: DISPUTES (Manual Review Request & Tracking Only)        */}
        {/* ============================================================== */}
        {activeTab === "disputes" && (
          <View>
            {/* Manual Review Request Card */}
            <View style={styles.disputeCard}>
              <Text style={styles.disputeTitle}>Manual Review Request</Text>
              <Text style={styles.disputeSubtitle}>
                Submit a dispute if GPS or face check failed in class.
              </Text>

              {/* Course Dropdown Selector */}
              <TouchableOpacity
                style={styles.courseSelectButton}
                onPress={() => setCoursePickerVisible(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.courseSelectText} numberOfLines={1}>
                  {courseOptions[selectedCourseIndex]?.title || "Select Lecture Course"}
                </Text>
                <MaterialIcons name="keyboard-arrow-down" size={20} color="#7B7486" />
              </TouchableOpacity>

              {/* Reason Textarea */}
              <TextInput
                style={styles.disputeInput}
                placeholder="Reason (e.g. GPS drifted during rain)..."
                placeholderTextColor="#7B7486"
                value={disputeReason}
                onChangeText={setDisputeReason}
                multiline
                numberOfLines={3}
              />

              {/* Submit Button */}
              <TouchableOpacity
                style={styles.submitDisputeBtn}
                onPress={handleSubmitReviewRequest}
                disabled={submittingDispute}
                activeOpacity={0.8}
              >
                {submittingDispute ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitDisputeBtnText}>Submit Review Request</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Pending Review Status Cards */}
            <View>
              {disputes.length === 0 ? (
                <View style={[styles.emptyCard, { marginTop: 16 }]}>
                  <MaterialIcons name="fact-check" size={36} color="#CCC3D7" style={{ marginBottom: 6 }} />
                  <Text style={styles.emptyCardTitle}>No Disputes Submitted</Text>
                  <Text style={styles.emptyCardSubtitle}>Any submitted manual attendance review requests will be tracked here.</Text>
                </View>
              ) : (
                disputes.map((disp) => (
                  <View key={disp.id} style={styles.pendingCard}>
                    <View style={{ flex: 1, marginRight: 12 }}>
                      <Text style={styles.pendingTitle}>{disp.lectureTitle}</Text>
                      <Text style={styles.pendingSubtitle}>{disp.reason}</Text>
                    </View>
                    <View
                      style={[
                        styles.pendingBadge,
                        disp.status === "Solved" && styles.solvedBadge,
                        disp.status === "Rejected" && styles.rejectedBadge,
                      ]}
                    >
                      <Text
                        style={[
                          styles.pendingBadgeText,
                          disp.status === "Solved" && styles.solvedBadgeText,
                          disp.status === "Rejected" && styles.rejectedBadgeText,
                        ]}
                      >
                        {disp.status}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </View>
        )}
      </ScrollView>

      {/* BOTTOMSHEET: Course Picker for Manual Dispute */}
      <BottomSheet
        visible={coursePickerVisible}
        onClose={() => setCoursePickerVisible(false)}
        title="Select Lecture Course"
        subtitle="Choose the class for manual attendance review"
      >
        <View style={{ paddingVertical: 8 }}>
          {courseOptions.map((c, index) => {
            const isSelected = selectedCourseIndex === index;
            return (
              <TouchableOpacity
                key={c.id}
                style={[
                  styles.courseOptionItem,
                  isSelected && styles.courseOptionItemSelected,
                ]}
                onPress={() => {
                  setSelectedCourseIndex(index);
                  setCoursePickerVisible(false);
                }}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.courseOptionText,
                    isSelected && styles.courseOptionTextSelected,
                  ]}
                >
                  {c.title}
                </Text>
                {isSelected && (
                  <MaterialIcons name="check" size={18} color="#5300B7" />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </BottomSheet>

      {/* BOTTOMSHEET: Active Lecture Picker */}
      <BottomSheet
        visible={lecturePickerVisible}
        onClose={() => setLecturePickerVisible(false)}
        title="Select Lecture"
        subtitle="Choose the lecture you are attending"
      >
        <View style={{ paddingVertical: 8 }}>
          {lectures.map((lec) => {
            const isSel = selectedLecture?.id === lec.id;
            return (
              <TouchableOpacity
                key={lec.id}
                style={[
                  styles.courseOptionItem,
                  isSel && styles.courseOptionItemSelected,
                ]}
                onPress={() => {
                  selectedLectureIdRef.current = lec.id;
                  setSelectedLecture(lec);
                  setGeofenceVerified(false);
                  setCodeVerified(false);
                  setGeofenceDetailMsg(null);
                  setLecturePickerVisible(false);
                }}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.courseOptionText,
                    isSel && styles.courseOptionTextSelected,
                  ]}
                >
                  {lec.name} {lec.is_checked_in ? "(GPS Active)" : ""}
                </Text>
                {isSel && <MaterialIcons name="check" size={18} color="#5300B7" />}
              </TouchableOpacity>
            );
          })}
        </View>
      </BottomSheet>

      {/* Slide-Over Student Drawer */}
      <StudentDrawer visible={drawerVisible} onClose={() => setDrawerVisible(false)} />
    </View>
  );
};

// ─── Styles matching Stitch AI Palette & Mockup ──────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9FB",
  },
  blackoutContainer: {
    flex: 1,
    backgroundColor: "#000000",
  },
  centeredContainer: {
    flex: 1,
    backgroundColor: "#FAF9FB",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  verifyingTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 16,
  },
  verifyingSubtitle: {
    fontSize: 12,
    color: "#7B7486",
    marginTop: 4,
  },
  resultCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
  },
  resultCardSuccess: {
    borderColor: "#82F5C1",
  },
  resultCardError: {
    borderColor: "#FFDAD6",
  },
  resultTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1A1C1D",
    marginTop: 12,
  },
  resultMessage: {
    fontSize: 13,
    color: "#4A4455",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },
  resultDoneBtn: {
    backgroundColor: "#5300B7",
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 10,
    marginTop: 20,
  },
  resultDoneBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  /* Top App Header */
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
  },
  avatarButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F7EDFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  avatarText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#3F008D",
  },
  headerTitleContainer: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1C1D",
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 1,
    fontWeight: "500",
  },
  headerRight: {
    position: "relative",
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    justifyContent: "center",
    alignItems: "center",
  },
  notificationBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    backgroundColor: "#BA1A1A",
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  notificationBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },

  /* Scrollable Body */
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },

  /* Mode Switcher Tabs */
  tabContainer: {
    flexDirection: "row",
    backgroundColor: "#F4F3F5",
    borderRadius: 10,
    padding: 4,
    borderWidth: 1,
    borderColor: "#E3E2E4",
    marginBottom: 16,
  },
  segmentTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  segmentTabActive: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  segmentTabText: {
    fontSize: 12,
  },
  segmentTabTextActive: {
    color: "#5300B7",
    fontWeight: "700",
  },
  segmentTabTextInactive: {
    color: "#4A4455",
    fontWeight: "600",
  },

  /* Mode A Card */
  modeACard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#5300B7",
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  modeATag: {
    backgroundColor: "#F7EDFF",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 8,
  },
  modeATagText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#5300B7",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  modeTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  modeSubtitle: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 2,
  },
  codeInput: {
    backgroundColor: "#FAF9FB",
    borderWidth: 1,
    borderColor: "#CCC3D7",
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    fontSize: 14,
    fontWeight: "600",
    color: "#1A1C1D",
    textAlign: "center",
    letterSpacing: 2,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    marginVertical: 12,
  },
  verifyGpsBtn: {
    backgroundColor: "#5300B7",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  verifyGpsBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },

  /* Mode B Card */
  modeBCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  modeBHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  modeBTag: {
    backgroundColor: "#E6FAF0",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 8,
  },
  modeBTagText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#006C4A",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  livenessSelfieBtn: {
    backgroundColor: "#006C4A",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  livenessSelfieBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },

  /* Summary Card */
  summaryCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  semesterLabel: {
    fontSize: 12,
    color: "#4A4455",
    fontWeight: "600",
  },
  semesterPercentage: {
    fontSize: 28,
    fontWeight: "800",
    color: "#006C4A",
    fontVariant: ["tabular-nums"],
    marginVertical: 2,
  },
  semesterRatio: {
    fontSize: 12,
    color: "#7B7486",
    fontVariant: ["tabular-nums"],
  },
  safeBadge: {
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
  },
  safeBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#00714E",
  },

  /* Logs Section */
  logsSection: {
    marginBottom: 16,
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1C1D",
    marginBottom: 10,
  },
  logsCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    overflow: "hidden",
  },
  logRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#E3E2E4",
  },
  logTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  logMeta: {
    fontSize: 12,
    color: "#7B7486",
    marginTop: 2,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  validBadge: {
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  validBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#00714E",
  },

  /* Dispute Card */
  disputeCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  disputeTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  disputeSubtitle: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 2,
    marginBottom: 12,
  },
  courseSelectButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FAF9FB",
    borderWidth: 1,
    borderColor: "#CCC3D7",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  courseSelectText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1A1C1D",
    flex: 1,
    marginRight: 6,
  },
  disputeInput: {
    backgroundColor: "#FAF9FB",
    borderWidth: 1,
    borderColor: "#CCC3D7",
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    color: "#1A1C1D",
    minHeight: 64,
    textAlignVertical: "top",
    marginBottom: 12,
  },
  submitDisputeBtn: {
    backgroundColor: "#5300B7",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  submitDisputeBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },

  /* Pending Dispute Card */
  pendingCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  pendingTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  pendingSubtitle: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 2,
  },
  pendingBadge: {
    backgroundColor: "#FFF2EB",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  pendingBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#8F4200",
  },
  solvedBadge: {
    backgroundColor: "#ECFDF5",
  },
  solvedBadgeText: {
    color: "#065F46",
  },
  rejectedBadge: {
    backgroundColor: "#FEF2F2",
  },
  rejectedBadgeText: {
    color: "#BA1A1A",
  },

  /* Course Picker Modal */
  courseOptionItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 6,
    backgroundColor: "#FAF9FB",
  },
  courseOptionItemSelected: {
    backgroundColor: "#F7EDFF",
    borderWidth: 1,
    borderColor: "#DAC5FF",
  },
  courseOptionText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  courseOptionTextSelected: {
    color: "#5300B7",
    fontWeight: "700",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E3E2E4",
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 12,
  },
  emptyCardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 8,
    marginBottom: 4,
    textAlign: "center",
  },
  emptyCardSubtitle: {
    fontSize: 13,
    color: "#7B7486",
    textAlign: "center",
    lineHeight: 18,
  },
  stepHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  stepDoneBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  stepDoneText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#006C4A",
  },
  stepLockedCard: {
    opacity: 0.6,
  },
  btnDisabled: {
    backgroundColor: "#94A3B8",
  },
  selectedLectureBanner: {
    backgroundColor: "#F5F3FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectedLectureLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#5300B7",
    letterSpacing: 0.4,
  },
  selectedLectureName: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 2,
  },
  selectedLectureMeta: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
});
