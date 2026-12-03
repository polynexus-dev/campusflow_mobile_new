import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ViewStyle,
  StyleProp,
  DimensionValue,
  Animated,
  Dimensions,
  PanResponder,
  Easing,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { COLORS } from "@/shared/theme/colors";

const SCREEN_HEIGHT = Dimensions.get("window").height;

// Detent calculation:
// Expanded: 90% of screen height (10% safe margin from top)
const EXPANDED_HEIGHT = Math.round(SCREEN_HEIGHT * 0.90);
const SNAP_EXPANDED = 0; // translateY = 0 -> top of sheet is at SCREEN_HEIGHT * 0.10 (90% height)

// Mid / Default: ~58% of screen height
const MID_HEIGHT = Math.round(SCREEN_HEIGHT * 0.58);
const SNAP_MID = EXPANDED_HEIGHT - MID_HEIGHT; // translateY down from expanded

// Dismissed: translated all the way off-screen
const SNAP_CLOSED = SCREEN_HEIGHT;

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  maxHeight?: DimensionValue;
  minHeight?: DimensionValue;
  showCloseButton?: boolean;
  showGrabber?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  dismissable?: boolean;
  initialSnap?: "mid" | "expanded";
}

/**
 * Universal Native-style Bottom Sheet for Expo Go & React Native.
 * Features:
 * - True Gorhom-like behavior: Dark translucent backdrop FADES IN / OUT (no sliding background!).
 * - Draggable by the user up to 90% of screen height (EXPANDED) with spring physics.
 * - Multi-detent snapping: Initial height (~58%) <-> 90% Expanded <-> Dismiss.
 * - Interactive swipe/drag gestures with real-time tracking and rubber-banding.
 * - Tap grabber to toggle between Mid and 90% Expanded.
 * - Keyboard avoiding on iOS & safe area bottom insets.
 */
export const BottomSheet: React.FC<BottomSheetProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  children,
  showCloseButton = true,
  showGrabber = true,
  contentStyle,
  dismissable = true,
  initialSnap = "mid",
}) => {
  const insets = useSafeAreaInsets();

  const [rendered, setRendered] = useState(visible);
  const translateY = useRef(new Animated.Value(SNAP_CLOSED)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  // Track current settled detent: 'mid' or 'expanded'
  const currentSnapRef = useRef<"mid" | "expanded">(initialSnap);
  const dragStartYRef = useRef<number>(initialSnap === "expanded" ? SNAP_EXPANDED : SNAP_MID);
  const isClosingRef = useRef(false);

  // Snap to specific detent with spring physics
  const snapTo = useCallback(
    (detent: "mid" | "expanded", callback?: () => void) => {
      const targetY = detent === "expanded" ? SNAP_EXPANDED : SNAP_MID;
      currentSnapRef.current = detent;

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: targetY,
          damping: 24,
          mass: 0.8,
          stiffness: 260,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(() => {
        if (callback) callback();
      });
    },
    [translateY, backdropOpacity]
  );

  // Animated Dismiss Function
  const animateClose = useCallback(
    (callback?: () => void) => {
      if (isClosingRef.current) return;
      isClosingRef.current = true;

      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 220,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: SNAP_CLOSED,
          duration: 250,
          easing: Easing.bezier(0.3, 0, 0.8, 0.15),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setRendered(false);
        isClosingRef.current = false;
        if (callback) {
          callback();
        }
      });
    },
    [backdropOpacity, translateY]
  );

  const handleBackdropPress = () => {
    if (dismissable && !isClosingRef.current) {
      animateClose(onClose);
    }
  };

  const handleCloseButton = () => {
    if (!isClosingRef.current) {
      animateClose(onClose);
    }
  };

  // Toggle between mid and expanded on grabber tap
  const handleToggleSnap = () => {
    if (currentSnapRef.current === "expanded") {
      snapTo("mid");
    } else {
      snapTo("expanded");
    }
  };

  // Sync visible prop changes
  useEffect(() => {
    if (visible) {
      isClosingRef.current = false;
      setRendered(true);
      translateY.setValue(SNAP_CLOSED);
      backdropOpacity.setValue(0);

      const targetY = initialSnap === "expanded" ? SNAP_EXPANDED : SNAP_MID;
      currentSnapRef.current = initialSnap;

      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 260,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: targetY,
          damping: 26,
          mass: 0.85,
          stiffness: 240,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (rendered && !isClosingRef.current) {
      animateClose();
    }
  }, [visible, initialSnap]);

  // Gorhom-like PanResponder for dragging up to 90% or down to dismiss
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dy) > 3;
      },
      onMoveShouldSetPanResponderCapture: (_, gestureState) => {
        return Math.abs(gestureState.dy) > 4;
      },
      onPanResponderGrant: () => {
        if (isClosingRef.current) return;
        dragStartYRef.current =
          currentSnapRef.current === "expanded" ? SNAP_EXPANDED : SNAP_MID;
      },
      onPanResponderMove: (_, gestureState) => {
        if (!dismissable || isClosingRef.current) return;

        const rawY = dragStartYRef.current + gestureState.dy;

        // If dragging above 90% expanded height, apply rubber-banding resistance
        if (rawY < SNAP_EXPANDED) {
          const rubberBanded = SNAP_EXPANDED + rawY * 0.15;
          translateY.setValue(rubberBanded);
          backdropOpacity.setValue(1);
        } else {
          translateY.setValue(rawY);

          // If dragging down past mid detent towards dismiss, fade backdrop proportionately
          if (rawY > SNAP_MID) {
            const progress = Math.max(0, 1 - (rawY - SNAP_MID) / 250);
            backdropOpacity.setValue(progress);
          } else {
            backdropOpacity.setValue(1);
          }
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (!dismissable || isClosingRef.current) return;

        const currentY = dragStartYRef.current + gestureState.dy;
        const vy = gestureState.vy;

        // 1. Strong downward flick or dragged down far past mid -> DISMISS
        if (vy > 0.8 || currentY > SNAP_MID + 120) {
          animateClose(onClose);
          return;
        }

        // 2. Strong upward flick or dragged significantly upward -> EXPAND TO 90%
        if (vy < -0.4 || currentY < (SNAP_EXPANDED + SNAP_MID) / 2) {
          snapTo("expanded");
          return;
        }

        // 3. Downward gesture starting from expanded detent
        if (currentSnapRef.current === "expanded" && (vy > 0.4 || currentY > SNAP_MID * 0.5)) {
          snapTo("mid");
          return;
        }

        // 4. Default: snap to mid
        snapTo("mid");
      },
    })
  ).current;

  if (!rendered) {
    return null;
  }

  return (
    <Modal
      visible={rendered}
      transparent={true}
      animationType="none" // Window stays in place; backdrop fades and sheet slides independently!
      statusBarTranslucent={true}
      onRequestClose={handleBackdropPress}
    >
      <View style={styles.modalRoot}>
        {/* Dark translucent backdrop - strictly FADES IN and OUT */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.backdropOverlay,
            { opacity: backdropOpacity },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={handleBackdropPress} />
        </Animated.View>

        {/* Bottom Sheet wrapper with keyboard avoiding */}
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.keyboardContainer}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              styles.sheetContainer,
              {
                height: EXPANDED_HEIGHT, // Can expand up to 90% of screen height
                transform: [{ translateY }],
              },
              contentStyle,
            ]}
          >
            {/* Draggable Handle Area with PanResponder */}
            <View {...panResponder.panHandlers} style={styles.dragHandleArea}>
              {showGrabber && (
                <TouchableOpacity
                  onPress={handleToggleSnap}
                  activeOpacity={0.8}
                  style={styles.grabberContainer}
                  accessibilityLabel="Drag bottom sheet to 90% height or tap to toggle"
                >
                  <View style={styles.grabber} />
                </TouchableOpacity>
              )}

              {/* Header Row */}
              {(title || showCloseButton) && (
                <View style={styles.headerRow}>
                  <View style={styles.headerTextWrap}>
                    {!!title && <Text style={styles.headerTitle}>{title}</Text>}
                    {!!subtitle && <Text style={styles.headerSubtitle}>{subtitle}</Text>}
                  </View>

                  {showCloseButton && (
                    <TouchableOpacity
                      onPress={handleCloseButton}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      style={styles.closeBtn}
                      accessibilityRole="button"
                      accessibilityLabel="Close bottom sheet"
                    >
                      <Feather name="x" size={20} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>

            {/* Sheet Body Content: fills the available height up to 90% */}
            <View
              style={[
                styles.body,
                { paddingBottom: Math.max(insets.bottom, 16) + 12 },
              ]}
            >
              {children}
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdropOverlay: {
    backgroundColor: "rgba(15, 23, 42, 0.55)",
  },
  keyboardContainer: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheetContainer: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    width: "100%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "#E3E2E4",
  },
  dragHandleArea: {
    width: "100%",
  },
  grabberContainer: {
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 10,
    width: "100%",
  },
  grabber: {
    width: 48,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#CBD5E1",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EEEDEF",
  },
  headerTextWrap: {
    flex: 1,
    paddingRight: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1C1D",
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 13,
    color: "#4A4455",
    marginTop: 2,
    lineHeight: 18,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F4F3F5",
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    flex: 1,
  },
});

export default BottomSheet;
