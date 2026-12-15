import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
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
import { USE_NATIVE_DRIVER } from "./smooth-motion";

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

export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  emitter,
  navigateToTab,
  mode,
}: FloatingTabBarProps) {
  const insets = useSafeAreaInsets();
  const tokens = getParentDashboardTokens(mode);
  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

  const visibleRoutes = state.routes.filter((route) => {
    const desc = descriptors[route.key];
    const opts = desc?.options;
    if (!opts) return false;
    if (opts.href === null) return false;
    const flattenedItemStyle = opts.tabBarItemStyle
      ? StyleSheet.flatten(opts.tabBarItemStyle)
      : undefined;
    if (flattenedItemStyle?.display === "none") return false;
    return true;
  });

  const currentRouteName = state.routes[state.index]?.name;
  const activeRouteKey = state.routes[state.index]?.key;
  let activeSlotIndex = visibleRoutes.findIndex((r) => r.key === activeRouteKey);
  if (
    activeSlotIndex < 0 &&
    (currentRouteName === "attendance" ||
      currentRouteName === "more" ||
      currentRouteName === "updates")
  ) {
    activeSlotIndex = visibleRoutes.findIndex((r) => r.name === "index");
  }

  const [trackWidth, setTrackWidth] = useState(0);
  const slotWidth =
    visibleRoutes.length > 0 && trackWidth > 0
      ? trackWidth / visibleRoutes.length
      : 0;

  const pillX = useRef(new Animated.Value(0)).current;
  const hasMeasuredRef = useRef(false);

  useEffect(() => {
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
    if (w > 0 && Math.abs(w - trackWidth) > 0.5) {
      setTrackWidth(w);
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { bottom: Math.max(insets.bottom, 12) },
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
                {
                  width: slotWidth,
                  transform: [{ translateX: pillX }],
                },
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
                if (navigateToTab) {
                  navigateToTab(route.key);
                } else {
                  navigation?.navigate(route.name);
                }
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
    </View>
  );
}

function FloatingTabItem({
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

  useEffect(() => {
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
          { transform: [{ scale: scaleAnim }], opacity: opacityAnim },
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
}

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
