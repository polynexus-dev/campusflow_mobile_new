import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  StatusBar,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { facultyApi } from "../api/facultyApi";
import type { SyllabusTopic } from "../types";

export const SyllabusTrackerScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [courseId, setCourseId] = useState<number>(101);
  const [topics, setTopics] = useState<SyllabusTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const fetchTopics = useCallback(async () => {
    setLoading(true);
    try {
      const data = await facultyApi.getSyllabusTopics(courseId);
      setTopics(data);
    } catch (err: any) {
      console.error("Failed to load syllabus topics:", err);
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    fetchTopics();
  }, [fetchTopics]);

  const toggleTopicCompletion = async (topic: SyllabusTopic) => {
    const nextStatus = !topic.is_completed;
    setUpdatingId(topic.id);

    // Optimistic update
    setTopics((prev) =>
      prev.map((t) => (t.id === topic.id ? { ...t, is_completed: nextStatus } : t))
    );

    try {
      await facultyApi.updateSyllabusTopic(topic.id, nextStatus);
    } catch (err: any) {
      // Revert on failure
      setTopics((prev) =>
        prev.map((t) => (t.id === topic.id ? { ...t, is_completed: topic.is_completed } : t))
      );
      Alert.alert("Error", err.message || "Failed to update topic status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const completedCount = topics.filter((t) => t.is_completed).length;
  const progressPercent = topics.length > 0 ? Math.round((completedCount / topics.length) * 100) : 0;

  // Group topics by Unit
  const unitsMap = topics.reduce<Record<string, SyllabusTopic[]>>((acc, topic) => {
    const unitName = topic.unit_title || `Unit ${topic.unit_number || 1}`;
    if (!acc[unitName]) acc[unitName] = [];
    acc[unitName].push(topic);
    return acc;
  }, {});

  const unitSections = Object.keys(unitsMap).map((unitName) => ({
    title: unitName,
    data: unitsMap[unitName],
  }));

  return (
    <View className="flex-1 bg-[#F8FAFC]">
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      {/* Header */}
      <View
        style={{
          paddingTop: Platform.OS === "ios" ? insets.top + 10 : insets.top + 14,
          paddingBottom: 14,
        }}
        className="bg-white border-b border-slate-100 px-6 flex-row items-center justify-between"
      >
        <View className="flex-row items-center">
          <TouchableOpacity
            onPress={() => router.back()}
            activeOpacity={0.7}
            className="w-10 h-10 rounded-full bg-slate-50 border border-slate-100 items-center justify-center mr-3"
          >
            <Feather name="arrow-left" size={18} color="#1e293b" />
          </TouchableOpacity>
          <View>
            <Text className="text-slate-800 font-black text-lg">Syllabus Tracker</Text>
            <Text className="text-slate-400 text-xs font-semibold">Course coverage & milestones</Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={fetchTopics}
          activeOpacity={0.7}
          className="w-10 h-10 rounded-full bg-purple-50 items-center justify-center"
        >
          <Feather name="refresh-cw" size={16} color="#5300B7" />
        </TouchableOpacity>
      </View>

      {/* Progress Summary Card */}
      <View className="p-6 bg-white border-b border-slate-100">
        <View className="flex-row justify-between items-center mb-2">
          <View>
            <Text className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
              Overall Completion
            </Text>
            <Text className="text-slate-800 font-black text-2xl mt-0.5">
              {progressPercent}%
            </Text>
          </View>
          <View className="bg-purple-50 px-3 py-1.5 rounded-xl border border-purple-100">
            <Text className="text-[#5300B7] text-xs font-black">
              {completedCount} / {topics.length} Topics
            </Text>
          </View>
        </View>

        {/* Progress Bar */}
        <View className="h-3 w-full bg-slate-100 rounded-full overflow-hidden mt-2">
          <View
            style={{ width: `${progressPercent}%` }}
            className="h-full bg-[#5300B7] rounded-full"
          />
        </View>
      </View>

      {/* Topics List */}
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#5300B7" />
          <Text className="text-slate-400 text-xs font-bold mt-2">Loading syllabus topics...</Text>
        </View>
      ) : topics.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <Feather name="book-open" size={40} color="#cbd5e1" />
          <Text className="text-slate-700 font-extrabold text-base mt-3">No Syllabus Topics</Text>
          <Text className="text-slate-400 text-xs text-center mt-1">
            Topics have not been mapped for this course yet.
          </Text>
        </View>
      ) : (
        <FlatList
          data={unitSections}
          keyExtractor={(item) => item.title}
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
          renderItem={({ item: unit }) => {
            const unitDone = unit.data.filter((t) => t.is_completed).length;
            return (
              <View className="mb-6">
                <View className="flex-row items-center justify-between mb-3 px-1">
                  <Text className="text-slate-800 font-black text-sm uppercase tracking-wide">
                    {unit.title}
                  </Text>
                  <Text className="text-slate-400 text-xs font-bold">
                    {unitDone}/{unit.data.length} completed
                  </Text>
                </View>

                <View className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                  {unit.data.map((topic, idx) => {
                    const isLast = idx === unit.data.length - 1;
                    const isBusy = updatingId === topic.id;

                    return (
                      <TouchableOpacity
                        key={topic.id}
                        onPress={() => toggleTopicCompletion(topic)}
                        disabled={isBusy}
                        activeOpacity={0.7}
                        className={`p-4 flex-row items-center justify-between ${
                          !isLast ? "border-b border-slate-50" : ""
                        }`}
                      >
                        <View className="flex-row items-center flex-1 mr-3">
                          <View
                            className={`w-6 h-6 rounded-md items-center justify-center mr-3 border ${
                              topic.is_completed
                                ? "bg-emerald-600 border-emerald-600"
                                : "border-slate-300 bg-white"
                            }`}
                          >
                            {isBusy ? (
                              <ActivityIndicator size="small" color="#5300B7" />
                            ) : topic.is_completed ? (
                              <Feather name="check" size={14} color="#FFF" />
                            ) : null}
                          </View>

                          <View className="flex-1">
                            <Text
                              className={`text-xs font-bold ${
                                topic.is_completed
                                  ? "text-slate-400 line-through"
                                  : "text-slate-800"
                              }`}
                            >
                              {topic.title}
                            </Text>
                            {topic.completion_date && topic.is_completed && (
                              <Text className="text-emerald-600 text-[10px] font-semibold mt-0.5">
                                Covered on {topic.completion_date}
                              </Text>
                            )}
                          </View>
                        </View>

                        <Feather
                          name={topic.is_completed ? "check-circle" : "circle"}
                          size={16}
                          color={topic.is_completed ? "#059669" : "#cbd5e1"}
                        />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
};

export default SyllabusTrackerScreen;
