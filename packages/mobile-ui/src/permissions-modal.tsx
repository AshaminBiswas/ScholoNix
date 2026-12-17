import React from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  Bell,
  CheckCircle2,
  Image as ImageIcon,
  MapPin,
  Navigation,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react-native";
import {
  getThemeColors,
  RADII,
  SPACING,
  type MobileLocale,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { useHardwareBack } from "./use-hardware-back";

export type AppPermissionStatus = "granted" | "denied" | "undetermined" | "unavailable";

export interface AppPermissionItem {
  id: string;
  icon: "notifications" | "media" | "location" | "backgroundLocation";
  title: string;
  description: string;
  status: AppPermissionStatus;
}

export interface AppPermissionsModalProps {
  visible: boolean;
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  appSurface: "campus" | "driver";
  subtitle?: string;
  items: AppPermissionItem[];
  busy?: boolean;
  canAskAgain?: boolean;
  onAllowAll: () => Promise<void>;
  onOpenSettings?: () => void;
  onDismiss: () => void;
}

export function AppPermissionsModal({
  visible,
  mode,
  locale,
  appSurface,
  subtitle,
  items,
  busy = false,
  canAskAgain = true,
  onAllowAll,
  onOpenSettings,
  onDismiss,
}: AppPermissionsModalProps) {
  const { t } = useTranslation();
  const colors = getThemeColors(mode);
  const isRtl = locale === "ar";
  const allGranted = items.every(
    (item) => item.status === "granted" || item.status === "unavailable",
  );
  const hasDenied = items.some((item) => item.status === "denied");
  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

  useHardwareBack(() => {
    if (visible) {
      onDismiss();
      return true;
    }
    return false;
  }, visible);

  if (!visible) return null;

  const renderIcon = (kind: AppPermissionItem["icon"]) => {
    const color = mode === "dark" ? "#C4B5FD" : "#6815F5";
    switch (kind) {
      case "notifications":
        return <Bell size={20} color={color} />;
      case "media":
        return <ImageIcon size={20} color={color} />;
      case "backgroundLocation":
        return <Navigation size={20} color={color} />;
      case "location":
      default:
        return <MapPin size={20} color={color} />;
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: mode === "dark" ? "#151936" : "#FFFFFF",
              borderColor: mode === "dark" ? "#2E3563" : "#E5E7EB",
            },
          ]}
        >
          <LinearGradient
            colors={
              mode === "dark"
                ? ["#0B0F38", "#18247A", "#3F149E"]
                : ["#10167A", "#1725B8", "#4310C8"]
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroBand}
          >
            <View
              style={[
                styles.heroTopRow,
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <View style={styles.shieldCircle}>
                <ShieldCheck size={24} color="#FFFFFF" />
              </View>
              <Pressable
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel={t("permissions.skipForNow")}
                style={[styles.closeBtn, webNoOutline]}
              >
                <X size={18} color="#FFFFFF" />
              </Pressable>
            </View>
            <Text
              style={[
                styles.heroTitle,
                { textAlign: isRtl ? "right" : "left" },
              ]}
            >
              {t("permissions.modalTitle")}
            </Text>
            <Text
              style={[
                styles.heroSub,
                { textAlign: isRtl ? "right" : "left" },
              ]}
            >
              {subtitle
                ? subtitle
                : appSurface === "driver"
                  ? t("permissions.modalSubtitleDriver")
                  : t("permissions.modalSubtitleCampus")}
            </Text>
          </LinearGradient>

          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {items.map((item) => {
              const isGranted =
                item.status === "granted" || item.status === "unavailable";
              const isDenied = item.status === "denied";
              const badgeBg = isGranted
                ? colors.successBg
                : isDenied
                  ? colors.dangerBg
                  : colors.brandSoftBg;
              const badgeFg = isGranted
                ? colors.successText
                : isDenied
                  ? colors.dangerText
                  : mode === "dark"
                    ? "#DDD6FE"
                    : "#4310C8";
              const badgeLabel = isGranted
                ? t("permissions.statusGranted")
                : isDenied
                  ? t("permissions.statusDenied")
                  : t("permissions.statusRequired");

              return (
                <View
                  key={item.id}
                  style={[
                    styles.itemRow,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                    {
                      backgroundColor:
                        mode === "dark" ? "#1E2246" : "#F8F7FF",
                      borderColor:
                        mode === "dark" ? "#303666" : "#E9E3FF",
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.iconTile,
                      {
                        backgroundColor:
                          mode === "dark" ? "#2A245C" : "#EFEAFF",
                      },
                    ]}
                  >
                    {renderIcon(item.icon)}
                  </View>

                  <View style={styles.itemCopy}>
                    <View
                      style={[
                        styles.itemTitleRow,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <Text
                        style={[
                          styles.itemTitle,
                          {
                            color: colors.textPrimary,
                            textAlign: isRtl ? "right" : "left",
                          },
                        ]}
                      >
                        {item.title}
                      </Text>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: badgeBg },
                        ]}
                      >
                        {isGranted ? (
                          <CheckCircle2 size={11} color={badgeFg} />
                        ) : null}
                        <Text style={[styles.statusText, { color: badgeFg }]}>
                          {badgeLabel}
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={[
                        styles.itemDesc,
                        {
                          color: colors.textMuted,
                          textAlign: isRtl ? "right" : "left",
                        },
                      ]}
                    >
                      {item.description}
                    </Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            {allGranted ? (
              <Pressable
                onPress={onDismiss}
                accessibilityRole="button"
                style={({ pressed }) => [
                  { opacity: pressed ? 0.9 : 1 },
                  webNoOutline,
                ]}
              >
                <LinearGradient
                  colors={["#10B981", "#059669"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryBtn}
                >
                  <CheckCircle2 size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>
                    {t("permissions.doneCta")}
                  </Text>
                </LinearGradient>
              </Pressable>
            ) : (
              <Pressable
                disabled={busy}
                onPress={() => void onAllowAll()}
                accessibilityRole="button"
                style={({ pressed }) => [
                  { opacity: busy ? 0.72 : pressed ? 0.9 : 1 },
                  webNoOutline,
                ]}
              >
                <LinearGradient
                  colors={["#813BFF", "#6815F5", "#1535D9"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryBtn}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <ShieldCheck size={18} color="#FFFFFF" />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {busy
                      ? t("permissions.allowingCta")
                      : t("permissions.allowAllCta")}
                  </Text>
                </LinearGradient>
              </Pressable>
            )}

            {!allGranted && hasDenied && !canAskAgain && onOpenSettings ? (
              <Pressable
                onPress={onOpenSettings}
                accessibilityRole="button"
                style={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: colors.backgroundSecondary,
                    borderColor: colors.border,
                  },
                  webNoOutline,
                ]}
              >
                <Settings size={15} color={colors.textPrimary} />
                <Text
                  style={[styles.secondaryBtnText, { color: colors.textPrimary }]}
                >
                  {t("permissions.openSettingsCta")}
                </Text>
              </Pressable>
            ) : null}

            {!allGranted ? (
              <Pressable
                onPress={onDismiss}
                accessibilityRole="button"
                style={[styles.skipBtn, webNoOutline]}
              >
                <Text style={[styles.skipText, { color: colors.textMuted }]}>
                  {t("permissions.skipForNow")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 48, 0.58)",
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.lg,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    maxHeight: "88%",
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#080B63",
    shadowOpacity: 0.24,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  heroBand: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.lg,
    gap: 8,
  },
  heroTopRow: {
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowNormal: {
    flexDirection: "row",
  },
  rowReverse: {
    flexDirection: "row-reverse",
  },
  shieldCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "800",
    marginTop: 4,
  },
  heroSub: {
    color: "rgba(255, 255, 255, 0.88)",
    fontSize: 13,
    lineHeight: 18,
  },
  listScroll: {
    maxHeight: 310,
  },
  listContent: {
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  itemRow: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: SPACING.md,
    alignItems: "flex-start",
    gap: SPACING.md,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  itemCopy: {
    flex: 1,
    gap: 4,
  },
  itemTitleRow: {
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "700",
    flexShrink: 1,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  itemDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.lg,
    gap: SPACING.sm,
  },
  primaryBtn: {
    height: 46,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "700",
  },
  secondaryBtn: {
    height: 40,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  skipBtn: {
    alignItems: "center",
    paddingVertical: 6,
  },
  skipText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
