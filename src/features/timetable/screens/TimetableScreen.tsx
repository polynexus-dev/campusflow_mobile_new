import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  RefreshControl,
  Platform,
  Linking,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons, Feather } from "@expo/vector-icons";
import { useAuthStore } from "@store/authStore";
import { ROUTES } from "@/constants/route";
import { timetableApi } from "../api/timetableApi";
import { attendanceApi } from "@/features/attendance/api/attendanceApi";
import { StudentDrawer } from "@/features/dashboard/components/StudentDrawer";

export interface StudentLectureItem {
  id: string | number;
  courseCode: string;
  title: string;
  timeRange: string;
  location: string;
  mode: "In-Person" | "Online" | "Lab";
  semesterSec?: string;
  meetUrl?: string;
  day: string; // "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat"
  date?: string;
  startTimeMinutes?: number;
  endTimeMinutes?: number;
}

const DAY_ORDER: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

const parseTimeToMinutes = (timeStr?: string): number => {
  if (!timeStr) return 0;
  const clean = timeStr.trim();
  const match = clean.match(/(\d+):(\d+)/);
  if (!match) return 0;
  let hours = parseInt(match[1], 10) || 0;
  const minutes = parseInt(match[2], 10) || 0;
  if (/pm/i.test(clean) && hours < 12) hours += 12;
  if (/am/i.test(clean) && hours === 12) hours = 0;
  return hours * 60 + minutes;
};

const sortSchedulesAcrossWeek = (list: StudentLectureItem[]): StudentLectureItem[] => {
  return [...list].sort((a, b) => {
    if (a.date && b.date && a.date !== b.date) {
      return a.date.localeCompare(b.date);
    }
    const dayA = DAY_ORDER[a.day] ?? 99;
    const dayB = DAY_ORDER[b.day] ?? 99;
    if (dayA !== dayB) {
      return dayA - dayB;
    }
    const startA = a.startTimeMinutes ?? parseTimeToMinutes(a.timeRange.split("–")[0]);
    const startB = b.startTimeMinutes ?? parseTimeToMinutes(b.timeRange.split("–")[0]);
    if (startA !== startB) {
      return startA - startB;
    }
    const endA = a.endTimeMinutes ?? parseTimeToMinutes(a.timeRange.split("–")[1]);
    const endB = b.endTimeMinutes ?? parseTimeToMinutes(b.timeRange.split("–")[1]);
    return endA - endB;
  });
};

const DEFAULT_STUDENT_LECTURES: StudentLectureItem[] = [];

export const TimetableScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);

  // Drawer state
  const [drawerVisible, setDrawerVisible] = useState(false);

  // Dynamic Day calculation for current week (Mon - Sat)
  const weekDays = useMemo(() => {
    const today = new Date();
    const currentDayOfWeek = today.getDay(); // 0 is Sunday, 1 is Monday...
    const diffToMonday = currentDayOfWeek === 0 ? -6 : 1 - currentDayOfWeek;
    const monday = new Date(today);
    monday.setDate(today.getDate() + diffToMonday);

    const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const fullNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

    return dayLabels.map((short, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const dateString = `${year}-${month}-${day}`;
      return {
        short,
        fullName: fullNames[idx],
        dateNumber: d.getDate(),
        dateString,
        isToday: d.toDateString() === today.toDateString(),
      };
    });
  }, []);

  // Selected Day state - default to current day if Mon-Sat, else "Tue"
  const [selectedDay, setSelectedDay] = useState<string>(() => {
    const today = new Date();
    const dayMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const currentShort = dayMap[today.getDay()];
    if (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].includes(currentShort)) {
      return currentShort;
    }
    return "Tue";
  });

  // Lectures state
  const [lectures, setLectures] = useState<StudentLectureItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Student initials for avatar
  const initials = useMemo(() => {
    const name =
      user?.first_name || user?.last_name
        ? `${user.first_name || ""} ${user.last_name || ""}`.trim()
        : user?.username || "Student";
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase() || "DP";
  }, [user]);

  // Fetch timetable from backend route GET /schedules/
  const fetchTimetable = useCallback(async () => {
    try {
      setLoading(true);
      const res = await timetableApi.getSchedules();

      let list: any[] = [];
      if (Array.isArray(res)) {
        list = res;
      } else if (res && Array.isArray(res.results)) {
        list = res.results;
      } else if (res && Array.isArray(res.data)) {
        list = res.data;
      } else if (res && Array.isArray(res.schedules)) {
        list = res.schedules;
      } else if (res && typeof res === "object") {
        for (const [key, val] of Object.entries(res)) {
          if (Array.isArray(val)) {
            val.forEach((item) => {
              if (item && typeof item === "object") {
                list.push({ ...item, day_of_week: item.day_of_week || key });
              }
            });
          }
        }
      }

      // Fallback: If schedules endpoint returned nothing, try attendance lectures
      if (list.length === 0) {
        try {
          const lecRes = await attendanceApi.getLectures();
          const lecList = lecRes.results || lecRes;
          if (Array.isArray(lecList) && lecList.length > 0) {
            list = lecList;
          }
        } catch {
          // Ignore fallback error
        }
      }

      if (list.length > 0) {
        const dayMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

        const mapped: StudentLectureItem[] = list.map((item: any, idx: number) => {
          let dayShort = "Mon";
          let itemDateStr = "";

          if (item.date) {
            const cleanDate = String(item.date).split("T")[0];
            itemDateStr = cleanDate;
            const parsed = new Date(cleanDate + "T00:00:00");
            if (!isNaN(parsed.getTime())) {
              dayShort = dayMap[parsed.getDay()] || "Mon";
            }
          }

          if (item.day_of_week !== undefined && item.day_of_week !== null) {
            const raw = String(item.day_of_week).toLowerCase().trim();
            if (raw.includes("mon") || raw === "1") dayShort = "Mon";
            else if (raw.includes("tue") || raw === "2") dayShort = "Tue";
            else if (raw.includes("wed") || raw === "3") dayShort = "Wed";
            else if (raw.includes("thu") || raw === "4") dayShort = "Thu";
            else if (raw.includes("fri") || raw === "5") dayShort = "Fri";
            else if (raw.includes("sat") || raw === "6") dayShort = "Sat";
            else if (raw.includes("sun") || raw === "0" || raw === "7") dayShort = "Sun";
          }

          if (!itemDateStr) {
            const matchedWeekDay = weekDays.find((w) => w.short === dayShort);
            if (matchedWeekDay) {
              itemDateStr = matchedWeekDay.dateString;
            }
          }

          const rawStartTime = item.start_time || "09:00:00";
          const rawEndTime = item.end_time || "10:30:00";
          const startTimeClean = rawStartTime.slice(0, 5);
          const endTimeClean = rawEndTime.slice(0, 5);
          const timeRange = `${startTimeClean} – ${endTimeClean}`;
          const startMinutes = parseTimeToMinutes(rawStartTime);
          const endMinutes = parseTimeToMinutes(rawEndTime);

          const isOnline = Boolean(item.meeting_url || item.is_online || item.mode === "Online");
          const title = item.title || item.course_name || item.subject_name || item.name || "Lecture";
          const isLab = Boolean(
            item.mode === "Lab" ||
            title.toLowerCase().includes("lab") ||
            (item.classroom_name || item.room || item.location || "").toLowerCase().includes("lab")
          );
          const mode: "In-Person" | "Online" | "Lab" = isOnline ? "Online" : isLab ? "Lab" : "In-Person";

          const roomStr = item.classroom_name || item.room || item.location || "Room 101";
          const teacherStr =
            item.teacher_name ||
            item.faculty_name ||
            item.professor_name ||
            item.instructor_name ||
            item.lecturer_name ||
            item.teacher?.name ||
            (item.teacher?.first_name
              ? `${item.teacher.first_name} ${item.teacher.last_name || ""}`.trim()
              : "");
          const location = teacherStr ? `${roomStr} · ${teacherStr}` : roomStr;

          const semester = item.semester || "Semester 3";
          const section = item.section || item.section_division || "Sec A";
          const semesterSec = `${semester} · ${section}`;

          return {
            id: item.id || `api-slot-${idx}`,
            courseCode: item.course_code || item.subject_code || (typeof item.course === "string" ? item.course : `CS${item.course || 201}`),
            title,
            timeRange,
            location,
            mode,
            semesterSec,
            meetUrl: item.meeting_url,
            day: dayShort,
            date: itemDateStr,
            startTimeMinutes: startMinutes,
            endTimeMinutes: endMinutes,
          };
        });

        setLectures(sortSchedulesAcrossWeek(mapped));
      } else {
        setLectures([]);
      }
    } catch {
      setLectures([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [weekDays]);

  useEffect(() => {
    fetchTimetable();
  }, [fetchTimetable]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchTimetable();
  };

  // Filtered lectures for selected day
  const filteredLectures = useMemo(() => {
    return lectures.filter((item) => item.day === selectedDay);
  }, [lectures, selectedDay]);

  // Open Google Meet
  const handleLaunchMeet = (url?: string) => {
    const targetUrl = url || "https://meet.google.com/abc-defg-hij";
    Linking.openURL(targetUrl).catch(() => {
      Alert.alert("Cannot Open Meet", "Unable to launch the meeting URL.");
    });
  };

  // Open Attendance
  const handleOpenAttendance = (scheduleId?: string | number) => {
    if (scheduleId && !Number.isNaN(Number(scheduleId))) {
      router.push({
        pathname: ROUTES.APP.MARK_ATTENDANCE,
        params: { scheduleId: String(scheduleId) },
      });
      return;
    }
    router.push(ROUTES.APP.MARK_ATTENDANCE);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAF9FB" />

      {/* Top App Header */}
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

          {/* Title and Subtitle */}
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Timetable
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              Lectures & Online Classes
            </Text>
          </View>
        </View>

        {/* Notifications Icon Button with Badge */}
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => router.push(ROUTES.APP.NOTIFICATIONS)}
            activeOpacity={0.7}
            accessibilityLabel="Notifications"
          >
            <MaterialIcons name="notifications" size={20} color="#1A1C1D" />
          </TouchableOpacity>
          <View style={styles.notificationBadge}>
            <Text style={styles.notificationBadgeText}>2</Text>
          </View>
        </View>
      </View>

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
        {/* Day-of-Week Selector Strip (Mon - Sat) */}
        <View style={styles.dayStripContainer}>
          {weekDays.map((item) => {
            const isSelected = selectedDay === item.short;
            return (
              <TouchableOpacity
                key={item.short}
                onPress={() => setSelectedDay(item.short)}
                activeOpacity={0.75}
                style={[
                  styles.dayButton,
                  isSelected ? styles.dayButtonSelected : styles.dayButtonUnselected,
                ]}
              >
                <Text
                  style={[
                    styles.dayLabelText,
                    isSelected ? styles.dayTextSelected : styles.dayTextUnselected,
                  ]}
                >
                  {item.short}
                </Text>
                <Text
                  style={[
                    styles.dateNumText,
                    isSelected ? styles.dayTextSelected : styles.dayTextUnselected,
                  ]}
                >
                  {item.dateNumber}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Scheduled Slots & Lectures List */}
        {loading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color="#5300B7" />
            <Text style={styles.loadingText}>Loading timetable...</Text>
          </View>
        ) : filteredLectures.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Feather name="calendar" size={38} color="#CCC3D7" />
            <Text style={styles.emptyTitle}>No Classes Scheduled</Text>
            <Text style={styles.emptySubtitle}>
              No scheduled classes found for {selectedDay}.
            </Text>
          </View>
        ) : (
          <View style={styles.lecturesList}>
            {filteredLectures.map((lecture) => {
              const isInPerson = lecture.mode === "In-Person";
              const isOnline = lecture.mode === "Online";
              const isLab = lecture.mode === "Lab";

              const selectedDayObj = weekDays.find((d) => d.short === selectedDay);
              const now = new Date();
              const nowMinutes = now.getHours() * 60 + now.getMinutes();
              const startMin =
                lecture.startTimeMinutes ??
                parseTimeToMinutes(lecture.timeRange.split("–")[0]);
              const endMin =
                lecture.endTimeMinutes ??
                parseTimeToMinutes(lecture.timeRange.split("–")[1]);
              const isLectureLiveNow =
                Boolean(selectedDayObj?.isToday) &&
                endMin > startMin &&
                startMin <= nowMinutes &&
                nowMinutes <= endMin;

              return (
                <View key={lecture.id} style={styles.lectureCard}>
                  {/* Card Meta Row */}
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.cardMetaLeft}>
                      <View
                        style={[
                          styles.courseCodeBadge,
                          isInPerson ? styles.courseCodeBadgePrimary : styles.courseCodeBadgeNeutral,
                        ]}
                      >
                        <Text
                          style={[
                            styles.courseCodeText,
                            isInPerson ? styles.courseCodeTextPrimary : styles.courseCodeTextNeutral,
                          ]}
                        >
                          {lecture.courseCode}
                        </Text>
                      </View>
                      <Text style={styles.timeRangeText}>{lecture.timeRange}</Text>
                    </View>

                    {/* Right Mode Tag */}
                    <View>
                      {isInPerson ? (
                        <View style={styles.inPersonTag}>
                          <Text style={styles.inPersonTagText}>In-Person</Text>
                        </View>
                      ) : isOnline ? (
                        <View style={styles.onlineTag}>
                          <Text style={styles.onlineTagText}>Online</Text>
                        </View>
                      ) : (
                        <View style={styles.labTag}>
                          <Text style={styles.labTagText}>Lab</Text>
                        </View>
                      )}
                    </View>
                  </View>

                  {/* Title & Subtitle */}
                  <Text style={styles.cardTitle}>{lecture.title}</Text>
                  <Text style={styles.cardSubtitle}>{lecture.location}</Text>

                  {/* Card Footer: In-Person */}
                  {isInPerson && (
                    <>
                      <View style={styles.dividerLine} />
                      <View style={styles.cardFooter}>
                        <Text style={styles.footerLeftText}>
                          {lecture.semesterSec || "Semester 3 · Sec A"}
                        </Text>
                        {isLectureLiveNow && (
                          <TouchableOpacity
                            style={styles.markAttendanceBtn}
                            onPress={() => handleOpenAttendance(lecture.id)}
                            activeOpacity={0.85}
                          >
                            <MaterialIcons name="qr-code-scanner" size={16} color="#FFFFFF" />
                            <Text style={styles.markAttendanceBtnText}>Mark Attendance</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </>
                  )}

                  {/* Card Footer: Online */}
                  {isOnline && (
                    <>
                      <View style={styles.dividerLine} />
                      <View style={styles.cardFooter}>
                        <Text style={styles.footerLeftText} numberOfLines={1}>
                          {lecture.meetUrl?.replace(/^https?:\/\//, "") || "meet.google.com/abc-defg-hij"}
                        </Text>
                        <TouchableOpacity
                          onPress={() => handleLaunchMeet(lecture.meetUrl)}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.footerActionText}>Join Class</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Slide-Over Student Drawer */}
      <StudentDrawer visible={drawerVisible} onClose={() => setDrawerVisible(false)} />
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
  avatarButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F7EDFF",
    borderWidth: 1,
    borderColor: "#CCC3D7",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  avatarText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#3F008D",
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
    top: -2,
    right: -2,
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
    fontSize: 10,
    fontWeight: "700",
    lineHeight: 12,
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

  /* Day Selector Strip */
  dayStripContainer: {
    flexDirection: "row",
    gap: 6,
  },
  dayButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  dayButtonSelected: {
    backgroundColor: "#5300B7",
  },
  dayButtonUnselected: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
  },
  dayLabelText: {
    fontSize: 11,
    fontWeight: "600",
    lineHeight: 14,
  },
  dateNumText: {
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
    marginTop: 2,
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  dayTextSelected: {
    color: "#FFFFFF",
  },
  dayTextUnselected: {
    color: "#4A4455",
  },

  /* Lectures List */
  lecturesList: {
    gap: 12,
  },
  lectureCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 12,
    padding: 14,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardMetaLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  courseCodeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  courseCodeBadgePrimary: {
    backgroundColor: "#F7EDFF",
  },
  courseCodeBadgeNeutral: {
    backgroundColor: "#F4F3F5",
  },
  courseCodeText: {
    fontSize: 12,
    fontWeight: "700",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  courseCodeTextPrimary: {
    color: "#5300B7",
  },
  courseCodeTextNeutral: {
    color: "#4A4455",
  },
  timeRangeText: {
    fontSize: 12,
    color: "#4A4455",
    marginLeft: 8,
    fontWeight: "500",
  },

  /* Mode Tags */
  inPersonTag: {
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  inPersonTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#006C4A",
  },
  onlineTag: {
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  onlineTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#5300B7",
  },
  labTag: {
    backgroundColor: "#F4F3F5",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  labTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4A4455",
  },

  /* Title & Subtitle */
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 8,
    lineHeight: 22,
  },
  cardSubtitle: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 3,
    fontWeight: "400",
  },

  /* Divider */
  dividerLine: {
    height: 1,
    backgroundColor: "#E3E2E4",
    marginVertical: 10,
  },

  /* Footer */
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  footerLeftText: {
    fontSize: 12,
    color: "#4A4455",
    flex: 1,
    marginRight: 8,
  },
  footerActionText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#5300B7",
  },
  markAttendanceBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#5300B7",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    shadowColor: "#5300B7",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  markAttendanceBtnText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  /* Loading & Empty States */
  loadingContainer: {
    paddingVertical: 40,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: "#4A4455",
  },
  emptyContainer: {
    paddingVertical: 60,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#7B7486",
    textAlign: "center",
    paddingHorizontal: 32,
  },
});

export default TimetableScreen;
