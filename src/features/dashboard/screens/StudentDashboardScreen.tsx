import React, { useState, useCallback, useMemo, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Platform,
  StatusBar,
  StyleSheet,
  RefreshControl,
  Linking,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useAuthStore } from "@store/authStore";
import { ROUTES } from "@/constants/route";
import { attendanceApi } from "@/features/attendance/api/attendanceApi";
import { timetableApi } from "@/features/timetable/api/timetableApi";
import { useStudentDashboardData } from "../hooks/useStudentDashboardData";
import { StudentDrawer } from "../components/StudentDrawer";
import {
  getDashboardLectures,
  formatStartsIn,
  isLectureOngoing,
  parseLectureDate,
} from "../utils/lectureTime";

interface TodayLectureItem {
  id: string | number;
  courseCode: string;
  timeRange: string;
  title: string;
  location: string;
  isOnline?: boolean;
  meetUrl?: string;
  startsIn?: string | null;
  isOngoing?: boolean;
  status: "check_in" | "online" | "present" | "upcoming";
}

export const StudentDashboardScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);

  const { data, reload } = useStudentDashboardData();
  const [refreshing, setRefreshing] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [todayLectures, setTodayLectures] = useState<TodayLectureItem[]>([]);

  const fetchTodayLectures = useCallback(async () => {
    try {
      let list: any[] = [];
      try {
        const schedRes = await timetableApi.getSchedules();
        if (Array.isArray(schedRes)) {
          list = schedRes;
        } else if (schedRes && Array.isArray(schedRes.results)) {
          list = schedRes.results;
        } else if (schedRes && Array.isArray(schedRes.data)) {
          list = schedRes.data;
        } else if (schedRes && Array.isArray(schedRes.schedules)) {
          list = schedRes.schedules;
        } else if (schedRes && typeof schedRes === "object") {
          for (const [key, val] of Object.entries(schedRes)) {
            if (Array.isArray(val)) {
              val.forEach((item) => {
                if (item && typeof item === "object") {
                  list.push({ ...item, day_of_week: item.day_of_week || key });
                }
              });
            }
          }
        }
      } catch {
        // fallback below
      }

      if (list.length === 0) {
        const res = await attendanceApi.getLectures();
        list = Array.isArray(res) ? res : res?.results || [];
      }

      const now = new Date();
      const { all: filtered } = getDashboardLectures(list, now);

      const fmtHm = (raw?: string | null) => {
        if (!raw) return "—";
        const d = parseLectureDate(raw, now);
        if (!d) return raw.slice(0, 5);
        return `${String(d.getHours()).padStart(2, "0")}:${String(
          d.getMinutes()
        ).padStart(2, "0")}`;
      };

      const mapped: TodayLectureItem[] = filtered.map((l: any, idx: number) => {
        const isOnline = Boolean(l.meeting_url || l.is_online);
        const startStr = fmtHm(l.start_time);
        const endStr = fmtHm(l.end_time);
        const ongoing = isLectureOngoing(l, now);
        const roomStr =
          l.classroom_name ||
          l.classroom ||
          l.room_number ||
          (isOnline ? "Online Class" : "");
        const professorName =
          l.teacher_name ||
          l.faculty_name ||
          l.professor_name ||
          l.instructor_name ||
          l.lecturer_name ||
          l.teacher?.name ||
          (l.teacher?.first_name
            ? `${l.teacher.first_name} ${l.teacher.last_name || ""}`.trim()
            : "");
        const locationParts = [roomStr, professorName].filter(Boolean);
        return {
          id: l.id ?? `${startStr}-${idx}`,
          courseCode: l.subject || l.course_code || l.course_name || "LECTURE",
          timeRange: `${startStr} – ${endStr}`,
          title: l.name || l.title || l.subject_name || l.subject || "Lecture",
          location: locationParts.join(" · ") || "—",
          isOnline,
          meetUrl: l.meeting_url,
          isOngoing: ongoing,
          startsIn: ongoing ? "Live Now" : formatStartsIn(l.start_time, now),
          status: l.status === "marked" ? "present" : isOnline ? "online" : "check_in",
        };
      });
      setTodayLectures(mapped);
    } catch {
      setTodayLectures([]);
    }
  }, []);

  useEffect(() => {
    fetchTodayLectures();
  }, [fetchTodayLectures]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([reload(), fetchTodayLectures()]);
    } finally {
      setRefreshing(false);
    }
  }, [reload, fetchTodayLectures]);

  // Student details
  const studentName = useMemo(() => {
    if (user?.first_name || user?.last_name) {
      return `${user.first_name || ""} ${user.last_name || ""}`.trim();
    }
    return user?.username || "Student";
  }, [user]);

  const subtitle = useMemo(() => {
    const rawDept =
      user?.student_profile?.department_name || user?.department || "";
    const dept = rawDept
      ? rawDept.includes("Computer")
        ? "CSE"
        : rawDept
      : null;

    const sem = user?.student_profile?.current_semester_year
      ? `Sem ${user.student_profile.current_semester_year}`
      : null;

    const dateStr = new Date().toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });

    return [dept, sem, dateStr].filter(Boolean).join(" · ");
  }, [user]);

  // Attendance metrics
  const attendanceNum = useMemo(() => {
    if (data.attendance?.percentage != null) {
      return Math.round(data.attendance.percentage * 10) / 10;
    }
    return null;
  }, [data.attendance]);

  const minAttendanceRequired = data.attendance?.minimumRequired ?? 75;
  const isBelowThreshold =
    attendanceNum !== null && attendanceNum < minAttendanceRequired;
  const attendancePctText = attendanceNum !== null ? `${attendanceNum}%` : "—";

  // CGPA metrics
  const cgpaText = useMemo(() => {
    const val = user?.student_profile?.cgpa ?? data.cgpa;
    return val != null ? String(val) : "—";
  }, [user?.student_profile?.cgpa, data.cgpa]);

  // Fees display
  const hasPendingFee = Boolean(data.fees && data.fees.totalDue > 0);
  const feeText = useMemo(() => {
    if (hasPendingFee && data.fees) {
      const amount = `₹${data.fees.totalDue.toLocaleString("en-IN")}`;
      const due = data.fees.nextDueDate
        ? `due ${new Date(data.fees.nextDueDate).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}`
        : "due soon";
      return `${amount} · ${due}`;
    }
    return "";
  }, [data.fees, hasPendingFee]);

  const unreadCount = data.unreadNotifications || 0;
  const isFaceRegistered =
    user?.is_face_registered ?? user?.student_profile?.is_face_registered;
  const showFacePrompt = isFaceRegistered === false;

  const handleLaunchMeet = (url?: string) => {
    if (!url) return;
    Linking.openURL(url).catch(() => {
      Alert.alert("Cannot Open Meet", "Unable to launch the meeting URL.");
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#5300B7" />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#5300B7"]}
            tintColor="#FFFFFF"
          />
        }
      >
        {/* Top Purple Header Banner */}
        <View
          style={[
            styles.purpleHeader,
            { paddingTop: Platform.OS === "ios" ? insets.top + 12 : insets.top + 14 },
          ]}
        >
          <View style={styles.headerLeft}>
            <TouchableOpacity
              style={styles.menuBtn}
              onPress={() => setDrawerVisible(true)}
              activeOpacity={0.8}
              accessibilityLabel="Open navigation menu"
            >
              <View style={styles.menuLine} />
              <View style={styles.menuLine} />
              <View style={styles.menuLine} />
            </TouchableOpacity>

            <View style={{ flex: 1 }}>
              <Text style={styles.heroName} numberOfLines={1}>
                {studentName}
              </Text>
              <Text style={styles.heroSubtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.bellBtn}
            onPress={() => router.push(ROUTES.APP.NOTIFICATIONS)}
            activeOpacity={0.8}
            accessibilityLabel={`${unreadCount} unread notifications`}
          >
            <MaterialIcons name="notifications-none" size={22} color="#0F172A" />
            {unreadCount > 0 && <View style={styles.bellDot} />}
          </TouchableOpacity>
        </View>

        {/* Body Content */}
        <View style={styles.bodyContent}>
          {/* 1. Attendance & Classes Hero Card */}
          <View style={styles.attendanceHeroCard}>
            <View style={styles.heroCardTopRow}>
              <Text style={styles.heroCardTitle}>Attendance & Classes</Text>
              <TouchableOpacity
                onPress={() => router.push(ROUTES.APP.ATTENDANCE)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.thresholdLink,
                    attendanceNum === null
                      ? { color: "#64748B", textDecorationLine: "none" }
                      : !isBelowThreshold && { color: "#006C4A" },
                  ]}
                >
                  {attendanceNum === null
                    ? "No records available"
                    : isBelowThreshold
                    ? `Below ${minAttendanceRequired}%`
                    : "On Track"}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.heroCardMidRow}>
              <View
                style={[
                  styles.heroIconBox,
                  !isBelowThreshold && { backgroundColor: "#ECFDF5" },
                ]}
              >
                <MaterialIcons
                  name="fact-check"
                  size={20}
                  color={isBelowThreshold ? "#B91C1C" : "#006C4A"}
                />
              </View>
              <Text style={styles.heroStatsText}>
                Attendance{" "}
                <Text
                  style={{
                    color: isBelowThreshold ? "#B91C1C" : "#006C4A",
                    fontWeight: "700",
                  }}
                >
                  {attendancePctText}
                </Text>
                {" · "}
                <Text style={{ fontWeight: "700", color: "#0F172A" }}>
                  {todayLectures.length}
                </Text>
                {" classes today · CGPA "}
                <Text style={{ fontWeight: "700", color: "#0F172A" }}>
                  {cgpaText}
                </Text>
              </Text>
            </View>

            <View style={styles.progressRow}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(100, Math.max(0, attendanceNum ?? 0))}%`,
                      backgroundColor: isBelowThreshold ? "#B91C1C" : "#006C4A",
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.progressLabel,
                  !isBelowThreshold && { color: "#006C4A" },
                ]}
              >
                {attendancePctText}
              </Text>
            </View>
          </View>

          {/* Optional Face Registration Prompt */}
          {showFacePrompt && (
            <View style={styles.facePromptBanner}>
              <View style={styles.facePromptIconWrap}>
                <MaterialIcons name="face" size={20} color="#5300B7" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.facePromptTitle}>Register Your Face</Text>
                <Text style={styles.facePromptSubtitle}>
                  Required for biometric attendance check-in.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.facePromptBtn}
                onPress={() => router.push(ROUTES.APP.REGISTER_FACE)}
                activeOpacity={0.8}
              >
                <Text style={styles.facePromptBtnText}>Register</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* 2. Latest Announcement (shown only when available) */}
          {data.latestAnnouncement && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Latest Announcement</Text>
                <TouchableOpacity
                  onPress={() => router.push(ROUTES.APP.ANNOUNCEMENTS)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.sectionActionLink}>View all</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => router.push(ROUTES.APP.ANNOUNCEMENTS)}
                activeOpacity={0.85}
                style={styles.groupCard}
              >
                <Text style={styles.announcementMeta}>
                  {data.latestAnnouncement.category}
                  {data.latestAnnouncement.dateStr
                    ? ` · ${data.latestAnnouncement.dateStr}`
                    : ""}
                </Text>
                <Text style={styles.announcementTitle}>
                  {data.latestAnnouncement.title}
                </Text>
                {!!data.latestAnnouncement.body && (
                  <Text style={styles.announcementBody} numberOfLines={2}>
                    {data.latestAnnouncement.body}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* 3. Ongoing & Upcoming Lectures (immediately after Latest Announcement) */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Ongoing & Upcoming</Text>
              <Text style={styles.sectionCountText}>
                {todayLectures.length} lectures
              </Text>
            </View>

            {todayLectures.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptySubtitle}>No records available</Text>
              </View>
            ) : (
              <View style={styles.groupedWhiteCard}>
                {todayLectures.map((item, idx) => {
                  const rowDivider = idx > 0 && styles.lectureRowDivider;
                  if (item.isOngoing && item.status !== "present") {
                    return (
                      <View
                        key={item.id}
                        style={[styles.activeLectureRow, rowDivider]}
                      >
                        <View style={styles.cardHeaderRow}>
                          <View style={styles.cardMetaLeft}>
                            <View style={styles.codeBadgePrimary}>
                              <Text style={styles.codeBadgeTextPrimary}>
                                {item.courseCode}
                              </Text>
                            </View>
                            <Text style={styles.timeRangeText}>{item.timeRange}</Text>
                          </View>
                          <View style={styles.checkInTag}>
                            <Text style={styles.checkInTagText}>
                              {item.startsIn || "Live Now"}
                            </Text>
                          </View>
                        </View>

                        <Text style={styles.lectureTitle}>{item.title}</Text>
                        <Text style={styles.lectureLocation}>{item.location}</Text>

                        <View style={styles.actionGrid}>
                          <TouchableOpacity
                            style={styles.codeGpsBtn}
                            onPress={() =>
                              router.push({
                                pathname: ROUTES.APP.MARK_ATTENDANCE,
                                params: { scheduleId: String(item.id) },
                              })
                            }
                            activeOpacity={0.8}
                          >
                            <MaterialIcons
                              name="qr-code-scanner"
                              size={17}
                              color="#FFFFFF"
                              style={{ marginRight: 6 }}
                            />
                            <Text style={styles.codeGpsText}>Code + GPS</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.faceCheckInBtn}
                            onPress={() =>
                              router.push({
                                pathname: ROUTES.APP.MARK_ATTENDANCE,
                                params: { scheduleId: String(item.id) },
                              })
                            }
                            activeOpacity={0.8}
                          >
                            <MaterialIcons
                              name="face"
                              size={17}
                              color="#3F008D"
                              style={{ marginRight: 6 }}
                            />
                            <Text style={styles.faceCheckInText}>Face Check-In</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  }

                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[
                        item.isOngoing ? styles.activeLectureRow : styles.upcomingLectureRow,
                        rowDivider,
                      ]}
                      onPress={() => {
                        if (item.meetUrl) {
                          handleLaunchMeet(item.meetUrl);
                        } else if (item.isOngoing) {
                          router.push(ROUTES.APP.MARK_ATTENDANCE);
                        }
                      }}
                      activeOpacity={item.meetUrl || item.isOngoing ? 0.85 : 1}
                    >
                      <View style={styles.cardHeaderRow}>
                        <View style={styles.cardMetaLeft}>
                          <View style={styles.codeBadgeNeutral}>
                            <Text style={styles.codeBadgeTextNeutral}>
                              {item.courseCode}
                            </Text>
                          </View>
                          <Text style={styles.timeRangeText}>{item.timeRange}</Text>
                        </View>
                        {item.isOnline ? (
                          <MaterialIcons name="videocam" size={20} color="#5300B7" />
                        ) : item.status === "present" ? (
                          <View style={styles.presentTag}>
                            <Text style={styles.presentTagText}>Present</Text>
                          </View>
                        ) : item.startsIn ? (
                          <View style={styles.checkInTag}>
                            <Text style={styles.checkInTagText}>{item.startsIn}</Text>
                          </View>
                        ) : null}
                      </View>

                      <Text style={styles.lectureTitleSmall}>{item.title}</Text>
                      <Text style={styles.lectureLocation}>{item.location}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          {/* 4. Assignments & Tasks */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Assignments & Tasks</Text>
            </View>

            {data.pendingAssignments.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptySubtitle}>No records available</Text>
              </View>
            ) : (
              <View style={styles.groupedWhiteCard}>
                {data.pendingAssignments.slice(0, 4).map((a, idx) => {
                  const isOverdue = a.status === "Overdue";
                  return (
                    <TouchableOpacity
                      key={a.id}
                      onPress={() =>
                        router.push(`/(student)/assignments/${a.id}` as any)
                      }
                      activeOpacity={0.75}
                      style={[
                        styles.groupedRow,
                        idx % 2 === 0 ? styles.rowLightGrey : styles.rowDarkGrey,
                        idx > 0 && styles.lectureRowDivider,
                      ]}
                    >
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={styles.rowPrimaryTitle} numberOfLines={1}>
                          {a.title}
                        </Text>
                        <Text style={styles.rowSecondaryText} numberOfLines={1}>
                          {a.courseName} · Due {a.dueStr}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          isOverdue
                            ? styles.badgeOverdue
                            : styles.badgePending,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            isOverdue
                              ? styles.badgeTextOverdue
                              : styles.badgeTextPending,
                          ]}
                        >
                          {a.status}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          {/* 5. Graded Assignment Results (when available) */}
          {data.gradedAssignments.length > 0 && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Graded Assignments</Text>
                <TouchableOpacity
                  onPress={() => router.push(ROUTES.APP.ACADEMICS)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.sectionActionLink}>View all</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.groupedWhiteCard}>
                {data.gradedAssignments.slice(0, 3).map((item, idx) => (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() =>
                      router.push(`/(student)/assignments/${item.id}` as any)
                    }
                    activeOpacity={0.75}
                    style={[
                      styles.groupedRow,
                      idx > 0 && styles.groupedRowDivider,
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.rowPrimaryTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.rowSecondaryText} numberOfLines={1}>
                        {item.courseCode}
                        {item.feedback ? ` · ${item.feedback}` : ""}
                      </Text>
                    </View>
                    <View style={styles.presentTag}>
                      <Text style={styles.presentTagText}>{item.grade}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* 6. Upcoming Examinations */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Upcoming Examinations</Text>
              <TouchableOpacity
                onPress={() => router.push(ROUTES.APP.EXAMS)}
                activeOpacity={0.7}
              >
                <Text style={styles.sectionActionLink}>Full schedule</Text>
              </TouchableOpacity>
            </View>

            {data.upcomingExams.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptySubtitle}>No records available</Text>
              </View>
            ) : (
              <View style={styles.groupedWhiteCard}>
                {data.upcomingExams.map((exam, idx) => {
                  const isFirst = idx === 0;
                  const isReady = exam.badgeTone === "green";
                  return (
                    <TouchableOpacity
                      key={exam.id}
                      onPress={() => router.push(ROUTES.APP.EXAMS)}
                      activeOpacity={0.75}
                      style={[
                        styles.groupedRow,
                        idx % 2 === 0 ? styles.rowLightGrey : styles.rowDarkGrey,
                        idx > 0 && styles.lectureRowDivider,
                      ]}
                    >
                      <View
                        style={[
                          styles.examDateBox,
                          isFirst
                            ? styles.examDateBoxActive
                            : styles.examDateBoxSoft,
                        ]}
                      >
                        <Text
                          style={[
                            styles.examDateMonth,
                            isFirst && { color: "#E9D5FF" },
                          ]}
                        >
                          {exam.monthLabel}
                        </Text>
                        <Text
                          style={[
                            styles.examDateDay,
                            isFirst && { color: "#FFFFFF" },
                          ]}
                        >
                          {exam.dayLabel}
                        </Text>
                      </View>

                      <View style={{ flex: 1, paddingHorizontal: 12 }}>
                        <Text style={styles.rowPrimaryTitle} numberOfLines={1}>
                          {exam.title}
                        </Text>
                        <Text style={styles.rowSecondaryText} numberOfLines={1}>
                          {exam.timeAndType}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.statusBadge,
                          isReady ? styles.badgeGreen : styles.badgeNeutral,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            isReady
                              ? styles.badgeTextGreen
                              : styles.badgeTextNeutral,
                          ]}
                        >
                          {exam.badgeText}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          {/* 7. Library (Shown ONLY when there are overdue books) */}
          {data.libraryInfo && data.libraryInfo.overdueCount > 0 && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Library</Text>
                <TouchableOpacity
                  onPress={() => router.push(ROUTES.APP.LIBRARY)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.sectionActionLink}>My books</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.groupCard}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.rowPrimaryTitle}>
                    {data.libraryInfo.totalIssued}{" "}
                    {data.libraryInfo.totalIssued === 1
                      ? "book issued"
                      : "books issued"}
                  </Text>
                  {!!data.libraryInfo.nextDueLabel && (
                    <Text style={styles.libraryDueText}>
                      {data.libraryInfo.nextDueLabel}
                    </Text>
                  )}
                </View>

                <View style={[styles.sectionHeaderRow, { marginTop: 8, marginBottom: 0 }]}>
                  <Text style={styles.libraryOverdueText} numberOfLines={1}>
                    {data.libraryInfo.overdueCount} overdue
                    {data.libraryInfo.firstOverdueTitle
                      ? `: ${data.libraryInfo.firstOverdueTitle}`
                      : ""}
                  </Text>
                  <TouchableOpacity
                    onPress={() => router.push(ROUTES.APP.LIBRARY)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.renewLink}>Renew</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      <StudentDrawer
        visible={drawerVisible}
        onClose={() => setDrawerVisible(false)}
        attendancePctText={attendancePctText}
        cgpaText={cgpaText}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  scrollView: {
    flex: 1,
  },

  /* Purple Top Banner */
  purpleHeader: {
    backgroundColor: "#5300B7",
    paddingHorizontal: 16,
    paddingBottom: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    paddingRight: 12,
  },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    gap: 4.5,
    marginRight: 12,
  },
  menuLine: {
    width: 17,
    height: 2.5,
    borderRadius: 999,
    backgroundColor: "#0F172A",
  },
  heroName: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "700",
  },
  heroSubtitle: {
    color: "#E9D5FF",
    fontSize: 12.5,
    marginTop: 2,
    fontWeight: "500",
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  bellDot: {
    position: "absolute",
    top: 7,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#DC2626",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },

  /* Main Body */
  bodyContent: {
    paddingHorizontal: 16,
    marginTop: -38,
  },

  /* Hero Attendance & Classes Card */
  attendanceHeroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 24,
  },
  heroCardTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  heroCardTitle: {
    fontSize: 15.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  thresholdLink: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#B91C1C",
    textDecorationLine: "underline",
  },
  heroCardMidRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
  },
  heroIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
  },
  heroStatsText: {
    flex: 1,
    fontSize: 13.5,
    color: "#1E293B",
    lineHeight: 20,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
  },
  progressTrack: {
    flex: 1,
    height: 7,
    backgroundColor: "#E2E8F0",
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
  progressLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#B91C1C",
  },

  /* Optional Banners */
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
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  facePromptTitle: { fontSize: 13.5, fontWeight: "700", color: "#3F008D" },
  facePromptSubtitle: { fontSize: 11.5, color: "#5B21B6", marginTop: 1 },
  facePromptBtn: {
    backgroundColor: "#5300B7",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  facePromptBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },

  feeBanner: {
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FED7AA",
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  feeTitle: { fontSize: 13.5, fontWeight: "700", color: "#9A3412" },
  feeSubtitle: { fontSize: 12, color: "#C2410C", marginTop: 2 },
  payNowBtn: {
    backgroundColor: "#5300B7",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  payNowText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },

  /* Sections */
  sectionBlock: {
    marginBottom: 26,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  sectionActionLink: {
    fontSize: 13,
    fontWeight: "600",
    color: "#5300B7",
  },
  sectionCountText: {
    fontSize: 12.5,
    color: "#334155",
    fontWeight: "500",
  },

  /* Grouped Cards */
  groupCard: {
    backgroundColor: "#F4F3F6",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DCD9E4",
    padding: 14,
  },
  groupedWhiteCard: {
    backgroundColor: "#F4F3F6",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DCD9E4",
    overflow: "hidden",
  },
  groupedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rowLightGrey: {
    backgroundColor: "#F4F3F6",
  },
  rowDarkGrey: {
    backgroundColor: "#E8E6EE",
  },
  groupedRowDivider: {
    borderTopWidth: 1,
    borderTopColor: "#DCD9E4",
  },
  rowPrimaryTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#0F172A",
  },
  rowSecondaryText: {
    fontSize: 12,
    color: "#334155",
    marginTop: 2,
  },

  /* Announcement */
  announcementMeta: {
    fontSize: 12,
    fontWeight: "600",
    color: "#5300B7",
  },
  announcementTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 4,
  },
  announcementBody: {
    fontSize: 13,
    color: "#1E293B",
    lineHeight: 18,
    marginTop: 4,
  },

  /* Lectures */
  emptyCard: {
    backgroundColor: "#F4F3F6",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DCD9E4",
    padding: 16,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  emptySubtitle: {
    fontSize: 12.5,
    color: "#334155",
    textAlign: "center",
    marginTop: 2,
  },
  activeLectureRow: {
    backgroundColor: "#F4F3F6",
    padding: 14,
  },
  upcomingLectureRow: {
    backgroundColor: "#E8E6EE",
    padding: 14,
  },
  lectureRowDivider: {
    borderTopWidth: 1,
    borderTopColor: "#DCD9E4",
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardMetaLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  codeBadgePrimary: {
    backgroundColor: "#FAF5FF",
    borderWidth: 1,
    borderColor: "#E9D5FF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  codeBadgeTextPrimary: {
    color: "#5300B7",
    fontSize: 11.5,
    fontWeight: "700",
  },
  codeBadgeNeutral: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  codeBadgeTextNeutral: {
    color: "#334155",
    fontSize: 11.5,
    fontWeight: "600",
  },
  timeRangeText: { fontSize: 12, color: "#334155", fontWeight: "500" },
  checkInTag: {
    backgroundColor: "#FAF5FF",
    borderWidth: 1,
    borderColor: "#E9D5FF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  checkInTagText: { color: "#5300B7", fontSize: 11, fontWeight: "700" },
  presentTag: {
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  presentTagText: { color: "#065F46", fontSize: 11.5, fontWeight: "700" },
  lectureTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A", marginTop: 8 },
  lectureTitleSmall: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 8,
  },
  lectureLocation: { fontSize: 12, color: "#334155", marginTop: 2 },
  actionGrid: { flexDirection: "row", gap: 10, marginTop: 12 },
  codeGpsBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#5300B7",
    borderRadius: 10,
    paddingVertical: 10,
  },
  codeGpsText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "600" },
  faceCheckInBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F5F3FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    borderRadius: 10,
    paddingVertical: 10,
  },
  faceCheckInText: { color: "#3F008D", fontSize: 12.5, fontWeight: "600" },

  /* Badges */
  pendingCountPill: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pendingCountText: { fontSize: 11.5, fontWeight: "700", color: "#B91C1C" },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeText: { fontSize: 11.5, fontWeight: "700" },
  badgeOverdue: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
  badgeTextOverdue: { color: "#B91C1C" },
  badgePending: { backgroundColor: "#FFF7ED", borderColor: "#FED7AA" },
  badgeTextPending: { color: "#C2410C" },
  badgeGreen: { backgroundColor: "#F0FDF4", borderColor: "#BBF7D0" },
  badgeTextGreen: { color: "#006C4A" },
  badgeNeutral: { backgroundColor: "#F8FAFC", borderColor: "#CBD5E1" },
  badgeTextNeutral: { color: "#334155" },

  /* Exam Date Box */
  examDateBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  examDateBoxActive: { backgroundColor: "#5300B7" },
  examDateBoxSoft: { backgroundColor: "#F3E8FF" },
  examDateMonth: {
    fontSize: 10,
    fontWeight: "700",
    color: "#5300B7",
    lineHeight: 12,
  },
  examDateDay: {
    fontSize: 16,
    fontWeight: "800",
    color: "#5300B7",
    lineHeight: 19,
  },

  /* Library */
  libraryDueText: { fontSize: 12.5, fontWeight: "600", color: "#B45309" },
  libraryOverdueText: {
    flex: 1,
    paddingRight: 10,
    fontSize: 12.5,
    fontWeight: "600",
    color: "#B91C1C",
  },
  renewLink: {
    fontSize: 13,
    fontWeight: "700",
    color: "#5300B7",
    textDecorationLine: "underline",
  },
});

export default StudentDashboardScreen;
