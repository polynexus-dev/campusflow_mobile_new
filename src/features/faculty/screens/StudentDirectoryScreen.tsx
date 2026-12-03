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
import type { StudentRosterItem } from "../types";
import { BottomSheet } from "@/shared/ui/BottomSheet";

export const StudentDirectoryScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [students, setStudents] = useState<StudentRosterItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Student Registration Modal
  const [registerModalVisible, setRegisterModalVisible] = useState(false);
  const [registering, setRegistering] = useState(false);

  // Form Fields
  const [formUsername, setFormUsername] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formStudentId, setFormStudentId] = useState("");
  const [formDob, setFormDob] = useState("");
  const [formProgramId, setFormProgramId] = useState("1");
  const [formSection, setFormSection] = useState("A");

  const loadStudents = useCallback(async (query: string = "") => {
    setLoading(true);
    try {
      const data = await facultyApi.searchStudents(query);
      setStudents(data);
    } catch (err: any) {
      console.error("Failed to search students:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const handleSearch = () => {
    loadStudents(searchQuery);
  };

  const resetForm = () => {
    setFormUsername("");
    setFormEmail("");
    setFormPhone("");
    setFormPassword("");
    setFormStudentId("");
    setFormDob("");
    setFormProgramId("1");
    setFormSection("A");
  };

  const handleRegisterSubmit = async () => {
    if (!formUsername.trim() || !formEmail.trim() || !formStudentId.trim() || !formPassword.trim()) {
      Alert.alert("Missing Fields", "Username, Email, Student ID, and Password are required.");
      return;
    }

    setRegistering(true);
    try {
      const res = await facultyApi.registerStudent({
        username: formUsername.trim(),
        email: formEmail.trim(),
        phone_number: formPhone.trim() || undefined,
        password: formPassword,
        student_id: formStudentId.trim(),
        date_of_birth: formDob.trim() || "2002-01-01",
        program_enrolled_in_id: Number(formProgramId) || 1,
        section_division: formSection.trim() || "A",
      });

      Alert.alert("Student Registered", res.message || `Student ${formStudentId} enrolled successfully.`);
      setRegisterModalVisible(false);
      resetForm();
      loadStudents(searchQuery);
    } catch (err: any) {
      Alert.alert(
        "Registration Failed",
        err.response?.data?.error || err.response?.data?.message || err.message || "Failed to onboard student."
      );
    } finally {
      setRegistering(false);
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
            <Text className="text-slate-800 font-black text-lg">Student Directory</Text>
            <Text className="text-slate-400 text-xs font-semibold">Search roster & onboard</Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => setRegisterModalVisible(true)}
          activeOpacity={0.8}
          className="bg-[#5300B7] px-3.5 py-2 rounded-xl flex-row items-center"
        >
          <Feather name="user-plus" size={14} color="#FFF" className="mr-1.5" />
          <Text className="text-white text-xs font-black">Register</Text>
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View className="bg-white px-6 py-3 border-b border-slate-100">
        <View className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex-row items-center">
          <Feather name="search" size={16} color="#94a3b8" className="mr-2.5" />
          <TextInput
            placeholder="Search by student ID, username or name..."
            placeholderTextColor="#94a3b8"
            value={searchQuery}
            onChangeText={(text) => {
              setSearchQuery(text);
              if (text === "") loadStudents("");
            }}
            onSubmitEditing={handleSearch}
            returnKeyType="search"
            className="flex-1 text-slate-800 text-xs py-0"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchQuery("");
                loadStudents("");
              }}
            >
              <Feather name="x-circle" size={15} color="#94a3b8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Student List */}
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#5300B7" />
          <Text className="text-slate-400 text-xs font-bold mt-2">Searching directory...</Text>
        </View>
      ) : students.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <Feather name="users" size={40} color="#cbd5e1" />
          <Text className="text-slate-700 font-extrabold text-base mt-3">No Students Found</Text>
          <Text className="text-slate-400 text-xs text-center mt-1">
            Try adjusting your search query or register a new student.
          </Text>
        </View>
      ) : (
        <FlatList
          data={students}
          keyExtractor={(item) => item.student_id || item.id.toString()}
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
          renderItem={({ item }) => {
            const fullName = `${item.user?.first_name || ""} ${item.user?.last_name || ""}`.trim() || item.user?.username || "Student";
            return (
              <View className="bg-white rounded-2xl p-4 mb-3 border border-slate-100 shadow-sm">
                <View className="flex-row items-center justify-between mb-2">
                  <View className="flex-row items-center flex-1 mr-2">
                    <View className="w-10 h-10 rounded-full bg-purple-100 items-center justify-center mr-3">
                      <Text className="text-[#5300B7] text-sm font-black">
                        {fullName[0].toUpperCase()}
                      </Text>
                    </View>
                    <View className="flex-1">
                      <Text className="text-slate-800 font-black text-sm" numberOfLines={1}>
                        {fullName}
                      </Text>
                      <Text className="text-[#5300B7] font-extrabold text-xs">
                        {item.student_id}
                      </Text>
                    </View>
                  </View>

                  <View className="bg-slate-100 px-2.5 py-1 rounded-md">
                    <Text className="text-slate-600 text-[11px] font-bold">
                      Sec {item.section_division || "A"}
                    </Text>
                  </View>
                </View>

                <View className="h-[1px] bg-slate-50 my-2" />

                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center flex-1 mr-2">
                    <Feather name="mail" size={12} color="#94a3b8" className="mr-1.5" />
                    <Text className="text-slate-500 text-xs font-medium" numberOfLines={1}>
                      {item.user?.email || "No email"}
                    </Text>
                  </View>

                  {item.department ? (
                    <Text className="text-slate-400 text-[11px] font-semibold">
                      {item.department}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}

      {/* BOTTOMSHEET: Register Student */}
      <BottomSheet
        visible={registerModalVisible}
        onClose={() => setRegisterModalVisible(false)}
        title="Register New Student"
        maxHeight="85%"
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          <Text className="text-slate-400 text-xs font-semibold mb-4">
            Onboard a newly admitted student into the academic system.
          </Text>

          {/* Student ID */}
          <Text className="text-slate-600 text-xs font-bold mb-1">Student ID *</Text>
          <TextInput
            placeholder="e.g. STU-2024-042"
            value={formStudentId}
            onChangeText={setFormStudentId}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 mb-3"
          />

          {/* Username */}
          <Text className="text-slate-600 text-xs font-bold mb-1">Username *</Text>
          <TextInput
            placeholder="e.g. john_doe"
            autoCapitalize="none"
            value={formUsername}
            onChangeText={setFormUsername}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 mb-3"
          />

          {/* Email */}
          <Text className="text-slate-600 text-xs font-bold mb-1">Email *</Text>
          <TextInput
            placeholder="e.g. john.doe@campus.edu"
            keyboardType="email-address"
            autoCapitalize="none"
            value={formEmail}
            onChangeText={setFormEmail}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 mb-3"
          />

          {/* Phone Number */}
          <Text className="text-slate-600 text-xs font-bold mb-1">Phone Number</Text>
          <TextInput
            placeholder="e.g. +91 9876543210"
            keyboardType="phone-pad"
            value={formPhone}
            onChangeText={setFormPhone}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 mb-3"
          />

          {/* Password */}
          <Text className="text-slate-600 text-xs font-bold mb-1">Initial Password *</Text>
          <TextInput
            placeholder="Secure initial password"
            secureTextEntry
            value={formPassword}
            onChangeText={setFormPassword}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 mb-3"
          />

          {/* DOB & Section in row */}
          <View className="flex-row gap-3 mb-4">
            <View className="flex-1">
              <Text className="text-slate-600 text-xs font-bold mb-1">Date of Birth</Text>
              <TextInput
                placeholder="YYYY-MM-DD"
                value={formDob}
                onChangeText={setFormDob}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800"
              />
            </View>

            <View className="w-24">
              <Text className="text-slate-600 text-xs font-bold mb-1">Section</Text>
              <TextInput
                placeholder="A"
                value={formSection}
                onChangeText={setFormSection}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800"
              />
            </View>
          </View>

          <TouchableOpacity
            onPress={handleRegisterSubmit}
            disabled={registering}
            activeOpacity={0.8}
            className="bg-[#5300B7] py-3.5 rounded-xl items-center justify-center mt-2 shadow-sm"
          >
            {registering ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text className="text-white font-extrabold text-sm">Register Student</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </BottomSheet>
    </View>
  );
};

export default StudentDirectoryScreen;
