import React, { useState, useEffect, useCallback } from "react";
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
import { Feather } from "@expo/vector-icons";
import { facultyApi } from "../api/facultyApi";
import type { ValuationBundle } from "../types";
import { BottomSheet } from "@/shared/ui/BottomSheet";

type PaperItem = {
  id: number;
  student_anonymous_code?: string;
  status: "pending" | "graded";
  total_marks?: number;
  document_url?: string;
};

export const ValuationCockpitScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [bundles, setBundles] = useState<ValuationBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBundle, setSelectedBundle] = useState<ValuationBundle | null>(null);

  // Grading Modal State
  const [gradingModalVisible, setGradingModalVisible] = useState(false);
  const [activePaper, setActivePaper] = useState<PaperItem | null>(null);
  const [submittingGrade, setSubmittingGrade] = useState(false);

  // Score fields
  const [q1aScore, setQ1aScore] = useState("");
  const [q1bScore, setQ1bScore] = useState("");
  const [q2Score, setQ2Score] = useState("");
  const [feedback, setFeedback] = useState("");

  // AI Evaluation State
  const [evaluatingAI, setEvaluatingAI] = useState(false);
  const [aiResult, setAiResult] = useState<{
    suggested_scores: Record<string, number>;
    total_suggested: number;
    ai_feedback: string;
    confidence: number;
  } | null>(null);

  const fetchBundles = useCallback(async () => {
    setLoading(true);
    try {
      const data = await facultyApi.getAssignedBundles();
      setBundles(data);
      if (data.length > 0 && !selectedBundle) {
        setSelectedBundle(data[0]);
      }
    } catch (err: any) {
      console.error("Failed to load valuation bundles:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedBundle]);

  useEffect(() => {
    fetchBundles();
  }, [fetchBundles]);

  const handleOpenGrading = (paper: PaperItem) => {
    setActivePaper(paper);
    setQ1aScore("");
    setQ1bScore("");
    setQ2Score("");
    setFeedback("");
    setAiResult(null);
    setGradingModalVisible(true);
  };

  const handleRunAIEvaluation = async () => {
    if (!activePaper) return;
    setEvaluatingAI(true);
    try {
      const res = await facultyApi.evaluateWithAI(activePaper.id);
      setAiResult(res);
    } catch (err: any) {
      Alert.alert("AI Valuation Error", err.message || "Failed to generate AI valuation.");
    } finally {
      setEvaluatingAI(false);
    }
  };

  const applyAISuggestions = () => {
    if (!aiResult) return;
    if (aiResult.suggested_scores["Q1a"] !== undefined) {
      setQ1aScore(String(aiResult.suggested_scores["Q1a"]));
    }
    if (aiResult.suggested_scores["Q1b"] !== undefined) {
      setQ1bScore(String(aiResult.suggested_scores["Q1b"]));
    }
    if (aiResult.suggested_scores["Q2"] !== undefined) {
      setQ2Score(String(aiResult.suggested_scores["Q2"]));
    }
    if (aiResult.ai_feedback) {
      setFeedback(aiResult.ai_feedback);
    }
  };

  const totalCalculated =
    (parseFloat(q1aScore) || 0) + (parseFloat(q1bScore) || 0) + (parseFloat(q2Score) || 0);

  const handleSubmitGrade = async () => {
    if (!activePaper) return;
    setSubmittingGrade(true);
    try {
      const scores = {
        Q1a: parseFloat(q1aScore) || 0,
        Q1b: parseFloat(q1bScore) || 0,
        Q2: parseFloat(q2Score) || 0,
      };

      await facultyApi.gradePaperScript(activePaper.id, {
        scores,
        feedback: feedback.trim(),
      });

      Alert.alert(
        "Grade Recorded",
        `Score of ${totalCalculated} successfully assigned to ${activePaper.student_anonymous_code || "Paper"}.`
      );

      // Optimistically mark as graded
      if (selectedBundle) {
        setSelectedBundle({
          ...selectedBundle,
          graded_papers: selectedBundle.graded_papers + (activePaper.status === "pending" ? 1 : 0),
          papers: selectedBundle.papers?.map((p) =>
            p.id === activePaper.id ? { ...p, status: "graded", total_marks: totalCalculated } : p
          ),
        });
      }

      setGradingModalVisible(false);
    } catch (err: any) {
      Alert.alert("Grading Failed", err.message || "Failed to submit paper valuation.");
    } finally {
      setSubmittingGrade(false);
    }
  };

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
            <Text className="text-slate-800 font-black text-lg">Valuation Cockpit</Text>
            <Text className="text-slate-400 text-xs font-semibold">Digital exam papers & AI grading</Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={fetchBundles}
          activeOpacity={0.7}
          className="w-10 h-10 rounded-full bg-purple-50 items-center justify-center"
        >
          <Feather name="refresh-cw" size={16} color="#5300B7" />
        </TouchableOpacity>
      </View>

      {/* Bundle Selector Chips */}
      <View className="bg-white px-6 py-3 border-b border-slate-100">
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {bundles.map((bundle) => {
            const isSelected = selectedBundle?.id === bundle.id;
            return (
              <TouchableOpacity
                key={bundle.id}
                onPress={() => setSelectedBundle(bundle)}
                activeOpacity={0.7}
                className={`mr-3 px-4 py-2.5 rounded-xl border flex-row items-center ${
                  isSelected
                    ? "bg-[#5300B7] border-[#5300B7]"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <Feather
                  name="folder"
                  size={14}
                  color={isSelected ? "#FFF" : "#64748b"}
                  className="mr-2"
                />
                <View>
                  <Text
                    className={`text-xs font-bold ${
                      isSelected ? "text-white" : "text-slate-800"
                    }`}
                  >
                    {bundle.bundle_code}
                  </Text>
                  <Text
                    className={`text-[10px] ${
                      isSelected ? "text-purple-200" : "text-slate-400"
                    }`}
                  >
                    {bundle.course_code}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Selected Bundle Overview Card */}
      {selectedBundle && (
        <View className="p-6 bg-white border-b border-slate-100">
          <View className="flex-row justify-between items-center mb-1">
            <Text className="text-slate-800 font-black text-base">{selectedBundle.course_name}</Text>
            <View className="bg-purple-50 px-2.5 py-1 rounded-md">
              <Text className="text-[#5300B7] text-xs font-extrabold">
                {selectedBundle.graded_papers} / {selectedBundle.total_papers} Graded
              </Text>
            </View>
          </View>
          <Text className="text-slate-400 text-xs font-semibold mb-3">
            Bundle ID: {selectedBundle.bundle_code} • Deadline: {selectedBundle.deadline || "N/A"}
          </Text>

          {/* Progress Bar */}
          <View className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <View
              style={{
                width: `${
                  selectedBundle.total_papers > 0
                    ? Math.round((selectedBundle.graded_papers / selectedBundle.total_papers) * 100)
                    : 0
                }%`,
              }}
              className="h-full bg-emerald-600 rounded-full"
            />
          </View>
        </View>
      )}

      {/* Anonymous Papers List */}
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#5300B7" />
          <Text className="text-slate-400 text-xs font-bold mt-2">Loading answer papers...</Text>
        </View>
      ) : !selectedBundle?.papers || selectedBundle.papers.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <Feather name="file-text" size={40} color="#cbd5e1" />
          <Text className="text-slate-700 font-extrabold text-base mt-3">No Papers Found</Text>
          <Text className="text-slate-400 text-xs text-center mt-1">
            No answer scripts have been assigned to this bundle yet.
          </Text>
        </View>
      ) : (
        <FlatList
          data={selectedBundle.papers}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
          renderItem={({ item, index }) => {
            const isGraded = item.status === "graded";
            return (
              <TouchableOpacity
                onPress={() => handleOpenGrading(item)}
                activeOpacity={0.8}
                className="bg-white rounded-2xl p-4 mb-3 border border-slate-100 shadow-sm flex-row items-center justify-between"
              >
                <View className="flex-row items-center flex-1 mr-3">
                  <View
                    className={`w-10 h-10 rounded-xl items-center justify-center mr-3 ${
                      isGraded ? "bg-emerald-50" : "bg-purple-50"
                    }`}
                  >
                    <Feather
                      name={isGraded ? "check" : "edit-3"}
                      size={18}
                      color={isGraded ? "#059669" : "#5300B7"}
                    />
                  </View>

                  <View className="flex-1">
                    <Text className="text-slate-800 font-black text-sm">
                      {item.student_anonymous_code || `Script #${index + 1}`}
                    </Text>
                    <Text className="text-slate-400 text-xs mt-0.5 font-medium">
                      Paper ID: #{item.id}
                    </Text>
                  </View>
                </View>

                {isGraded ? (
                  <View className="bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg flex-row items-center">
                    <Text className="text-emerald-700 text-xs font-black">
                      {item.total_marks !== undefined ? `${item.total_marks} pts` : "Graded"}
                    </Text>
                  </View>
                ) : (
                  <View className="bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg flex-row items-center">
                    <Text className="text-amber-800 text-xs font-bold">Grade Script ❯</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* BOTTOMSHEET: Valuation Grading & AI */}
      <BottomSheet
        visible={gradingModalVisible}
        onClose={() => setGradingModalVisible(false)}
        title={activePaper?.student_anonymous_code || "Grade Answer Script"}
        maxHeight="90%"
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          {/* AI Valuation Assistance Panel */}
          <View className="bg-purple-50/70 border border-purple-200 rounded-2xl p-4 mb-4">
            <View className="flex-row justify-between items-center mb-2">
              <View className="flex-row items-center">
                <Feather name="cpu" size={16} color="#5300B7" className="mr-2" />
                <Text className="text-[#5300B7] font-black text-xs uppercase tracking-wide">
                  AI Valuation Assistant
                </Text>
              </View>

              <TouchableOpacity
                onPress={handleRunAIEvaluation}
                disabled={evaluatingAI}
                activeOpacity={0.7}
                className="bg-[#5300B7] px-3 py-1.5 rounded-lg flex-row items-center"
              >
                {evaluatingAI ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Feather name="zap" size={12} color="#FFF" className="mr-1" />
                    <Text className="text-white text-[11px] font-extrabold">Evaluate with AI</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {aiResult ? (
              <View className="bg-white rounded-xl p-3 border border-purple-100 mt-1">
                <View className="flex-row justify-between items-center mb-2">
                  <Text className="text-slate-800 font-extrabold text-xs">
                    Suggested Total: {aiResult.total_suggested} pts
                  </Text>
                  <View className="bg-emerald-50 px-2 py-0.5 rounded">
                    <Text className="text-emerald-700 text-[10px] font-bold">
                      {Math.round(aiResult.confidence * 100)}% Confidence
                    </Text>
                  </View>
                </View>

                <Text className="text-slate-600 text-[11px] italic mb-3">
                  "{aiResult.ai_feedback}"
                </Text>

                <TouchableOpacity
                  onPress={applyAISuggestions}
                  activeOpacity={0.7}
                  className="bg-purple-100 py-2 rounded-lg items-center justify-center"
                >
                  <Text className="text-[#5300B7] text-xs font-black">
                    Apply AI Suggested Marks ✓
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Text className="text-purple-800 text-[11px] font-medium">
                Tap above to compute OCR answer analysis and preliminary rubric scoring.
              </Text>
            )}
          </View>

          {/* Question Scoring Form */}
          <Text className="text-slate-800 font-black text-sm mb-3">Question Scoring Matrix</Text>

          <View className="flex-row gap-3 mb-3">
            <View className="flex-1">
              <Text className="text-slate-600 text-xs font-bold mb-1">Q1a (Max 5)</Text>
              <TextInput
                placeholder="0"
                keyboardType="numeric"
                value={q1aScore}
                onChangeText={setQ1aScore}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 text-center font-bold"
              />
            </View>

            <View className="flex-1">
              <Text className="text-slate-600 text-xs font-bold mb-1">Q1b (Max 10)</Text>
              <TextInput
                placeholder="0"
                keyboardType="numeric"
                value={q1bScore}
                onChangeText={setQ1bScore}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 text-center font-bold"
              />
            </View>

            <View className="flex-1">
              <Text className="text-slate-600 text-xs font-bold mb-1">Q2 (Max 20)</Text>
              <TextInput
                placeholder="0"
                keyboardType="numeric"
                value={q2Score}
                onChangeText={setQ2Score}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 text-center font-bold"
              />
            </View>
          </View>

          {/* Computed Total Bar */}
          <View className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex-row justify-between items-center mb-4">
            <Text className="text-slate-600 text-xs font-bold">Total Awarded Score</Text>
            <Text className="text-[#5300B7] font-black text-base">{totalCalculated} / 35</Text>
          </View>

          {/* Examiner Feedback */}
          <Text className="text-slate-600 text-xs font-bold mb-1">Examiner Remarks & Feedback</Text>
          <TextInput
            placeholder="Add specific comments or points on the student's solution..."
            multiline
            numberOfLines={3}
            value={feedback}
            onChangeText={setFeedback}
            style={{ textAlignVertical: "top", minHeight: 70 }}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 mb-4"
          />

          <TouchableOpacity
            onPress={handleSubmitGrade}
            disabled={submittingGrade}
            activeOpacity={0.8}
            className="bg-[#5300B7] py-3.5 rounded-xl items-center justify-center shadow-sm"
          >
            {submittingGrade ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text className="text-white font-extrabold text-sm">Save & Submit Grade</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </BottomSheet>
    </View>
  );
};

export default ValuationCockpitScreen;
