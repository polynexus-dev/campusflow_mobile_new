import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  FlatList,
  RefreshControl,
  Platform,
  StatusBar,
  StyleSheet,
  Linking,
  Image,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useAuthStore } from "@store/authStore";
import { ROUTES } from "@/constants/route";
import { attendanceApi } from "@/features/attendance/api/attendanceApi";
import { facultyApi } from "@/features/faculty/api/facultyApi";
import {
  DEFAULT_CLASSROOM_GEOFENCE_METERS,
  useClassroomGeofence,
} from "@/features/geofence";
import { isAuthOrPermissionError } from "@/errors/errorHandler";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { FacultyDrawer } from "@/features/faculty/components/FacultyDrawer";
import {
  getDashboardLectures,
  formatStartsIn,
} from "../utils/lectureTime";

export interface Lecture {
  id: number;
  name: string;
  subject: string;
  classroom_name?: string;
  section?: string;
  start_time: string;
  end_time: string;
  code?: string;
  status?: "pending" | "marked" | "active";
  is_substitute?: boolean;
  meeting_url?: string | null;
  meeting_provider?: string | null;
  attendance_marked_count?: number;
  total_students?: number;
}

export interface SyllabusCoverageItem {
  course_id: number;
  course_code: string;
  course_name: string;
  semester?: string;
  total_topics: number;
  completed_topics: number;
  coverage_percentage: number;
  pace_status: "Ahead" | "On Track" | "Behind";
}

export interface PendingCategory {
  id: string;
  title: string;
  count: number;
  unit: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  color: string;
  bgColor: string;
  route: string;
  onPress?: () => void;
}

export const LecturerDashboardScreen: React.FC = () => {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Core Data States (Strictly Data-Driven)
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [syllabusList, setSyllabusList] = useState<SyllabusCoverageItem[]>([]);
  const [deviceResetRequests, setDeviceResetRequests] = useState<any[]>([]);

  // Pending Actions Counts
  const [attendanceDisputesCount, setAttendanceDisputesCount] = useState<number>(0);
  const [ungradedAssignmentsCount, setUngradedAssignmentsCount] = useState<number>(0);
  const [deviceResetsCount, setDeviceResetsCount] = useState<number>(0);
  const [revaluationsCount, setRevaluationsCount] = useState<number>(0);
  const [clearanceInboxCount, setClearanceInboxCount] = useState<number>(0);
  const [leaveApprovalsCount, setLeaveApprovalsCount] = useState<number>(0);

  // UI Interactive States
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [deviceResetsModalVisible, setDeviceResetsModalVisible] = useState(false);
  const [heroCheckInCode, setHeroCheckInCode] = useState<string>("");
  const [codeGenerating, setCodeGenerating] = useState(false);
  const [gpsAnchoredLectureId, setGpsAnchoredLectureId] = useState<number | null>(null);
  const [windowActiveLectureId, setWindowActiveLectureId] = useState<number | null>(null);
  const [startingWindow, setStartingWindow] = useState(false);
  const [actionLoading, setActionLoading] = useState<Record<number, boolean>>({});
  const [avatarError, setAvatarError] = useState(false);

  const {
    location: facultyGpsLocation,
    requestAndGetCurrentFix,
  } = useClassroomGeofence(null, DEFAULT_CLASSROOM_GEOFENCE_METERS);

  const formatTimeStr = (timeStr: string) => {
    if (!timeStr) return "";
    if (timeStr.includes(":") && timeStr.length <= 5) return timeStr;
    try {
      let normalized = timeStr;
      if (timeStr.endsWith("+00:00")) normalized = timeStr.slice(0, -6) + "Z";
      const date = new Date(normalized);
      if (isNaN(date.getTime())) return timeStr;
      const hours = date.getHours().toString().padStart(2, "0");
      const minutes = date.getMinutes().toString().padStart(2, "0");
      return `${hours}:${minutes}`;
    } catch {
      return timeStr;
    }
  };

  const getFormattedDate = () => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const d = new Date();
    return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
  };

  // Master Data Fetcher
  const fetchAllDashboardData = useCallback(async () => {
    setLoadError(null);
    try {
      // 1. Fetch Today's Schedule
      let activeLectureId: number | undefined;
      try {
        const todaySchedule = await facultyApi.getTodaySchedule();
        if (todaySchedule?.periods && Array.isArray(todaySchedule.periods) && todaySchedule.periods.length > 0) {
          const mapped: Lecture[] = todaySchedule.periods.map((p) => ({
            id: p.id,
            name: p.name || p.subject || "Lecture",
            subject: p.subject || p.name || "COURSE",
            classroom_name: p.classroom_name || p.classroom || "Room 101",
            section: "Sem 3 · Sec A",
            start_time: p.start_time,
            end_time: p.end_time,
            code: p.code || "",
            status: p.attendance_pending ? "pending" : "marked",
            meeting_url: p.meeting_url,
            meeting_provider: p.meeting_provider,
            attendance_marked_count: p.attendance_marked_count,
          }));
          setLectures(mapped);
          activeLectureId = mapped[0]?.id;
          if (mapped[0]?.code) {
            setHeroCheckInCode(mapped[0].code);
          }
          if (activeLectureId) {
            try {
              const liveStatus = await facultyApi.getLiveAttendanceStatus(activeLectureId);
              if (liveStatus?.code) setHeroCheckInCode(liveStatus.code);
              if (liveStatus?.is_checked_in) setGpsAnchoredLectureId(activeLectureId);
              if (liveStatus?.session_active) setWindowActiveLectureId(activeLectureId);
            } catch {}
          }
        } else {
          setLectures([]);
        }
      } catch {
        setLectures([]);
      }

      // 2. Fetch Notifications Unread Count
      try {
        const unread = await facultyApi.getUnreadNotificationsCount();
        if (typeof unread === "number") setUnreadCount(unread);
      } catch {}

      // 3. Fetch Pending Actions in Parallel
      try {
        const [disputes, assignments, resets, revaluations, clearance, leaveApprovals, resetsList] = await Promise.allSettled([
          facultyApi.getPendingAttendanceRequests(activeLectureId),
          facultyApi.getAssignments(),
          facultyApi.getPendingDeviceResetsCount(),
          facultyApi.getPendingRevaluationsCount(),
          facultyApi.getClearanceInboxSummary(),
          facultyApi.getLeaveApprovals(),
          facultyApi.getDeviceResets(),
        ]);

        if (disputes.status === "fulfilled" && Array.isArray(disputes.value)) {
          setAttendanceDisputesCount(disputes.value.length);
        }
        if (assignments.status === "fulfilled" && Array.isArray(assignments.value)) {
          const pendingSubmissions = assignments.value.reduce(
            (acc: number, curr: any) => acc + (curr.pending_grading_count || curr.submissions_count || 0),
            0
          );
          setUngradedAssignmentsCount(pendingSubmissions);
        }
        if (resets.status === "fulfilled" && typeof resets.value === "number") {
          setDeviceResetsCount(resets.value);
        }
        if (revaluations.status === "fulfilled" && typeof revaluations.value === "number") {
          setRevaluationsCount(revaluations.value);
        }
        if (clearance.status === "fulfilled" && typeof clearance.value?.pending_count === "number") {
          setClearanceInboxCount(clearance.value.pending_count);
        }
        if (leaveApprovals.status === "fulfilled" && Array.isArray(leaveApprovals.value)) {
          const pendingApprovals = leaveApprovals.value.filter(
            (r) => r.can_act && (r.status || "").toLowerCase() === "pending"
          ).length;
          setLeaveApprovalsCount(pendingApprovals);
        }
        if (resetsList.status === "fulfilled" && Array.isArray(resetsList.value)) {
          setDeviceResetRequests(resetsList.value);
          if (resetsList.value.length > 0) {
            setDeviceResetsCount(resetsList.value.length);
          }
        }
      } catch {}

      // 4. Fetch Syllabus Coverage Summary
      try {
        const syllabusData = await facultyApi.getSyllabusCoverageSummary();
        if (Array.isArray(syllabusData) && syllabusData.length > 0) {
          setSyllabusList(syllabusData);
        }
      } catch {}
    } catch (err) {
      if (!isAuthOrPermissionError(err)) {
        setLoadError("Unable to refresh some dashboard data.");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAllDashboardData();
  }, [fetchAllDashboardData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchAllDashboardData();
  };

  // Step 0: Anchor 10m GPS (if not yet set) & Start Attendance Window (10 minutes)
  const handleStartAttendanceWindow = async (lectureId: number) => {
    setStartingWindow(true);
    try {
      if (gpsAnchoredLectureId !== lectureId) {
        const fix = await requestAndGetCurrentFix();
        if (!fix) {
          Alert.alert(
            "GPS Required",
            "Please enable Location Services and grant permission to set the 10m classroom geofence before starting the attendance window."
          );
          return;
        }
        await facultyApi.lecturerCheckIn(
          lectureId,
          fix.lat,
          fix.lng,
          DEFAULT_CLASSROOM_GEOFENCE_METERS
        );
        setGpsAnchoredLectureId(lectureId);
      }

      await attendanceApi.lecturerStartAttendance(lectureId, 10);
      setWindowActiveLectureId(lectureId);
      syncHeroLiveStatus(lectureId);
      Alert.alert(
        "Attendance Window Started",
        "10m classroom GPS is live and the 10-minute attendance window is now open. Tap the reload icon to generate the projector code."
      );
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.detail ||
        err?.message ||
        "Unable to start attendance window.";
      Alert.alert("Start Window Failed", msg);
    } finally {
      setStartingWindow(false);
    }
  };

  // Step 1: Switch on Mobile GPS (10m Geofence)
  const handleCheckIn = async (lectureId: number) => {
    setActionLoading((prev) => ({ ...prev, [lectureId]: true }));
    try {
      const fix = await requestAndGetCurrentFix();
      if (!fix) {
        Alert.alert(
          "GPS Required",
          "Please enable Location Services and grant permission to set the 10m classroom geofence."
        );
        return null;
      }

      await facultyApi.lecturerCheckIn(
        lectureId,
        fix.lat,
        fix.lng,
        DEFAULT_CLASSROOM_GEOFENCE_METERS
      );

      setGpsAnchoredLectureId(lectureId);
      setLectures((prev) =>
        prev.map((l) => (l.id === lectureId ? { ...l, status: "active" } : l))
      );
      Alert.alert(
        "10m Geofence Active",
        `Classroom GPS anchored (±${fix.accuracyMeters != null ? Math.round(fix.accuracyMeters) : "?"}m accuracy). Now generate the attendance code.`
      );
      return fix;
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.detail ||
        err?.message ||
        "Failed to anchor classroom GPS.";
      Alert.alert("GPS Check-In Error", msg);
      return null;
    } finally {
      setActionLoading((prev) => ({ ...prev, [lectureId]: false }));
    }
  };

  // Step 2: Generate Code & Start Attendance Window
  const handleGenerateCode = async (lectureId: number) => {
    setCodeGenerating(true);
    try {
      let gpsFix = facultyGpsLocation;
      if (!gpsFix || gpsAnchoredLectureId !== lectureId) {
        gpsFix = await handleCheckIn(lectureId);
        if (!gpsFix) return;
      }

      const res = await facultyApi.generateLectureCode(lectureId, {
        latitude: gpsFix.lat,
        longitude: gpsFix.lng,
        geofence_radius_m: DEFAULT_CLASSROOM_GEOFENCE_METERS,
      });

      if (res?.code) {
        setHeroCheckInCode(res.code);
        Alert.alert(
          "Attendance Code Ready",
          `Code: ${res.code}\nStudents within ${DEFAULT_CLASSROOM_GEOFENCE_METERS}m can now verify GPS, enter this code, and complete live attendance.`
        );
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.detail ||
        err?.message ||
        "Unable to generate attendance code.";
      Alert.alert("Code Generation Failed", msg);
    } finally {
      setCodeGenerating(false);
    }
  };

  // Profile data
  const displayName =
    user?.first_name || user?.last_name
      ? `Dr. ${user.first_name || ""} ${user.last_name || ""}`.trim()
      : user?.username || "Faculty Member";

  const initials =
    user?.first_name && user?.last_name
      ? `${user.first_name[0]}${user.last_name[0]}`.toUpperCase()
      : (user?.username?.slice(0, 2) || "FM").toUpperCase();

  const designation = user?.role === "Department Head" ? "Head of Department" : "Associate Professor";
  const deptName = user?.department || "Computer Science & Eng.";

  // Today at a Glance Computations
  const totalLecturesCount = lectures.length;
  const completedSessionsCount = lectures.filter((l) => l.status === "marked").length;
  const pendingSessionsCount = totalLecturesCount - completedSessionsCount;

  // Active Pending Categories (SHOW ONLY NON-ZERO PER REQUIREMENT)
  const allPendingCategories: PendingCategory[] = [
    {
      id: "attendance_requests",
      title: "Attendance Review Disputes",
      count: attendanceDisputesCount,
      unit: "requests",
      icon: "fact-check",
      color: "#5300B7",
      bgColor: "#F7EDFF",
      route: ROUTES.FACULTY.ATTENDANCE,
    },
    {
      id: "assignment_grading",
      title: "Ungraded Submissions",
      count: ungradedAssignmentsCount,
      unit: "to grade",
      icon: "assignment-turned-in",
      color: "#8F4200",
      bgColor: "#FFF2EB",
      route: ROUTES.FACULTY.ASSIGNMENTS,
    },
    {
      id: "device_resets",
      title: "Device Lock Resets",
      count: deviceResetsCount,
      unit: "requests",
      icon: "phonelink-lock",
      color: "#BA1A1A",
      bgColor: "#FFDAD6",
      route: ROUTES.FACULTY.ATTENDANCE,
      onPress: () => setDeviceResetsModalVisible(true),
    },
    {
      id: "revaluations",
      title: "Revaluation Paper Reviews",
      count: revaluationsCount,
      unit: "papers",
      icon: "grading",
      color: "#006C4A",
      bgColor: "#E6FAF0",
      route: ROUTES.FACULTY.VALUATION,
    },
    {
      id: "clearance",
      title: "No-Dues Clearance Approvals",
      count: clearanceInboxCount,
      unit: "students",
      icon: "verified",
      color: "#5300B7",
      bgColor: "#F7EDFF",
      route: ROUTES.FACULTY.CLEARANCE,
    },
    {
      id: "leave-approvals",
      title: "Leave Approvals",
      count: leaveApprovalsCount,
      unit: "pending",
      icon: "event-note",
      color: "#8F4200",
      bgColor: "#FFF2EB",
      route: ROUTES.FACULTY.LEAVE,
    },
  ];

  // Filter ONLY non-zero categories
  const activePendingCategories = allPendingCategories.filter((cat) => cat.count > 0);
  const totalPendingTasksCount = activePendingCategories.reduce((sum, cat) => sum + cat.count, 0);

  // Ongoing lectures first, then upcoming lectures for today
  const { ongoing: ongoingLectures, upcoming: upcomingLectures } =
    getDashboardLectures(lectures);
  const isNextLectureOngoing = ongoingLectures.length > 0;
  const nextLecture = ongoingLectures[0] || upcomingLectures[0] || null;
  const nextLectureStartsIn = nextLecture
    ? formatStartsIn(nextLecture.start_time)
    : null;

  // Sync live attendance-window status for the active/ongoing hero lecture
  const syncHeroLiveStatus = useCallback(async (lectureId: number) => {
    try {
      const liveStatus = await facultyApi.getLiveAttendanceStatus(lectureId);
      if (liveStatus?.code) {
        setHeroCheckInCode(liveStatus.code);
      }
      setGpsAnchoredLectureId((prev) =>
        liveStatus?.is_checked_in ? lectureId : prev === lectureId ? null : prev
      );
      setWindowActiveLectureId((prev) =>
        liveStatus?.session_active ? lectureId : prev === lectureId ? null : prev
      );
    } catch {
      // ignore polling errors
    }
  }, []);

  useEffect(() => {
    if (!nextLecture?.id) return;
    syncHeroLiveStatus(nextLecture.id);
    const timer = setInterval(() => {
      syncHeroLiveStatus(nextLecture.id);
    }, 10000);
    return () => clearInterval(timer);
  }, [nextLecture?.id, syncHeroLiveStatus]);

  const isFaceRegistered =
    user?.is_face_registered ?? user?.student_profile?.is_face_registered;
  const showFacePrompt = isFaceRegistered === false;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAF9FB" translucent={false} />

      {/* 1. FACULTY GREETING & PROFILE HEADER */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Platform.OS === "ios" ? insets.top + 6 : insets.top + 10,
            paddingBottom: 12,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          {/* Hamburger Menu Icon */}
          <TouchableOpacity
            onPress={() => setDrawerVisible(true)}
            activeOpacity={0.7}
            style={styles.iconButton}
            accessibilityLabel="Open Navigation Menu"
          >
            <MaterialIcons name="menu" size={20} color="#1A1C1D" />
          </TouchableOpacity>

          {/* Profile Avatar (Tappable to Profile) */}
          <TouchableOpacity
            onPress={() => router.push(ROUTES.FACULTY.PROFILE_STANDALONE)}
            activeOpacity={0.8}
            style={styles.avatarButton}
            accessibilityLabel="Open Faculty Profile"
          >
            {!avatarError ? (
              <Image
                source={{
                  uri: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
                }}
                style={styles.avatarPhoto}
                onError={() => setAvatarError(true)}
              />
            ) : (
              <View style={styles.avatarInitialsContainer}>
                <Text style={styles.avatarInitialsText}>{initials}</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Greeting & Designation */}
          <View style={styles.headerTitleContainer}>
            <Text style={styles.profTitle} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.profSubtitle} numberOfLines={1}>
              {designation} · {deptName.split(" ")[0]}
            </Text>
          </View>
        </View>

        {/* 8. NOTIFICATIONS ICON WITH UNREAD BADGE */}
        <View style={styles.headerRight}>
          <TouchableOpacity
            onPress={() => router.push(ROUTES.FACULTY.NOTIFICATIONS)}
            activeOpacity={0.7}
            style={styles.iconButton}
            accessibilityLabel={`Notifications, ${unreadCount} unread`}
          >
            <MaterialIcons name="notifications-none" size={22} color="#1A1C1D" />
          </TouchableOpacity>
          {unreadCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unreadCount > 99 ? "99+" : unreadCount}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Main Scroll Content */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#5300B7" />
        }
      >
        {/* Error notification banner if any */}
        {loadError && (
          <View style={styles.errorBanner}>
            <MaterialIcons name="info-outline" size={18} color="#BA1A1A" style={{ marginRight: 6 }} />
            <Text style={styles.errorBannerText}>{loadError}</Text>
            <TouchableOpacity onPress={fetchAllDashboardData} activeOpacity={0.7} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Face Registration Prompt */}
        {showFacePrompt && (
          <View style={styles.facePromptBanner}>
            <View style={styles.facePromptIconWrap}>
              <MaterialIcons name="face" size={22} color="#5300B7" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.facePromptTitle}>Register Your Face</Text>
              <Text style={styles.facePromptSubtitle}>
                Complete face registration for attendance verification.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.facePromptBtn}
              onPress={() => router.push(ROUTES.FACULTY.REGISTER_FACE)}
              activeOpacity={0.8}
            >
              <Text style={styles.facePromptBtnText}>Register</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Faculty Self Check-In Banner */}
        <TouchableOpacity
          onPress={() => router.push(ROUTES.FACULTY.SELF_ATTENDANCE)}
          activeOpacity={0.85}
          style={styles.selfAttendanceCard}
        >
          <View style={styles.selfAttendanceIcon}>
            <MaterialIcons name="verified-user" size={20} color="#5300B7" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.selfAttendanceTitle}>Mark My Attendance</Text>
            <Text style={styles.selfAttendanceSub}>
              GPS & live face check-in for faculty
            </Text>
          </View>
          <View style={styles.selfAttendanceBtn}>
            <Text style={styles.selfAttendanceBtnText}>Check In</Text>
          </View>
        </TouchableOpacity>

        {/* 2. TODAY AT A GLANCE (3 Summary Cards) */}
        <View style={styles.atAGlanceSection}>
          <Text style={styles.glanceHeaderTitle}>Today at a Glance · {getFormattedDate()}</Text>

          <View style={styles.metricsRow}>
            {/* Total Lectures */}
            <View style={styles.metricCard}>
              <Text style={styles.metricLabel}>Lectures Today</Text>
              <View style={styles.metricValueRow}>
                <Text style={styles.metricValueDark}>{totalLecturesCount}</Text>
                <Text style={styles.metricUnit}>periods</Text>
              </View>
            </View>

            {/* Attendance Completed / Pending */}
            <TouchableOpacity
              onPress={() => router.push(ROUTES.FACULTY.ATTENDANCE)}
              activeOpacity={0.7}
              style={styles.metricCard}
            >
              <Text style={styles.metricLabel}>Attendance</Text>
              <View style={styles.metricValueRow}>
                <Text style={styles.metricValueGreen}>{completedSessionsCount}</Text>
                <Text style={styles.metricUnit}>/ {totalLecturesCount} done</Text>
              </View>
            </TouchableOpacity>

            {/* Total Pending Tasks */}
            <View style={styles.metricCard}>
              <Text style={styles.metricLabel}>Pending Tasks</Text>
              <View style={styles.metricValueRow}>
                <Text style={styles.metricValueAmber}>{totalPendingTasksCount}</Text>
                <Text style={styles.metricUnit}>items</Text>
              </View>
            </View>
          </View>
        </View>

        {/* 3. NEXT LECTURE CARD */}
        {nextLecture ? (
          <View style={styles.sectionContainer}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>
                {isNextLectureOngoing ? "Ongoing Lecture" : "Upcoming Lecture"}
              </Text>
              <View style={styles.livePulseContainer}>
                <View style={styles.livePulseDot} />
                <Text style={styles.livePulseText}>
                  {isNextLectureOngoing || nextLecture.status === "active"
                    ? "Live Now"
                    : nextLectureStartsIn || "Upcoming Next"}
                </Text>
              </View>
            </View>

            <View style={styles.heroCard}>
              {/* Header: Time & Status */}
              <View style={styles.cardHeaderRow}>
                <View style={[styles.cardHeaderLeft, { flex: 1, marginRight: 8 }]}>
                  <Text style={styles.heroTime} numberOfLines={1}>
                    {formatTimeStr(nextLecture.start_time)} – {formatTimeStr(nextLecture.end_time)}
                  </Text>
                </View>

                {nextLecture.is_substitute ? (
                  <View style={styles.substitutePill}>
                    <Text style={styles.substitutePillText}>Substitute</Text>
                  </View>
                ) : (
                  <View
                    style={
                      nextLecture.status === "marked"
                        ? styles.markedPill
                        : nextLecture.status === "active"
                        ? styles.activePill
                        : styles.pendingPill
                    }
                  >
                    <Text
                      style={
                        nextLecture.status === "marked"
                          ? styles.markedPillText
                          : nextLecture.status === "active"
                          ? styles.activePillText
                          : styles.pendingPillText
                      }
                    >
                      {nextLecture.status === "marked"
                        ? "Marked"
                        : nextLecture.status === "active"
                        ? "Live Now"
                        : "Check-In Ready"}
                    </Text>
                  </View>
                )}
              </View>

              {/* Course Title, Classroom & Section */}
              <Text style={styles.heroTitle}>{nextLecture.name}</Text>
              <View style={styles.heroMetaRow}>
                <MaterialIcons name="meeting-room" size={15} color="#7B7486" style={{ marginRight: 4 }} />
                <Text style={styles.heroRoom}>{nextLecture.classroom_name}</Text>
                <Text style={styles.metaDivider}>·</Text>
                <Text style={styles.heroSection}>{nextLecture.section || "Sem 3 · Sec A"}</Text>
              </View>

              {/* Projector Code Box & GPS (only after Attendance Window is started) */}
              {windowActiveLectureId === nextLecture.id && (
                <View style={styles.codeBox}>
                  <View style={{ width: "100%" }}>
                    <Text style={styles.codeBoxTitle}>Projector Check-In Code</Text>
                    <Text style={styles.codeBoxSubtitle}>
                      {gpsAnchoredLectureId === nextLecture.id
                        ? `10m GPS active · Students enter code & pass live test`
                        : `Start 10m GPS & tap reload to generate code`}
                    </Text>
                  </View>
                  <View style={styles.codeValueRow}>
                    <View style={styles.codeBadgePill}>
                      <Text
                        style={styles.codeBoxValue}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {heroCheckInCode || "—"}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleGenerateCode(nextLecture.id)}
                      disabled={codeGenerating}
                      activeOpacity={0.8}
                      style={styles.codeReloadBtn}
                      accessibilityLabel="Generate or Reload Attendance Code"
                    >
                      {codeGenerating ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <MaterialIcons name="refresh" size={20} color="#FFFFFF" />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Prominent Action Buttons */}
              <View style={styles.actionRow}>
                {nextLecture.meeting_url ? (
                  <TouchableOpacity
                    onPress={() => nextLecture.meeting_url && Linking.openURL(nextLecture.meeting_url)}
                    activeOpacity={0.85}
                    style={styles.btnPrimary}
                  >
                    <MaterialIcons name="videocam" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                    <Text style={styles.btnPrimaryText}>Join Online Class</Text>
                  </TouchableOpacity>
                ) : windowActiveLectureId !== nextLecture.id ? (
                  <TouchableOpacity
                    onPress={() => handleStartAttendanceWindow(nextLecture.id)}
                    disabled={startingWindow}
                    activeOpacity={0.85}
                    style={styles.btnPrimary}
                  >
                    {startingWindow ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <MaterialIcons name="play-circle-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                        <Text style={styles.btnPrimaryText}>Start Attendance Window</Text>
                      </>
                    )}
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => handleCheckIn(nextLecture.id)}
                    disabled={actionLoading[nextLecture.id]}
                    activeOpacity={0.85}
                    style={[
                      styles.btnPrimary,
                      (gpsAnchoredLectureId === nextLecture.id ||
                        nextLecture.status === "active") &&
                        styles.btnGpsLive,
                    ]}
                  >
                    {actionLoading[nextLecture.id] ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <MaterialIcons
                          name={
                            gpsAnchoredLectureId === nextLecture.id ||
                            nextLecture.status === "active"
                              ? "gps-fixed"
                              : "my-location"
                          }
                          size={17}
                          color="#FFFFFF"
                          style={{ marginRight: 6 }}
                        />
                        <Text style={styles.btnPrimaryText}>
                          {gpsAnchoredLectureId === nextLecture.id ||
                          nextLecture.status === "active"
                            ? "GPS Live"
                            : "Start Live GPS"}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: ROUTES.FACULTY.ATTENDANCE,
                      params: { tab: "rollcall" },
                    })
                  }
                  activeOpacity={0.8}
                  style={styles.btnTertiary}
                  accessibilityLabel="Manual Roll Call"
                >
                  <MaterialIcons name="fact-check" size={18} color="#1A1C1D" />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.sectionContainer}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Next Lecture</Text>
            </View>
            <View style={styles.emptyPendingCard}>
              <MaterialIcons name="event-available" size={32} color="#5300B7" style={{ marginBottom: 6 }} />
              <Text style={styles.emptyPendingTitle}>No lectures scheduled for today</Text>
              <Text style={styles.emptyPendingSubtitle}>Check the timetable tab for other days.</Text>
            </View>
          </View>
        )}

        {/* 5. PENDING ACTIONS (SHOW ONLY CATEGORIES WITH PENDING ITEMS) */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Pending Actions</Text>
            {totalPendingTasksCount > 0 && (
              <View style={styles.pendingBadge}>
                <Text style={styles.pendingBadgeText}>{totalPendingTasksCount} items</Text>
              </View>
            )}
          </View>

          {activePendingCategories.length === 0 ? (
            <View style={styles.emptyPendingCard}>
              <MaterialIcons name="check-circle" size={32} color="#006C4A" style={{ marginBottom: 6 }} />
              <Text style={styles.emptyPendingTitle}>All caught up!</Text>
              <Text style={styles.emptyPendingSubtitle}>
                No pending attendance disputes, grading, or clearance approvals right now.
              </Text>
            </View>
          ) : (
            <View style={styles.pendingListContainer}>
              {activePendingCategories.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => {
                    if (item.onPress) {
                      item.onPress();
                    } else {
                      router.push(item.route as any);
                    }
                  }}
                  activeOpacity={0.7}
                  style={styles.pendingItemRow}
                >
                  <View style={[styles.pendingIconBox, { backgroundColor: item.bgColor }]}>
                    <MaterialIcons name={item.icon} size={20} color={item.color} />
                  </View>

                  <View style={styles.pendingTextCol}>
                    <Text style={styles.pendingItemTitle}>{item.title}</Text>
                    <Text style={styles.pendingItemUnit}>Requires review</Text>
                  </View>

                  <View style={styles.pendingRightWrap}>
                    <View style={styles.pendingCountPill}>
                      <Text style={styles.pendingCountPillText}>
                        {item.count} {item.unit}
                      </Text>
                    </View>
                    <MaterialIcons name="chevron-right" size={20} color="#7B7486" />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* 6. QUICK ACTIONS SHORTCUTS */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Quick Actions</Text>
            <TouchableOpacity
              onPress={() => setShowMoreActions(!showMoreActions)}
              activeOpacity={0.7}
            >
              <Text style={styles.sectionLink}>
                {showMoreActions ? "Show Less" : "More Actions →"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Primary Quick Actions (Top 4 most-used) */}
          <View style={styles.quickGrid}>
            <TouchableOpacity
              onPress={() => router.push(ROUTES.FACULTY.ATTENDANCE)}
              activeOpacity={0.75}
              style={styles.quickBtn}
            >
              <View style={[styles.quickIconCircle, { backgroundColor: "#F7EDFF" }]}>
                <MaterialIcons name="fact-check" size={24} color="#5300B7" />
              </View>
              <Text style={styles.quickLabel}>Attendance</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push(ROUTES.FACULTY.TIMETABLE)}
              activeOpacity={0.75}
              style={styles.quickBtn}
            >
              <View style={[styles.quickIconCircle, { backgroundColor: "#E6FAF0" }]}>
                <MaterialIcons name="calendar-month" size={24} color="#006C4A" />
              </View>
              <Text style={styles.quickLabel}>Timetable</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push(ROUTES.FACULTY.ASSIGNMENTS)}
              activeOpacity={0.75}
              style={styles.quickBtn}
            >
              <View style={[styles.quickIconCircle, { backgroundColor: "#FFF2EB" }]}>
                <MaterialIcons name="assignment" size={24} color="#8F4200" />
              </View>
              <Text style={styles.quickLabel}>Assignments</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push(ROUTES.FACULTY.SYLLABUS_TRACKER)}
              activeOpacity={0.75}
              style={styles.quickBtn}
            >
              <View style={[styles.quickIconCircle, { backgroundColor: "#F4F3F5" }]}>
                <MaterialIcons name="trending-up" size={24} color="#1A1C1D" />
              </View>
              <Text style={styles.quickLabel}>Syllabus</Text>
            </TouchableOpacity>
          </View>

          {/* Expanded Secondary Quick Actions */}
          {showMoreActions && (
            <View style={[styles.quickGrid, { marginTop: 12 }]}>
              <TouchableOpacity
                onPress={() => router.push(ROUTES.FACULTY.VALUATION)}
                activeOpacity={0.75}
                style={styles.quickBtn}
              >
                <View style={[styles.quickIconCircle, { backgroundColor: "#F7EDFF" }]}>
                  <MaterialIcons name="grading" size={24} color="#5300B7" />
                </View>
                <Text style={styles.quickLabel}>Valuation</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push(ROUTES.FACULTY.STUDENT_DIRECTORY)}
                activeOpacity={0.75}
                style={styles.quickBtn}
              >
                <View style={[styles.quickIconCircle, { backgroundColor: "#E6FAF0" }]}>
                  <MaterialIcons name="groups" size={24} color="#006C4A" />
                </View>
                <Text style={styles.quickLabel}>Students</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push(ROUTES.FACULTY.LEAVE)}
                activeOpacity={0.75}
                style={styles.quickBtn}
              >
                <View style={[styles.quickIconCircle, { backgroundColor: "#FFF2EB" }]}>
                  <MaterialIcons name="event-busy" size={24} color="#8F4200" />
                </View>
                <Text style={styles.quickLabel}>Apply Leave</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push(ROUTES.FACULTY.BUS_TRACKING)}
                activeOpacity={0.75}
                style={styles.quickBtn}
              >
                <View style={[styles.quickIconCircle, { backgroundColor: "#F4F3F5" }]}>
                  <MaterialIcons name="directions-bus" size={24} color="#1A1C1D" />
                </View>
                <Text style={styles.quickLabel}>Bus Tracking</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* 7. SYLLABUS PROGRESS (Subject-Wise & Pace Status) */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Syllabus Progress</Text>
            <TouchableOpacity onPress={() => router.push(ROUTES.FACULTY.SYLLABUS_TRACKER)} activeOpacity={0.7}>
              <Text style={styles.sectionLink}>Update Topics →</Text>
            </TouchableOpacity>
          </View>

          {syllabusList.length === 0 ? (
            <View style={styles.emptyPendingCard}>
              <MaterialIcons name="menu-book" size={28} color="#7B7486" style={{ marginBottom: 6 }} />
              <Text style={styles.emptyPendingSubtitle}>No syllabus course offerings found.</Text>
            </View>
          ) : (
            syllabusList.map((item) => {
              const paceColor =
                item.pace_status === "Ahead"
                  ? "#006C4A"
                  : item.pace_status === "On Track"
                  ? "#5300B7"
                  : "#BA1A1A";
              const paceBg =
                item.pace_status === "Ahead"
                  ? "#E6FAF0"
                  : item.pace_status === "On Track"
                  ? "#F7EDFF"
                  : "#FFDAD6";

              return (
                <TouchableOpacity
                  key={item.course_id}
                  onPress={() => router.push(ROUTES.FACULTY.SYLLABUS_TRACKER)}
                  activeOpacity={0.8}
                  style={styles.syllabusCard}
                >
                  <View style={styles.syllabusTopRow}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.syllabusCourseCode}>{item.course_code}</Text>
                      <Text style={styles.syllabusCourseName} numberOfLines={1}>
                        {item.course_name}
                      </Text>
                    </View>

                    <View style={[styles.pacePill, { backgroundColor: paceBg }]}>
                      <Text style={[styles.pacePillText, { color: paceColor }]}>{item.pace_status}</Text>
                    </View>
                  </View>

                  {/* Progress Bar */}
                  <View style={styles.progressBarTrack}>
                    <View
                      style={[
                        styles.progressBarFill,
                        { width: `${Math.min(item.coverage_percentage, 100)}%`, backgroundColor: paceColor },
                      ]}
                    />
                  </View>

                  <View style={styles.syllabusBottomRow}>
                    <Text style={styles.syllabusTopicsText}>
                      {item.completed_topics} / {item.total_topics} topics completed
                    </Text>
                    <Text style={styles.syllabusPercentText}>{item.coverage_percentage}%</Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Slide-over Sidebar Drawer */}
      <FacultyDrawer
        visible={drawerVisible}
        onClose={() => setDrawerVisible(false)}
        onOpenDeviceResets={() => setDeviceResetsModalVisible(true)}
      />

      {/* Device Lock Reset Requests Modal BottomSheet */}
      <BottomSheet
        visible={deviceResetsModalVisible}
        onClose={() => setDeviceResetsModalVisible(false)}
        title="Device Lock Reset Requests"
        maxHeight="85%"
      >
        <View style={{ paddingVertical: 12 }}>
          {deviceResetRequests.length === 0 ? (
            <View style={{ paddingVertical: 30, alignItems: "center" }}>
              <MaterialIcons name="check-circle" size={32} color="#006C4A" style={{ marginBottom: 6 }} />
              <Text style={{ fontSize: 14, fontWeight: "600", color: "#1A1C1D" }}>No pending device reset requests</Text>
            </View>
          ) : (
            <>
              <Text style={{ fontSize: 13, color: "#4A4455", marginBottom: 16 }}>
                The following students have requested authorization to register biometric login on a replacement smartphone:
              </Text>

              {deviceResetRequests.map((req) => (
                <View key={req.id} style={styles.modalResetCard}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.modalResetName}>{req.full_name || req.student_name || req.student_id}</Text>
                    <Text style={styles.modalResetId}>{req.student_id}</Text>
                    <Text style={styles.modalResetReason}>{req.reason || "Device reset requested"}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={async () => {
                      try {
                        await facultyApi.approveDeviceReset(req.id, "approve");
                        Alert.alert("Approved", `Device lock reset approved for ${req.full_name || req.student_id}`);
                        setDeviceResetRequests((prev) => prev.filter((r) => r.id !== req.id));
                        setDeviceResetsCount((prev) => Math.max(0, prev - 1));
                      } catch {
                        Alert.alert("Error", "Could not approve device reset.");
                      }
                    }}
                    activeOpacity={0.8}
                    style={styles.modalApproveBtn}
                  >
                    <Text style={styles.modalApproveBtnText}>Approve</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </>
          )}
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    backgroundColor: "#FAF9FB",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 12,
  },
  avatarButton: {
    marginRight: 12,
  },
  avatarPhoto: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#DAC5FF",
    backgroundColor: "#F7EDFF",
  },
  avatarInitialsContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#DAC5FF",
    backgroundColor: "#F7EDFF",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarInitialsText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#5300B7",
  },
  headerTitleContainer: {
    flex: 1,
  },
  headerRight: {
    position: "relative",
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  profTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1A1C1D",
    letterSpacing: -0.2,
  },
  profSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#7B7486",
    marginTop: 2,
  },
  badge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#BA1A1A",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFDAD6",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 14,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: "#BA1A1A",
    fontWeight: "500",
  },
  retryBtn: {
    backgroundColor: "#BA1A1A",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  atAGlanceSection: {
    marginBottom: 20,
  },
  glanceHeaderTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#7B7486",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  metricsRow: {
    flexDirection: "row",
    gap: 10,
  },
  metricCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 12,
    height: 78,
    justifyContent: "space-between",
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#7B7486",
  },
  metricValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
  },
  metricValueDark: {
    fontSize: 22,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  metricValueAmber: {
    fontSize: 22,
    fontWeight: "700",
    color: "#8F4200",
  },
  metricValueGreen: {
    fontSize: 22,
    fontWeight: "700",
    color: "#006C4A",
  },
  metricUnit: {
    fontSize: 10,
    fontWeight: "500",
    color: "#7B7486",
  },
  sectionContainer: {
    marginBottom: 22,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1A1C1D",
    letterSpacing: -0.3,
  },
  sectionLink: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#5300B7",
  },
  livePulseContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 5,
  },
  livePulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#5300B7",
  },
  livePulseText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#5300B7",
  },
  heroCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#5300B7",
    borderRadius: 16,
    padding: 16,
    shadowColor: "#0F172A",
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  cardHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  heroPill: {
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginRight: 8,
  },
  heroPillText: {
    color: "#5300B7",
    fontSize: 12,
    fontWeight: "700",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  heroTime: {
    color: "#7B7486",
    fontSize: 12,
    fontWeight: "500",
  },
  pendingPill: {
    backgroundColor: "#FFF2EB",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pendingPillText: {
    color: "#8F4200",
    fontSize: 11,
    fontWeight: "700",
  },
  activePill: {
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  activePillText: {
    color: "#5300B7",
    fontSize: 11,
    fontWeight: "700",
  },
  markedPill: {
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  markedPillText: {
    color: "#006C4A",
    fontSize: 11,
    fontWeight: "700",
  },
  substitutePill: {
    backgroundColor: "#FFF2EB",
    borderWidth: 1,
    borderColor: "#FFC19E",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  substitutePillText: {
    color: "#8F4200",
    fontSize: 10,
    fontWeight: "700",
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 6,
    marginBottom: 4,
  },
  heroMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  heroRoom: {
    fontSize: 12,
    fontWeight: "400",
    color: "#7B7486",
  },
  metaDivider: {
    fontSize: 12,
    color: "#CCC3D7",
    marginHorizontal: 6,
  },
  heroSection: {
    fontSize: 12,
    fontWeight: "500",
    color: "#4A4455",
  },
  codeBox: {
    backgroundColor: "#F4F3F5",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
    marginBottom: 14,
  },
  codeBoxTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  codeBoxSubtitle: {
    fontSize: 11,
    fontWeight: "400",
    color: "#7B7486",
    marginTop: 2,
  },
  codeValueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    width: "100%",
  },
  codeBadgePill: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#DDD6FE",
    alignItems: "center",
    justifyContent: "center",
  },
  codeReloadBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "#5300B7",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  btnGpsLive: {
    backgroundColor: "#006C4A",
  },
  codeBoxValue: {
    fontSize: 22,
    fontWeight: "800",
    color: "#5300B7",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    letterSpacing: 3,
    textAlign: "center",
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
  },
  btnPrimary: {
    flex: 2,
    backgroundColor: "#5300B7",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimaryText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  btnSecondary: {
    flex: 1.2,
    backgroundColor: "#F7EDFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  btnSecondaryText: {
    color: "#3F008D",
    fontSize: 12.5,
    fontWeight: "700",
  },
  btnTertiary: {
    width: 42,
    backgroundColor: "#F4F3F5",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  scheduleCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  cardPill: {
    backgroundColor: "#F4F3F5",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 8,
  },
  cardPillText: {
    color: "#4A4455",
    fontSize: 12,
    fontWeight: "700",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  cardTime: {
    color: "#7B7486",
    fontSize: 12,
    fontWeight: "500",
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 8,
    marginBottom: 4,
  },
  cardFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  locationWrap: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 8,
  },
  cardSubtitle: {
    fontSize: 12,
    fontWeight: "400",
    color: "#7B7486",
  },
  cardMetaSec: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4A4455",
  },
  pendingBadge: {
    backgroundColor: "#FFDAD6",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pendingBadgeText: {
    color: "#BA1A1A",
    fontSize: 11,
    fontWeight: "700",
  },
  emptyPendingCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyPendingTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#006C4A",
    marginBottom: 4,
  },
  emptyPendingSubtitle: {
    fontSize: 12,
    color: "#7B7486",
    textAlign: "center",
  },
  pendingListContainer: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    overflow: "hidden",
  },
  pendingItemRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#EEEDEF",
  },
  pendingIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  pendingTextCol: {
    flex: 1,
    marginRight: 8,
  },
  pendingItemTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  pendingItemUnit: {
    fontSize: 11,
    color: "#7B7486",
    marginTop: 2,
  },
  pendingRightWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pendingCountPill: {
    backgroundColor: "#F4F3F5",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pendingCountPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  quickGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  quickBtn: {
    alignItems: "center",
    flex: 1,
  },
  quickIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  quickLabel: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#1A1C1D",
    textAlign: "center",
  },
  syllabusCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  syllabusTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  syllabusCourseCode: {
    fontSize: 11,
    fontWeight: "700",
    color: "#5300B7",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  syllabusCourseName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 2,
  },
  pacePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  pacePillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  progressBarTrack: {
    height: 7,
    backgroundColor: "#EEEDEF",
    borderRadius: 3.5,
    overflow: "hidden",
    marginBottom: 8,
  },
  progressBarFill: {
    height: "100%",
    borderRadius: 3.5,
  },
  syllabusBottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  syllabusTopicsText: {
    fontSize: 11.5,
    color: "#7B7486",
    fontWeight: "500",
  },
  syllabusPercentText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  modalResetCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F4F3F5",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  modalResetName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  modalResetId: {
    fontSize: 12,
    fontWeight: "600",
    color: "#5300B7",
    marginVertical: 2,
  },
  modalResetReason: {
    fontSize: 11,
    color: "#7B7486",
  },
  modalApproveBtn: {
    backgroundColor: "#5300B7",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  modalApproveBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  facePromptBanner: {
    backgroundColor: "#F5F3FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  facePromptIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E9D5FF",
  },
  facePromptTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#3F008D",
  },
  facePromptSubtitle: {
    fontSize: 11.5,
    color: "#5B21B6",
    marginTop: 2,
  },
  facePromptBtn: {
    backgroundColor: "#5300B7",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  facePromptBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  selfAttendanceCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  selfAttendanceIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#F5F3FF",
    alignItems: "center",
    justifyContent: "center",
  },
  selfAttendanceTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  selfAttendanceSub: {
    fontSize: 11.5,
    color: "#64748B",
    marginTop: 2,
  },
  selfAttendanceBtn: {
    backgroundColor: "#5300B7",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  selfAttendanceBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
});

export default LecturerDashboardScreen;
