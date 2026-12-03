import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  TextInput,
  StatusBar,
  Platform,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather, MaterialIcons } from "@expo/vector-icons";
import { facultyApi } from "@/features/faculty/api/facultyApi";
import { assignmentsApi } from "@/features/assignments/api/assignmentsApi";
import { ROUTES } from "@/constants/route";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { FacultyDrawer } from "@/features/faculty/components/FacultyDrawer";

export default function FacultyAssignmentsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [drawerVisible, setDrawerVisible] = useState(false);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // New Assignment Modal
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [courseId, setCourseId] = useState("101");
  const [dueDate, setDueDate] = useState("");
  const [totalMarks, setTotalMarks] = useState("50");

  const loadAssignments = async () => {
    setLoading(true);
    try {
      const data = await assignmentsApi.getAssignments();
      setAssignments(data);
    } catch (err: any) {
      console.error("Failed to load assignments:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssignments();
  }, []);

  const handleCreateAssignment = async () => {
    if (!title.trim() || !description.trim()) {
      Alert.alert("Missing Fields", "Title and description are required.");
      return;
    }

    setCreating(true);
    try {
      await facultyApi.createAssignment({
        title: title.trim(),
        description: description.trim(),
        course_id: Number(courseId) || 101,
        due_date: dueDate.trim() || new Date(Date.now() + 7 * 86400000).toISOString(),
        total_marks: Number(totalMarks) || 50,
      });

      Alert.alert("Assignment Created", "The assignment has been posted for enrolled students.");
      setCreateModalVisible(false);
      setTitle("");
      setDescription("");
      loadAssignments();
    } catch (err: any) {
      Alert.alert(
        "Creation Failed",
        err.response?.data?.error || err.message || "Failed to create assignment."
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <View className="flex-1 bg-[#F8FAFC]">
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      {/* Header */}
      <View
        style={{
          paddingTop: Platform.OS === "ios" ? insets.top + 8 : insets.top + 12,
          paddingBottom: 12,
        }}
        className="bg-white border-b border-slate-100 px-4 flex-row items-center justify-between"
      >
        <View className="flex-row items-center flex-1">
          {/* Hamburger Menu Icon Button with consistent spacing (marginRight: 16) */}
          <TouchableOpacity
            onPress={() => setDrawerVisible(true)}
            activeOpacity={0.7}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: "#FFFFFF",
              borderWidth: 1,
              borderColor: "#E3E2E4",
              justifyContent: "center",
              alignItems: "center",
              marginRight: 16,
            }}
          >
            <MaterialIcons name="menu" size={20} color="#1A1C1D" />
          </TouchableOpacity>

          <View className="flex-1">
            <Text className="text-slate-800 font-bold text-lg">Academics</Text>
            <Text className="text-slate-400 text-xs font-semibold">Coursework & syllabus</Text>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          <TouchableOpacity
            onPress={() => router.push(ROUTES.FACULTY.SYLLABUS_TRACKER)}
            activeOpacity={0.7}
            className="bg-purple-50 border border-purple-200 px-3 py-2 rounded-xl flex-row items-center"
          >
            <Feather name="book-open" size={13} color="#5300B7" style={{ marginRight: 6 }} />
            <Text className="text-[#5300B7] text-xs font-bold">Syllabus</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setCreateModalVisible(true)}
            activeOpacity={0.8}
            className="bg-[#5300B7] px-3.5 py-2 rounded-xl flex-row items-center"
          >
            <Feather name="plus" size={14} color="#FFF" style={{ marginRight: 4 }} />
            <Text className="text-white text-xs font-bold">New</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Assignments List */}
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#5300B7" />
          <Text className="text-slate-400 text-xs font-bold mt-2">Loading assignments...</Text>
        </View>
      ) : assignments.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <Feather name="file-text" size={40} color="#cbd5e1" />
          <Text className="text-slate-700 font-extrabold text-base mt-3">No Assignments Posted</Text>
          <Text className="text-slate-400 text-xs text-center mt-1">
            Tap the "+ New" button above to post an assignment for students.
          </Text>
        </View>
      ) : (
        <FlatList
          data={assignments}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => router.push(`/(faculty)/assignments/${item.id}` as any)}
              activeOpacity={0.8}
              className="bg-white rounded-2xl p-4 mb-3 border border-slate-100 shadow-sm"
            >
              <View className="flex-row items-center justify-between mb-2">
                <View className="bg-purple-50 border border-purple-100 px-2.5 py-0.5 rounded-md">
                  <Text className="text-[#5300B7] text-[11px] font-black">{item.course_code || "COURSE"}</Text>
                </View>
                <Text className="text-slate-400 text-[11px] font-semibold">
                  Due: {new Date(item.due_date).toLocaleDateString()}
                </Text>
              </View>

              <Text className="text-slate-800 font-extrabold text-sm mb-1">{item.title}</Text>
              <Text className="text-slate-500 text-xs mb-3" numberOfLines={2}>
                {item.description}
              </Text>

              <View className="flex-row items-center justify-between pt-2 border-t border-slate-50">
                <Text className="text-slate-400 text-[11px] font-bold">
                  Total Marks: {item.total_marks || 50}
                </Text>
                <View className="flex-row items-center">
                  <Text className="text-[#5300B7] text-xs font-bold mr-1">View Submissions</Text>
                  <Feather name="chevron-right" size={14} color="#5300B7" />
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {/* BOTTOMSHEET: Create Assignment */}
      <BottomSheet
        visible={createModalVisible}
        onClose={() => setCreateModalVisible(false)}
        title="Create Assignment"
        maxHeight="85%"
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          <Text className="text-slate-600 text-xs font-bold mb-1">Title *</Text>
          <TextInput
            placeholder="e.g. Unit 2 Algorithms & Complexity"
            value={title}
            onChangeText={setTitle}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 mb-3"
          />

          <Text className="text-slate-600 text-xs font-bold mb-1">Description *</Text>
          <TextInput
            placeholder="Provide instructions and rubric guidelines..."
            multiline
            numberOfLines={4}
            value={description}
            onChangeText={setDescription}
            style={{ textAlignVertical: "top", minHeight: 80 }}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 mb-3"
          />

          <View className="flex-row gap-3 mb-4">
            <View className="flex-1">
              <Text className="text-slate-600 text-xs font-bold mb-1">Total Marks</Text>
              <TextInput
                placeholder="50"
                keyboardType="numeric"
                value={totalMarks}
                onChangeText={setTotalMarks}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800"
              />
            </View>

            <View className="flex-1">
              <Text className="text-slate-600 text-xs font-bold mb-1">Due Date</Text>
              <TextInput
                placeholder="YYYY-MM-DD"
                value={dueDate}
                onChangeText={setDueDate}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800"
              />
            </View>
          </View>

          <TouchableOpacity
            onPress={handleCreateAssignment}
            disabled={creating}
            activeOpacity={0.8}
            className="bg-[#5300B7] py-3.5 rounded-xl items-center justify-center mt-2 shadow-sm"
          >
            {creating ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text className="text-white font-extrabold text-sm">Post Assignment</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </BottomSheet>

      {/* Slide-Over Faculty Drawer */}
      <FacultyDrawer visible={drawerVisible} onClose={() => setDrawerVisible(false)} />
    </View>
  );
}
