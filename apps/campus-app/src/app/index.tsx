import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  LayoutAnimation,
  Pressable,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  ToastAndroid,
  UIManager,
  View,
  useColorScheme,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import {
  persistSession,
  readCachedSessionSync,
  readStoredSession,
  useCampusAuthStore,
} from "../store/auth-store";
import { useHardwareBack } from "../services/back-navigation";
import { requestNotificationPermission } from "../services/permissions";
import {
  clearCachedDashboards,
  readCachedDashboard,
  writeCachedDashboard,
} from "../services/dashboard-cache";
import { MobileDashboardSkeleton } from "../components/mobile-skeleton";
import { StudentAvatar } from "../components/student-avatar";
import { getStitchPalette, STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";
import {
  createMobileApiClient,
  getSafeAttendancePct,
  isMobileRtl,
  MobileApiError,
  normalizeAttendanceSummary,
  tMobile,
  type MobileLocale,
  type MobileParentDashboardData,
  type MobileSessionPayload,
  type MobileTeacherDashboardData,
} from "@scholonix/mobile-shared";
import { AuthWorkflow, MandatoryPasswordChangeView } from "../components/auth-workflow";
import {
  MyChildrenView,
  ParentHomeView,
  type ParentMobileScreen,
} from "../components/parent-views";
import {
  StudentAcademicsScreen,
  StudentHomeDashboardView,
} from "../components/student-dashboard-views";
import { HomeworkWorkflowView } from "../components/homework-workflow";
import { StudyMaterialsWorkflowView } from "../components/study-materials-workflow";
import { ExamsWorkflowView } from "../components/exams-workflow";
import { AttendanceTimetableWorkflowView } from "../components/attendance-timetable-workflow";
import { FeesWorkflowView } from "../components/fees-workflow";
import { NoticesWorkflowView } from "../components/notices-workflow";
import { EventsWorkflowView } from "../components/events-workflow";
import { TransportWorkflowView } from "../components/transport-workflow";
import { HelpdeskWorkflowView } from "../components/helpdesk-workflow";
import {
  SettingsWorkflowView,
  type AppFontSize,
  type AppThemeMode,
} from "../components/settings-workflow";
import { Child360WorkflowView } from "../components/child-360-workflow";
import { SubjectsWorkflowView } from "../components/subjects-workflow";
import {
  TeacherDashboardView,
  type TeacherMobileScreen,
} from "../components/teacher-views";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://www.scholonix.com";
const DASHBOARD_QUERY_KEY = "campus-dashboard";

type CampusDashboardResult =
  | { surface: "teacher"; data: MobileTeacherDashboardData }
  | { surface: "campus"; data: MobileParentDashboardData };

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

function animateTabTransition() {
  if (Platform.OS !== "web") {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  }
}

export default function CampusAppEntry() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const storeActiveRole = useCampusAuthStore((s) => s.activeRole);
  const storeSession = useCampusAuthStore((s) => s.session);
  const colorScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<AppThemeMode>("system");
  const [fontSize, setFontSize] = useState<AppFontSize>("medium");
  const isDark =
    themeMode === "dark" ? true : themeMode === "light" ? false : colorScheme === "dark";

  const [locale, setLocale] = useState<MobileLocale>("en");
  const initialSession = useMemo(() => readCachedSessionSync(), []);
  const [session, setSession] = useState<MobileSessionPayload | null>(initialSession);
  const [hydratingSession, setHydratingSession] = useState(!initialSession);
  const [activeScreen, setActiveScreen] = useState<ParentMobileScreen>("home");
  const [teacherScreen, setTeacherScreen] = useState<TeacherMobileScreen>("home");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [requestedStudentId, setRequestedStudentId] = useState<string | undefined>(
    undefined,
  );
  const [reduceMotion, setReduceMotion] = useState(false);
  const contentOpacity = useRef(new Animated.Value(1)).current;
  const screenHistory = useRef<Array<{ surface: "teacher" | "campus"; screen: string }>>(
    [],
  );
  const latestNavigation = useRef({
    hasSession: false,
    isStaffOrTeacherRole: false,
    activeScreen,
    teacherScreen,
  });
  const lastBackPressAt = useRef(0);

  useEffect(() => {
    let active = true;
    void useCampusAuthStore
      .getState()
      .hydrate()
      .then(async () => {
        if (!active) return;
        const stored = await readStoredSession();
        if (active && stored?.token && stored?.user?.id) {
          setSession((prev) => (prev?.token === stored.token ? prev : stored));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHydratingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!session?.user?.id || Platform.OS === "web") return;
    void requestNotificationPermission();
  }, [session?.user?.id]);

  useEffect(() => {
    let active = true;
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    contentOpacity.stopAnimation();
    if (reduceMotion) {
      contentOpacity.setValue(1);
      return;
    }
    contentOpacity.setValue(0.82);
    const animation = Animated.timing(contentOpacity, {
      toValue: 1,
      duration: 140,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [activeScreen, contentOpacity, reduceMotion, teacherScreen]);

  const clearStoredSession = useCallback(async () => {
    const token = session?.token;
    if (token) {
      await fetch(`${API_BASE_URL.replace(/\/+$/, "")}/api/mobile/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setSession(null);
    setRequestedStudentId(undefined);
    setActiveScreen("home");
    setTeacherScreen("home");
    screenHistory.current = [];
    clearCachedDashboards();
    await useCampusAuthStore.getState().clearSession();
  }, [session?.token]);

  const api = useMemo(
    () =>
      createMobileApiClient({
        baseUrl: API_BASE_URL,
        getToken: () => session?.token ?? null,
        onUnauthorized: () => {
          void clearStoredSession();
        },
      }),
    [clearStoredSession, session?.token],
  );

  const effectiveRole = useMemo(() => {
    return (
      storeSession?.user.activeRole ||
      (storeSession ? storeActiveRole : undefined) ||
      session?.user.activeRole ||
      session?.user.role ||
      ""
    ).toUpperCase();
  }, [session?.user.activeRole, session?.user.role, storeActiveRole, storeSession]);

  const isStaffOrTeacherRole = useMemo(() => {
    return ["TEACHER", "STAFF", "PRINCIPAL", "ACCOUNTANT", "SCHOOL_ADMIN"].includes(
      effectiveRole,
    );
  }, [effectiveRole]);

  const isParentRole = useMemo(() => {
    return effectiveRole === "PARENT" || effectiveRole === "GUARDIAN";
  }, [effectiveRole]);

  const dashboardCacheKey = session
    ? `${session.school.id}:${session.user.id}:${effectiveRole}:${requestedStudentId ?? "default"}`
    : null;

  const dashboardQuery = useQuery<CampusDashboardResult>({
    queryKey: [
      DASHBOARD_QUERY_KEY,
      session?.school.id,
      session?.user.id,
      effectiveRole,
      requestedStudentId ?? null,
    ],
    enabled: Boolean(session && !session.user.mustChangePassword),
    initialData: () =>
      dashboardCacheKey
        ? readCachedDashboard<CampusDashboardResult>(dashboardCacheKey)?.data
        : undefined,
    initialDataUpdatedAt: () =>
      dashboardCacheKey
        ? readCachedDashboard<CampusDashboardResult>(dashboardCacheKey)?.updatedAt
        : undefined,
    placeholderData: (prev) => prev,
    queryFn: async ({ signal }) => {
      if (!session) throw new Error("Sign in to load the school workspace.");
      const role = effectiveRole || session.user.role.toUpperCase();
      let result: CampusDashboardResult;
      if (
        ["TEACHER", "STAFF", "PRINCIPAL", "ACCOUNTANT", "SCHOOL_ADMIN"].includes(role)
      ) {
        const res = await api.getTeacherDashboard(undefined, signal);
        result = { surface: "teacher", data: res.data };
      } else if (role === "STUDENT") {
        const res = await api.getStudentDashboard(requestedStudentId, signal);
        const studentData = res.data;
        result = {
          surface: "campus",
          data: {
            linked: studentData.linked,
            guardian: null,
            children: studentData.student
              ? [
                  {
                    studentId: studentData.student.id,
                    studentName: studentData.student.studentName,
                    admissionNumber: studentData.student.admissionNumber,
                    grade: studentData.student.grade,
                    section: studentData.student.section,
                    relation: "Self",
                  },
                ]
              : [],
            selectedChild: studentData.student,
            attendanceSummary: normalizeAttendanceSummary(studentData.attendanceSummary),
            examResults: studentData.examResults,
            feeSummary: studentData.feeSummary,
            communications: studentData.communications,
            homework: studentData.homework,
            timetableSlots: studentData.timetableSlots,
            publishedExamSchedules: studentData.publishedExamSchedules,
          },
        };
      } else {
        const res = await api.getParentDashboard(requestedStudentId, signal);
        result = {
          surface: "campus",
          data: {
            ...res.data,
            attendanceSummary: normalizeAttendanceSummary(res.data.attendanceSummary),
          },
        };
      }
      if (dashboardCacheKey) {
        writeCachedDashboard(dashboardCacheKey, result);
      }
      return result;
    },
  });

  const parentData =
    dashboardQuery.data?.surface === "campus" ? dashboardQuery.data.data : null;
  const teacherData =
    dashboardQuery.data?.surface === "teacher" ? dashboardQuery.data.data : null;
  const selectedStudentId = requestedStudentId ?? parentData?.selectedChild?.id;
  const dashboardLoading = Boolean(session) && dashboardQuery.isPending;
  const refreshing = dashboardQuery.isFetching && !dashboardQuery.isPending;

  useEffect(() => {
    if (dashboardQuery.error) {
      setErrorMsg(
        dashboardQuery.error instanceof MobileApiError
          ? dashboardQuery.error.message
          : "Unable to load workspace.",
      );
    } else if (dashboardQuery.data) {
      setErrorMsg(null);
    }
  }, [dashboardQuery.data, dashboardQuery.error]);

  const loadRoleDashboard = useCallback(
    async (studentIdOverride?: string, isPullRefresh = false) => {
      if (!session) return;
      if (studentIdOverride !== undefined && studentIdOverride !== selectedStudentId) {
        setRequestedStudentId(studentIdOverride);
        return;
      }
      if (isPullRefresh) {
        await dashboardQuery.refetch();
        return;
      }
      await queryClient.invalidateQueries({
        queryKey: [
          DASHBOARD_QUERY_KEY,
          session.school.id,
          session.user.id,
          effectiveRole,
        ],
      });
    },
    [dashboardQuery, effectiveRole, queryClient, selectedStudentId, session],
  );

  const navigateCampusScreen = useCallback(
    (screen: ParentMobileScreen) => {
      if (activeScreen !== screen) {
        animateTabTransition();
        screenHistory.current.push({ surface: "campus", screen: activeScreen });
        setActiveScreen(screen);
      }
    },
    [activeScreen],
  );

  const navigateTeacherScreen = useCallback(
    (screen: TeacherMobileScreen) => {
      if (teacherScreen !== screen) {
        animateTabTransition();
        screenHistory.current.push({ surface: "teacher", screen: teacherScreen });
        setTeacherScreen(screen);
      }
    },
    [teacherScreen],
  );

  const selectCampusTab = useCallback((screen: ParentMobileScreen) => {
    animateTabTransition();
    screenHistory.current = [];
    setActiveScreen(screen);
  }, []);

  const selectTeacherTab = useCallback((screen: TeacherMobileScreen) => {
    animateTabTransition();
    screenHistory.current = [];
    setTeacherScreen(screen);
  }, []);

  latestNavigation.current = {
    hasSession: Boolean(session),
    isStaffOrTeacherRole,
    activeScreen,
    teacherScreen,
  };

  useEffect(() => {
    screenHistory.current = [];
    setActiveScreen("home");
    setTeacherScreen("home");
    setRequestedStudentId(undefined);
  }, [effectiveRole, session?.user.id]);

  useHardwareBack(() => {
    const current = latestNavigation.current;
    if (!current.hasSession) return false;
    const previous = screenHistory.current.pop();
    if (previous) {
      animateTabTransition();
      if (previous.surface === "teacher")
        setTeacherScreen(previous.screen as TeacherMobileScreen);
      else setActiveScreen(previous.screen as ParentMobileScreen);
      return true;
    }
    if (current.isStaffOrTeacherRole && current.teacherScreen !== "home") {
      setTeacherScreen("home");
      return true;
    }
    if (!current.isStaffOrTeacherRole && current.activeScreen !== "home") {
      setActiveScreen("home");
      return true;
    }
    if (Platform.OS === "android") {
      const now = Date.now();
      if (now - lastBackPressAt.current < 2000) {
        BackHandler.exitApp();
      } else {
        lastBackPressAt.current = now;
        ToastAndroid.show("Press back again to exit", ToastAndroid.SHORT);
      }
      return true;
    }
    return false;
  });

  const handleAuthenticated = useCallback(
    async (nextSession: MobileSessionPayload, rememberMe: boolean) => {
      setErrorMsg(null);
      setSession(nextSession);
      setActiveScreen("home");
      setTeacherScreen("home");
      void useCampusAuthStore.getState().setSession(nextSession);
      if (rememberMe) {
        void persistSession(nextSession);
      }
      if (
        !nextSession.user.mustChangePassword &&
        (nextSession.user.authorizedRoles?.length ?? 0) > 1
      ) {
        router.push("/(auth)/select-role");
      }
    },
    [router],
  );

  const rtl = isMobileRtl(locale);
  const stitch = getStitchPalette(isDark);
  const card = stitch.surfaceContainerLowest;
  const border = isDark ? stitch.border : "rgba(109, 40, 217, 0.14)";
  const textPrimary = stitch.textPrimary;
  const textMuted = stitch.textMuted;

  if (hydratingSession) {
    return (
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.container}
      >
        <SafeAreaView
          edges={["top", "bottom", "left", "right"]}
          style={[styles.container, { padding: 16 }]}
        >
          <MobileDashboardSkeleton isDark={isDark} />
        </SafeAreaView>
      </LinearGradient>
    );
  }

  if (!session) {
    return (
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.container}
      >
        <SafeAreaView edges={["top", "bottom", "left", "right"]} style={styles.container}>
          <AuthWorkflow
            locale={locale}
            onChangeLocale={setLocale}
            isDark={isDark}
            api={api}
            onAuthenticated={(nextSession, rememberMe) => {
              void handleAuthenticated(nextSession, rememberMe);
            }}
          />
        </SafeAreaView>
      </LinearGradient>
    );
  }

  if (session.user.mustChangePassword) {
    return (
      <LinearGradient
        colors={STITCH_GRADIENTS.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.container}
      >
        <SafeAreaView edges={["top", "bottom", "left", "right"]} style={styles.container}>
          <MandatoryPasswordChangeView
            session={session}
            api={api}
            onPasswordUpdated={(updatedSession) => {
              void handleAuthenticated(updatedSession, true);
            }}
            onSignOut={() => void api.logout().finally(() => void clearStoredSession())}
          />
        </SafeAreaView>
      </LinearGradient>
    );
  }

  const selectedChild = parentData?.selectedChild ?? null;
  const att = parentData?.attendanceSummary;

  const isScreenHeaderSubPage = isStaffOrTeacherRole
    ? teacherScreen !== "home"
    : activeScreen !== "home";
  const unreadNoticesCount = parentData?.communications?.length ?? 0;
  const attBadgeText = att ? `${getSafeAttendancePct(att).toFixed(1)}%` : null;

  const contentArea = (
    <>
      {/* Top Header */}
      {isScreenHeaderSubPage ? (
        <View style={styles.stitchHeader}>
          <View style={styles.subHeaderRow}>
            <Text style={[styles.subHeaderTitle, { color: "#FFFFFF" }]}>
              {isStaffOrTeacherRole
                ? teacherScreen === "classes"
                  ? "My Classes & Subjects"
                  : teacherScreen === "timetable"
                    ? "Timetable"
                    : teacherScreen === "students"
                      ? "Students"
                      : teacherScreen === "tasks"
                        ? "Tasks & Duties"
                        : "My Profile"
                : activeScreen === "children"
                  ? "My Children"
                  : activeScreen === "academics"
                    ? "Academics"
                    : activeScreen === "homework"
                      ? "Homework & Assignments"
                      : activeScreen === "resources"
                        ? "Study Materials"
                        : activeScreen === "exams"
                          ? "Examinations & Results"
                          : activeScreen === "timetable"
                            ? "Timetable"
                            : activeScreen === "transport"
                              ? "Transport"
                              : activeScreen === "fees"
                                ? tMobile(locale, "tabs.fees")
                                : activeScreen === "attendance"
                                  ? tMobile(locale, "tabs.attendance")
                                  : activeScreen === "notices"
                                    ? tMobile(locale, "tabs.notices")
                                    : activeScreen === "support"
                                      ? "Helpdesk & Support"
                                      : activeScreen === "child360"
                                        ? "Child 360° Profile"
                                        : activeScreen === "subjects"
                                          ? "Subjects & Progress"
                                          : "My Profile"}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.stitchHeader}>
          <View style={styles.homeHeaderRow}>
            <Pressable
              onPress={() =>
                isStaffOrTeacherRole
                  ? navigateTeacherScreen("profile")
                  : navigateCampusScreen("profile")
              }
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.avatarCircle, { overflow: "hidden" }]}
              >
                <StudentAvatar
                  photoUrl={isStaffOrTeacherRole ? null : selectedChild?.photoUrl}
                  name={
                    isStaffOrTeacherRole
                      ? teacherData?.teacher?.fullName || session.user.name
                      : selectedChild?.studentName || session.user.name
                  }
                  size={44}
                  apiBaseUrl={API_BASE_URL}
                  token={session.token}
                  containerStyle={{ width: "100%", height: "100%", alignItems: "center", justifyContent: "center" }}
                  textStyle={styles.avatarText}
                />
              </LinearGradient>
            </Pressable>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={styles.greetingTextWhite} numberOfLines={1}>
                  Hi,{" "}
                  {isStaffOrTeacherRole
                    ? teacherData?.teacher?.fullName || session.user.name
                    : (isParentRole
                        ? session.user.name
                        : selectedChild?.studentName || session.user.name
                      ).split(" ")[0]}
                </Text>
                <MaterialIcons
                  name="waving-hand"
                  size={20}
                  color={STITCH_COLORS.neonCyan}
                />
              </View>
              <Text style={styles.headerMetaWhite} numberOfLines={1}>
                {isStaffOrTeacherRole
                  ? teacherData?.classAssignments?.[0]
                    ? `${teacherData.classAssignments[0].subjectName} • ${teacherData.classAssignments[0].className}${
                        teacherData.classAssignments[0].sectionName
                          ? `-${teacherData.classAssignments[0].sectionName}`
                          : ""
                      }`
                    : `${teacherData?.teacher?.designation || session.user.role} • ${session.school.name}`
                  : isParentRole
                    ? `Parent • ${(parentData?.children ?? []).length} ${(parentData?.children ?? []).length === 1 ? "Child" : "Children"}`
                    : selectedChild
                      ? `${selectedChild.grade} – Section ${selectedChild.section}`
                      : session.school.name}
              </Text>
            </View>
            {!isParentRole && attBadgeText ? (
              <Pressable
                onPress={() => navigateCampusScreen("attendance")}
                style={styles.stitchAttPill}
              >
                <View style={styles.stitchAttDot} />
                <Text style={styles.stitchAttText}>{attBadgeText}</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() =>
                isStaffOrTeacherRole
                  ? navigateTeacherScreen("tasks")
                  : navigateCampusScreen("notices")
              }
              style={styles.bellBtnGlass}
            >
              <MaterialIcons name="notifications" size={22} color="#FFFFFF" />
              {unreadNoticesCount > 0 ? (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>
                    {unreadNoticesCount > 9 ? "9+" : unreadNoticesCount}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>
      )}

      {/* Main Content */}
      <Animated.ScrollView
        style={{ opacity: contentOpacity }}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadRoleDashboard(selectedStudentId, true)}
          />
        }
      >
        {errorMsg ? (
          <View
            accessibilityLiveRegion="polite"
            style={[styles.card, { backgroundColor: card, borderColor: border }]}
          >
            <Text style={[styles.errorText, { color: textPrimary }]}>{errorMsg}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void dashboardQuery.refetch()}
              style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
            >
              <Text style={styles.retryButtonText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        {session.lifecycle.state === "SUSPENDED" ? (
          <View style={[styles.card, { backgroundColor: card, borderColor: "#E11D48" }]}>
            <Text style={styles.errorText}>
              School workspace subscription is currently suspended. Please contact your
              school administration.
            </Text>
          </View>
        ) : isStaffOrTeacherRole ? (
          teacherScreen === "profile" ? (
            <SettingsWorkflowView
              isDark={isDark}
              locale={locale}
              themeMode={themeMode}
              fontSize={fontSize}
              session={session}
              parentData={null}
              teacherData={teacherData}
              onNavigateTeacher={navigateTeacherScreen}
              onChangeLocale={setLocale}
              onChangeThemeMode={setThemeMode}
              onChangeFontSize={setFontSize}
              onLoadSettings={() => api.getMobileSettings()}
              onUpdateSettings={(payload) => api.updateMobileSettings(payload)}
              onSignOut={() => void api.logout().finally(() => void clearStoredSession())}
            />
          ) : teacherScreen === "events" ? (
            <EventsWorkflowView isDark={isDark} session={session} />
          ) : (
            <TeacherDashboardView
              isDark={isDark}
              session={session}
              teacherData={teacherData}
              activeScreen={teacherScreen}
              onNavigate={navigateTeacherScreen}
            />
          )
        ) : (
          <View style={{ gap: 12 }}>
            {/* Multi-Child Selector on Home */}
            {activeScreen === "home" && parentData && parentData.children.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {parentData.children.map((child) => {
                  const isSelected = child.studentId === selectedStudentId;
                  return (
                    <Pressable
                      key={child.studentId}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => {
                        setRequestedStudentId(child.studentId);
                        void loadRoleDashboard(child.studentId);
                      }}
                      style={({ pressed }) => [
                        styles.childChip,
                        pressed && styles.pressed,
                        {
                          backgroundColor: isSelected ? "#6D28D9" : card,
                          borderColor: isSelected ? "#6D28D9" : border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "800",
                          color: isSelected ? "#FFFFFF" : textPrimary,
                        }}
                      >
                        {child.studentName}
                      </Text>
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: "600",
                          color: isSelected ? "#EDE9FE" : textMuted,
                        }}
                      >
                        {child.grade} {child.section}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {activeScreen === "home" &&
              (isParentRole ? (
                <ParentHomeView
                  isDark={isDark}
                  locale={locale}
                  session={session}
                  parentData={parentData}
                  selectedStudentId={selectedStudentId}
                  onSelectChild={(id) => {
                    setRequestedStudentId(id);
                    void loadRoleDashboard(id);
                  }}
                  onNavigate={navigateCampusScreen}
                />
              ) : (
                <StudentHomeDashboardView
                  isDark={isDark}
                  session={session}
                  data={parentData}
                  onNavigate={navigateCampusScreen}
                />
              ))}

            {activeScreen === "children" && (
              <MyChildrenView
                isDark={isDark}
                locale={locale}
                session={session}
                parentData={parentData}
                selectedStudentId={selectedStudentId}
                onSelectChild={(id) => {
                  setRequestedStudentId(id);
                  void loadRoleDashboard(id);
                }}
                onNavigate={navigateCampusScreen}
                onRequestLinkChild={async ({ admissionNumber, studentName, notes }) => {
                  await api.createSupportTicket({
                    category: "General",
                    subject: `Link Child Request: ${studentName} (${admissionNumber})`,
                    description: notes
                      ? `Parent requested linking student ${studentName} (Admission No: ${admissionNumber}). Note: ${notes}`
                      : `Parent requested linking student ${studentName} (Admission No: ${admissionNumber}).`,
                    priority: "MEDIUM",
                  });
                }}
              />
            )}

            {activeScreen === "academics" && (
              <StudentAcademicsScreen
                isDark={isDark}
                data={parentData}
                onNavigate={navigateCampusScreen}
              />
            )}

            {activeScreen === "subjects" && (
              <SubjectsWorkflowView
                isDark={isDark}
                session={session}
                data={parentData}
                onNavigate={navigateCampusScreen}
              />
            )}

            {activeScreen === "homework" && (
              <HomeworkWorkflowView
                isDark={isDark}
                data={parentData}
                onSubmitHomework={(payload) => api.submitHomework(payload)}
                onSubmittedRefresh={() => void loadRoleDashboard(selectedStudentId)}
              />
            )}

            {activeScreen === "resources" && (
              <StudyMaterialsWorkflowView
                isDark={isDark}
                apiBaseUrl={API_BASE_URL}
                loadResources={() => api.getStudyResources()}
              />
            )}

            {activeScreen === "exams" && (
              <ExamsWorkflowView
                isDark={isDark}
                apiBaseUrl={API_BASE_URL}
                session={session}
                data={parentData}
              />
            )}

            {(activeScreen === "attendance" || activeScreen === "timetable") && (
              <AttendanceTimetableWorkflowView
                isDark={isDark}
                initialMode={activeScreen === "timetable" ? "timetable" : "attendance"}
                data={parentData}
                studentId={selectedStudentId}
                onFetchLeaveHistory={() => api.getLeaveHistory()}
                onSubmitLeaveRequest={(payload) => api.submitLeaveRequest(payload)}
              />
            )}

            {activeScreen === "transport" && (
              <TransportWorkflowView
                isDark={isDark}
                session={session}
                studentName={selectedChild?.studentName}
                loadTransport={() => api.getStudentTransport(selectedStudentId)}
              />
            )}

            {activeScreen === "fees" && (
              <FeesWorkflowView
                isDark={isDark}
                apiBaseUrl={API_BASE_URL}
                session={session}
                data={parentData}
                studentId={selectedStudentId}
                onPayFees={(payload) => api.payStudentFees(payload)}
              />
            )}

            {activeScreen === "events" && (
              <EventsWorkflowView isDark={isDark} session={session} />
            )}

            {activeScreen === "notices" && (
              <NoticesWorkflowView
                isDark={isDark}
                data={parentData}
                onAcknowledgeNotice={(noticeId) => api.acknowledgeNotice(noticeId)}
              />
            )}

            {activeScreen === "support" && (
              <HelpdeskWorkflowView
                isDark={isDark}
                schoolInfo={{
                  name: session.school.name,
                }}
                onLoadTickets={() => api.getSupportTickets()}
                onCreateTicket={(payload) => api.createSupportTicket(payload)}
                onReplyTicket={(payload) => api.replySupportTicket(payload)}
              />
            )}

            {activeScreen === "child360" && (
              <Child360WorkflowView
                isDark={isDark}
                session={session}
                data={parentData}
                onNavigate={navigateCampusScreen}
                onRequestEditChild={async ({
                  studentName,
                  admissionNumber,
                  fieldUpdates,
                }) => {
                  await api.createSupportTicket({
                    category: "General",
                    subject: `Child Profile Update: ${studentName} (${admissionNumber})`,
                    description: fieldUpdates,
                    priority: "MEDIUM",
                  });
                }}
              />
            )}

            {activeScreen === "profile" && (
              <SettingsWorkflowView
                isDark={isDark}
                locale={locale}
                themeMode={themeMode}
                fontSize={fontSize}
                session={session}
                parentData={parentData}
                onChangeLocale={setLocale}
                onChangeThemeMode={setThemeMode}
                onChangeFontSize={setFontSize}
                onLoadSettings={() => api.getMobileSettings()}
                onUpdateSettings={(payload) => api.updateMobileSettings(payload)}
                apiBaseUrl={API_BASE_URL}
                onUpdatePhoto={async (payload) => {
                  const res = await api.updateStudentPhoto(payload);
                  await loadRoleDashboard(selectedStudentId, true);
                  return res;
                }}
                onNavigate={navigateCampusScreen}
                onSignOut={() =>
                  void api.logout().finally(() => void clearStoredSession())
                }
              />
            )}
          </View>
        )}
      </Animated.ScrollView>

      {/* Expanding Horizontal Pill Menubar */}
      {(() => {
        const dockItems = isStaffOrTeacherRole
          ? ([
              {
                id: "home",
                iconActive: "home" as const,
                iconIdle: "home-outline" as const,
                label: tMobile(locale, "tabs.home"),
              },
              {
                id: "classes",
                iconActive: "book" as const,
                iconIdle: "book-outline" as const,
                label: "Classes",
              },
              {
                id: "tasks",
                iconActive: "chatbubbles" as const,
                iconIdle: "chatbubbles-outline" as const,
                label: "Messages",
              },
              {
                id: "students",
                iconActive: "checkmark-circle" as const,
                iconIdle: "checkmark-circle-outline" as const,
                label: "Attendance",
              },
              {
                id: "timetable",
                iconActive: "calendar" as const,
                iconIdle: "calendar-outline" as const,
                label: "Timetable",
              },
            ] as const)
          : isParentRole
            ? ([
                {
                  id: "home",
                  iconActive: "home" as const,
                  iconIdle: "home-outline" as const,
                  label: tMobile(locale, "tabs.home"),
                },
                {
                  id: "children",
                  iconActive: "people" as const,
                  iconIdle: "people-outline" as const,
                  label: "Children",
                },
                {
                  id: "notices",
                  iconActive: "chatbubbles" as const,
                  iconIdle: "chatbubbles-outline" as const,
                  label: "Messages",
                },
                {
                  id: "fees",
                  iconActive: "card" as const,
                  iconIdle: "card-outline" as const,
                  label: tMobile(locale, "tabs.fees"),
                },
                {
                  id: "support",
                  iconActive: "help-circle" as const,
                  iconIdle: "help-circle-outline" as const,
                  label: "Help",
                },
              ] as const)
            : ([
                {
                  id: "home",
                  iconActive: "home" as const,
                  iconIdle: "home-outline" as const,
                  label: tMobile(locale, "tabs.home"),
                },
                {
                  id: "academics",
                  iconActive: "book" as const,
                  iconIdle: "book-outline" as const,
                  label: "Academics",
                },
                {
                  id: "notices",
                  iconActive: "chatbubbles" as const,
                  iconIdle: "chatbubbles-outline" as const,
                  label: "Messages",
                },
                {
                  id: "subjects",
                  iconActive: "grid" as const,
                  iconIdle: "grid-outline" as const,
                  label: "Modules",
                },
                {
                  id: "fees",
                  iconActive: "card" as const,
                  iconIdle: "card-outline" as const,
                  label: tMobile(locale, "tabs.fees"),
                },
              ] as const);

        const currentTabId = isStaffOrTeacherRole ? teacherScreen : activeScreen;

        return (
          <View
            style={[
              styles.stitchTabBar,
              {
                backgroundColor: isDark
                  ? "rgba(15, 16, 40, 0.96)"
                  : "rgba(255, 255, 255, 0.97)",
                borderColor: isDark
                  ? "rgba(168, 85, 247, 0.35)"
                  : "rgba(168, 85, 247, 0.22)",
              },
            ]}
          >
            {dockItems.map((tab) => {
              const active = currentTabId === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() =>
                    isStaffOrTeacherRole
                      ? selectTeacherTab(tab.id as TeacherMobileScreen)
                      : selectCampusTab(tab.id as ParentMobileScreen)
                  }
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={tab.label}
                  style={({ pressed }) => [pressed && styles.pressed]}
                >
                  {active ? (
                    <LinearGradient
                      colors={["#A855F7", "#6366F1", "#22D3EE"]}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={styles.stitchTabPillActive}
                    >
                      <Ionicons name={tab.iconActive} size={21} color="#FFFFFF" />
                    </LinearGradient>
                  ) : (
                    <View style={styles.stitchTabPillIdle}>
                      <Ionicons
                        name={tab.iconIdle}
                        size={21}
                        color={isDark ? "#CBD5E1" : "#475569"}
                      />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        );
      })()}
    </>
  );

  return (
    <LinearGradient
      colors={STITCH_GRADIENTS.hero}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.container, { direction: rtl ? "rtl" : "ltr" }]}
    >
      <SafeAreaView edges={["top", "bottom", "left", "right"]} style={styles.container}>
        {contentArea}
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingVertical: 12 },
  stitchHeader: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(34, 211, 238, 0.3)",
  },
  homeHeaderRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 9999,
    borderWidth: 2,
    borderColor: STITCH_COLORS.neonCyan,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: STITCH_COLORS.gradientStart, fontSize: 16, fontWeight: "900" },
  greetingTextWhite: {
    fontSize: 18,
    fontWeight: "700",
    fontFamily: "Archivo-Bold",
    color: "#FFFFFF",
  },
  headerMetaWhite: {
    fontSize: 12,
    fontWeight: "500",
    color: "rgba(255, 255, 255, 0.9)",
    marginTop: 1,
  },
  stitchAttPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 9999,
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.45)",
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stitchAttDot: {
    width: 7,
    height: 7,
    borderRadius: 9999,
    backgroundColor: STITCH_COLORS.neonCyan,
  },
  stitchAttText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  bellBtnGlass: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: "rgba(157, 77, 255, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  bellBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 9999,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  bellBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  stitchTabBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 14,
    marginBottom: 10,
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 9999,
    borderWidth: 1,
    boxShadow: "0px 10px 26px rgba(15, 23, 42, 0.22)",
    elevation: 10,
  },
  stitchTabPillActive: {
    width: 48,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9999,
  },
  stitchTabPillIdle: {
    width: 44,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9999,
  },
  tabLabelActive: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "800",
  },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  retryButton: {
    alignSelf: "flex-start",
    marginTop: 8,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: STITCH_COLORS.gradientStart,
  },
  retryButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  subHeaderRow: { flexDirection: "row", alignItems: "center" },
  subHeaderTitle: { fontSize: 17, fontWeight: "700", fontFamily: "Archivo-Bold" },
  body: { padding: 16, flexGrow: 1 },
  card: { padding: 16, borderRadius: 18, borderWidth: 1, gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  subtitle: { fontSize: 12.5, lineHeight: 18 },
  errorText: { color: "#E11D48", fontSize: 12, fontWeight: "700" },
  childChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 2,
  },
  kpiRow: { flexDirection: "row", gap: 10 },
  kpiBox: { flex: 1, padding: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
  kpiLabel: { fontSize: 11, fontWeight: "700" },
  kpiValue: { fontSize: 20, fontWeight: "800" },
  listRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 9,
    borderTopWidth: 1,
  },
  rowTitle: { fontSize: 13, fontWeight: "700" },
  rowMeta: { fontSize: 12, fontWeight: "700" },
  noticeCard: { padding: 12, borderRadius: 12, gap: 4 },
  tabBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderTopWidth: 1,
  },
  tabItem: { flex: 1, alignItems: "center", gap: 2 },
  tabIcon: { fontSize: 17 },
  tabLabel: { fontSize: 10.5, fontWeight: "700" },
  centerFabWrap: {
    marginTop: -16,
  },
  centerFab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.5)",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 6px 16px rgba(37, 99, 235, 0.35)",
    elevation: 6,
  },
});
