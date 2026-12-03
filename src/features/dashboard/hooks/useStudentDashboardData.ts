import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import httpClient from "@services/api/httpClient";
import { useAuthStore } from "@store/authStore";
import { feeApi } from "@/features/fees/services/feeApi";
import { attendanceApi } from "@/features/attendance/api/attendanceApi";
import { libraryApi } from "@/features/library/api/libraryApi";
import { notificationsApi } from "@/features/notifications/api/notificationsApi";
import { assignmentsApi } from "@/features/assignments/api/assignmentsApi";
import { examsApi } from "@/features/exams/api/examsApi";
import { academicsApi } from "@/features/academics/api/academicsApi";

export interface GradedAssignmentResult {
  id: number | string;
  title: string;
  courseCode: string;
  grade: string;
  feedback: string | null;
  totalMarks: number | null;
}

export interface PendingAssignmentItem {
  id: number | string;
  title: string;
  courseName: string;
  dueStr: string;
  status: "Overdue" | "Pending";
}

export interface LatestAnnouncementItem {
  id: number | string;
  category: string;
  dateStr: string;
  title: string;
  body: string;
}

export interface UpcomingExamItem {
  id: number | string;
  monthLabel: string;
  dayLabel: string;
  title: string;
  timeAndType: string;
  badgeText: string;
  badgeTone: "green" | "gray";
}

export interface LibraryOverdueSummary {
  totalIssued: number;
  nextDueLabel: string | null;
  overdueCount: number;
  firstOverdueTitle: string | null;
}

export interface StudentDashboardData {
  attendance: {
    percentage: number | null;
    minimumRequired: number | null;
    termName: string | null;
  } | null;
  cgpa: number | null;
  fees: { totalDue: number; nextDueDate: string | null } | null;
  bus: {
    routeName: string;
    boardingStop: string | null;
    isLive: boolean;
    distanceKm: number | null;
  } | null;
  nextLecture: {
    title: string;
    room: string | null;
    teacher: string | null;
    start: Date;
    end: Date;
  } | null;
  assignmentsDueThisWeek: number | null;
  pendingAssignments: PendingAssignmentItem[];
  gradedAssignments: GradedAssignmentResult[];
  latestAnnouncement: LatestAnnouncementItem | null;
  upcomingExams: UpcomingExamItem[];
  libraryDueBack: number | null;
  libraryOverdue: number | null;
  libraryInfo: LibraryOverdueSummary | null;
  newAnnouncements: number | null;
  unreadNotifications: number;
}

const EMPTY: StudentDashboardData = {
  attendance: null,
  cgpa: null,
  fees: null,
  bus: null,
  nextLecture: null,
  assignmentsDueThisWeek: null,
  pendingAssignments: [],
  gradedAssignments: [],
  latestAnnouncement: null,
  upcomingExams: [],
  libraryDueBack: null,
  libraryOverdue: null,
  libraryInfo: null,
  newAnnouncements: null,
  unreadNotifications: 0,
};

const asList = (data: any): any[] =>
  Array.isArray(data) ? data : data?.results || [];
const valueOf = <T,>(r: PromiseSettledResult<T>): T | null =>
  r.status === "fulfilled" ? r.value : null;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function formatExamTime(raw?: string | null): string {
  if (!raw) return "";
  const parts = String(raw).split(":");
  if (parts.length < 2) return String(raw);
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return String(raw);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

export function useStudentDashboardData() {
  const [data, setData] = useState<StudentDashboardData>(EMPTY);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const isStudent =
      useAuthStore.getState().user?.role?.toLowerCase() === "student";

    const [
      attendanceRes,
      invoicesRes,
      subsRes,
      liveRes,
      lecturesRes,
      assignmentsRes,
      issuesRes,
      announcementsRes,
      unreadRes,
      examsRes,
      transcriptRes,
    ] = await Promise.allSettled([
      isStudent
        ? httpClient.get("api/student/attendance-summary/").then((r) => r.data)
        : Promise.resolve(null),
      feeApi.getInvoices(),
      httpClient.get("api/bus/subscriptions/").then((r) => asList(r.data)),
      httpClient.get("api/bus/live/").then((r) => asList(r.data)),
      attendanceApi.getLectures().then(asList),
      httpClient.get("api/assignments/").then((r) => asList(r.data)),
      libraryApi.getMyIssuedBooks().then(asList),
      httpClient.get("api/announcements/").then((r) => asList(r.data)),
      notificationsApi.unreadCount(),
      examsApi.getExams().then(asList),
      isStudent ? academicsApi.getMyTranscript() : Promise.resolve(null),
    ]);

    const next: StudentDashboardData = { ...EMPTY };

    const att = valueOf(attendanceRes);
    if (att) {
      next.attendance = {
        percentage: att.percentage ?? null,
        minimumRequired: att.minimum_required ?? null,
        termName: att.term_name ?? null,
      };
    }

    const transcript = valueOf(transcriptRes);
    if (transcript?.cgpa != null) {
      next.cgpa = Number(transcript.cgpa);
    }

    const invoices = valueOf(invoicesRes);
    if (invoices) {
      const open = invoices.filter(
        (i) => i.status !== "paid" && Number(i.remaining_balance) > 0
      );
      const dueDates = open.map((i) => i.due_date).sort();
      next.fees = {
        totalDue: open.reduce(
          (sum, i) => sum + Number(i.remaining_balance || 0),
          0
        ),
        nextDueDate: dueDates[0] ?? null,
      };
    }

    const subs = valueOf(subsRes);
    const activeSub = subs?.find(
      (s: any) => s.status === "active" && s.is_valid !== false
    );
    if (activeSub) {
      const live = valueOf(liveRes)?.find(
        (b: any) => b.route?.id === activeSub.route && b.is_live
      );
      next.bus = {
        routeName: activeSub.route_name,
        boardingStop: activeSub.boarding_stop || null,
        isLive: !!live,
        distanceKm: live ? Number(live.distance_km) : null,
      };
    }

    const lectures = valueOf(lecturesRes);
    if (lectures) {
      const upcoming = lectures
        .map((l: any) => ({
          ...l,
          _start: new Date(l.start_time),
          _end: new Date(l.end_time),
        }))
        .filter((l: any) => !isNaN(l._start.getTime()) && l._end > now)
        .sort((a: any, b: any) => a._start.getTime() - b._start.getTime())[0];
      if (upcoming) {
        next.nextLecture = {
          title: upcoming.subject || upcoming.name,
          room: upcoming.classroom_name || null,
          teacher: upcoming.teacher_name || null,
          start: upcoming._start,
          end: upcoming._end,
        };
      }
    }

    const assignments = valueOf(assignmentsRes);
    if (assignments) {
      next.assignmentsDueThisWeek = assignments.filter((a: any) => {
        const due = new Date(a.due_date).getTime();
        return due >= now.getTime() && due - now.getTime() <= WEEK_MS;
      }).length;

      const submittedIds = new Set<string | number>();
      const graded: GradedAssignmentResult[] = [];

      if (isStudent && assignments.length > 0) {
        const subResults = await Promise.allSettled(
          assignments.slice(0, 15).map((a: any) =>
            assignmentsApi.getSubmissions(a.id).then((subs) => ({ a, subs }))
          )
        );
        for (const res of subResults) {
          if (res.status !== "fulfilled") continue;
          const { a, subs } = res.value;
          const subList = Array.isArray(subs) ? subs : subs?.results || [];
          const sub = subList[0] || a.my_submission || a.submission || null;
          if (sub || a.is_submitted) {
            submittedIds.add(a.id);
          }
          const rawScore =
            sub?.grade ??
            sub?.marks_awarded ??
            sub?.score ??
            a.grade ??
            a.score ??
            null;
          const isGraded = sub?.status === "graded" || rawScore != null;
          if (isGraded && rawScore != null) {
            const total = a.total_marks ?? a.max_marks ?? null;
            graded.push({
              id: a.id,
              title: a.title || "Assignment",
              courseCode: a.course_code || a.subject || "COURSE",
              grade:
                total != null && !String(rawScore).includes("/")
                  ? `${rawScore}/${total}`
                  : String(rawScore),
              feedback: sub?.feedback || a.feedback || null,
              totalMarks: total,
            });
          }
        }
      }
      next.gradedAssignments = graded;

      next.pendingAssignments = assignments
        .filter((a: any) => !submittedIds.has(a.id) && !a.is_submitted)
        .map((a: any): PendingAssignmentItem => {
          const dueTime = a.due_date ? new Date(a.due_date).getTime() : NaN;
          const isOverdue = !Number.isNaN(dueTime) && dueTime < now.getTime();
          const dueStr = a.due_date
            ? new Date(a.due_date).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })
            : "Soon";
          return {
            id: a.id,
            title: a.title || "Assignment",
            courseName: a.course_name || a.subject || a.course_code || "Course",
            dueStr,
            status: isOverdue ? "Overdue" : "Pending",
          };
        })
        .sort((a, b) => (a.status === b.status ? 0 : a.status === "Overdue" ? -1 : 1));
    }

    const announcements = valueOf(announcementsRes);
    if (announcements && announcements.length > 0) {
      next.newAnnouncements = announcements.filter(
        (a: any) =>
          now.getTime() - new Date(a.created_at).getTime() <= WEEK_MS
      ).length;

      const sorted = [...announcements].sort(
        (a: any, b: any) =>
          new Date(b.created_at || 0).getTime() -
          new Date(a.created_at || 0).getTime()
      );
      const latest = sorted[0];
      if (latest) {
        const dt = latest.created_at ? new Date(latest.created_at) : now;
        const dateStr = Number.isNaN(dt.getTime())
          ? ""
          : dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        next.latestAnnouncement = {
          id: latest.id ?? "latest",
          category: latest.category || latest.announcement_type || "Notice",
          dateStr,
          title: latest.title || "Announcement",
          body: latest.content || latest.message || latest.body || "",
        };
      }
    }

    const exams = valueOf(examsRes);
    if (exams && exams.length > 0) {
      const upcoming = exams
        .filter((e: any) => !e.results_published && (!e.date || e.date >= todayIso))
        .sort((a: any, b: any) => String(a.date || "").localeCompare(String(b.date || "")))
        .slice(0, 3)
        .map((e: any): UpcomingExamItem => {
          const dt = e.date ? new Date(`${e.date}T00:00:00`) : now;
          const monthLabel = dt
            .toLocaleDateString("en-US", { month: "short" })
            .toUpperCase();
          const dayLabel = String(dt.getDate()).padStart(2, "0");
          const startFmt = formatExamTime(e.start_time);
          const endFmt = formatExamTime(e.end_time);
          const timeRange =
            startFmt && endFmt ? `${startFmt} – ${endFmt}` : startFmt || "Scheduled";
          const typeLabel = e.exam_type || "Exam";
          const ready =
            !e.is_clearance_blocked &&
            !e.is_detained &&
            String(e.status || "").toLowerCase() !== "draft";
          return {
            id: e.id,
            monthLabel,
            dayLabel,
            title: e.course || e.name || "Examination",
            timeAndType: `${timeRange} · ${typeLabel}`,
            badgeText: e.is_clearance_blocked
              ? "Clearance Hold"
              : ready
              ? "Hall Ticket Ready"
              : "Scheduled",
            badgeTone: ready ? "green" : "gray",
          };
        });
      next.upcomingExams = upcoming;
    }

    const issues = valueOf(issuesRes);
    if (issues) {
      const out = issues.filter((i: any) => !i.returned_date);
      const overdueList = out.filter(
        (i: any) =>
          String(i.status || "").toLowerCase() === "overdue" ||
          (i.due_date && new Date(i.due_date) < now)
      );
      const upcomingDue = out
        .filter((i: any) => i.due_date && new Date(i.due_date) >= now)
        .sort(
          (a: any, b: any) =>
            new Date(a.due_date).getTime() - new Date(b.due_date).getTime()
        )[0];

      next.libraryDueBack = out.length;
      next.libraryOverdue = overdueList.length;
      next.libraryInfo = {
        totalIssued: out.length,
        nextDueLabel: upcomingDue?.due_date
          ? `1 due ${new Date(upcomingDue.due_date).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}`
          : null,
        overdueCount: overdueList.length,
        firstOverdueTitle: overdueList[0]?.book_title || null,
      };
    }

    next.unreadNotifications = valueOf(unreadRes) ?? 0;

    setData(next);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return { data, loading, reload: load };
}
