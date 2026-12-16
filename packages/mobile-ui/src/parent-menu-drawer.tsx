import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import { USE_NATIVE_DRIVER } from "./smooth-motion";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  BookOpen,
  Bus,
  Calendar,
  CalendarCheck,
  ChevronRight,
  Headphones,
  Home,
  Layers,
  LogOut,
  Megaphone,
  MessageSquare,
  Settings,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react-native";
import {
  RADII,
  SPACING,
  getParentDashboardTokens,
  type AuthorizedCampusRole,
  type MobileAuthUser,
  type MobileLocale,
  type MobileSchoolSummary,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";

export type ParentDrawerActionKey =
  | "dashboard"
  | "children"
  | "attendance"
  | "results"
  | "fees"
  | "homework"
  | "study"
  | "transport"
  | "events"
  | "notices"
  | "messages"
  | "settings"
  | "help";

export interface ParentMenuDrawerProps {
  visible: boolean;
  onClose: () => void;
  mode: ResolvedThemeMode;
  locale?: MobileLocale;
  user: MobileAuthUser;
  school?: MobileSchoolSummary | null;
  baseUrl?: string | null;
  guardianName: string;
  unreadNoticesCount: number;
  messagesCount: number;
  activeKey: ParentDrawerActionKey;
  onSelectAction: (key: ParentDrawerActionKey) => void;
  onOpenProfile: () => void;
  onSwitchRole: (role: AuthorizedCampusRole) => void;
  onToggleTheme?: () => void;
  onChangeLocale?: (locale: MobileLocale) => void;
  onSignOut: () => void;
}

export function ParentMenuDrawer({
  visible,
  onClose,
  mode,
  user,
  guardianName,
  unreadNoticesCount,
  messagesCount,
  activeKey,
  onSelectAction,
  onOpenProfile,
  onSwitchRole,
  onSignOut,
}: ParentMenuDrawerProps) {
  const { t } = useTranslation();
  const tokens = getParentDashboardTokens(mode);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const slideAnim = useRef(new Animated.Value(-310)).current;
  const scrimOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(-310);
      scrimOpacity.setValue(0);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(scrimOpacity, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();
    }
  }, [scrimOpacity, slideAnim, visible]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 18 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx < -55) {
          onClose();
        }
      },
    }),
  ).current;

  const primaryItems: Array<{
    key: ParentDrawerActionKey;
    label: string;
    Icon: typeof Home;
    badge?: number;
  }> = [
    { key: "dashboard", label: t("dashboard.drawerMenuDashboard"), Icon: Home },
    { key: "children", label: t("dashboard.drawerMyChildren"), Icon: Users },
    { key: "attendance", label: t("dashboard.drawerAttendance"), Icon: CalendarCheck },
    { key: "results", label: t("dashboard.drawerResults"), Icon: BarChart3 },
    { key: "fees", label: t("dashboard.drawerFees"), Icon: Wallet },
    { key: "homework", label: t("dashboard.drawerHomework"), Icon: BookOpen },
    { key: "study", label: t("dashboard.drawerStudyMaterial"), Icon: Layers },
    { key: "transport", label: t("dashboard.drawerTransport"), Icon: Bus },
    { key: "events", label: t("dashboard.drawerEvents"), Icon: Calendar },
    {
      key: "notices",
      label: t("dashboard.drawerNotices"),
      Icon: Megaphone,
      badge: unreadNoticesCount > 0 ? unreadNoticesCount : undefined,
    },
    {
      key: "messages",
      label: t("dashboard.drawerMessages"),
      Icon: MessageSquare,
      badge: messagesCount > 0 ? messagesCount : undefined,
    },
  ];

  const secondaryItems: Array<{
    key: ParentDrawerActionKey;
    label: string;
    Icon: typeof Settings;
  }> = [
    { key: "settings", label: t("dashboard.drawerSettingsShort"), Icon: Settings },
    { key: "help", label: t("dashboard.drawerHelpSupport"), Icon: Headphones },
  ];

  const triggerItem = (key: ParentDrawerActionKey) => {
    onClose();
    onSelectAction(key);
  };

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onClose}
      >
        <View style={styles.overlayRoot}>
          <Animated.View style={[styles.scrim, { opacity: scrimOpacity }]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={onClose}
              accessibilityLabel={t("common.cancel")}
            />
          </Animated.View>

          <Animated.View
            {...panResponder.panHandlers}
            style={[
              styles.drawerPanel,
              {
                backgroundColor: tokens.drawerSurfaceGradient[0],
                transform: [{ translateX: slideAnim }],
              },
            ]}
            accessibilityViewIsModal
            accessibilityLabel={t("dashboard.drawerMenuDashboard")}
          >
            <View
              style={[
                styles.drawerClipBody,
                { backgroundColor: tokens.drawerSurfaceGradient[0] },
              ]}
            >
              <LinearGradient
                colors={tokens.drawerSurfaceGradient}
                style={StyleSheet.absoluteFill}
              />

            {/* Cosmic Gradient Header with Curved Wave */}
            <LinearGradient
              colors={tokens.headerGradient}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.95, y: 1 }}
              style={styles.headerGrad}
            >
              <SafeAreaView edges={["top"]} style={styles.headerSafe}>
                <View style={[styles.brandTopRow, { justifyContent: "flex-end" }]}>
                  <Pressable
                    onPress={onClose}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t("common.cancel")}
                    style={styles.closeBtn}
                  >
                    <X size={18} color="#FFFFFF" />
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.profileRow,
                    { opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <View style={styles.profileLeft}>
                    <View style={styles.profileAvatar}>
                      <User size={22} color="#FFFFFF" />
                    </View>
                    <View style={styles.profileTextWrap}>
                      <Text style={styles.profileName} numberOfLines={1}>
                        {guardianName}
                      </Text>
                      <Text style={styles.profileRole}>
                        {t("dashboard.parentTag")}
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={19} color="rgba(255, 255, 255, 0.9)" />
                </Pressable>
              </SafeAreaView>

              <Svg
                viewBox="0 0 300 24"
                preserveAspectRatio="none"
                style={styles.waveSvg}
              >
                <Path
                  d="M0 18 C 75 4, 150 22, 300 6 L 300 24 L 0 24 Z"
                  fill={tokens.drawerWaveFill}
                />
              </Svg>
            </LinearGradient>

            {/* Scrollable Navigation Content */}
            <ScrollView
              style={styles.scrollArea}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {user.authorizedRoles.length > 1 ? (
                <View style={styles.roleSwitchWrap}>
                  <Text style={[styles.roleLabel, { color: tokens.textMuted }]}>
                    {t("campus.switchRole")}
                  </Text>
                  <View style={styles.rolePillRow}>
                    {user.authorizedRoles.map((roleOpt) => {
                      const active = (user.activeRole || user.role) === roleOpt;
                      return (
                        <Pressable
                          key={roleOpt}
                          onPress={() => {
                            onClose();
                            onSwitchRole(roleOpt);
                          }}
                          style={[
                            styles.rolePill,
                            {
                              backgroundColor: active
                                ? "#6815F5"
                                : tokens.drawerSecondaryBg,
                              borderColor: tokens.drawerSecondaryBorder,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.rolePillText,
                              { color: active ? "#FFFFFF" : tokens.drawerText },
                            ]}
                          >
                            {roleOpt}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* 11 Primary Menu Items */}
              <View style={styles.primaryNav}>
                {primaryItems.map((item, idx) => {
                  const active = activeKey === item.key;
                  const ItemIcon = item.Icon;
                  const isLast = idx === primaryItems.length - 1;

                  if (active) {
                    return (
                      <Pressable
                        key={item.key}
                        onPress={() => triggerItem(item.key)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: true }}
                        style={styles.activeItemWrap}
                      >
                        <LinearGradient
                          colors={tokens.navActiveColors}
                          start={{ x: 0, y: 0.5 }}
                          end={{ x: 1, y: 0.5 }}
                          style={styles.activeItemGrad}
                        >
                          <View style={styles.menuItemLeft}>
                            <ItemIcon size={19} color="#FFFFFF" />
                            <Text style={styles.activeItemLabel} numberOfLines={1}>
                              {item.label}
                            </Text>
                          </View>
                          {item.badge ? (
                            <View style={styles.activeBadgePill}>
                              <Text style={styles.activeBadgeText}>
                                {item.badge}
                              </Text>
                            </View>
                          ) : null}
                        </LinearGradient>
                      </Pressable>
                    );
                  }

                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => triggerItem(item.key)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.menuRow,
                        !isLast && {
                          borderBottomWidth: 1,
                          borderBottomColor: tokens.drawerSeparator,
                        },
                        { opacity: pressed ? 0.72 : 1 },
                      ]}
                    >
                      <View style={styles.menuItemLeft}>
                        <ItemIcon size={19} color={tokens.drawerIcon} />
                        <Text
                          style={[styles.menuLabel, { color: tokens.drawerText }]}
                          numberOfLines={1}
                        >
                          {item.label}
                        </Text>
                      </View>
                      <View style={styles.menuRight}>
                        {item.badge ? (
                          <View style={styles.countBadge}>
                            <Text style={styles.countBadgeText}>{item.badge}</Text>
                          </View>
                        ) : null}
                        <ChevronRight size={17} color={tokens.drawerChevron} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              {/* Secondary Settings & Support Box */}
              <View
                style={[
                  styles.secondaryBox,
                  {
                    backgroundColor: tokens.drawerSecondaryBg,
                    borderColor: tokens.drawerSecondaryBorder,
                  },
                ]}
              >
                {secondaryItems.map((item, idx) => {
                  const ItemIcon = item.Icon;
                  const active = activeKey === item.key;
                  const isLast = idx === secondaryItems.length - 1;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => triggerItem(item.key)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.secondaryRow,
                        !isLast && {
                          borderBottomWidth: 1,
                          borderBottomColor: tokens.drawerSeparator,
                        },
                        active && { backgroundColor: "rgba(104, 21, 245, 0.10)" },
                        { opacity: pressed ? 0.72 : 1 },
                      ]}
                    >
                      <View style={styles.menuItemLeft}>
                        <ItemIcon size={19} color={tokens.drawerIcon} />
                        <Text
                          style={[styles.menuLabel, { color: tokens.drawerText }]}
                          numberOfLines={1}
                        >
                          {item.label}
                        </Text>
                      </View>
                      <ChevronRight size={17} color={tokens.drawerChevron} />
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            {/* Sticky Bottom Logout Button with Safe-Area Clearance */}
            <SafeAreaView
              edges={["bottom"]}
              style={[styles.footerSafe, { backgroundColor: tokens.drawerFooterBg }]}
            >
              <Pressable
                onPress={() => setLogoutConfirmOpen(true)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.logoutBtnWrap,
                  { opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <LinearGradient
                  colors={tokens.drawerLogoutGradient}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={[
                    styles.logoutBtnGrad,
                    { borderColor: tokens.drawerLogoutBorder },
                  ]}
                >
                  <LogOut size={19} color={tokens.drawerLogoutText} />
                  <Text
                    style={[
                      styles.logoutBtnText,
                      { color: tokens.drawerLogoutText },
                    ]}
                  >
                    {t("dashboard.drawerLogout")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </SafeAreaView>
            </View>
          </Animated.View>
        </View>
      </Modal>

      {/* Sign Out Confirmation Dialog */}
      <Modal
        visible={logoutConfirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLogoutConfirmOpen(false)}
      >
        <View style={styles.confirmOverlay}>
          <View
            style={[
              styles.confirmCard,
              {
                backgroundColor: tokens.drawerBg,
                borderColor: tokens.drawerSecondaryBorder,
              },
            ]}
          >
            <View
              style={[
                styles.confirmIconWrap,
                {
                  backgroundColor:
                    mode === "dark" ? "rgba(220, 38, 38, 0.22)" : "#FEF2F2",
                },
              ]}
            >
              <LogOut size={22} color={tokens.drawerLogoutText} />
            </View>

            <Text style={[styles.confirmTitle, { color: tokens.textPrimary }]}>
              {t("dashboard.signOutConfirmTitle")}
            </Text>
            <Text style={[styles.confirmBody, { color: tokens.textMuted }]}>
              {t("dashboard.signOutConfirmBody")}
            </Text>

            <View style={styles.confirmBtns}>
              <Pressable
                onPress={() => setLogoutConfirmOpen(false)}
                accessibilityRole="button"
                style={[
                  styles.confirmCancelBtn,
                  { borderColor: tokens.drawerSecondaryBorder },
                ]}
              >
                <Text
                  style={[
                    styles.confirmCancelText,
                    { color: tokens.textPrimary },
                  ]}
                >
                  {t("common.cancel")}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setLogoutConfirmOpen(false);
                  onClose();
                  onSignOut();
                }}
                accessibilityRole="button"
                style={styles.confirmLogoutBtn}
              >
                <Text style={styles.confirmLogoutText}>
                  {t("dashboard.drawerLogout")}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    flex: 1,
    position: "relative",
  },
  drawerPanel: {
    width: "76%",
    maxWidth: 300,
    height: "100%",
    borderTopRightRadius: 28,
    borderBottomRightRadius: 28,
    shadowColor: "#080B63",
    shadowOpacity: 0.34,
    shadowOffset: { width: 12, height: 0 },
    shadowRadius: 32,
    elevation: 16,
  },
  drawerClipBody: {
    flex: 1,
    borderTopRightRadius: 28,
    borderBottomRightRadius: 28,
    overflow: "hidden",
  },
  scrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(8, 11, 99, 0.45)",
  },
  headerGrad: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 26,
    overflow: "hidden",
  },
  headerSafe: {
    paddingTop: SPACING.xs,
    gap: SPACING.md,
  },
  brandTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandLeftRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandTitle: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  brandSubtitle: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 12,
    fontWeight: "500",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    paddingVertical: 4,
  },
  profileLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  profileAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255, 255, 255, 0.24)",
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.80)",
    alignItems: "center",
    justifyContent: "center",
  },
  profileTextWrap: {
    flex: 1,
  },
  profileName: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  profileRole: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 12,
  },
  waveSvg: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: -1,
    width: "120%",
    height: 22,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    gap: SPACING.md,
  },
  roleSwitchWrap: {
    gap: 6,
  },
  roleLabel: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  rolePillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  rolePill: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  primaryNav: {
    gap: 2,
  },
  activeItemWrap: {
    marginBottom: 4,
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#6815F5",
    shadowOpacity: 0.30,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 5,
  },
  activeItemGrad: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 16,
  },
  activeItemLabel: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  activeBadgePill: {
    backgroundColor: "rgba(255, 255, 255, 0.24)",
    borderRadius: RADII.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  activeBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  menuItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  menuLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  menuRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  countBadge: {
    backgroundColor: "#6815F5",
    borderRadius: RADII.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  countBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  secondaryBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 4,
  },
  secondaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
  },
  controlsRow: {
    flexDirection: "row",
    gap: 8,
  },
  controlBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
  },
  controlBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  footerSafe: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.md,
  },
  logoutBtnWrap: {
    borderRadius: RADII.pill,
    overflow: "hidden",
  },
  logoutBtnGrad: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 11,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  logoutBtnText: {
    fontSize: 15,
    fontWeight: "700",
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 99, 0.58)",
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xl,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 310,
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.xl,
    alignItems: "center",
    gap: SPACING.md,
  },
  confirmIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
  },
  confirmBody: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  confirmBtns: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
    marginTop: SPACING.xs,
  },
  confirmCancelBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmCancelText: {
    fontSize: 14,
    fontWeight: "700",
  },
  confirmLogoutBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADII.pill,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
  },
  confirmLogoutText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
