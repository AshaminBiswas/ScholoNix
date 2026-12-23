import React, { startTransition, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getParentDashboardTokens, type ResolvedThemeMode } from "@scholonix/mobile-shared";
import {
  USE_NATIVE_DRIVER,
  setBottomTabBarVisible,
  useBottomTabBarVisible,
} from "./smooth-motion";

export interface FloatingTabRoute {
  key: string;
  name: string;
}

export interface FloatingTabDescriptor {
  options: {
    title?: string;
    href?: string | null;
    tabBarItemStyle?: StyleProp<ViewStyle>;
    tabBarIcon?: (props: {
      focused: boolean;
      color: string;
      size: number;
    }) => React.ReactNode;
  };
}

export interface FloatingTabEmitter {
  emit: (event: {
    type: "tabPress";
    target?: string;
    canPreventDefault: true;
  }) => { defaultPrevented?: boolean };
}

export interface FloatingTabBarProps {
  mode: ResolvedThemeMode;
  state: {
    index: number;
    routes: FloatingTabRoute[];
  };
  descriptors: Record<string, FloatingTabDescriptor | undefined>;
  navigation?: FloatingTabEmitter & {
    navigate: (name: string) => void;
  };
  emitter?: FloatingTabEmitter;
  navigateToTab?: (routeKey: string) => void;
}

export const FloatingTabBar = React.memo(function FloatingTabBar({
  state,
  descriptors,
  navigation,
  emitter,
  navigateToTab,
  mode,
}: FloatingTabBarProps) {
  const insets = useSafeAreaInsets();
  const tokens = useMemo(() => getParentDashboardTokens(mode), [mode]);
  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

  const visibleRoutes = useMemo(
    () =>
      state.routes.filter((route) => {
        const desc = descriptors[route.key];
        const opts = desc?.options;
        if (!opts) return false;
        if (opts.href === null) return false;
        if (opts.tabBarItemStyle) {
          const flattenedItemStyle = StyleSheet.flatten(opts.tabBarItemStyle);
          if (flattenedItemStyle?.display === "none") return false;
        }
        return true;
      }),
    [descriptors, state.routes],
  );

  const currentRouteName = state.routes[state.index]?.name;
  const activeRouteKey = state.routes[state.index]?.key;
  let activeSlotIndex = visibleRoutes.findIndex((r) => r.key === activeRouteKey);
  if (
    activeSlotIndex < 0 &&
    (currentRouteName === "attendance" ||
      currentRouteName === "more" ||
      currentRouteName === "transport")
  ) {
    activeSlotIndex = visibleRoutes.findIndex((r) => r.name === "index");
  }
  if (
    activeSlotIndex < 0 &&
    (currentRouteName === "teacher-more" ||
      currentRouteName === "teacher-marks" ||
      currentRouteName === "teacher-exam-results" ||
      currentRouteName === "teacher-exam-settings" ||
      currentRouteName === "teacher-resources" ||
      currentRouteName === "teacher-leave" ||
      currentRouteName === "teacher-lesson-plans" ||
      currentRouteName === "teacher-syllabus" ||
      currentRouteName === "teacher-grade-result" ||
      currentRouteName === "teacher-assessments" ||
      currentRouteName === "teacher-performance" ||
      currentRouteName === "teacher-reports" ||
      currentRouteName === "teacher-student-notes" ||
      currentRouteName === "teacher-notice-board" ||
      currentRouteName === "teacher-circulars" ||
      currentRouteName === "teacher-calendar-events" ||
      currentRouteName === "teacher-duty-roster" ||
      currentRouteName === "teacher-staff-directory" ||
      currentRouteName === "teacher-library" ||
      currentRouteName === "teacher-documents" ||
      currentRouteName === "teacher-help-support" ||
      currentRouteName === "teacher-app-settings" ||
      currentRouteName === "teacher-edit-profile" ||
      currentRouteName === "teacher-question-bank" ||
      currentRouteName === "teacher-subjects")
  ) {
    activeSlotIndex = visibleRoutes.findIndex((r) => r.name === "teacher-home");
  }
  if (activeSlotIndex < 0 && currentRouteName === "teacher-tasks") {
    activeSlotIndex = visibleRoutes.findIndex((r) => r.name === "teacher-home");
  }
  if (activeSlotIndex < 0 && currentRouteName === "teacher-students") {
    activeSlotIndex = visibleRoutes.findIndex((r) => r.name === "teacher-academics");
  }

  const [trackWidth, setTrackWidth] = useState(0);
  const slotWidth =
    visibleRoutes.length > 0 && trackWidth > 0
      ? trackWidth / visibleRoutes.length
      : 0;

  const pillX = useRef(new Animated.Value(0)).current;
  const hasMeasuredRef = useRef(false);
  const barVisible = useBottomTabBarVisible();
  const barTranslateY = useRef(new Animated.Value(0)).current;
  const barOpacity = useRef(new Animated.Value(1)).current;
  const hideOffset = 104 + Math.max(insets.bottom, 12);

  const barMountedRef = useRef(false);

  useEffect(() => {
    setBottomTabBarVisible(true);
  }, [activeRouteKey]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!barMountedRef.current) {
      barMountedRef.current = true;
      return;
    }
    Animated.parallel([
      Animated.timing(barTranslateY, {
        toValue: barVisible ? 0 : hideOffset,
        duration: barVisible ? 220 : 190,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(barOpacity, {
        toValue: barVisible ? 1 : 0,
        duration: barVisible ? 200 : 160,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [barOpacity, barTranslateY, barVisible, hideOffset]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    if (slotWidth <= 0 || activeSlotIndex < 0) return;
    const targetX = activeSlotIndex * slotWidth;
    if (!hasMeasuredRef.current) {
      hasMeasuredRef.current = true;
      pillX.setValue(targetX);
      return;
    }
    Animated.spring(pillX, {
      toValue: targetX,
      damping: 20,
      stiffness: 220,
      mass: 0.8,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [activeSlotIndex, pillX, slotWidth]);

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackWidth) > 2) {
      setTrackWidth(w);
    }
  };

  const webWrapperMotion =
    Platform.OS === "web"
      ? ({
          opacity: barVisible ? 1 : 0,
          transform: [{ translateY: barVisible ? 0 : hideOffset }],
          transitionProperty: "transform, opacity",
          transitionDuration: "200ms",
          transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
        } as unknown as StyleProp<ViewStyle>)
      : undefined;

  const webPillMotion =
    Platform.OS === "web" && slotWidth > 0 && activeSlotIndex >= 0
      ? ({
          transform: [{ translateX: activeSlotIndex * slotWidth }],
          transitionProperty: "transform",
          transitionDuration: "210ms",
          transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
        } as unknown as StyleProp<ViewStyle>)
      : undefined;

  return (
    <Animated.View
      pointerEvents={barVisible ? "box-none" : "none"}
      style={[
        styles.wrapper,
        {
          bottom: Math.max(insets.bottom, 12),
        },
        Platform.OS === "web"
          ? webWrapperMotion
          : {
              opacity: barOpacity,
              transform: [{ translateY: barTranslateY }],
            },
      ]}
    >
      <View
        style={[
          styles.bar,
          {
            backgroundColor: tokens.navBg,
            borderColor: tokens.navBorder,
          },
        ]}
      >
        <View style={styles.track} onLayout={handleTrackLayout}>
          {slotWidth > 0 && activeSlotIndex >= 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.slidingPillWrap,
                { width: slotWidth },
                Platform.OS === "web" ? webPillMotion : { transform: [{ translateX: pillX }] },
              ]}
            >
              <LinearGradient
                colors={tokens.navActiveColors}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.slidingPillGrad}
              />
            </Animated.View>
          ) : null}

          {visibleRoutes.map((route, slotIdx) => {
            const desc = descriptors[route.key];
            if (!desc) return null;
            const { options } = desc;
            const isFocused = state.routes[state.index]?.key === route.key;
            const isVisuallyActive = slotIdx === activeSlotIndex;
            const label =
              typeof options.title === "string" ? options.title : route.name;

            const onPress = () => {
              const eventEmitter = emitter ?? navigation;
              const event = eventEmitter?.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event?.defaultPrevented) {
                startTransition(() => {
                  if (navigateToTab) {
                    navigateToTab(route.key);
                  } else {
                    navigation?.navigate(route.name);
                  }
                });
              }
            };

            const iconColor = isVisuallyActive ? "#FFFFFF" : tokens.navInactiveText;
            const renderedIcon = options.tabBarIcon
              ? options.tabBarIcon({
                  focused: isVisuallyActive,
                  color: iconColor,
                  size: 20,
                })
              : null;

            return (
              <FloatingTabItem
                key={route.key}
                label={label}
                isFocused={isFocused}
                isVisuallyActive={isVisuallyActive}
                renderedIcon={renderedIcon}
                inactiveTextColor={tokens.navInactiveText}
                webNoOutline={webNoOutline}
                onPress={onPress}
              />
            );
          })}
        </View>
      </View>
    </Animated.View>
  );
});

const FloatingTabItem = React.memo(function FloatingTabItem({
  label,
  isFocused,
  isVisuallyActive,
  renderedIcon,
  inactiveTextColor,
  webNoOutline,
  onPress,
}: {
  label: string;
  isFocused: boolean;
  isVisuallyActive: boolean;
  renderedIcon: React.ReactNode;
  inactiveTextColor: string;
  webNoOutline: StyleProp<ViewStyle>;
  onPress: () => void;
}) {
  const scaleAnim = useRef(new Animated.Value(isVisuallyActive ? 1.04 : 0.96)).current;
  const opacityAnim = useRef(new Animated.Value(isVisuallyActive ? 1 : 0.85)).current;
  const mountedRef = useRef(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: isVisuallyActive ? 1.04 : 0.96,
        damping: 16,
        stiffness: 200,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(opacityAnim, {
        toValue: isVisuallyActive ? 1 : 0.85,
        duration: 180,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [isVisuallyActive, opacityAnim, scaleAnim]);

  const webTabInnerStyle =
    Platform.OS === "web"
      ? ({
          transform: [{ scale: isVisuallyActive ? 1.04 : 0.96 }],
          opacity: isVisuallyActive ? 1 : 0.85,
          transitionProperty: "transform, opacity",
          transitionDuration: "180ms",
          transitionTimingFunction: "ease-out",
        } as unknown as StyleProp<ViewStyle>)
      : undefined;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.tabTouch,
        { opacity: pressed ? 0.78 : 1 },
        webNoOutline,
      ]}
    >
      <Animated.View
        style={[
          styles.tabInner,
          Platform.OS === "web"
            ? webTabInnerStyle
            : { transform: [{ scale: scaleAnim }], opacity: opacityAnim },
        ]}
      >
        {renderedIcon}
        <Text
          style={[
            isVisuallyActive ? styles.activeLabel : styles.inactiveLabel,
            { color: isVisuallyActive ? "#FFFFFF" : inactiveTextColor },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 12,
    right: 12,
    alignItems: "center",
  },
  bar: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 6,
    shadowColor: "#080B63",
    shadowOpacity: 0.16,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 24,
    elevation: 8,
  },
  track: {
    flexDirection: "row",
    alignItems: "center",
    position: "relative",
    width: "100%",
  },
  slidingPillWrap: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    paddingHorizontal: 1,
  },
  slidingPillGrad: {
    flex: 1,
    borderRadius: 16,
    shadowColor: "#6815F5",
    shadowOpacity: 0.32,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
    elevation: 4,
  },
  tabTouch: {
    flex: 1,
    zIndex: 2,
  },
  tabInner: {
    borderRadius: 16,
    paddingVertical: 7,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  activeLabel: {
    fontSize: 10,
    fontWeight: "700",
  },
  inactiveLabel: {
    fontSize: 10,
    fontWeight: "600",
  },
});
