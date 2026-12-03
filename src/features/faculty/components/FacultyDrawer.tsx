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
  Image,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useAuthStore } from "@store/authStore";
import { ROUTES } from "@/constants/route";

interface FacultyDrawerProps {
  visible: boolean;
  onClose: () => void;
  onOpenDeviceResets?: () => void;
}

export const FacultyDrawer: React.FC<FacultyDrawerProps> = ({
  visible,
  onClose,
  onOpenDeviceResets,
}) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [modalRendered, setModalRendered] = useState(visible);
  const [imageError, setImageError] = useState(false);
  const slideAnim = useRef(new Animated.Value(-320)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const isClosingRef = useRef(false);

  useEffect(() => {
    if (visible) {
      isClosingRef.current = false;
      setModalRendered(true);
      slideAnim.setValue(-320);
      fadeAnim.setValue(0);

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

  const displayName =
    user?.first_name || user?.last_name
      ? `Dr. ${user.first_name || ""} ${user.last_name || ""}`.trim()
      : user?.username || "Faculty Member";

  const initials =
    user?.first_name && user?.last_name
      ? `${user.first_name[0]}${user.last_name[0]}`.toUpperCase()
      : "AS";

  const deptBadge = user?.department ? user.department.split(" ")[0].toUpperCase() : "CSE";

  if (!modalRendered) {
    return null;
  }

  return (
    <Modal
      visible={modalRendered}
      transparent
      animationType="none"
      onRequestClose={() => triggerClose()}
      statusBarTranslucent
    >
      <View style={styles.modalRoot}>
        {/* Scrim Overlay */}
        <TouchableWithoutFeedback onPress={() => triggerClose()}>
          <Animated.View style={[styles.scrim, { opacity: fadeAnim }]} />
        </TouchableWithoutFeedback>

        {/* Drawer Aside */}
        <Animated.View
          style={[
            styles.drawerContainer,
            {
              transform: [{ translateX: slideAnim }],
              paddingTop: Platform.OS === "ios" ? insets.top + 8 : insets.top + 16,
              paddingBottom: Platform.OS === "ios" ? insets.bottom + 12 : 20,
            },
          ]}
        >
          {/* Main Top + Nav Content */}
          <View style={styles.mainContent}>
            {/* Top Action Row: Avatar + QR + Close */}
            <View style={styles.topActionRow}>
              {/* Circular Avatar Photo or Initials Fallback */}
              <TouchableOpacity
                onPress={() => handleNavigate(ROUTES.FACULTY.PROFILE_STANDALONE)}
                activeOpacity={0.7}
                accessibilityLabel="View Faculty Profile"
              >
                {!imageError ? (
                  <Image
                    source={{
                      uri: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
                    }}
                    style={styles.avatarImage}
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <View style={styles.avatarFallback}>
                    <Text style={styles.avatarInitials}>{initials}</Text>
                  </View>
                )}
              </TouchableOpacity>

              {/* Right Action Buttons */}
              <View style={styles.actionButtonsGroup}>
                <TouchableOpacity
                  onPress={() => handleNavigate(ROUTES.FACULTY.PROFILE_STANDALONE)}
                  style={styles.iconCircleBtn}
                  activeOpacity={0.7}
                  accessibilityLabel="Open Faculty ID QR"
                >
                  <MaterialIcons name="qr-code-2" size={20} color="#1A1C1D" />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => triggerClose()}
                  style={styles.iconCircleBtn}
                  activeOpacity={0.7}
                  accessibilityLabel="Close navigation drawer"
                >
                  <MaterialIcons name="close" size={20} color="#1A1C1D" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Faculty Identity Block */}
            <TouchableOpacity
              onPress={() => handleNavigate(ROUTES.FACULTY.PROFILE_STANDALONE)}
              activeOpacity={0.7}
              style={styles.profileHeaderBlock}
              accessibilityLabel="View Faculty Profile"
            >
              <View style={styles.nameRow}>
                <Text style={styles.facultyName} numberOfLines={1}>
                  {displayName}
                </Text>
                <View style={styles.deptBadge}>
                  <Text style={styles.deptBadgeText}>{deptBadge}</Text>
                </View>
              </View>

              <Text style={styles.designationSubtitle}>
                Associate Professor · Computer Science & Eng.
              </Text>
              <Text style={styles.campusSubtitle}>
                Pune Campus · Faculty Block
              </Text>

              <View style={styles.institutionRow}>
                <MaterialIcons name="account-balance" size={15} color="#4A4455" style={{ marginRight: 6 }} />
                <Text style={styles.institutionName}>CampusNexus University</Text>
              </View>
            </TouchableOpacity>

            {/* Schedule & Attendance Strip */}
            <View style={styles.summaryStrip}>
              <View style={styles.summaryTopRow}>
                <Text style={styles.summaryLabel}>Today's Classes</Text>
                <Text style={styles.summaryValueClasses}>3 periods</Text>
              </View>
              <TouchableOpacity
                onPress={() => handleNavigate(ROUTES.FACULTY.ATTENDANCE)}
                activeOpacity={0.7}
                style={styles.summaryBottomRow}
              >
                <Text style={styles.summaryValueAttendance}>84% Avg Attendance · 5 Requests</Text>
              </TouchableOpacity>
            </View>

            {/* Nav Items List */}
            <ScrollView
              style={styles.navScrollView}
              contentContainerStyle={styles.navContent}
              showsVerticalScrollIndicator={false}
            >
              {/* 1. Bus Tracking */}
              <TouchableOpacity
                onPress={() => handleNavigate(ROUTES.FACULTY.BUS_TRACKING)}
                activeOpacity={0.7}
                style={styles.navItem}
              >
                <MaterialIcons name="directions-bus" size={20} color="#4A4455" style={styles.navIcon} />
                <Text style={styles.navTitle}>Bus Tracking</Text>
              </TouchableOpacity>

              {/* 2. Mark My Attendance */}
              <TouchableOpacity
                onPress={() => handleNavigate(ROUTES.FACULTY.SELF_ATTENDANCE)}
                activeOpacity={0.7}
                style={styles.navItem}
              >
                <MaterialIcons name="verified-user" size={20} color="#4A4455" style={styles.navIcon} />
                <Text style={styles.navTitle}>Mark My Attendance</Text>
              </TouchableOpacity>

              {/* 3. Face Registration */}
              <TouchableOpacity
                onPress={() => handleNavigate(ROUTES.FACULTY.REGISTER_FACE)}
                activeOpacity={0.7}
                style={styles.navItem}
              >
                <MaterialIcons name="center-focus-strong" size={20} color="#4A4455" style={styles.navIcon} />
                <Text style={styles.navTitle}>Face Registration</Text>
              </TouchableOpacity>

              {/* 3. Leaves & Substitutions */}
              <TouchableOpacity
                onPress={() => handleNavigate(ROUTES.FACULTY.LEAVE)}
                activeOpacity={0.7}
                style={styles.navItem}
              >
                <MaterialIcons name="event-note" size={20} color="#4A4455" style={styles.navIcon} />
                <Text style={styles.navTitle}>Leaves & Substitutions</Text>
              </TouchableOpacity>

              {/* 4. Device Lock Resets */}
              <TouchableOpacity
                onPress={() => {
                  triggerClose(() => {
                    if (onOpenDeviceResets) onOpenDeviceResets();
                  });
                }}
                activeOpacity={0.7}
                style={styles.navItem}
              >
                <MaterialIcons name="phonelink-lock" size={20} color="#4A4455" style={styles.navIcon} />
                <Text style={styles.navTitle}>Device Lock Resets</Text>
              </TouchableOpacity>

              {/* 5. Digital Valuation */}
              <TouchableOpacity
                onPress={() => handleNavigate(ROUTES.FACULTY.VALUATION)}
                activeOpacity={0.7}
                style={styles.navItem}
              >
                <MaterialIcons name="fact-check" size={20} color="#4A4455" style={styles.navIcon} />
                <Text style={styles.navTitle}>Digital Valuation</Text>
              </TouchableOpacity>

              {/* 6. Student Onboarding */}
              <TouchableOpacity
                onPress={() => handleNavigate(ROUTES.FACULTY.STUDENT_DIRECTORY)}
                activeOpacity={0.7}
                style={styles.navItem}
              >
                <MaterialIcons name="person-add-alt" size={20} color="#4A4455" style={styles.navIcon} />
                <Text style={styles.navTitle}>Student Onboarding</Text>
              </TouchableOpacity>

              {/* 7. No-Dues Clearance */}
              <TouchableOpacity
                onPress={() => handleNavigate(ROUTES.FACULTY.CLEARANCE)}
                activeOpacity={0.7}
                style={styles.navItem}
              >
                <MaterialIcons name="verified" size={20} color="#4A4455" style={styles.navIcon} />
                <Text style={styles.navTitle}>Clearance Approvals</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>

          {/* Bottom Action: Profile Page + Sign Out */}
          <View style={styles.drawerFooter}>
            <TouchableOpacity
              onPress={() => handleNavigate(ROUTES.FACULTY.PROFILE_STANDALONE)}
              activeOpacity={0.7}
              style={styles.footerItem}
            >
              <MaterialIcons name="person-outline" size={20} color="#4A4455" style={styles.footerIcon} />
              <Text style={styles.footerLabel}>Profile Page</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleSignOut}
              activeOpacity={0.75}
              style={styles.signOutButton}
            >
              <MaterialIcons name="logout" size={18} color="#4A4455" style={styles.signOutIcon} />
              <Text style={styles.signOutButtonText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    flexDirection: "row",
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  drawerContainer: {
    width: 305,
    maxWidth: "85%",
    height: "100%",
    backgroundColor: "#FFFFFF",
    borderRightWidth: 1,
    borderRightColor: "#E3E2E4",
    paddingHorizontal: 20,
    justifyContent: "space-between",
    elevation: 16,
    shadowColor: "#000",
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  mainContent: {
    flex: 1,
  },
  topActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 14,
  },
  avatarImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#F7EDFF",
    borderWidth: 1,
    borderColor: "#DAC5FF",
  },
  avatarFallback: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#F7EDFF",
    borderWidth: 1,
    borderColor: "#DAC5FF",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarInitials: {
    fontSize: 18,
    fontWeight: "700",
    color: "#5300B7",
  },
  actionButtonsGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F4F3F5",
    justifyContent: "center",
    alignItems: "center",
  },
  profileHeaderBlock: {
    backgroundColor: "#F5F4F7",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#ECEAEF",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginBottom: 4,
  },
  facultyName: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1A1C1D",
    letterSpacing: -0.3,
  },
  deptBadge: {
    backgroundColor: "#F7EDFF",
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
  designationSubtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#4A4455",
    marginBottom: 3,
  },
  campusSubtitle: {
    fontSize: 12,
    fontWeight: "400",
    color: "#7B7486",
    marginBottom: 4,
  },
  institutionRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  institutionName: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  summaryStrip: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#E3E2E4",
    paddingVertical: 12,
    marginTop: 14,
    marginBottom: 8,
  },
  summaryTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: "#7B7486",
  },
  summaryValueClasses: {
    fontSize: 13,
    fontWeight: "700",
    color: "#5300B7",
  },
  summaryBottomRow: {
    marginTop: 4,
  },
  summaryValueAttendance: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  navScrollView: {
    flex: 1,
  },
  navContent: {
    paddingVertical: 10,
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    borderRadius: 8,
  },
  navIcon: {
    marginRight: 16,
  },
  navTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  drawerFooter: {
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#E3E2E4",
  },
  footerItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
  },
  footerIcon: {
    marginRight: 14,
  },
  footerLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1A1C1D",
  },
  signOutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "#F5F4F7",
    borderWidth: 1,
    borderColor: "#E0DEE5",
  },
  signOutIcon: {
    marginRight: 8,
  },
  signOutButtonText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#1A1C1D",
  },
});

export default FacultyDrawer;
