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
  TextInput,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons, Feather } from "@expo/vector-icons";
import { useAuthStore } from "@store/authStore";
import { ROUTES } from "@/constants/route";
import { timetableApi } from "@/features/timetable/api/timetableApi";
import { facultyApi } from "@/features/faculty/api/facultyApi";
import { FacultyDrawer } from "@/features/faculty/components/FacultyDrawer";
import { BottomSheet } from "@/shared/ui/BottomSheet";

export interface LectureItem {
  id: string | number;
  courseCode: string;
  title: string;
  timeRange: string;
  location: string;
  mode: "In-Person" | "Online" | "Lab";
  code?: string;
  meetUrl?: string;
  scope: "my_classes" | "all_dept";
  day: string; // e.g. "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"
  date?: string; // "YYYY-MM-DD"
  startTimeMinutes?: number;
  endTimeMinutes?: number;
  instructor?: string;
  semester?: string;
  academicYear?: string;
}

const DAY_ORDER: Record<string, number> = {
  Mon: 0,
  Monday: 0,
  Tue: 1,
  Tuesday: 1,
  Wed: 2,
  Wednesday: 2,
  Thu: 3,
  Thursday: 3,
  Fri: 4,
  Friday: 4,
  Sat: 5,
  Saturday: 5,
  Sun: 6,
  Sunday: 6,
};

/**
 * Parses time string (e.g. "09:00", "09:00:00", "9:30 AM", "14:15") to total minutes from midnight
 */
export const parseTimeToMinutes = (timeStr?: string): number => {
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

/**
 * Sorts schedules chronologically across the week:
 * 1. Primary: Date comparison (if both have date strings)
 * 2. Secondary: Day of week order (Mon -> Tue -> Wed -> Thu -> Fri -> Sat)
 * 3. Tertiary: Start time ascending (09:00 before 11:00 before 14:00)
 * 4. Quaternary: End time ascending
 */
export const sortSchedulesAcrossWeek = (list: LectureItem[]): LectureItem[] => {
  return [...list].sort((a, b) => {
    // 1. Primary: Date (if both items have valid ISO dates 'YYYY-MM-DD' and differ)
    if (a.date && b.date && a.date !== b.date) {
      return a.date.localeCompare(b.date);
    }

    // 2. Secondary: Day of week index (Mon=0, Tue=1, Wed=2, Thu=3, Fri=4, Sat=5, Sun=6)
    const dayA = DAY_ORDER[a.day] ?? 99;
    const dayB = DAY_ORDER[b.day] ?? 99;
    if (dayA !== dayB) {
      return dayA - dayB;
    }

    // 3. Tertiary: Start time in minutes
    const startA = a.startTimeMinutes ?? parseTimeToMinutes(a.timeRange.split("–")[0]);
    const startB = b.startTimeMinutes ?? parseTimeToMinutes(b.timeRange.split("–")[0]);
    if (startA !== startB) {
      return startA - startB;
    }

    // 4. Quaternary: End time in minutes
    const endA = a.endTimeMinutes ?? parseTimeToMinutes(a.timeRange.split("–")[1]);
    const endB = b.endTimeMinutes ?? parseTimeToMinutes(b.timeRange.split("–")[1]);
    return endA - endB;
  });
};

const DEFAULT_LECTURES: LectureItem[] = [];

export const FacultyTimetableScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);

  // Drawer state
  const [drawerVisible, setDrawerVisible] = useState(false);

  // Scope filter: 'my_classes' or 'all_dept'
  const [scope, setScope] = useState<"my_classes" | "all_dept">("my_classes");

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
        monthName: d.toLocaleString("default", { month: "short" }),
        isToday: d.toDateString() === today.toDateString(),
      };
    });
  }, []);

  // Lectures state - initial state sorted across the week
  const [lectures, setLectures] = useState<LectureItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Set default selected day: either today if Mon-Sat, or "Tue" matching reference
  const [selectedDay, setSelectedDay] = useState<string>(() => {
    const today = new Date();
    const dayMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const currentShort = dayMap[today.getDay()];
    if (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].includes(currentShort)) {
      return currentShort;
    }
    return "Tue";
  });

  // Active selected day metadata
  const activeWeekDay = useMemo(() => {
    return weekDays.find((w) => w.short === selectedDay) || weekDays[0];
  }, [weekDays, selectedDay]);

  // Modal: Add New Lecture
  const [newLectureVisible, setNewLectureVisible] = useState(false);
  const [newCourseCode, setNewCourseCode] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newTime, setNewTime] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newMode, setNewMode] = useState<"In-Person" | "Online" | "Lab">("In-Person");
  const [newMeetUrl, setNewMeetUrl] = useState("");

  // Fetch schedules from backend route GET: /schedules/
  const fetchSchedules = useCallback(async () => {
    try {
      setLoading(true);
      // Calls GET: base_url/schedules/
      const res = await facultyApi.getSchedules();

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

      if (list.length > 0) {
        const dayMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

        const mapped: LectureItem[] = list.map((item: any, idx: number) => {
          // 1. Resolve Day and Date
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

          // If no date was returned on the item, derive the current week's matching date
          if (!itemDateStr) {
            const matchedWeekDay = weekDays.find((w) => w.short === dayShort);
            if (matchedWeekDay) {
              itemDateStr = matchedWeekDay.dateString;
            }
          }

          // 2. Parse times
          const rawStartTime = item.start_time || "09:00:00";
          const rawEndTime = item.end_time || "10:30:00";
          const startTimeClean = rawStartTime.slice(0, 5);
          const endTimeClean = rawEndTime.slice(0, 5);
          const timeRange = `${startTimeClean} – ${endTimeClean}`;
          const startMinutes = parseTimeToMinutes(rawStartTime);
          const endMinutes = parseTimeToMinutes(rawEndTime);

          // 3. Delivery Mode & Scope
          const isOnline = Boolean(item.meeting_url || item.is_online || item.mode === "Online");
          const title = item.title || item.course_name || item.subject_name || item.name || "Lecture Slot";
          const isLab = Boolean(
            item.mode === "Lab" ||
            title.toLowerCase().includes("lab") ||
            (item.classroom_name || item.room || item.location || "").toLowerCase().includes("lab")
          );
          const mode: "In-Person" | "Online" | "Lab" = isOnline ? "Online" : isLab ? "Lab" : "In-Person";

          const isMyClass = Boolean(
            !user?.id ||
            item.faculty === user.id ||
            item.faculty_id === user.id ||
            item.instructor_id === user.id ||
            item.teacher_id === user.id ||
            (user.username && item.faculty_username === user.username) ||
            (user.username && item.username === user.username) ||
            (user.first_name && item.faculty_name && item.faculty_name.toLowerCase().includes(user.first_name.toLowerCase()))
          );

          return {
            id: item.id || `api-slot-${idx}`,
            courseCode: item.course_code || item.subject_code || (typeof item.course === "string" ? item.course : `CS${item.course || 201}`),
            title,
            timeRange,
            location: item.classroom_name || item.room || item.location || "Room 101",
            mode,
            code: item.code ? `Code: ${item.code}` : undefined,
            meetUrl: item.meeting_url,
            scope: isMyClass ? "my_classes" : "all_dept",
            day: dayShort,
            date: itemDateStr,
            startTimeMinutes: startMinutes,
            endTimeMinutes: endMinutes,
            instructor: item.faculty_name || item.teacher_name,
            semester: item.semester,
            academicYear: item.academic_year,
          };
        });

        // Sort chronologically across the week based on date and time
        const sorted = sortSchedulesAcrossWeek(mapped);
        setLectures(sorted);
      } else {
        // Fallback to sorted defaults if API returns empty array
        setLectures([]);
      }
    } catch (err) {
      console.warn("Failed to load /schedules/, using fallback week schedules:", err);
      setLectures([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, weekDays]);

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchSchedules();
  };

  // Filtered lectures for active Day and active Scope
  const filteredLectures = useMemo(() => {
    return lectures.filter((item) => {
      const matchDay = item.day === selectedDay;
      if (!matchDay) return false;
      if (scope === "my_classes") {
        return item.scope === "my_classes";
      }
      return true; // "all_dept" includes everything
    });
  }, [lectures, selectedDay, scope]);

  // Open Google Meet
  const handleLaunchMeet = (url?: string) => {
    const targetUrl = url || "https://meet.google.com/xyz-uvw";
    Linking.openURL(targetUrl).catch(() => {
      Alert.alert("Cannot Open Meet", "Unable to launch the meeting URL.");
    });
  };

  // Open Attendance
  const handleOpenAttendance = () => {
    router.push(ROUTES.FACULTY.ATTENDANCE);
  };

  // Handle Add New Lecture
  const handleAddLecture = async () => {
    if (!newCourseCode.trim() || !newTitle.trim()) {
      Alert.alert("Missing Fields", "Please enter at least Course Code and Title.");
      return;
    }

    const timeStr = newTime.trim() || "11:00 – 12:30";
    const parts = timeStr.split("–").map((s) => s.trim());
    const rawStart = parts[0] || "11:00";
    const rawEnd = parts[1] || "12:30";
    const startTimeClean = rawStart.length === 5 ? `${rawStart}:00` : rawStart;
    const endTimeClean = rawEnd.length === 5 ? `${rawEnd}:00` : rawEnd;

    const dayFullName = activeWeekDay?.fullName || "Monday";
    const targetDate = activeWeekDay?.dateString;

    const startMinutes = parseTimeToMinutes(startTimeClean);
    const endMinutes = parseTimeToMinutes(endTimeClean);

    const newLocalItem: LectureItem = {
      id: `custom-${Date.now()}`,
      courseCode: newCourseCode.trim().toUpperCase(),
      title: newTitle.trim(),
      timeRange: `${startTimeClean.slice(0, 5)} – ${endTimeClean.slice(0, 5)}`,
      location: newLocation.trim() || "Room 102",
      mode: newMode,
      meetUrl: newMode === "Online" ? newMeetUrl.trim() || "https://meet.google.com/new-lec" : undefined,
      code: newMode === "In-Person" ? `Code: ${Math.random().toString(36).substring(2, 7).toUpperCase()}` : undefined,
      scope: "my_classes",
      day: selectedDay,
      date: targetDate,
      startTimeMinutes: startMinutes,
      endTimeMinutes: endMinutes,
    };

    try {
      await facultyApi.createSchedule({
        course: 1,
        course_code: newCourseCode.trim().toUpperCase(),
        course_name: newTitle.trim(),
        day_of_week: dayFullName,
        start_time: startTimeClean,
        end_time: endTimeClean,
        classroom: 1,
        classroom_name: newLocation.trim() || "Room 102",
        semester: "Semester 3",
        academic_year: "2026-2027",
        date: targetDate,
      });
      // Re-fetch to get synced backend schedules
      await fetchSchedules();
    } catch {
      // Fallback: update local state sorted across the week
      setLectures((prev) => sortSchedulesAcrossWeek([...prev, newLocalItem]));
    }

    setNewLectureVisible(false);
    setNewCourseCode("");
    setNewTitle("");
    setNewTime("");
    setNewLocation("");
    setNewMeetUrl("");
    Alert.alert("Lecture Scheduled", `New lecture has been added to ${dayFullName}'s schedule.`);
  };

  const department = user?.department || "CSE Dept";

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAF9FB" />

      {/* Top App Header (Shell Parity) */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Platform.OS === "ios" ? insets.top + 8 : insets.top + 12,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          {/* Hamburger Menu Button with generous space following it */}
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
              Timetable
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {department} · Sem 3 · 2026–27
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

        {/* Scope Filter & Schedule Action */}
        <View style={styles.scopeFilterRow}>
          <View style={styles.filterPillsGroup}>
            <TouchableOpacity
              onPress={() => setScope("my_classes")}
              activeOpacity={0.7}
              style={[
                styles.filterPill,
                scope === "my_classes" ? styles.filterPillActive : styles.filterPillInactive,
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  scope === "my_classes" ? styles.filterPillTextActive : styles.filterPillTextInactive,
                ]}
              >
                My Classes
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setScope("all_dept")}
              activeOpacity={0.7}
              style={[
                styles.filterPill,
                scope === "all_dept" ? styles.filterPillActive : styles.filterPillInactive,
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  scope === "all_dept" ? styles.filterPillTextActive : styles.filterPillTextInactive,
                ]}
              >
                All CSE
              </Text>
            </TouchableOpacity>
          </View>

          {/* New Lecture Button */}
          <TouchableOpacity
            onPress={() => setNewLectureVisible(true)}
            activeOpacity={0.8}
            style={styles.newLectureButton}
          >
            <MaterialIcons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.newLectureButtonText}>New Lecture</Text>
          </TouchableOpacity>
        </View>

        {/* Active Day Context Banner */}
        <View style={styles.dayContextBanner}>
          <Text style={styles.dayContextTitle}>
            {activeWeekDay.fullName}, {activeWeekDay.monthName} {activeWeekDay.dateNumber}
          </Text>
          <View style={styles.dayContextPill}>
            <Text style={styles.dayContextPillText}>
              {filteredLectures.length} {filteredLectures.length === 1 ? "period" : "periods"}
            </Text>
          </View>
        </View>

        {/* Scheduled Slots & Lectures List */}
        {loading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color="#5300B7" />
            <Text style={styles.loadingText}>Loading schedules...</Text>
          </View>
        ) : filteredLectures.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Feather name="calendar" size={38} color="#CCC3D7" />
            <Text style={styles.emptyTitle}>No Lectures Scheduled</Text>
            <Text style={styles.emptySubtitle}>
              No {scope === "my_classes" ? "classes" : "department lectures"} found for {selectedDay}.
              Tap "+ New Lecture" to schedule one.
            </Text>
          </View>
        ) : (
          <View style={styles.lecturesList}>
            {filteredLectures.map((lecture) => {
              const isOnline = lecture.mode === "Online";
              const isInPerson = lecture.mode === "In-Person";
              const isLab = lecture.mode === "Lab";

              return (
                <View key={lecture.id} style={styles.lectureCard}>
                  {/* Card Header */}
                  <View style={styles.cardHeader}>
                    <View style={styles.cardHeaderLeft}>
                      {/* Meta badge & time row */}
                      <View style={styles.cardMetaRow}>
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

                      {/* Title & Subtitle */}
                      <Text style={styles.cardTitle}>{lecture.title}</Text>
                      <Text style={styles.cardSubtitle}>{lecture.location}</Text>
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
                        <TouchableOpacity activeOpacity={0.7} style={styles.editIconBtn}>
                          <MaterialIcons name="edit" size={18} color="#7B7486" />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  {/* Card Footer */}
                  {isInPerson && (
                    <View style={styles.cardFooter}>
                      <Text style={styles.footerCodeText}>{lecture.code || "Code: A8X21"}</Text>
                      <TouchableOpacity onPress={handleOpenAttendance} activeOpacity={0.7}>
                        <Text style={styles.footerActionText}>Open Attendance</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {isOnline && (
                    <View style={styles.cardFooter}>
                      <Text style={styles.footerMeetUrl} numberOfLines={1}>
                        {lecture.meetUrl || "meet.google.com/xyz-uvw"}
                      </Text>
                      <TouchableOpacity
                        onPress={() => handleLaunchMeet(lecture.meetUrl)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.footerActionText}>Launch Meet</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Slide-Over Faculty Drawer */}
      <FacultyDrawer visible={drawerVisible} onClose={() => setDrawerVisible(false)} />

      {/* BottomSheet: Create New Lecture */}
      <BottomSheet
        visible={newLectureVisible}
        onClose={() => setNewLectureVisible(false)}
        title="New Lecture"
        subtitle={`Schedule lecture for ${selectedDay}`}
        maxHeight="85%"
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          <Text style={styles.inputLabel}>Course Code *</Text>
          <TextInput
            placeholder="e.g. 21CS31 or CS202"
            value={newCourseCode}
            onChangeText={setNewCourseCode}
            style={styles.textInput}
            placeholderTextColor="#958DA1"
          />

          <Text style={styles.inputLabel}>Lecture Title *</Text>
          <TextInput
            placeholder="e.g. Data Structures & Algorithms"
            value={newTitle}
            onChangeText={setNewTitle}
            style={styles.textInput}
            placeholderTextColor="#958DA1"
          />

          <View style={styles.formRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Time Range</Text>
              <TextInput
                placeholder="09:00 – 10:30"
                value={newTime}
                onChangeText={setNewTime}
                style={styles.textInput}
                placeholderTextColor="#958DA1"
              />
            </View>
            <View style={{ width: 12 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Room / Venue</Text>
              <TextInput
                placeholder="Room 101"
                value={newLocation}
                onChangeText={setNewLocation}
                style={styles.textInput}
                placeholderTextColor="#958DA1"
              />
            </View>
          </View>

          <Text style={styles.inputLabel}>Delivery Mode</Text>
          <View style={styles.modeToggleGroup}>
            {(["In-Person", "Online", "Lab"] as const).map((m) => (
              <TouchableOpacity
                key={m}
                onPress={() => setNewMode(m)}
                style={[
                  styles.modeOptionBtn,
                  newMode === m ? styles.modeOptionBtnActive : styles.modeOptionBtnInactive,
                ]}
              >
                <Text
                  style={[
                    styles.modeOptionText,
                    newMode === m ? styles.modeOptionTextActive : styles.modeOptionTextInactive,
                  ]}
                >
                  {m}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {newMode === "Online" && (
            <View style={{ marginTop: 12 }}>
              <Text style={styles.inputLabel}>Google Meet / Meeting URL</Text>
              <TextInput
                placeholder="https://meet.google.com/xyz-uvw"
                value={newMeetUrl}
                onChangeText={setNewMeetUrl}
                style={styles.textInput}
                placeholderTextColor="#958DA1"
                keyboardType="url"
              />
            </View>
          )}

          <TouchableOpacity
            onPress={handleAddLecture}
            activeOpacity={0.8}
            style={styles.submitModalBtn}
          >
            <Text style={styles.submitModalBtnText}>Schedule Lecture</Text>
          </TouchableOpacity>
        </ScrollView>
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
  /* Hamburger menu button with explicit space following it */
  menuButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16, // Generous space after hamburger menu as requested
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

  /* Scroll Content */
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },

  /* Day-of-Week Selector Strip */
  dayStripContainer: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 16,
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
    fontWeight: "500",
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

  /* Scope Filter & Schedule Action */
  scopeFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginTop: 16,
    marginBottom: 12,
  },
  filterPillsGroup: {
    flexDirection: "row",
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  filterPillActive: {
    backgroundColor: "#F7EDFF",
  },
  filterPillInactive: {
    backgroundColor: "#F4F3F5",
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: "600",
  },
  filterPillTextActive: {
    color: "#3F008D",
  },
  filterPillTextInactive: {
    color: "#4A4455",
  },
  newLectureButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#5300B7",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 4,
  },
  newLectureButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  dayContextBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  dayContextTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
    letterSpacing: -0.2,
  },
  dayContextPill: {
    backgroundColor: "#F7EDFF",
    borderWidth: 1,
    borderColor: "#E9DFF4",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  dayContextPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#5300B7",
  },

  /* Scheduled Lectures List */
  lecturesList: {
    paddingHorizontal: 16,
    gap: 12,
  },
  lectureCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 12,
    padding: 14,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  cardHeaderLeft: {
    flex: 1,
    marginRight: 12,
  },
  cardMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  courseCodeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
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
    fontWeight: "600",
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
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
    lineHeight: 22,
  },
  cardSubtitle: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 2,
    lineHeight: 16,
  },

  /* Mode tags */
  inPersonTag: {
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  inPersonTagText: {
    color: "#003825",
    fontSize: 11,
    fontWeight: "600",
  },
  onlineTag: {
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  onlineTagText: {
    color: "#3F008D",
    fontSize: 11,
    fontWeight: "600",
  },
  editIconBtn: {
    padding: 4,
  },

  /* Card Footer */
  cardFooter: {
    borderTopWidth: 1,
    borderTopColor: "#EEEDEF",
    marginTop: 12,
    paddingTop: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerCodeText: {
    fontSize: 12,
    color: "#4A4455",
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
  },
  footerMeetUrl: {
    fontSize: 12,
    color: "#4A4455",
    flex: 1,
    marginRight: 12,
  },
  footerActionText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#5300B7",
  },

  /* Empty / Loading States */
  loadingContainer: {
    paddingVertical: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    fontSize: 12,
    color: "#7B7486",
    marginTop: 8,
    fontWeight: "500",
  },
  emptyContainer: {
    paddingVertical: 48,
    paddingHorizontal: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 12,
    color: "#7B7486",
    textAlign: "center",
    marginTop: 4,
    lineHeight: 18,
  },

  /* BottomSheet Modal Form */
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4A4455",
    marginBottom: 6,
    marginTop: 12,
  },
  textInput: {
    backgroundColor: "#F4F3F5",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: "#1A1C1D",
  },
  formRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  modeToggleGroup: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  modeOptionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  modeOptionBtnActive: {
    backgroundColor: "#5300B7",
  },
  modeOptionBtnInactive: {
    backgroundColor: "#F4F3F5",
    borderWidth: 1,
    borderColor: "#E3E2E4",
  },
  modeOptionText: {
    fontSize: 12,
    fontWeight: "600",
  },
  modeOptionTextActive: {
    color: "#FFFFFF",
  },
  modeOptionTextInactive: {
    color: "#4A4455",
  },
  submitModalBtn: {
    backgroundColor: "#5300B7",
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
  },
  submitModalBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});

export default FacultyTimetableScreen;
