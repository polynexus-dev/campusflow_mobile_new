import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  Platform,
  Alert,
  FlatList,
  RefreshControl,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons, Feather } from "@expo/vector-icons";
import { useAuthStore } from "@store/authStore";
import { ROUTES } from "@/constants/route";
import { facultyApi } from "../api/facultyApi";
import { attendanceApi } from "@/features/attendance/api/attendanceApi";
import { extractScheduleList, matchScheduleId } from "@/utils/scheduleMatcher";
import type { DepartmentItem, SectionItem, StudentRosterItem, LectureSession } from "../types";
import { FacultyDrawer } from "@/features/faculty/components/FacultyDrawer";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import {
  DEFAULT_CLASSROOM_GEOFENCE_METERS,
  useClassroomGeofence,
} from "@/features/geofence";

export interface AttendanceStudent {
  id: string;
  studentId: string;
  name: string;
  rollNumber: string;
}

// Default fallback student roster matching the design mock
const DEFAULT_STUDENT_ROSTER: AttendanceStudent[] = [];

interface PendingException {
  id: string;
  rawId: number;
  kind: "manual" | "device";
  studentName: string;
  studentId: string;
  reason: string;
  tag: string;
  tagType: "drift" | "device";
}

const DEFAULT_EXCEPTIONS: PendingException[] = [];

export const FacultyAttendanceScreen: React.FC = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);

  // Drawer
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Active Mode Tab: 'gps' | 'rollcall' | 'requests'
  const [activeTab, setActiveTab] = useState<"gps" | "rollcall" | "requests">(
    params?.tab === "rollcall" || params?.tab === "requests" ? params.tab : "gps"
  );

  useEffect(() => {
    if (
      params?.tab === "gps" ||
      params?.tab === "rollcall" ||
      params?.tab === "requests"
    ) {
      setActiveTab(params.tab);
    }
  }, [params?.tab]);

  // Live GPS session state
  const [sessionActive, setSessionActive] = useState(false);
  const [startingWindow, setStartingWindow] = useState(false);
  const [gpsAnchored, setGpsAnchored] = useState(false);
  const [gpsSubmitting, setGpsSubmitting] = useState(false);
  const [codeGenerating, setCodeGenerating] = useState(false);
  const [checkInCode, setCheckInCode] = useState("—");
  const [checkedInCount, setCheckedInCount] = useState(0);
  const [totalStudents, setTotalStudents] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState(0);

  const formatReadableTime = useCallback((timeStr?: string): string => {
    if (!timeStr) return "";
    if (timeStr.includes("T")) {
      const d = new Date(timeStr);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });
      }
    }
    const parts = timeStr.split(":");
    if (parts.length >= 2) {
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (!Number.isNaN(h) && !Number.isNaN(m)) {
        const period = h >= 12 ? "PM" : "AM";
        const hour12 = h % 12 === 0 ? 12 : h % 12;
        return `${String(hour12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
      }
    }
    return timeStr;
  }, []);

  const formatCountdown = useCallback((totalSecs: number): string => {
    const safe = Math.max(0, Math.floor(totalSecs));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, []);

  const {
    location: gpsLocation,
    requestAndGetCurrentFix,
  } = useClassroomGeofence(null, DEFAULT_CLASSROOM_GEOFENCE_METERS);

  // Cascading Roll Call selections
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [selectedDept, setSelectedDept] = useState<DepartmentItem | null>(null);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [selectedSection, setSelectedSection] = useState<SectionItem | null>(null);
  const [lectures, setLectures] = useState<LectureSession[]>([]);
  const [selectedLecture, setSelectedLecture] = useState<LectureSession | null>(null);

  // Student Roster
  const [students, setStudents] = useState<AttendanceStudent[]>(DEFAULT_STUDENT_ROSTER);
  // Default checked: Nisha (CS001) & Aarav (CS002) checked; Neha unchecked (2 Present)
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(
    new Set()
  );
  const [submittingRollCall, setSubmittingRollCall] = useState(false);

  // Exceptions list
  const [exceptions, setExceptions] = useState<PendingException[]>(DEFAULT_EXCEPTIONS);

  // Picker BottomSheet modals
  const [deptModalVisible, setDeptModalVisible] = useState(false);
  const [sectionModalVisible, setSectionModalVisible] = useState(false);
  const [lectureModalVisible, setLectureModalVisible] = useState(false);

  // Load cascading data from backend
  useEffect(() => {
    const initData = async () => {
      try {
        const deptList = await facultyApi.getDepartments();
        if (Array.isArray(deptList) && deptList.length > 0) {
          setDepartments(deptList);
          setSelectedDept(deptList[0]);
        } else {
          setDepartments([]);
          setSelectedDept(null);
        }
      } catch {
        setDepartments([]);
        setSelectedDept(null);
      }
    };
    initData();
  }, []);

  // Fetch sections and lectures when department changes (null = All Departments)
  useEffect(() => {
    const fetchSectionsAndLectures = async () => {
      try {
        const deptParam = selectedDept?.id;
        const [secList, lecList, todayRes, schedRes] = await Promise.all([
          facultyApi.getSections(deptParam).catch(() => []),
          facultyApi.getLectures(deptParam ? { department_id: deptParam } : {}).catch(() => []),
          facultyApi.getTodaySchedule().catch(() => ({ periods: [] })),
          facultyApi.getSchedules(deptParam ? { department_id: deptParam } : {}).catch(() => []),
        ]);
        const scheduleList = extractScheduleList(schedRes);
        if (Array.isArray(secList) && secList.length > 0) {
          setSections(secList);
          setSelectedSection(null);
        } else {
          setSections([]);
          setSelectedSection(null);
        }

        const todayPeriods: LectureSession[] = (todayRes?.periods || []).map((p: any) => ({
          id: p.id,
          schedule_id: matchScheduleId(p, scheduleList),
          name: p.name || p.subject || "Lecture",
          subject: p.subject || "COURSE",
          classroom: p.classroom,
          classroom_name: p.classroom_name || p.classroom,
          start_time: p.start_time,
          end_time: p.end_time,
        }));

        const rawLectures: LectureSession[] = Array.isArray(lecList)
          ? lecList
          : (lecList as any).results || [];

        const todayIds = new Set(todayPeriods.map((t) => t.id));
        const merged = [
          ...todayPeriods,
          ...rawLectures
            .filter((l) => !todayIds.has(l.id))
            .map((l) => ({
              ...l,
              schedule_id: matchScheduleId(l, scheduleList),
            }))
            .sort(
              (a, b) =>
                new Date(b.start_time || 0).getTime() -
                new Date(a.start_time || 0).getTime()
            ),
        ];

        if (merged.length > 0) {
          setLectures(merged);
          setSelectedLecture(merged[0]);
        } else {
          setLectures([]);
          setSelectedLecture(null);
        }
      } catch {
        setSections([]);
        setSelectedSection(null);
        setLectures([]);
        setSelectedLecture(null);
      }
    };
    fetchSectionsAndLectures();
  }, [selectedDept]);

  // Fetch unmarked (absent) students for Roll Call using GET /attendance/mark/
  const fetchRollCallRoster = useCallback(async () => {
    try {
      const secDivision = selectedSection?.section_division || selectedSection?.name;
      const rollCallRes = await facultyApi.getRollCallStudents({
        ...(selectedLecture?.id ? { lecture_id: selectedLecture.id } : {}),
        ...(selectedLecture?.schedule_id ? { schedule_id: selectedLecture.schedule_id } : {}),
        ...(selectedDept?.id ? { department_id: selectedDept.id } : {}),
        ...(secDivision ? { section_division: secDivision } : {}),
      });

      const rawRoster: any[] = Array.isArray(rollCallRes)
        ? rollCallRes
        : rollCallRes?.results || [];

      if (typeof rollCallRes?.total_count === "number") {
        setTotalStudents(rollCallRes.total_count);
      }
      if (typeof rollCallRes?.present_count === "number") {
        setCheckedInCount(rollCallRes.present_count);
      }

      // Exclude students who are already marked present in class
      const absentOnly = rawRoster.filter(
        (s) => !s.is_present && s.status !== "present"
      );

      const mapped: AttendanceStudent[] = absentOnly.map((s, idx) => ({
        id: String(s.user_id ?? s.id),
        studentId: s.student_id || String(s.id),
        name:
          s.full_name ||
          `${s.first_name || ""} ${s.last_name || ""}`.trim() ||
          s.username ||
          "Student",
        rollNumber: `Roll ${idx + 1 < 10 ? `0${idx + 1}` : idx + 1}`,
      }));

      setStudents(mapped);
      setSelectedStudentIds(new Set());
    } catch {
      setStudents([]);
      setSelectedStudentIds(new Set());
    }
  }, [selectedDept, selectedSection, selectedLecture?.id, selectedLecture?.schedule_id]);

  useEffect(() => {
    fetchRollCallRoster();
  }, [fetchRollCallRoster]);

  // Tab switching between distinct panels
  const handleTabPress = (tab: "gps" | "rollcall" | "requests") => {
    setActiveTab(tab);
    if (tab === "gps" && selectedLecture?.id) {
      refreshLiveStatus(selectedLecture.id);
    } else if (tab === "requests") {
      fetchExceptions();
    } else if (tab === "rollcall") {
      fetchRollCallRoster();
    }
  };

  // Fetch live attendance status for selected lecture
  const refreshLiveStatus = useCallback(async (lectureId: number) => {
    try {
      const status = await facultyApi.getLiveAttendanceStatus(lectureId);
      setGpsAnchored(Boolean(status?.is_checked_in));
      const isActive = Boolean(status?.session_active);
      setSessionActive(isActive);
      setCheckedInCount(Number(status?.marked_students_count ?? 0));
      if (status?.code) setCheckInCode(status.code);
      if (typeof status?.seconds_remaining === "number") {
        setSecondsRemaining(Math.max(0, Math.floor(status.seconds_remaining)));
      } else if (!isActive) {
        setSecondsRemaining(0);
      }
    } catch {
      // ignore polling errors
    }
  }, []);

  useEffect(() => {
    if (!selectedLecture?.id) return;
    refreshLiveStatus(selectedLecture.id);
    const timer = setInterval(() => {
      refreshLiveStatus(selectedLecture.id);
    }, 5000);
    return () => clearInterval(timer);
  }, [selectedLecture?.id, refreshLiveStatus]);

  // 1-second local countdown for the attendance window timer
  const hasRemainingSeconds = sessionActive && secondsRemaining > 0;
  useEffect(() => {
    if (!hasRemainingSeconds) return;
    const interval = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          setSessionActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [hasRemainingSeconds]);

  // Fetch pending manual attendance requests + device lock reset requests
  const fetchExceptions = useCallback(async () => {
    try {
      const [manualRes, deviceRes] = await Promise.allSettled([
        selectedLecture?.id
          ? facultyApi.getManualRequests(selectedLecture.id)
          : Promise.resolve([]),
        facultyApi.getDeviceResets(),
      ]);

      const combined: PendingException[] = [];

      if (manualRes.status === "fulfilled" && Array.isArray(manualRes.value)) {
        for (const m of manualRes.value as any[]) {
          if (m.status && m.status !== "pending") continue;
          combined.push({
            id: `manual-${m.id}`,
            rawId: Number(m.id),
            kind: "manual",
            studentName: m.student_name || m.user_name || "Student",
            studentId: m.student_id || m.roll_number || "—",
            reason: m.reason || "Manual Check-In",
            tag: "Manual Request",
            tagType: "drift",
          });
        }
      }

      if (deviceRes.status === "fulfilled" && Array.isArray(deviceRes.value)) {
        for (const d of deviceRes.value as any[]) {
          if (d.status && d.status !== "pending") continue;
          combined.push({
            id: `device-${d.id}`,
            rawId: Number(d.id),
            kind: "device",
            studentName: d.student_name || d.user_name || "Student",
            studentId: d.student_id || "—",
            reason: d.reason || "Device Lock Reset",
            tag: "Device Lock",
            tagType: "device",
          });
        }
      }

      setExceptions(combined);
    } catch {
      // keep existing state on transient errors
    }
  }, [selectedLecture?.id]);

  useEffect(() => {
    fetchExceptions();
  }, [fetchExceptions]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        selectedLecture?.id ? refreshLiveStatus(selectedLecture.id) : Promise.resolve(),
        fetchExceptions(),
        fetchRollCallRoster(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [selectedLecture?.id, refreshLiveStatus, fetchExceptions, fetchRollCallRoster]);

  useEffect(() => {
    if (students.length > 0) {
      setTotalStudents(students.length);
    }
  }, [students.length]);

  // Step 0: Anchor 10m GPS (if not yet set) & Start Attendance Window (10 minutes)
  const handleStartAttendanceWindow = async () => {
    if (!selectedLecture?.id) {
      Alert.alert("No Lecture", "Please select a lecture first.");
      return;
    }
    setStartingWindow(true);
    try {
      if (!gpsAnchored || !gpsLocation) {
        const fix = await requestAndGetCurrentFix();
        if (!fix) {
          Alert.alert(
            "GPS Required",
            "Please turn on device GPS and allow Location access to set the 10m classroom geofence before starting the attendance window."
          );
          return;
        }
        await facultyApi.lecturerCheckIn(
          selectedLecture.id,
          fix.lat,
          fix.lng,
          DEFAULT_CLASSROOM_GEOFENCE_METERS
        );
        setGpsAnchored(true);
      }

      await attendanceApi.lecturerStartAttendance(selectedLecture.id, 10);
      setSessionActive(true);
      setSecondsRemaining(600);
      refreshLiveStatus(selectedLecture.id);
      Alert.alert(
        "Attendance Window Started",
        "10m classroom GPS is live and the 10-minute attendance window is open. Generate the code when ready."
      );
    } catch (err: any) {
      Alert.alert(
        "Start Window Failed",
        err?.response?.data?.error ||
          err?.response?.data?.detail ||
          err?.message ||
          "Unable to start attendance window."
      );
    } finally {
      setStartingWindow(false);
    }
  };

  // Step 1: Switch on Mobile GPS (10m Geofence)
  const handleEnableGpsGeofence = async () => {
    if (!selectedLecture?.id) {
      Alert.alert("No Lecture", "Please select a lecture first.");
      return null;
    }
    setGpsSubmitting(true);
    try {
      const fix = await requestAndGetCurrentFix();
      if (!fix) {
        Alert.alert(
          "GPS Required",
          "Please turn on device GPS and allow Location access to set the 10m classroom geofence."
        );
        return null;
      }
      await facultyApi.lecturerCheckIn(
        selectedLecture.id,
        fix.lat,
        fix.lng,
        DEFAULT_CLASSROOM_GEOFENCE_METERS
      );
      setGpsAnchored(true);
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
      setGpsSubmitting(false);
    }
  };

  // Step 2: Generate Code & Start Attendance Window
  const handleRefreshCode = async () => {
    if (!selectedLecture?.id) return;
    setCodeGenerating(true);
    try {
      let fix = gpsLocation;
      if (!gpsAnchored || !fix) {
        fix = await handleEnableGpsGeofence();
        if (!fix) return;
      }

      const res = await facultyApi.generateLectureCode(selectedLecture.id, {
        latitude: fix.lat,
        longitude: fix.lng,
        geofence_radius_m: DEFAULT_CLASSROOM_GEOFENCE_METERS,
      });

      await attendanceApi.lecturerStartAttendance(selectedLecture.id, 10);

      if (res?.code) {
        setCheckInCode(res.code);
      }
      setSessionActive(true);
      setSecondsRemaining(600);
      refreshLiveStatus(selectedLecture.id);
      Alert.alert(
        "Attendance Code Ready",
        `Projector code: ${res?.code || checkInCode}. Valid for 10 minutes within ${DEFAULT_CLASSROOM_GEOFENCE_METERS}m.`
      );
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.detail ||
        err?.message ||
        "Failed to generate attendance code.";
      Alert.alert("Code Generation Failed", msg);
    } finally {
      setCodeGenerating(false);
    }
  };

  const handleEndSession = () => {
    Alert.alert("End Check-In Session", "Are you sure you want to stop the live GPS session?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "End Session",
        style: "destructive",
        onPress: () => {
          setSessionActive(false);
          setSecondsRemaining(0);
          Alert.alert("Session Ended", "Live attendance recording has been closed.");
        },
      },
    ]);
  };

  // Toggle single student present/absent
  const toggleStudent = (studentId: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  // Save Manual Roll Call
  const handleSaveRollCall = async () => {
    if (!selectedLecture?.id) {
      Alert.alert("No Lecture Selected", "Please select a lecture first.");
      return;
    }
    const presentIds = Array.from(selectedStudentIds)
      .map((id) => Number(id))
      .filter((id) => !Number.isNaN(id));
    if (presentIds.length === 0) {
      Alert.alert("No Students Selected", "Select at least one student to mark present.");
      return;
    }
    setSubmittingRollCall(true);
    try {
      const res = await facultyApi.submitManualAttendance({
        lecture_id: selectedLecture.id,
        ...(selectedLecture.schedule_id
          ? { schedule_id: selectedLecture.schedule_id }
          : {}),
        student_ids: presentIds,
      });

      await Promise.allSettled([
        fetchRollCallRoster(),
        refreshLiveStatus(selectedLecture.id),
      ]);

      Alert.alert(
        "Attendance Saved",
        res?.message || `Marked ${presentIds.length} student(s) as present.`
      );
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.error ||
        err?.message ||
        "Failed to save manual roll call.";
      Alert.alert("Save Failed", msg);
    } finally {
      setSubmittingRollCall(false);
    }
  };

  // Exception actions
  const handleApproveException = async (item: PendingException) => {
    try {
      if (item.kind === "manual") {
        await facultyApi.approveManualRequest(item.rawId, "approve");
      } else {
        await facultyApi.approveDeviceReset(item.rawId, "approve");
      }
      setExceptions((prev) => prev.filter((x) => x.id !== item.id));
      Alert.alert("Request Approved", `Approved request for ${item.studentName}.`);
    } catch (err: any) {
      Alert.alert(
        "Approval Failed",
        err?.response?.data?.detail || err?.message || "Unable to approve request."
      );
    }
  };

  const handleRejectException = async (item: PendingException) => {
    try {
      if (item.kind === "manual") {
        await facultyApi.approveManualRequest(item.rawId, "reject");
      } else {
        await facultyApi.approveDeviceReset(item.rawId, "reject");
      }
      setExceptions((prev) => prev.filter((x) => x.id !== item.id));
      Alert.alert("Request Rejected", `Rejected request for ${item.studentName}.`);
    } catch (err: any) {
      Alert.alert(
        "Rejection Failed",
        err?.response?.data?.detail || err?.message || "Unable to reject request."
      );
    }
  };

  const handleBulkApprove = async () => {
    if (exceptions.length === 0) {
      Alert.alert("No Exceptions", "There are no pending requests to approve.");
      return;
    }
    const count = exceptions.length;
    try {
      const manualIds = exceptions.filter((e) => e.kind === "manual").map((e) => e.rawId);
      const deviceItems = exceptions.filter((e) => e.kind === "device");

      if (manualIds.length > 0) {
        await facultyApi.bulkApproveManualRequests(manualIds, "approve");
      }
      for (const dev of deviceItems) {
        await facultyApi.approveDeviceReset(dev.rawId, "approve");
      }

      setExceptions([]);
      Alert.alert("Bulk Approval Complete", `Approved all ${count} pending requests.`);
    } catch (err: any) {
      Alert.alert(
        "Bulk Approval Failed",
        err?.response?.data?.detail || err?.message || "Some requests could not be approved."
      );
      fetchExceptions();
    }
  };

  const attendancePercent =
    totalStudents > 0
      ? ((checkedInCount / totalStudents) * 100).toFixed(1)
      : "0.0";

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAF9FB" />

      {/* Top App Header (Shell Parity with Consistent Hamburger Menu Spacing) */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Platform.OS === "ios" ? insets.top + 8 : insets.top + 12,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          {/* Hamburger Menu Button with exact consistent spacing (marginRight: 16) */}
          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => setDrawerVisible(true)}
            activeOpacity={0.7}
            accessibilityLabel="Open navigation menu"
          >
            <MaterialIcons name="menu" size={20} color="#1A1C1D" />
          </TouchableOpacity>

          {/* Title and Subtitle with clear separation */}
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Attendance
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              Live GPS & Manual Roll Call
            </Text>
          </View>
        </View>

        {/* Notifications Icon Button */}
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => router.push(ROUTES.FACULTY.NOTIFICATIONS)}
            activeOpacity={0.7}
            accessibilityLabel="Notifications"
          >
            <MaterialIcons name="notifications" size={20} color="#1A1C1D" />
          </TouchableOpacity>
          <View style={styles.notificationBadge}>
            <Text style={styles.notificationBadgeText}>3</Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#5300B7"]}
            tintColor="#5300B7"
          />
        }
      >
        {/* Mode Switcher Tabs: Live GPS vs Roll Call vs Requests */}
        <View style={styles.tabBarContainer}>
          <TouchableOpacity
            onPress={() => handleTabPress("gps")}
            activeOpacity={0.8}
            style={[styles.modeTab, activeTab === "gps" && styles.modeTabActive]}
          >
            <MaterialIcons
              name="my-location"
              size={16}
              color={activeTab === "gps" ? "#5300B7" : "#4A4455"}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.modeTabText, activeTab === "gps" && styles.modeTabTextActive]}>
              Live GPS
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => handleTabPress("rollcall")}
            activeOpacity={0.8}
            style={[styles.modeTab, activeTab === "rollcall" && styles.modeTabActive]}
          >
            <MaterialIcons
              name="fact-check"
              size={16}
              color={activeTab === "rollcall" ? "#5300B7" : "#4A4455"}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.modeTabText, activeTab === "rollcall" && styles.modeTabTextActive]}>
              Roll Call
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => handleTabPress("requests")}
            activeOpacity={0.8}
            style={[styles.modeTab, activeTab === "requests" && styles.modeTabActive]}
          >
            <MaterialIcons
              name="verified-user"
              size={16}
              color={activeTab === "requests" ? "#5300B7" : "#4A4455"}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.modeTabText, activeTab === "requests" && styles.modeTabTextActive]}>
              Requests ({exceptions.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* SECTION 1: Live GPS Classroom Check-In (Card) */}
        {activeTab === "gps" && (
          !selectedLecture ? (
            <View style={[styles.gpsCard, { alignItems: "center", paddingVertical: 36 }]}>
              <MaterialIcons name="event-busy" size={44} color="#CCC3D7" style={{ marginBottom: 12 }} />
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#1A1C1D" }}>No Active Lecture</Text>
              <Text style={{ fontSize: 13, color: "#7B7486", textAlign: "center", marginTop: 4, paddingHorizontal: 20 }}>
                No scheduled lecture found for live GPS check-in.
              </Text>
            </View>
          ) : (
            <View style={styles.gpsCard}>
              {/* Card Header: Attendance Window Status & Readable Time */}
              <View style={styles.gpsCardHeader}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.gpsCardTitle}>
                    {selectedLecture.start_time && selectedLecture.end_time
                      ? `${formatReadableTime(selectedLecture.start_time)} – ${formatReadableTime(selectedLecture.end_time)}`
                      : "Ongoing Lecture"}
                  </Text>
                  <Text style={styles.geofenceText}>
                    {selectedLecture.classroom_name ||
                      (selectedLecture.classroom ? `Room ${selectedLecture.classroom}` : "Classroom")}
                    {gpsAnchored ? " · GPS Anchored" : ""}
                  </Text>
                </View>

                <View style={[styles.activeTag, !sessionActive && styles.activeTagInactive]}>
                  <View style={[styles.statusDot, !sessionActive && styles.statusDotInactive]} />
                  <Text style={[styles.activeTagText, !sessionActive && styles.activeTagTextInactive]}>
                    {sessionActive ? "Window Active" : "Window Inactive"}
                  </Text>
                </View>
              </View>

              {/* Live Attendance Counter & Window Countdown Timer */}
              <View style={styles.counterBox}>
                <View>
                  <Text style={styles.counterLabel}>Checked-In Students</Text>
                  <Text style={styles.counterNumbers}>
                    {checkedInCount} <Text style={styles.counterTotal}>/ {totalStudents}</Text>
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.counterPercent}>{attendancePercent}%</Text>
                  <Text style={[styles.counterTimeLeft, sessionActive && styles.counterTimeActive]}>
                    {sessionActive
                      ? `${formatCountdown(secondsRemaining)} left`
                      : "Window closed"}
                  </Text>
                </View>
              </View>

              {!sessionActive ? (
                <View style={styles.stepsContainer}>
                  <TouchableOpacity
                    onPress={handleStartAttendanceWindow}
                    disabled={startingWindow}
                    activeOpacity={0.85}
                    style={styles.startWindowBtn}
                  >
                    {startingWindow ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.refreshCodeBtnText}>
                        Start Attendance Window (10 min)
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.stepsContainer}>
                  {/* Step 1: 10m Classroom GPS Anchor */}
                  <View style={styles.geofenceStepCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.geofenceStepTitle}>
                        Step 1 · Mobile GPS ({DEFAULT_CLASSROOM_GEOFENCE_METERS}m Geofence)
                      </Text>
                      <Text style={styles.geofenceStepSub}>
                        {gpsAnchored && gpsLocation
                          ? `Anchored at ${gpsLocation.lat.toFixed(5)}, ${gpsLocation.lng.toFixed(5)}`
                          : "Switch on mobile GPS to anchor classroom boundary"}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={handleEnableGpsGeofence}
                      disabled={gpsSubmitting}
                      activeOpacity={0.85}
                      style={[
                        styles.gpsAnchorBtn,
                        gpsAnchored && styles.gpsAnchorBtnActive,
                      ]}
                    >
                      {gpsSubmitting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <MaterialIcons
                            name={gpsAnchored ? "check-circle" : "my-location"}
                            size={15}
                            color="#FFFFFF"
                          />
                          <Text style={styles.gpsAnchorBtnText}>
                            {gpsAnchored ? "GPS Live" : "Start GPS"}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>

                  {/* Step 2: Dynamic Check-In Code */}
                  <View style={styles.dynamicCodeBox}>
                    <View style={{ width: "100%" }}>
                      <Text style={styles.dynamicCodeTitle}>Step 2 · Dynamic Check-In Code</Text>
                      <Text style={styles.dynamicCodeSubtitle}>
                        Students verify {DEFAULT_CLASSROOM_GEOFENCE_METERS}m GPS, code & live test
                      </Text>
                    </View>
                    <View style={styles.dynamicCodePill}>
                      <Text
                        style={styles.dynamicCodeValue}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {checkInCode}
                      </Text>
                    </View>
                  </View>

                  {/* Action Buttons */}
                  <View style={styles.gpsActionRow}>
                    <TouchableOpacity
                      onPress={handleRefreshCode}
                      disabled={codeGenerating}
                      activeOpacity={0.8}
                      style={styles.refreshCodeBtn}
                    >
                      {codeGenerating ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.refreshCodeBtnText}>
                          {checkInCode === "—" ? "Generate Code" : "Refresh Code"}
                        </Text>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={handleEndSession}
                      activeOpacity={0.8}
                      style={styles.endSessionBtn}
                    >
                      <Text style={styles.endSessionBtnText}>End Session</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          )
        )}

        {/* SECTION 2: Cascading Manual Roll Call */}
        {activeTab === "rollcall" && (
          <View style={styles.rollCallSection}>
            {/* Cascading Dropdowns: Department & Section */}
            <View style={styles.dropdownRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dropdownLabel}>Department</Text>
                <TouchableOpacity
                  onPress={() => setDeptModalVisible(true)}
                  activeOpacity={0.7}
                  style={styles.dropdownButton}
                >
                  <Text style={styles.dropdownButtonText} numberOfLines={1}>
                    {selectedDept ? selectedDept.name : "All Departments"}
                  </Text>
                  <Feather name="chevron-down" size={16} color="#4A4455" />
                </TouchableOpacity>
              </View>

              <View style={{ width: 12 }} />

              <View style={{ flex: 1 }}>
                <Text style={styles.dropdownLabel}>Section</Text>
                <TouchableOpacity
                  onPress={() => setSectionModalVisible(true)}
                  activeOpacity={0.7}
                  style={styles.dropdownButton}
                >
                  <Text style={styles.dropdownButtonText} numberOfLines={1}>
                    {selectedSection ? selectedSection.name : "All Sections"}
                  </Text>
                  <Feather name="chevron-down" size={16} color="#4A4455" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Date & Lecture Dropdown */}
            <View style={{ marginTop: 12 }}>
              <Text style={styles.dropdownLabel}>Date & Lecture</Text>
              <TouchableOpacity
                onPress={() => setLectureModalVisible(true)}
                activeOpacity={0.7}
                style={styles.dropdownButton}
              >
                <Text style={styles.dropdownButtonText} numberOfLines={1}>
                  {selectedLecture
                    ? `${selectedLecture.subject} · ${selectedLecture.name}`
                    : "No lectures scheduled"}
                </Text>
                <Feather name="chevron-down" size={16} color="#4A4455" />
              </TouchableOpacity>
            </View>

            {/* Student Roster List */}
            <View style={styles.rosterCard}>
              {students.length === 0 ? (
                <View style={{ paddingVertical: 32, alignItems: "center" }}>
                  <Feather name="users" size={36} color="#CCC3D7" style={{ marginBottom: 8 }} />
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#1A1C1D" }}>No Students Found</Text>
                  <Text style={{ fontSize: 12, color: "#7B7486", marginTop: 4, textAlign: "center" }}>
                    No students enrolled in this section or fetched from backend.
                  </Text>
                </View>
              ) : (
                students.map((student, idx) => {
                  const isChecked = selectedStudentIds.has(student.id);
                  const isLast = idx === students.length - 1;

                  return (
                    <TouchableOpacity
                      key={student.id}
                      onPress={() => toggleStudent(student.id)}
                      activeOpacity={0.7}
                      style={[styles.rosterRow, isLast && { borderBottomWidth: 0 }]}
                    >
                      <View style={{ flex: 1, marginRight: 12 }}>
                        <Text style={styles.studentName}>{student.name}</Text>
                        <Text style={styles.studentDetails}>
                          {student.studentId} · {student.rollNumber}
                        </Text>
                      </View>

                      {/* Circular Checkbox */}
                      <View style={[styles.checkboxCircle, isChecked && styles.checkboxCircleChecked]}>
                        {isChecked && <MaterialIcons name="check" size={15} color="#FFFFFF" />}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>

            {/* Save Check-In Button */}
            <TouchableOpacity
              onPress={handleSaveRollCall}
              disabled={submittingRollCall || students.length === 0}
              activeOpacity={0.8}
              style={[styles.saveCheckInBtn, students.length === 0 && { opacity: 0.6 }]}
            >
              {submittingRollCall ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveCheckInBtnText}>
                  Save Check-In ({selectedStudentIds.size} Present)
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* SECTION 3: Student Requests & Device Resets */}
        {activeTab === "requests" && (
          <View style={styles.requestsSection}>
            <View style={styles.requestsHeaderRow}>
              <Text style={styles.requestsTitle}>Pending Exceptions</Text>
              <TouchableOpacity onPress={handleBulkApprove} activeOpacity={0.7}>
                <Text style={styles.bulkApproveBtnText}>Bulk Approve All</Text>
              </TouchableOpacity>
            </View>

            {exceptions.length === 0 ? (
              <View style={styles.emptyExceptionsBox}>
                <Feather name="check-circle" size={24} color="#006C4A" />
                <Text style={styles.emptyExceptionsText}>All attendance exceptions approved!</Text>
              </View>
            ) : (
              exceptions.map((item) => (
                <View key={item.id} style={styles.exceptionCard}>
                  <View style={styles.exceptionCardHeader}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.exceptionStudentName}>{item.studentName}</Text>
                      <Text style={styles.exceptionSubtitle}>
                        {item.studentId} · {item.reason}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.exceptionTag,
                        item.tagType === "drift"
                          ? styles.exceptionTagDrift
                          : styles.exceptionTagDevice,
                      ]}
                    >
                      <Text
                        style={[
                          styles.exceptionTagText,
                          item.tagType === "drift"
                            ? styles.exceptionTagTextDrift
                            : styles.exceptionTagTextDevice,
                        ]}
                      >
                        {item.tag}
                      </Text>
                    </View>
                  </View>

                  {/* Exception Actions */}
                  <View style={styles.exceptionActionRow}>
                    <TouchableOpacity
                      onPress={() => handleApproveException(item)}
                      activeOpacity={0.8}
                      style={[
                        styles.exceptionApproveBtn,
                        item.tagType === "device" && styles.exceptionUnlockBtn,
                      ]}
                    >
                      <Text style={styles.exceptionApproveBtnText}>
                        {item.tagType === "device" ? "Unlock Device" : "Approve"}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handleRejectException(item)}
                      activeOpacity={0.8}
                      style={styles.exceptionRejectBtn}
                    >
                      <Text style={styles.exceptionRejectBtnText}>Reject</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* Slide-Over Faculty Drawer */}
      <FacultyDrawer visible={drawerVisible} onClose={() => setDrawerVisible(false)} />

      {/* BOTTOMSHEET: Department Picker */}
      <BottomSheet
        visible={deptModalVisible}
        onClose={() => setDeptModalVisible(false)}
        title="Select Department"
        maxHeight="50%"
      >
        <FlatList
          data={departments}
          keyExtractor={(item) => item.id.toString()}
          ListHeaderComponent={
            <TouchableOpacity
              onPress={() => {
                setSelectedDept(null);
                setDeptModalVisible(false);
              }}
              style={styles.pickerItem}
            >
              <Text
                style={[
                  styles.pickerItemText,
                  selectedDept === null && styles.pickerItemTextActive,
                ]}
              >
                All Departments
              </Text>
              {selectedDept === null && (
                <MaterialIcons name="check" size={20} color="#5300B7" />
              )}
            </TouchableOpacity>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => {
                setSelectedDept(item);
                setDeptModalVisible(false);
              }}
              style={styles.pickerItem}
            >
              <Text
                style={[
                  styles.pickerItemText,
                  selectedDept?.id === item.id && styles.pickerItemTextActive,
                ]}
              >
                {item.name} ({item.code})
              </Text>
              {selectedDept?.id === item.id && (
                <MaterialIcons name="check" size={20} color="#5300B7" />
              )}
            </TouchableOpacity>
          )}
        />
      </BottomSheet>

      {/* BOTTOMSHEET: Section Picker */}
      <BottomSheet
        visible={sectionModalVisible}
        onClose={() => setSectionModalVisible(false)}
        title="Select Section"
        maxHeight="50%"
      >
        <FlatList
          data={sections}
          keyExtractor={(item) => item.id.toString()}
          ListHeaderComponent={
            <TouchableOpacity
              onPress={() => {
                setSelectedSection(null);
                setSectionModalVisible(false);
              }}
              style={styles.pickerItem}
            >
              <Text
                style={[
                  styles.pickerItemText,
                  selectedSection === null && styles.pickerItemTextActive,
                ]}
              >
                All Sections
              </Text>
              {selectedSection === null && (
                <MaterialIcons name="check" size={20} color="#5300B7" />
              )}
            </TouchableOpacity>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => {
                setSelectedSection(item);
                setSectionModalVisible(false);
              }}
              style={styles.pickerItem}
            >
              <Text
                style={[
                  styles.pickerItemText,
                  selectedSection?.id === item.id && styles.pickerItemTextActive,
                ]}
              >
                {item.name}
              </Text>
              {selectedSection?.id === item.id && (
                <MaterialIcons name="check" size={20} color="#5300B7" />
              )}
            </TouchableOpacity>
          )}
        />
      </BottomSheet>

      {/* BOTTOMSHEET: Lecture Picker */}
      <BottomSheet
        visible={lectureModalVisible}
        onClose={() => setLectureModalVisible(false)}
        title="Select Lecture"
        maxHeight="60%"
      >
        <FlatList
          data={lectures}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => {
                setSelectedLecture(item);
                setLectureModalVisible(false);
              }}
              style={styles.pickerItem}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.pickerItemText,
                    selectedLecture?.id === item.id && styles.pickerItemTextActive,
                  ]}
                >
                  {item.name || item.subject}
                </Text>
                <Text style={{ fontSize: 11, color: "#4A4455", marginTop: 2 }}>
                  {item.start_time} - {item.end_time} · {item.classroom_name}
                </Text>
              </View>
              {selectedLecture?.id === item.id && (
                <MaterialIcons name="check" size={20} color="#5300B7" />
              )}
            </TouchableOpacity>
          )}
        />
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
  },
  /* Hamburger menu button with consistent spacing (marginRight: 16) */
  menuButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16, // Consistent generous space after hamburger menu
  },
  headerTitleContainer: {
    flex: 1,
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1A1C1D",
    lineHeight: 22,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: "400",
    color: "#4A4455",
    lineHeight: 16,
    marginTop: 1,
  },
  headerRight: {
    position: "relative",
    marginLeft: 8,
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
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#BA1A1A",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 3,
  },
  notificationBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "600",
    lineHeight: 14,
  },

  /* Scroll View */
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
  },

  /* Mode Switcher Tabs */
  tabBarContainer: {
    flexDirection: "row",
    backgroundColor: "#F4F3F5",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E3E2E4",
    padding: 4,
    gap: 4,
    marginBottom: 16,
  },
  modeTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: 8,
  },
  modeTabActive: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4A4455",
  },
  modeTabTextActive: {
    color: "#5300B7",
  },

  /* SECTION 1: Live GPS Card */
  gpsCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 16,
    padding: 18,
    marginBottom: 18,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  gpsCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  gpsCardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    lineHeight: 22,
  },
  geofenceText: {
    fontSize: 12.5,
    color: "#64748B",
    marginTop: 4,
    fontWeight: "500",
  },
  activeTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  activeTagInactive: {
    backgroundColor: "#F1F5F9",
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#006C4A",
  },
  statusDotInactive: {
    backgroundColor: "#94A3B8",
  },
  activeTagText: {
    color: "#065F46",
    fontSize: 11.5,
    fontWeight: "600",
  },
  activeTagTextInactive: {
    color: "#64748B",
  },

  /* Counter box */
  counterBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 16,
  },
  counterLabel: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "500",
  },
  counterNumbers: {
    fontSize: 22,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 2,
  },
  counterTotal: {
    fontSize: 13,
    fontWeight: "500",
    color: "#64748B",
  },
  counterPercent: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A",
  },
  counterTimeLeft: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 3,
    fontWeight: "500",
  },
  counterTimeActive: {
    color: "#5300B7",
    fontWeight: "700",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },

  stepsContainer: {
    marginTop: 16,
    gap: 16,
  },
  startWindowBtn: {
    backgroundColor: "#5300B7",
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  /* Dynamic Check-In Code */
  dynamicCodeBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
  },
  dynamicCodeTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
  },
  dynamicCodeSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  dynamicCodePill: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  dynamicCodeValue: {
    fontSize: 24,
    fontWeight: "800",
    color: "#5300B7",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    letterSpacing: 4,
    textAlign: "center",
  },

  /* GPS Action Buttons */
  gpsActionRow: {
    flexDirection: "row",
    gap: 12,
  },
  refreshCodeBtn: {
    flex: 1,
    backgroundColor: "#5300B7",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  refreshCodeBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "600",
  },
  endSessionBtn: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  endSessionBtnText: {
    color: "#64748B",
    fontSize: 13.5,
    fontWeight: "600",
  },

  /* SECTION 2: Cascading Manual Roll Call */
  rollCallSection: {
    marginBottom: 20,
  },
  dropdownRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  dropdownLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4A4455",
    marginBottom: 6,
  },
  dropdownButton: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dropdownButtonText: {
    fontSize: 13,
    color: "#1A1C1D",
    fontWeight: "500",
    flex: 1,
  },

  /* Student Roster List */
  rosterCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 12,
    marginTop: 14,
    overflow: "hidden",
  },
  rosterRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E3E2E4",
  },
  studentName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  studentDetails: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 2,
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  checkboxCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#CCC3D7",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxCircleChecked: {
    backgroundColor: "#5300B7",
    borderColor: "#5300B7",
  },

  saveCheckInBtn: {
    backgroundColor: "#5300B7",
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  saveCheckInBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  /* SECTION 3: Exceptions */
  requestsSection: {
    marginBottom: 20,
  },
  requestsHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  requestsTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  bulkApproveBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#5300B7",
  },
  emptyExceptionsBox: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  emptyExceptionsText: {
    fontSize: 13,
    color: "#006C4A",
    fontWeight: "600",
  },
  exceptionCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  exceptionCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  exceptionStudentName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  exceptionSubtitle: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 2,
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  exceptionTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  exceptionTagDrift: {
    backgroundColor: "#FFF2EB",
  },
  exceptionTagDevice: {
    backgroundColor: "#F7EDFF",
  },
  exceptionTagText: {
    fontSize: 11,
    fontWeight: "600",
  },
  exceptionTagTextDrift: {
    color: "#522300",
  },
  exceptionTagTextDevice: {
    color: "#3F008D",
  },
  exceptionActionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  exceptionApproveBtn: {
    flex: 1,
    backgroundColor: "#006C4A",
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  exceptionUnlockBtn: {
    backgroundColor: "#5300B7",
  },
  exceptionApproveBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  exceptionRejectBtn: {
    flex: 1,
    backgroundColor: "#F4F3F5",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  exceptionRejectBtnText: {
    color: "#1A1C1D",
    fontSize: 13,
    fontWeight: "600",
  },

  /* Picker items */
  pickerItem: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#F4F3F5",
  },
  pickerItemText: {
    fontSize: 14,
    color: "#1A1C1D",
  },
  pickerItemTextActive: {
    color: "#5300B7",
    fontWeight: "700",
  },
  geofenceStepCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 14,
  },
  geofenceStepTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
  },
  geofenceStepSub: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 3,
  },
  gpsAnchorBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#5300B7",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  gpsAnchorBtnActive: {
    backgroundColor: "#006C4A",
  },
  gpsAnchorBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
});

export default FacultyAttendanceScreen;
