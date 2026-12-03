import React, { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";

/**
 * Custom tab bar button with a circular spreading wave that fades out
 * smoothly as it moves away from the tab icon.
 */
export const AnimatedTabBarButton: React.FC<any> = ({
  children,
  onPress,
  onPressIn,
  onPressOut,
  onLongPress,
  style,
  accessibilityState,
  accessibilityLabel,
  testID,
}) => {
  const isSelected = Boolean(accessibilityState?.selected);
  const waveScale = useRef(new Animated.Value(0.25)).current;
  const waveOpacity = useRef(new Animated.Value(0)).current;
  const activeOpacity = useRef(new Animated.Value(isSelected ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(activeOpacity, {
      toValue: isSelected ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [isSelected, activeOpacity]);

  const triggerSpread = () => {
    waveScale.setValue(0.25);
    waveOpacity.setValue(0.9);
    Animated.parallel([
      Animated.timing(waveScale, {
        toValue: 2.2,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(waveOpacity, {
        toValue: 0,
        duration: 520,
        easing: Easing.out(Easing.exp),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handlePressIn = (e: any) => {
    triggerSpread();
    onPressIn?.(e);
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={onPressOut}
      onLongPress={onLongPress}
      accessibilityState={accessibilityState}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[styles.pressable, style]}
    >
      <View style={styles.innerWrap}>
        {/* Active tab subtle full-slot highlight */}
        <Animated.View
          pointerEvents="none"
          style={[styles.activeBg, { opacity: activeOpacity }]}
        />
        {/* Spreading circular wave with soft outer halo that fades as it expands */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.spreadHalo,
            {
              opacity: waveOpacity,
              transform: [{ scale: waveScale }],
            },
          ]}
        >
          <View style={styles.spreadCore} />
        </Animated.View>
        {children}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  pressable: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    overflow: "visible",
  },
  innerWrap: {
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    overflow: "visible",
  },
  activeBg: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(83, 0, 183, 0.16)",
  },
  spreadHalo: {
    position: "absolute",
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: "rgba(83, 0, 183, 0.18)",
    justifyContent: "center",
    alignItems: "center",
  },
  spreadCore: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "rgba(83, 0, 183, 0.30)",
  },
});
