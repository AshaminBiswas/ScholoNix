import { useEffect, useRef } from "react";
import { Animated, Easing, Platform } from "react-native";

export const USE_NATIVE_DRIVER = Platform.OS !== "web";

/**
 * Provides a silky cubic fade + subtle lift entrance whenever a screen or tab
 * becomes focused, ensuring smooth transitions on Android, iOS, and Web.
 */
export function useSmoothFocusEntrance(isFocused = true) {
  const opacity = useRef(new Animated.Value(isFocused ? 1 : 0.72)).current;
  const translateY = useRef(new Animated.Value(isFocused ? 0 : 8)).current;
  const hasMountedRef = useRef(false);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      opacity.setValue(0.6);
      translateY.setValue(8);
    }
    if (isFocused) {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();
    } else {
      opacity.setValue(0.65);
      translateY.setValue(8);
    }
  }, [isFocused, opacity, translateY]);

  return {
    opacity,
    transform: [{ translateY }],
  };
}

/**
 * Animates an inline panel or mode switch cleanly whenever `keyOrFlag` changes.
 */
export function useSmoothKeyTransition(keyOrFlag: string | number | boolean, offsetY = 6) {
  const opacity = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      return;
    }
    opacity.setValue(0.35);
    translateY.setValue(offsetY);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [keyOrFlag, offsetY, opacity, translateY]);

  return {
    opacity,
    transform: [{ translateY }],
  };
}
