import React, { startTransition, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  LayoutAnimation,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  BookOpen,
  CalendarCheck,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
} from "lucide-react-native";
import {
  getAcademicsThemeTokens,
  SPACING,
  type MobileLocale,
  type PortalEventItem,
  type PortalStudentSummary,
  type PortalTimetableSlotItem,
  type ResolvedThemeMode,
  type StudentLeaveApplicationItem,
} from "@scholonix/mobile-shared";
import { AcademicsLeaveSection, type SubmitLeaveFormPayload } from "./academics-leave-view";
import { AcademicsRoutineSection } from "./academics-routine-view";
import { HeaderSchoolBuildingSvg } from "./cosmic-artwork";
import { AcademicsSkeleton } from "./skeleton";
import {
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
  useTabBarScrollVisibility,
} from "./smooth-motion";
import { StudentAvatar } from "./student-avatar";
import { useHardwareBack } from "./use-hardware-back";

export type AcademicsSectionKey = "hub" | "routine" | "leave";

export interface AcademicsWardOption {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
}

export interface AcademicsViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  role: "PARENT" | "STUDENT" | "TEACHER";
  guardianName: string;
  roleLabel: string;
  selectedChild?: PortalStudentSummary | null;
  childrenList?: AcademicsWardOption[];
  selectedChildId?: string | null;
  timetableSlots: PortalTimetableSlotItem[];
  subjectTopicsMap?: Record<string, string>;
  upcomingEvents?: PortalEventItem[];
  leaveRequests: StudentLeaveApplicationItem[];
  teacherSlotExtra?: React.ReactNode;
  loading?: boolean;
  refreshing?: boolean;
  submittingLeave?: boolean;
  cancellingLeaveId?: string | null;
  errorMessage?: string | null;
  initialSection?: AcademicsSectionKey;
  onRefresh?: () => void;
  onSelectChild?: (studentId: string) => void;
  onSubmitLeave: (payload: SubmitLeaveFormPayload) => Promise<void>;
  onCancelLeave?: (requestId: string) => Promise<void>;
  onOpenStudyMaterial?: (subjectName: string) => void;
  onOpenHomework?: (subjectName: string) => void;
  onBack: () => void;
  isFocused?: boolean;
}

function resolveGreetingKey():
  | "dashboard.goodMorning"
  | "dashboard.goodAfternoon"
  | "dashboard.goodEvening" {
  const hour = new Date().getHours();
  if (hour < 12) return "dashboard.goodMorning";
  if (hour < 17) return "dashboard.goodAfternoon";
  return "dashboard.goodEvening";
}

export function AcademicsView({
  mode,
  locale,
  role,
  guardianName,
  roleLabel,
  selectedChild,
  childrenList = [],
  selectedChildId,
  timetableSlots,
  subjectTopicsMap = {},
  upcomingEvents = [],
  leaveRequests,
  teacherSlotExtra,
  loading = false,
  refreshing = false,
  submittingLeave = false,
  cancellingLeaveId = null,
  errorMessage = null,
  initialSection = "hub",
  onRefresh,
  onSelectChild,
  onSubmitLeave,
  onCancelLeave,
  onOpenStudyMaterial,
  onOpenHomework,
  onBack,
  isFocused = true,
}: AcademicsViewProps) {
  const { t } = useTranslation();
  const isRtl = locale === "ar";
  const tokens = getAcademicsThemeTokens(mode);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const handleTabBarScroll = useTabBarScrollVisibility(isFocused);

  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

  useEffect(() => {
    if (
      Platform.OS === "android" &&
      UIManager.setLayoutAnimationEnabledExperimental
    ) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  const [activeSection, setActiveSection] = useState<AcademicsSectionKey>(initialSection);
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);

  useEffect(() => {
    if (isFocused) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [isFocused, activeSection]);

  const sectionTransition = useSmoothKeyTransition(activeSection, 8);

  const navigateSection = (next: AcademicsSectionKey) => {
    if (next === activeSection) return;
    if (Platform.OS !== "web") {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    startTransition(() => {
      setActiveSection(next);
      setStudentDropdownOpen(false);
    });
  };

  useHardwareBack(() => {
    if (studentDropdownOpen) {
      setStudentDropdownOpen(false);
      return true;
    }
    if (activeSection !== "hub") {
      navigateSection("hub");
      return true;
    }
    onBack();
    return true;
  }, isFocused && activeSection === "hub");

  const activeWardId =
    selectedChildId || selectedChild?.id || childrenList[0]?.studentId;
  const wardDisplayName =
    role === "TEACHER"
      ? guardianName
      : selectedChild?.studentName ||
        childrenList.find((w) => w.studentId === activeWardId)?.studentName ||
        guardianName;
  const wardMeta =
    role === "TEACHER"
      ? roleLabel
      : selectedChild
        ? `${selectedChild.currentGrade} • ${selectedChild.currentSection}`
        : (() => {
            const match = childrenList.find((w) => w.studentId === activeWardId);
            return match ? `${match.grade} • ${match.section}` : roleLabel;
          })();
  const classBadgeLabel =
    role === "TEACHER"
      ? roleLabel
      : selectedChild
        ? `${selectedChild.currentGrade} – ${selectedChild.currentSection}`
        : wardMeta;

  const pendingLeaveCount = useMemo(
    () => leaveRequests.filter((l) => l.status === "PENDING").length,
    [leaveRequests],
  );

  if (loading && timetableSlots.length === 0 && leaveRequests.length === 0) {
    return <AcademicsSkeleton mode={mode} />;
  }

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={tokens.canvasGradient}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={handleTabBarScroll}
        scrollEventThrottle={16}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={tokens.textRoyal}
            />
          ) : undefined
        }
      >
        {/* Cosmic Header Shell */}
        <LinearGradient
          colors={tokens.headerGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={styles.headerContainer}
        >
          <Svg
            viewBox="0 0 390 220"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <SvgLinearGradient id="acadHdrWave" x1="0%" y1="100%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#00CFFF" stopOpacity={0.72} />
                <Stop offset="50%" stopColor="#D83BFF" stopOpacity={0.88} />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.85} />
              </SvgLinearGradient>
            </Defs>
            <Path
              d="M0 198 C 95 190, 170 155, 235 122 C 295 92, 345 90, 390 105 L 390 220 L 0 220 Z"
              fill="#813BFF"
              fillOpacity={0.22}
            />
            <Path
              d="M0 198 C 95 190, 170 155, 235 122 C 295 92, 345 90, 390 105"
              fill="none"
              stroke="url(#acadHdrWave)"
              strokeWidth={1.8}
            />
          </Svg>

          <SafeAreaView edges={["top"]}>
            <View
              style={[
                styles.welcomeRow,
                isRtl ? styles.rowReverse : styles.rowNormal,
              ]}
            >
              <View style={styles.welcomeCopy}>
                <Text style={styles.greetingLabel}>{t(resolveGreetingKey())}</Text>
                <Text style={styles.guardianName} numberOfLines={2}>
                  {guardianName}
                </Text>
                <View style={styles.roleBadgePill}>
                  <Text style={styles.roleBadgeText}>{roleLabel}</Text>
                </View>
              </View>

              <View style={styles.buildingWrap} pointerEvents="none">
                <HeaderSchoolBuildingSvg />
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Main Body */}
        <Animated.View style={[styles.mainBody, focusEntrance]}>
          {/* Overlapping Glass Student Switcher Card */}
          <View style={styles.switcherWrap}>
            <Pressable
              onPress={() => {
                if (childrenList.length > 1 && onSelectChild) {
                  if (Platform.OS !== "web") {
                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  }
                  setStudentDropdownOpen((prev) => !prev);
                }
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: studentDropdownOpen }}
              style={[
                styles.studentGlassCard,
                {
                  backgroundColor: tokens.glassCardBg,
                  borderColor: tokens.glassCardBorder,
                },
                isRtl ? styles.rowReverse : styles.rowNormal,
                webNoOutline,
              ]}
            >
              <View
                style={[
                  styles.studentLeft,
                  isRtl ? styles.rowReverse : styles.rowNormal,
                ]}
              >
                <StudentAvatar
                  photoUrl={role === "TEACHER" ? null : selectedChild?.photoUrl}
                  name={wardDisplayName}
                  size={44}
                  gradientColors={tokens.activeTabGradient}
                  imageStyle={styles.avatarImg}
                  fallbackStyle={styles.avatarFallback}
                  initialsStyle={styles.avatarInitials}
                />
                <View style={styles.studentInfoCol}>
                  <Text
                    style={[
                      styles.studentName,
                      { color: tokens.textPrimary, textAlign: isRtl ? "right" : "left" },
                    ]}
                    numberOfLines={1}
                  >
                    {wardDisplayName}
                  </Text>
                  <Text
                    style={[
                      styles.studentMeta,
                      { color: tokens.textRoyal, textAlign: isRtl ? "right" : "left" },
                    ]}
                    numberOfLines={1}
                  >
                    {wardMeta}
                  </Text>
                </View>
              </View>
              {childrenList.length > 1 && onSelectChild ? (
                <ChevronDown
                  size={20}
                  color={tokens.textRoyal}
                  style={{
                    transform: [{ rotate: studentDropdownOpen ? "180deg" : "0deg" }],
                  }}
                />
              ) : null}
            </Pressable>

            {studentDropdownOpen && childrenList.length > 1 && onSelectChild ? (
              <View
                style={[
                  styles.dropdownCard,
                  {
                    backgroundColor: tokens.glassCardBg,
                    borderColor: tokens.glassCardBorder,
                  },
                ]}
              >
                {childrenList.map((child) => {
                  const isActive = child.studentId === activeWardId;
                  return (
                    <Pressable
                      key={child.studentId}
                      onPress={() => {
                        onSelectChild(child.studentId);
                        setStudentDropdownOpen(false);
                      }}
                      style={[
                        styles.dropdownOption,
                        isActive ? { backgroundColor: tokens.periodBadge.bg } : null,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                        webNoOutline,
                      ]}
                    >
                      <View
                        style={[
                          styles.studentLeft,
                          isRtl ? styles.rowReverse : styles.rowNormal,
                        ]}
                      >
                        <StudentAvatar
                          photoUrl={isActive ? selectedChild?.photoUrl : null}
                          name={child.studentName}
                          size={38}
                          gradientColors={tokens.activeTabGradient}
                          imageStyle={styles.avatarImg}
                          fallbackStyle={styles.avatarFallback}
                          initialsStyle={styles.avatarInitials}
                        />
                        <View style={styles.studentInfoCol}>
                          <Text
                            style={[styles.dropdownName, { color: tokens.textPrimary }]}
                            numberOfLines={1}
                          >
                            {child.studentName}
                          </Text>
                          <Text
                            style={[styles.dropdownMeta, { color: tokens.textRoyal }]}
                            numberOfLines={1}
                          >
                            {child.grade} • {child.section}
                          </Text>
                        </View>
                      </View>
                      {isActive ? (
                        <CheckCircle2 size={18} color={tokens.textPurple} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          {/* Error Banner */}
          {errorMessage ? (
            <View
              style={[
                styles.errorBanner,
                {
                  backgroundColor: tokens.feedbackError.bg,
                  borderColor: tokens.feedbackError.border,
                },
              ]}
            >
              <Text style={[styles.errorText, { color: tokens.feedbackError.fg }]}>
                {errorMessage}
              </Text>
            </View>
          ) : null}

          <Animated.View style={sectionTransition}>
            {activeSection === "hub" ? (
              <View style={styles.hubStack}>
                {/* Academics Intro Header */}
                <View
                  style={[
                    styles.hubIntroRow,
                    isRtl ? styles.rowReverse : styles.rowNormal,
                  ]}
                >
                  <View
                    style={[
                      styles.introIconBadge,
                      {
                        backgroundColor: tokens.cardBg,
                        borderColor: tokens.outlineBtnBorder,
                      },
                    ]}
                  >
                    <BookOpen size={22} color={tokens.textPurple} />
                  </View>
                  <Text style={[styles.hubTitle, { color: tokens.textPrimary }]}>
                    {t("academics.title")}
                  </Text>
                </View>

                {/* Feature Card 1: Leave Application (Purple Theme) */}
                <Pressable
                  onPress={() => navigateSection("leave")}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    { transform: [{ scale: pressed ? 0.98 : 1 }] },
                    webNoOutline,
                  ]}
                >
                  <LinearGradient
                    colors={tokens.featureCards.purple.gradient}
                    start={{ x: 0, y: 0.2 }}
                    end={{ x: 1, y: 0.9 }}
                    style={[
                      styles.featureCard,
                      { borderColor: tokens.featureCards.purple.border },
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <View
                      style={[
                        styles.featureIconBox,
                        { backgroundColor: tokens.featureCards.purple.iconBg },
                      ]}
                    >
                      <CalendarCheck
                        size={23}
                        color={tokens.featureCards.purple.iconFg}
                      />
                    </View>

                    <View style={styles.featureCopyCol}>
                      <View
                        style={[
                          styles.featureTitleRow,
                          isRtl ? styles.rowReverse : styles.rowNormal,
                        ]}
                      >
                        <Text
                          style={[
                            styles.featureTitle,
                            {
                              color: tokens.textPrimary,
                              textAlign: isRtl ? "right" : "left",
                            },
                          ]}
                        >
                          {t("academics.leaveCardTitle")}
                        </Text>
                        {pendingLeaveCount > 0 ? (
                          <View
                            style={[
                              styles.countBadge,
                              { backgroundColor: tokens.leaveBadges.pending.bg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.countBadgeText,
                                { color: tokens.leaveBadges.pending.fg },
                              ]}
                            >
                              {t("academics.pendingPill", { count: pendingLeaveCount })}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.featureDesc,
                          {
                            color: tokens.textMuted,
                            textAlign: isRtl ? "right" : "left",
                          },
                        ]}
                      >
                        {t("academics.leaveCardDesc")}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.featureChevronCircle,
                        { backgroundColor: tokens.chevronBtnBg },
                      ]}
                    >
                      {isRtl ? (
                        <ChevronLeft size={16} color={tokens.chevronBtnFg} />
                      ) : (
                        <ChevronRight size={16} color={tokens.chevronBtnFg} />
                      )}
                    </View>
                  </LinearGradient>
                </Pressable>

                {/* Feature Card 2: Daily & Weekly Class Routine (Blue Theme) */}
                <Pressable
                  onPress={() => navigateSection("routine")}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    { transform: [{ scale: pressed ? 0.98 : 1 }] },
                    webNoOutline,
                  ]}
                >
                  <LinearGradient
                    colors={tokens.featureCards.blue.gradient}
                    start={{ x: 0, y: 0.2 }}
                    end={{ x: 1, y: 0.9 }}
                    style={[
                      styles.featureCard,
                      { borderColor: tokens.featureCards.blue.border },
                      isRtl ? styles.rowReverse : styles.rowNormal,
                    ]}
                  >
                    <View
                      style={[
                        styles.featureIconBox,
                        { backgroundColor: tokens.featureCards.blue.iconBg },
                      ]}
                    >
                      <CalendarRange
                        size={23}
                        color={tokens.featureCards.blue.iconFg}
                      />
                    </View>

                    <View style={styles.featureCopyCol}>
                      <View
                        style={[
                          styles.featureTitleRow,
                          isRtl ? styles.rowReverse : styles.rowNormal,
                        ]}
                      >
                        <Text
                          style={[
                            styles.featureTitle,
                            {
                              color: tokens.textPrimary,
                              textAlign: isRtl ? "right" : "left",
                            },
                          ]}
                        >
                          {t("academics.routineCardTitle")}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.featureDesc,
                          {
                            color: tokens.textMuted,
                            textAlign: isRtl ? "right" : "left",
                          },
                        ]}
                      >
                        {t("academics.routineCardDesc")}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.featureChevronCircle,
                        { backgroundColor: tokens.chevronBtnBg },
                      ]}
                    >
                      {isRtl ? (
                        <ChevronLeft size={16} color={tokens.chevronBtnFg} />
                      ) : (
                        <ChevronRight size={16} color={tokens.chevronBtnFg} />
                      )}
                    </View>
                  </LinearGradient>
                </Pressable>

                {/* Teacher Role Extra Operations (preserves class attendance marking) */}
                {role === "TEACHER" && teacherSlotExtra ? (
                  <View
                    style={[
                      styles.teacherOpsCard,
                      { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                    ]}
                  >
                    <View
                      style={[
                        styles.teacherOpsHeader,
                        isRtl ? styles.rowReverse : styles.rowNormal,
                      ]}
                    >
                      <ClipboardCheck size={18} color={tokens.textRoyal} />
                      <Text style={[styles.teacherOpsTitle, { color: tokens.textPrimary }]}>
                        {t("academics.teacherOpsHeading")}
                      </Text>
                    </View>
                    {teacherSlotExtra}
                  </View>
                ) : null}
              </View>
            ) : activeSection === "routine" ? (
              <AcademicsRoutineSection
                tokens={tokens}
                locale={locale}
                classBadgeLabel={classBadgeLabel}
                timetableSlots={timetableSlots}
                subjectTopicsMap={subjectTopicsMap}
                upcomingEvents={upcomingEvents}
                onOpenStudyMaterial={onOpenStudyMaterial}
                onOpenHomework={onOpenHomework}
                onBack={() => navigateSection("hub")}
                isFocused={isFocused && activeSection === "routine"}
              />
            ) : (
              <AcademicsLeaveSection
                tokens={tokens}
                locale={locale}
                role={role}
                studentDisplayLabel={
                  selectedChild
                    ? `${selectedChild.studentName} (${selectedChild.currentGrade}-${selectedChild.currentSection})`
                    : wardDisplayName
                }
                leaveRequests={leaveRequests}
                submitting={submittingLeave}
                cancellingId={cancellingLeaveId}
                onSubmitLeave={onSubmitLeave}
                onCancelLeave={onCancelLeave}
                onBack={() => navigateSection("hub")}
                isFocused={isFocused && activeSection === "leave"}
              />
            )}
          </Animated.View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: {
    paddingBottom: 112,
  },
  rowNormal: { flexDirection: "row" },
  rowReverse: { flexDirection: "row-reverse" },
  headerContainer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 38,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  welcomeRow: {
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  welcomeCopy: {
    flex: 1,
    gap: 2,
    paddingRight: SPACING.sm,
  },
  greetingLabel: {
    color: "rgba(255, 255, 255, 0.9)",
    fontSize: 13.5,
    fontWeight: "600",
  },
  guardianName: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 27,
  },
  roleBadgePill: {
    alignSelf: "flex-start",
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  roleBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  buildingWrap: {
    marginRight: -6,
  },
  mainBody: {
    paddingHorizontal: SPACING.lg,
    gap: 12,
  },
  switcherWrap: {
    marginTop: -24,
    gap: 8,
  },
  studentGlassCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#171638",
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  studentLeft: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    gap: 12,
  },
  avatarImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  studentInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  studentName: {
    fontSize: 15.5,
    fontWeight: "700",
  },
  studentMeta: {
    fontSize: 12.5,
    fontWeight: "500",
  },
  dropdownCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 6,
    gap: 4,
    shadowColor: "#171638",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  dropdownOption: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "space-between",
  },
  dropdownName: {
    fontSize: 14,
    fontWeight: "700",
  },
  dropdownMeta: {
    fontSize: 12,
    fontWeight: "500",
  },
  errorBanner: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  hubStack: {
    gap: 12,
  },
  hubIntroRow: {
    alignItems: "center",
    gap: 12,
    paddingTop: 4,
  },
  introIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#171638",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  hubTitle: {
    fontSize: 23,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  featureCard: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    alignItems: "center",
    gap: 12,
    shadowColor: "#4310C8",
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  featureIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  featureCopyCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  featureTitleRow: {
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  featureTitle: {
    fontSize: 16.5,
    fontWeight: "700",
    lineHeight: 21,
  },
  countBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  featureDesc: {
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 17,
  },
  featureChevronCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#171638",
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  teacherOpsCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  teacherOpsHeader: {
    alignItems: "center",
    gap: 8,
  },
  teacherOpsTitle: {
    fontSize: 15.5,
    fontWeight: "700",
  },
});
