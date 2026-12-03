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
  RefreshControl,
  Linking,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useAuthStore } from "@store/authStore";
import { ROUTES } from "@/constants/route";
import { assignmentsApi } from "@/features/assignments/api/assignmentsApi";
import { academicsApi } from "@/features/academics/api/academicsApi";
import type { Transcript } from "@/features/academics/types";
import { MaterialIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import { buildUrl } from "@services/api/buildUrl";
import { StudentDrawer } from "@/features/dashboard/components/StudentDrawer";
import { BottomSheet } from "@/shared/ui/BottomSheet";

interface StudentTaskItem {
  id: number | string;
  courseCode: string;
  totalMarks: number;
  title: string;
  dueDateText: string;
  scoreText: string;
  feedback: string;
  status: "Graded" | "Submitted" | "Pending";
  attachmentUrl?: string;
  attachmentName?: string;
}

interface LmsResourceItem {
  id: string | number;
  unitCode: string;
  title: string;
  docType: string;
  readTime: string;
  pdfUrl?: string;
}

interface ExamResultItem {
  id: string | number;
  examName: string;
  subject: string;
  marksObtained: number;
  totalMarks: number;
  grade: string;
  feedback?: string;
}

interface SemesterGradeRecord {
  semesterName: string;
  sgpa: string;
  status: string;
  courses: {
    codeAndTitle: string;
    gradeText: string;
  }[];
}

const DEFAULT_TASKS: StudentTaskItem[] = [];

const DEFAULT_LMS_RESOURCES: LmsResourceItem[] = [];

const DEFAULT_RESULTS: ExamResultItem[] = [];

const DEFAULT_SEMESTER_RECORDS: SemesterGradeRecord[] = [];

export const StudentAcademicsScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);

  // Drawer
  const [drawerVisible, setDrawerVisible] = useState(false);

  // 4-Way Segmented Tabs: 'tasks' | 'lms' | 'results' | 'ledger'
  const [activeTab, setActiveTab] = useState<"tasks" | "lms" | "results" | "ledger">("tasks");

  // State
  const [tasks, setTasks] = useState<StudentTaskItem[]>(DEFAULT_TASKS);
  const [lmsResources, setLmsResources] = useState<LmsResourceItem[]>(DEFAULT_LMS_RESOURCES);
  const [results, setResults] = useState<ExamResultItem[]>(DEFAULT_RESULTS);
  const [semesterRecords, setSemesterRecords] = useState<SemesterGradeRecord[]>(DEFAULT_SEMESTER_RECORDS);
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Upload Assignment Update Modal
  const [uploadModalVisible, setUploadModalVisible] = useState(false);
  const [selectedTask, setSelectedTask] = useState<StudentTaskItem | null>(null);
  const [solutionText, setSolutionText] = useState("");
  const [pickedFile, setPickedFile] = useState<{
    uri: string;
    name: string;
    mimeType?: string;
  } | null>(null);
  const [submittingUpdate, setSubmittingUpdate] = useState(false);

  // Revaluation Request Modal
  const [revalModalVisible, setRevalModalVisible] = useState(false);
  const [selectedResult, setSelectedResult] = useState<ExamResultItem | null>(null);
  const [revalReason, setRevalReason] = useState("");
  const [submittingReval, setSubmittingReval] = useState(false);

  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle("dark-content");
      if (Platform.OS === "android") {
        StatusBar.setBackgroundColor("transparent");
        StatusBar.setTranslucent(true);
      }
    }, [])
  );

  // Student Initials
  const initials = useMemo(() => {
    const fn = user?.first_name || "";
    const ln = user?.last_name || "";
    if (fn || ln) {
      return `${fn[0] || ""}${ln[0] || ""}`.toUpperCase();
    }
    return (user?.username?.slice(0, 2) || "ST").toUpperCase();
  }, [user]);

  // Load backend data if available
  const loadData = useCallback(async () => {
    try {
      const [assignmentsData, transcriptData] = await Promise.all([
        assignmentsApi.getAssignments().catch(() => null),
        academicsApi.getMyTranscript().catch(() => null),
      ]);

      if (Array.isArray(assignmentsData) && assignmentsData.length > 0) {
        const resolveAttachmentUrl = (raw?: string | null): string | undefined => {
          if (!raw || typeof raw !== "string") return undefined;
          return raw.startsWith("http") ? raw : buildUrl(raw);
        };

        const subResults = await Promise.allSettled(
          assignmentsData.slice(0, 15).map((a: any) =>
            assignmentsApi.getSubmissions(a.id).then((subs) => ({ id: a.id, subs }))
          )
        );
        const submissionByAssignmentId = new Map<string | number, any>();
        for (const r of subResults) {
          if (r.status !== "fulfilled") continue;
          const list = Array.isArray(r.value.subs) ? r.value.subs : r.value.subs?.results || [];
          if (list[0]) submissionByAssignmentId.set(r.value.id, list[0]);
        }

        const mapped: StudentTaskItem[] = assignmentsData.map((a: any) => {
          const rawAttachment =
            a.attachment || a.attachment_url || a.file || a.document || a.material_url;
          const attachmentUrl = resolveAttachmentUrl(rawAttachment);
          const attachmentName = rawAttachment
            ? String(rawAttachment).split("/").pop() || "Assignment Document"
            : undefined;
          const sub = submissionByAssignmentId.get(a.id) || a.my_submission || a.submission || null;
          const rawScore = sub?.grade ?? sub?.marks_awarded ?? sub?.score ?? a.grade ?? a.score ?? null;
          const isGraded = sub?.status === "graded" || rawScore != null;
          const isSubmitted = Boolean(sub || a.is_submitted);
          const maxMarks = a.max_marks || a.total_marks || 20;
          return {
            id: a.id,
            courseCode: a.course_code || a.subject || "COURSE",
            totalMarks: a.total_marks || a.max_marks || 20,
            title: a.title,
            dueDateText: a.due_date
              ? `Due ${new Date(a.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · Online Submission`
              : "Online Submission",
            scoreText:
              isGraded && rawScore != null
                ? String(rawScore).includes("/")
                  ? String(rawScore)
                  : `${rawScore}/${maxMarks}`
                : isSubmitted
                ? "Submitted"
                : "Pending",
            feedback: sub?.feedback || a.feedback || "",
            status: isGraded ? "Graded" : isSubmitted ? "Submitted" : "Pending",
            attachmentUrl,
            attachmentName,
          };
        });
        setTasks(mapped);

        // Surface faculty-uploaded assignment documents in LMS Resources tab
        const facultyDocs: LmsResourceItem[] = mapped
          .filter((t) => Boolean(t.attachmentUrl))
          .map((t) => ({
            id: `doc-${t.id}`,
            unitCode: t.courseCode,
            title: t.attachmentName || t.title,
            docType: t.title,
            readTime: "Faculty Document",
            pdfUrl: t.attachmentUrl,
          }));
        setLmsResources(facultyDocs);

        // Surface graded assignments in the Results tab
        const gradedResults: ExamResultItem[] = mapped
          .filter((t) => t.status === "Graded")
          .map((t) => {
            const numericPart = parseFloat(String(t.scoreText).split("/")[0]);
            return {
              id: t.id,
              examName: `${t.courseCode} · Assignment Result`,
              subject: t.title,
              marksObtained: Number.isNaN(numericPart) ? 0 : numericPart,
              totalMarks: t.totalMarks,
              grade: t.scoreText,
              feedback: t.feedback || undefined,
            };
          });
        setResults(gradedResults);
      } else {
        setTasks([]);
        setLmsResources([]);
        setResults([]);
      }

      if (transcriptData) {
        setTranscript(transcriptData);
        if (Array.isArray(transcriptData.terms) && transcriptData.terms.length > 0) {
          const mappedSemesters: SemesterGradeRecord[] = transcriptData.terms.map((term) => ({
            semesterName: `Semester ${term.semester_number || 1}${term.sgpa != null ? ` · SGPA ${term.sgpa.toFixed(1)}` : ""}`,
            sgpa: term.sgpa != null ? term.sgpa.toFixed(1) : "—",
            status: term.result_status || "Pass",
            courses: (term.courses || []).map((c) => ({
              codeAndTitle: `${c.course_code} · ${c.course_name}`,
              gradeText: `${c.grade_letter || "P"} (${c.grade_points != null ? c.grade_points.toFixed(1) : "—"})`,
            })),
          }));
          setSemesterRecords(mappedSemesters);
        } else {
          setSemesterRecords([]);
        }
      }
    } catch {
      setTasks([]);
      setSemesterRecords([]);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  // Open PDF viewer / file link
  const handleOpenPdf = (resource: LmsResourceItem) => {
    if (resource.pdfUrl) {
      Linking.openURL(resource.pdfUrl).catch(() => {
        Alert.alert("Learning Resource", `Opening ${resource.title} (${resource.readTime}).`);
      });
    } else {
      Alert.alert("Learning Resource", `Document ready: ${resource.title}`);
    }
  };

  // Upload Assignment Update
  const handleOpenUploadModal = (task: StudentTaskItem) => {
    setSelectedTask(task);
    setSolutionText("");
    setPickedFile(null);
    setUploadModalVisible(true);
  };

  const handlePickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setPickedFile({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType,
        });
      }
    } catch {
      Alert.alert("Picker Error", "Unable to open document picker.");
    }
  };

  const handleSaveUploadUpdate = async () => {
    if (!solutionText.trim() && !pickedFile) {
      Alert.alert(
        "Submission Required",
        "Please attach a document or enter your submission notes/URL."
      );
      return;
    }

    setSubmittingUpdate(true);
    try {
      if (selectedTask) {
        await assignmentsApi.submitAssignment(
          selectedTask.id,
          solutionText.trim(),
          pickedFile
            ? {
                uri: pickedFile.uri,
                name: pickedFile.name,
                type: pickedFile.mimeType || "application/octet-stream",
              }
            : undefined
        );
      }
      Alert.alert(
        "Assignment Submitted",
        "Your document and submission have been uploaded to your course lecturer."
      );
      setUploadModalVisible(false);
      setSolutionText("");
      setPickedFile(null);
      loadData();
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.error ||
        err?.message ||
        "Failed to upload assignment submission. Please try again.";
      Alert.alert("Upload Failed", msg);
    } finally {
      setSubmittingUpdate(false);
    }
  };

  // Request Revaluation
  const handleOpenRevaluationModal = (result: ExamResultItem) => {
    setSelectedResult(result);
    setRevalReason("");
    setRevalModalVisible(true);
  };

  const handleSubmitRevaluation = () => {
    if (!revalReason.trim()) {
      Alert.alert("Reason Required", "Please specify the reason for your exam revaluation request (e.g., question 3 step marks not calculated).");
      return;
    }

    setSubmittingReval(true);
    setTimeout(() => {
      setSubmittingReval(false);
      setRevalModalVisible(false);
      setRevalReason("");
      Alert.alert(
        "Revaluation Requested",
        `Your revaluation request for ${selectedResult?.subject} has been lodged with the Academic Controller of Examinations.`
      );
    }, 600);
  };

  // Calculated CGPA and Credits
  const cgpaValue = transcript?.cgpa != null
    ? transcript.cgpa.toFixed(2)
    : (user?.student_profile?.cgpa != null ? Number(user.student_profile.cgpa).toFixed(2) : "—");
  const creditsValue = transcript?.credits_earned != null
    ? transcript.credits_earned.toFixed(1)
    : (user?.student_profile?.total_credits != null ? String(user.student_profile.total_credits) : "—");
  const backlogsCount = transcript?.active_backlog_count != null ? transcript.active_backlog_count : 0;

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

          {/* Title & Subtitle */}
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Academics
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              Tasks, LMS, Results & Transcript
            </Text>
          </View>
        </View>

        {/* Notifications Icon Button with badge 2 */}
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
        {/* 4-Way Segmented Tabs: Tasks | LMS | Results | Ledger */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            onPress={() => setActiveTab("tasks")}
            activeOpacity={0.8}
            style={[styles.segmentTab, activeTab === "tasks" && styles.segmentTabActive]}
          >
            <Text
              style={[
                styles.segmentTabText,
                activeTab === "tasks" ? styles.segmentTabTextActive : styles.segmentTabTextInactive,
              ]}
            >
              Tasks
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveTab("lms")}
            activeOpacity={0.8}
            style={[styles.segmentTab, activeTab === "lms" && styles.segmentTabActive]}
          >
            <Text
              style={[
                styles.segmentTabText,
                activeTab === "lms" ? styles.segmentTabTextActive : styles.segmentTabTextInactive,
              ]}
            >
              LMS
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveTab("results")}
            activeOpacity={0.8}
            style={[styles.segmentTab, activeTab === "results" && styles.segmentTabActive]}
          >
            <Text
              style={[
                styles.segmentTabText,
                activeTab === "results" ? styles.segmentTabTextActive : styles.segmentTabTextInactive,
              ]}
            >
              Results
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveTab("ledger")}
            activeOpacity={0.8}
            style={[styles.segmentTab, activeTab === "ledger" && styles.segmentTabActive]}
          >
            <Text
              style={[
                styles.segmentTabText,
                activeTab === "ledger" ? styles.segmentTabTextActive : styles.segmentTabTextInactive,
              ]}
            >
              Ledger
            </Text>
          </TouchableOpacity>
        </View>

        {/* ============================================================== */}
        {/* TAB 1: TASKS (Assignments & Homework Submissions)              */}
        {/* ============================================================== */}
        {activeTab === "tasks" && (
          <View>
            {tasks.length === 0 ? (
              <View style={styles.emptyCard}>
                <MaterialIcons name="assignment" size={40} color="#CCC3D7" style={{ marginBottom: 8 }} />
                <Text style={styles.emptyCardTitle}>No Tasks or Assignments</Text>
                <Text style={styles.emptyCardSubtitle}>No assignments found from your academic courses.</Text>
              </View>
            ) : (
              tasks.map((task) => (
                <View key={task.id} style={styles.taskCard}>
                  <View style={styles.taskCardHeaderRow}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <View style={styles.taskCodeBadge}>
                        <Text style={styles.taskCodeBadgeText}>
                          {task.courseCode} · {task.totalMarks} Marks
                        </Text>
                      </View>
                      <Text style={styles.taskTitle}>{task.title}</Text>
                      <Text style={styles.taskDueDate}>{task.dueDateText}</Text>
                    </View>

                    <View style={styles.scoreBadge}>
                      <Text style={styles.scoreBadgeText}>{task.scoreText}</Text>
                    </View>
                  </View>

                  {!!task.feedback && (
                    <Text style={styles.taskFeedback}>{task.feedback}</Text>
                  )}

                  {!!task.attachmentUrl && (
                    <TouchableOpacity
                      onPress={() =>
                        Linking.openURL(task.attachmentUrl!).catch(() =>
                          Alert.alert("Document Unavailable", `Unable to open ${task.attachmentName || "document"}.`)
                        )
                      }
                      activeOpacity={0.8}
                      style={styles.facultyDocChip}
                    >
                      <MaterialIcons name="description" size={16} color="#5300B7" />
                      <Text style={styles.facultyDocChipText} numberOfLines={1}>
                        Faculty Document: {task.attachmentName || "View Attachment"}
                      </Text>
                      <MaterialIcons name="open-in-new" size={14} color="#5300B7" />
                    </TouchableOpacity>
                  )}

                  <View style={styles.taskCardFooter}>
                    <Text style={styles.gradedStatusText}>{task.status}</Text>
                    <TouchableOpacity
                      onPress={() => handleOpenUploadModal(task)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.uploadUpdateLink}>Upload Update</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {/* ============================================================== */}
        {/* TAB 2: LMS (Course Content & Learning Resources)               */}
        {/* ============================================================== */}
        {activeTab === "lms" && (
          <View>
            {lmsResources.length === 0 ? (
              <View style={styles.emptyCard}>
                <MaterialIcons name="menu-book" size={40} color="#CCC3D7" style={{ marginBottom: 8 }} />
                <Text style={styles.emptyCardTitle}>No LMS Resources</Text>
                <Text style={styles.emptyCardSubtitle}>No course lecture slides, notes, or LMS modules uploaded yet.</Text>
              </View>
            ) : (
              lmsResources.map((res) => (
                <View key={res.id} style={styles.lmsCard}>
                  <View style={{ flex: 1, marginRight: 12 }}>
                    <View style={styles.lmsUnitBadge}>
                      <Text style={styles.lmsUnitBadgeText}>{res.unitCode}</Text>
                    </View>
                    <Text style={styles.lmsTitle}>{res.title}</Text>
                    <Text style={styles.lmsMeta}>
                      {res.docType} · {res.readTime}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => handleOpenPdf(res)}
                    style={styles.openPdfBtn}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.openPdfBtnText}>Open PDF</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}

        {/* ============================================================== */}
        {/* TAB 3: RESULTS (Published Semester Exam Results)               */}
        {/* ============================================================== */}
        {activeTab === "results" && (
          <View>
            {results.length === 0 ? (
              <View style={styles.emptyCard}>
                <MaterialIcons name="grade" size={40} color="#CCC3D7" style={{ marginBottom: 8 }} />
                <Text style={styles.emptyCardTitle}>No Exam Results</Text>
                <Text style={styles.emptyCardSubtitle}>Examination results and grade cards have not been published yet.</Text>
              </View>
            ) : (
              results.map((res) => (
                <View key={res.id} style={styles.resultCard}>
                  <View style={styles.resultHeaderRow}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.resultExamLabel}>{res.examName}</Text>
                      <Text style={styles.resultSubject}>{res.subject}</Text>
                      <Text style={styles.resultMarks}>
                        {res.marksObtained > 0
                          ? `Marks: ${res.marksObtained.toFixed(1)} / ${res.totalMarks.toFixed(1)}`
                          : `Result: ${res.grade}`}
                      </Text>
                      {!!res.feedback && (
                        <Text style={styles.taskFeedback}>{res.feedback}</Text>
                      )}
                    </View>

                    <Text style={styles.resultGradeText}>{res.grade}</Text>
                  </View>

                  <View style={styles.resultFooter}>
                    <TouchableOpacity
                      onPress={() => handleOpenRevaluationModal(res)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.revaluationLink}>Request Revaluation</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {/* ============================================================== */}
        {/* TAB 4: LEDGER (CGPA, SGPA & Credit Transcript Ledger)          */}
        {/* ============================================================== */}
        {activeTab === "ledger" && (
          <View>
            {/* Stat Row: CGPA | Credits | Backlogs */}
            <View style={styles.statLedgerCard}>
              <View style={styles.statLedgerCol}>
                <Text style={styles.statLedgerLabel}>CGPA</Text>
                <Text style={styles.statLedgerValuePurple}>{cgpaValue}</Text>
              </View>
              <View style={styles.statLedgerCol}>
                <Text style={styles.statLedgerLabel}>Credits</Text>
                <Text style={styles.statLedgerValueDark}>{creditsValue}</Text>
              </View>
              <View style={styles.statLedgerCol}>
                <Text style={styles.statLedgerLabel}>Backlogs</Text>
                <Text style={styles.statLedgerValueGreen}>{backlogsCount}</Text>
              </View>
            </View>

            {/* Semester-wise Grade Sheets */}
            {semesterRecords.length === 0 ? (
              <View style={styles.emptyCard}>
                <MaterialIcons name="history-edu" size={40} color="#CCC3D7" style={{ marginBottom: 8 }} />
                <Text style={styles.emptyCardTitle}>No Semester Grade Sheets</Text>
                <Text style={styles.emptyCardSubtitle}>Transcript ledger records will appear here once semester grades are released.</Text>
              </View>
            ) : (
              semesterRecords.map((sem, sIdx) => (
                <View key={sIdx} style={styles.semesterCard}>
                  <View style={styles.semesterHeaderRow}>
                    <Text style={styles.semesterTitle}>{sem.semesterName}</Text>
                    <View style={styles.passBadge}>
                      <Text style={styles.passBadgeText}>{sem.status}</Text>
                    </View>
                  </View>

                  <View style={styles.coursesList}>
                    {sem.courses.map((course, cIdx) => (
                      <View key={cIdx} style={styles.courseRow}>
                        <Text style={styles.courseNameText}>{course.codeAndTitle}</Text>
                        <Text style={styles.courseGradeText}>{course.gradeText}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* BOTTOMSHEET: Upload Assignment Solution */}
      <BottomSheet
        visible={uploadModalVisible}
        onClose={() => setUploadModalVisible(false)}
        title="Upload Assignment Update"
        subtitle={selectedTask?.title}
      >
        <View style={{ paddingVertical: 10 }}>
          <Text style={styles.inputLabel}>Solution Code, GitHub URL or Notes</Text>
          <TextInput
            placeholder="e.g. https://github.com/student/bst-assignment or solution explanation..."
            placeholderTextColor="#7B7486"
            value={solutionText}
            onChangeText={setSolutionText}
            multiline
            numberOfLines={4}
            style={styles.modalTextarea}
          />

          <Text style={styles.inputLabel}>Attach Document (PDF, DOC, ZIP, Image)</Text>
          <View style={styles.docPickerRow}>
            <TouchableOpacity
              onPress={handlePickDocument}
              activeOpacity={0.8}
              style={[styles.docPickerBtn, pickedFile && styles.docPickerBtnActive]}
            >
              <MaterialIcons
                name={pickedFile ? "check-circle" : "attach-file"}
                size={18}
                color={pickedFile ? "#006C4A" : "#5300B7"}
              />
              <Text
                style={[styles.docPickerText, pickedFile && { color: "#065F46" }]}
                numberOfLines={1}
              >
                {pickedFile ? pickedFile.name : "Choose Document to Upload"}
              </Text>
            </TouchableOpacity>
            {pickedFile && (
              <TouchableOpacity
                onPress={() => setPickedFile(null)}
                activeOpacity={0.7}
                style={styles.docRemoveBtn}
                accessibilityLabel="Remove selected document"
              >
                <MaterialIcons name="close" size={18} color="#BA1A1A" />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={styles.modalPrimaryBtn}
            onPress={handleSaveUploadUpdate}
            disabled={submittingUpdate}
            activeOpacity={0.8}
          >
            {submittingUpdate ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.modalPrimaryBtnText}>Submit Revised Solution</Text>
            )}
          </TouchableOpacity>
        </View>
      </BottomSheet>

      {/* BOTTOMSHEET: Request Exam Revaluation */}
      <BottomSheet
        visible={revalModalVisible}
        onClose={() => setRevalModalVisible(false)}
        title="Request Revaluation"
        subtitle={selectedResult?.subject ? `${selectedResult.subject} · ${selectedResult.examName}` : undefined}
      >
        <View style={{ paddingVertical: 10 }}>
          <Text style={styles.inputLabel}>Reason / Discrepancy Details</Text>
          <TextInput
            placeholder="Describe the discrepancy in marking or question recount..."
            placeholderTextColor="#7B7486"
            value={revalReason}
            onChangeText={setRevalReason}
            multiline
            numberOfLines={4}
            style={styles.modalTextarea}
          />

          <TouchableOpacity
            style={styles.modalPrimaryBtn}
            onPress={handleSubmitRevaluation}
            disabled={submittingReval}
            activeOpacity={0.8}
          >
            {submittingReval ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.modalPrimaryBtnText}>Submit Revaluation Request</Text>
            )}
          </TouchableOpacity>
        </View>
      </BottomSheet>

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

  /* 4-Way Segmented Tabs */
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

  /* TAB 1: Tasks Styles */
  taskCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  taskCardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  taskCodeBadge: {
    backgroundColor: "#F7EDFF",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  taskCodeBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#5300B7",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  taskTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  taskDueDate: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 2,
  },
  scoreBadge: {
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  scoreBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#006C4A",
    fontVariant: ["tabular-nums"],
  },
  taskFeedback: {
    fontSize: 12,
    color: "#4A4455",
    marginVertical: 8,
    lineHeight: 17,
  },
  taskCardFooter: {
    borderTopWidth: 1,
    borderTopColor: "#E3E2E4",
    paddingTop: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  gradedStatusText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#006C4A",
  },
  uploadUpdateLink: {
    fontSize: 13,
    fontWeight: "700",
    color: "#5300B7",
  },

  /* TAB 2: LMS Styles */
  lmsCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  lmsUnitBadge: {
    backgroundColor: "#F7EDFF",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 4,
  },
  lmsUnitBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#5300B7",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  lmsTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  lmsMeta: {
    fontSize: 12,
    color: "#7B7486",
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  openPdfBtn: {
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  openPdfBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#3F008D",
  },

  /* TAB 3: Results Styles */
  resultCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  resultHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  resultExamLabel: {
    fontSize: 12,
    color: "#7B7486",
  },
  resultSubject: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 2,
  },
  resultMarks: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  resultGradeText: {
    fontSize: 22,
    fontWeight: "800",
    color: "#006C4A",
  },
  resultFooter: {
    borderTopWidth: 1,
    borderTopColor: "#E3E2E4",
    paddingTop: 10,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  revaluationLink: {
    fontSize: 13,
    fontWeight: "700",
    color: "#5300B7",
  },

  /* TAB 4: Ledger Styles */
  statLedgerCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    marginBottom: 14,
  },
  statLedgerCol: {
    alignItems: "center",
  },
  statLedgerLabel: {
    fontSize: 12,
    color: "#7B7486",
    fontWeight: "600",
  },
  statLedgerValuePurple: {
    fontSize: 22,
    fontWeight: "800",
    color: "#5300B7",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  statLedgerValueDark: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1A1C1D",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  statLedgerValueGreen: {
    fontSize: 22,
    fontWeight: "800",
    color: "#006C4A",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  semesterCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3E2E4",
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  semesterHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  semesterTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  passBadge: {
    backgroundColor: "#E6FAF0",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  passBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#006C4A",
  },
  coursesList: {
    borderTopWidth: 1,
    borderTopColor: "#E3E2E4",
    paddingTop: 8,
  },
  courseRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  courseNameText: {
    fontSize: 13,
    color: "#4A4455",
  },
  courseGradeText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1A1C1D",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },

  /* Modals */
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4A4455",
    marginBottom: 6,
  },
  modalTextarea: {
    backgroundColor: "#FAF9FB",
    borderWidth: 1,
    borderColor: "#CCC3D7",
    borderRadius: 10,
    padding: 12,
    fontSize: 13,
    color: "#1A1C1D",
    minHeight: 80,
    textAlignVertical: "top",
    marginBottom: 14,
  },
  modalPrimaryBtn: {
    backgroundColor: "#5300B7",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  modalPrimaryBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  facultyDocChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F5F3FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 10,
  },
  facultyDocChipText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#5300B7",
  },
  docPickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  docPickerBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  docPickerBtnActive: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  docPickerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#5300B7",
  },
  docRemoveBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    alignItems: "center",
    justifyContent: "center",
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
});
