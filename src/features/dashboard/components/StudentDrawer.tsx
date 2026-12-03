import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  Animated,
  TouchableWithoutFeedback,
  Platform,
  StyleSheet,
  Easing,
  ScrollView,
  Alert,
  StatusBar,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useAuthStore } from "@store/authStore";
import httpClient from "@services/api/httpClient";
import { ROUTES } from "@/constants/route";

interface StudentDrawerProps {
  visible: boolean;
  onClose: () => void;
  attendancePctText?: string;
  cgpaText?: string;
}

export const StudentDrawer: React.FC<StudentDrawerProps> = ({
  visible,
  onClose,
  attendancePctText = "—",
  cgpaText = "—",
}) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [modalRendered, setModalRendered] = useState(visible);
  const [liveUser, setLiveUser] = useState<any>(null);
  const slideAnim = useRef(new Animated.Value(-320)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const isClosingRef = useRef(false);

  useEffect(() => {
    if (visible) {
      isClosingRef.current = false;
      setModalRendered(true);
      slideAnim.setValue(-320);
      fadeAnim.setValue(0);

      httpClient
        .get("/user/")
        .then((res) => {
          if (res?.data) setLiveUser(res.data);
        })
        .catch(() => {});

      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 280,
          easing: Easing.bezier(0.2, 0, 0, 1),
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 260,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (modalRendered && !isClosingRef.current) {
      triggerClose();
    }
  }, [visible]);

  const triggerClose = (onComplete?: () => void) => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;

    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -320,
        duration: 240,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 220,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setModalRendered(false);
      isClosingRef.current = false;
      onClose();
      if (onComplete) onComplete();
    });
  };

  const handleNavigate = (route: string) => {
    triggerClose(() => {
      setTimeout(() => {
        router.push(route as any);
      }, 50);
    });
  };

  const handleSignOut = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: () => {
          triggerClose(async () => {
            await logout();
          });
        },
      },
    ]);
  };

  const profile = liveUser || user;
  const studentProfile = profile?.student_profile || user?.student_profile || liveUser;

  const firstName = profile?.first_name || profile?.user?.first_name || user?.first_name || "";
  const lastName = profile?.last_name || profile?.user?.last_name || user?.last_name || "";
  const fullName = `${firstName} ${lastName}`.trim();
  const studentName =
    fullName ||
    studentProfile?.name ||
    studentProfile?.student_name ||
    profile?.username ||
    user?.username ||
    "Student";

  const initials =
    firstName && lastName
      ? `${firstName[0]}${lastName[0]}`.toUpperCase()
      : studentName.slice(0, 2).toUpperCase() || "ST";

  const emailText = profile?.email || profile?.user?.email || user?.email || null;
  const idAsRollNo =
    studentProfile?.roll_number ||
    studentProfile?.student_id ||
    profile?.username ||
    "—";
  const deptBadge = studentProfile?.department_name || profile?.department || "—";
  const rawSem = studentProfile?.current_semester_year ?? studentProfile?.semester;
  const semText = rawSem ? (String(rawSem).toLowerCase().startsWith("sem") ? String(rawSem) : `Sem ${rawSem}`) : null;
  const rawSection =
    studentProfile?.section ||
    studentProfile?.section_division ||
    studentProfile?.section_name;
  const sectionText = rawSection
    ? String(rawSection).toLowerCase().startsWith("sec")
      ? String(rawSection)
      : `Sec ${rawSection}`
    : null;
  const institutionName = profile?.tenant_name || user?.tenant_name || "Institution";

  if (!modalRendered) return null;

  return (
    <Modal
      transparent
      visible={modalRendered}
      animationType="none"
      onRequestClose={() => triggerClose()}
      statusBarTranslucent
    >
      <View style={styles.modalContainer}>
        {/* Backdrop Scrim */}
        <TouchableWithoutFeedback onPress={() => triggerClose()}>
          <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]} />
        </TouchableWithoutFeedback>

        {/* Sliding Drawer Container */}
        <Animated.View
          style={[
            styles.drawer,
            {
              paddingTop:
                Platform.OS === "ios"
                  ? Math.max(insets.top, 44) + 12
                  : Math.max(insets.top, StatusBar.currentHeight ?? 28) + 16,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
              transform: [{ translateX: slideAnim }],
            },
          ]}
        >
          {/* Main Top + Nav Content */}
          <View style={styles.contentWrap}>
            {/* Profile Title */}
            <Text style={styles.activitiesTitle}>Profile</Text>

            {/* Centered User Profile Card */}
            <TouchableOpacity
              onPress={() => handleNavigate(ROUTES.APP.PROFILE_STANDALONE)}
              activeOpacity={0.75}
              style={styles.profileHeaderBlock}
              accessibilityLabel="View Profile"
            >
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>

              <View style={styles.nameRow}>
                <Text style={styles.studentName} numberOfLines={1}>
                  {studentName}
                </Text>
                {deptBadge !== "—" && (
                  <View style={styles.deptBadge}>
                    <Text style={styles.deptBadgeText}>{deptBadge}</Text>
                  </View>
                )}
              </View>

              {!!emailText && (
                <Text style={styles.emailSubtitle} numberOfLines={1}>
                  {emailText}
                </Text>
              )}

              <Text style={styles.programSubtitle} numberOfLines={1}>
                {[`ID: ${idAsRollNo}`, semText, sectionText].filter(Boolean).join(" · ")}
              </Text>

              <View style={styles.institutionRow}>
                <MaterialIcons name="account-balance" size={15} color="#4A4455" style={{ marginRight: 6 }} />
                <Text style={styles.institutionName}>{institutionName}</Text>
              </View>
            </TouchableOpacity>

            {/* Activities Section */}
            <Text style={styles.activitiesTitle}>Activities</Text>

            <ScrollView
              style={styles.navScrollView}
              contentContainerStyle={styles.navContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.activitiesCard}>
                {[
                  {
                    label: "Bus Tracking & Boarding",
                    icon: "directions-bus" as const,
                    route: ROUTES.APP.BUS_TRACKING,
                  },
                  {
                    label: "Face Registration",
                    icon: "center-focus-strong" as const,
                    route: ROUTES.APP.REGISTER_FACE,
                  },
                  {
                    label: "Digital ID & Certificates",
                    icon: "badge" as const,
                    route: ROUTES.APP.PROFILE_STANDALONE,
                  },
                  {
                    label: "Fee Invoices & Payments",
                    icon: "receipt-long" as const,
                    route: ROUTES.APP.FEES,
                  },
                  {
                    label: "Clearance (No-Dues)",
                    icon: "fact-check" as const,
                    route: ROUTES.APP.CLEARANCE,
                  },
                  {
                    label: "Library, Hostel & TPO",
                    icon: "menu-book" as const,
                    route: ROUTES.APP.LIBRARY,
                  },
                  {
                    label: "Anti-Ragging & Grievances",
                    icon: "policy" as const,
                    route: ROUTES.APP.ANNOUNCEMENTS,
                  },
                ].map((item, idx) => (
                  <TouchableOpacity
                    key={item.label}
                    style={[
                      styles.navItem,
                      idx % 2 === 0 ? styles.navItemGrey : styles.navItemWhite,
                      idx > 0 && styles.navItemDivider,
                    ]}
                    onPress={() => handleNavigate(item.route)}
                    activeOpacity={0.7}
                  >
                    <MaterialIcons name={item.icon} size={20} color="#4A4455" style={styles.navIcon} />
                    <Text style={styles.navLabel}>{item.label}</Text>
                    <MaterialIcons name="chevron-right" size={20} color="#7B7486" />
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </View>

          {/* Fixed Drawer Footer: Sign Out Only */}
          <View style={styles.drawerFooter}>
            <TouchableOpacity
              style={styles.signOutButton}
              onPress={handleSignOut}
              activeOpacity={0.75}
            >
              <MaterialIcons name="logout" size={18} color="#DC2626" style={styles.signOutIcon} />
              <Text style={styles.signOutButtonText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    flexDirection: "row",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  drawer: {
    width: 292,
    maxWidth: "82%",
    height: "100%",
    backgroundColor: "#FFFFFF",
    borderRightWidth: 1,
    borderRightColor: "#E3E2E4",
    paddingHorizontal: 14,
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 16,
  },
  contentWrap: {
    flex: 1,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#F7EDFF",
    borderWidth: 1,
    borderColor: "#DAC5FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  avatarInitials: {
    fontSize: 20,
    fontWeight: "700",
    color: "#3F008D",
  },
  profileHeaderBlock: {
    backgroundColor: "#ECEAF0",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E0DCE6",
    alignItems: "center",
    marginBottom: 24,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    marginBottom: 4,
  },
  studentName: {
    fontSize: 19,
    fontWeight: "700",
    color: "#1A1C1D",
    letterSpacing: -0.3,
    textAlign: "center",
  },
  deptBadge: {
    backgroundColor: "#FAF5FF",
    borderWidth: 1,
    borderColor: "#E9D5FF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 8,
  },
  deptBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#5300B7",
  },
  emailSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#334155",
    marginBottom: 4,
    textAlign: "center",
  },
  programSubtitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0F172A",
    marginBottom: 3,
    textAlign: "center",
  },
  campusSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#334155",
    marginBottom: 4,
    textAlign: "center",
  },
  institutionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  institutionName: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1A1C1D",
    textAlign: "center",
  },
  activitiesTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#7B7486",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  navScrollView: {
    flex: 1,
  },
  navContent: {
    paddingBottom: 12,
  },
  activitiesCard: {
    backgroundColor: "#ECEAF0",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E0DCE6",
    overflow: "hidden",
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    paddingHorizontal: 12,
  },
  navItemGrey: {
    backgroundColor: "#ECEAF0",
  },
  navItemWhite: {
    backgroundColor: "#FFFFFF",
  },
  navItemDivider: {
    borderTopWidth: 1,
    borderTopColor: "#E0DCE6",
  },
  navIcon: {
    marginRight: 12,
  },
  navLabel: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  drawerFooter: {
    paddingTop: 10,
  },
  signOutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  signOutIcon: {
    marginRight: 8,
  },
  signOutButtonText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#DC2626",
  },
});

export default StudentDrawer;
