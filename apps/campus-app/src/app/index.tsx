import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { MobileDashboardSkeleton } from "../components/mobile-skeleton";
import {
  getStitchPalette,
  STITCH_COLORS,
  STITCH_GRADIENTS,
} from "../theme/stitch-theme";
import {
  createMobileApiClient,
  isMobileRtl,
  MobileApiError,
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
const SESSION_STORAGE_KEY = "scholonix_campus_session_v1";

export default function CampusAppEntry() {
  const colorScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<AppThemeMode>("system");
  const [fontSize, setFontSize] = useState<AppFontSize>("medium");
  const isDark =
    themeMode === "dark" ? true : themeMode === "light" ? false : colorScheme === "dark";

  const [locale, setLocale] = useState<MobileLocale>("en");
  const [session, setSession] = useState<MobileSessionPayload | null>(null);
  const [hydratingSession, setHydratingSession] = useState(true);
  const [activeScreen, setActiveScreen] = useState<ParentMobileScreen>("home");
  const [teacherScreen, setTeacherScreen] = useState<TeacherMobileScreen>("home");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [parentData, setParentData] = useState<MobileParentDashboardData | null>(null);
  const [teacherData, setTeacherData] = useState<MobileTeacherDashboardData | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string | undefined>(undefined);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(SESSION_STORAGE_KEY)
      .then((raw: string | null) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as MobileSessionPayload;
        if (parsed?.token && parsed?.user?.id) {
          setSession(parsed);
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

  const clearStoredSession = useCallback(async () => {
    setSession(null);
    setParentData(null);
    setTeacherData(null);
    setSelectedStudentId(undefined);
    setActiveScreen("home");
    setTeacherScreen("home");
    await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY).catch(() => {});
  }, []);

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

  const isStaffOrTeacherRole = useMemo(() => {
    const r = session?.user.role.toUpperCase() || "";
    return ["TEACHER", "STAFF", "PRINCIPAL", "ACCOUNTANT", "SCHOOL_ADMIN"].includes(r);
  }, [session?.user.role]);

  const isParentRole = useMemo(() => {
    const r = session?.user.role.toUpperCase() || "";
    return r === "PARENT" || r === "GUARDIAN";
  }, [session?.user.role]);

  const loadRoleDashboard = useCallback(
    async (studentIdOverride?: string, isPullRefresh = false) => {
      if (!session) return;
      const role = session.user.role.toUpperCase();
      if (isPullRefresh) setRefreshing(true);
      else setDashboardLoading(true);
      try {
        if (["TEACHER", "STAFF", "PRINCIPAL", "ACCOUNTANT", "SCHOOL_ADMIN"].includes(role)) {
          const res = await api.getTeacherDashboard();
          if (res?.data) {
            setTeacherData(res.data);
          }
        } else if (role === "STUDENT") {
          const res = await api.getStudentDashboard(studentIdOverride);
          if (res?.data) {
            setParentData({
              linked: res.data.linked,
              guardian: null,
              children: res.data.student
                ? [
                    {
                      studentId: res.data.student.id,
                      studentName: res.data.student.studentName,
                      admissionNumber: res.data.student.admissionNumber,
                      grade: res.data.student.grade,
                      section: res.data.student.section,
                      relation: "Self",
                    },
                  ]
                : [],
              selectedChild: res.data.student,
              attendanceSummary: res.data.attendanceSummary,
              examResults: res.data.examResults,
              feeSummary: res.data.feeSummary,
              communications: res.data.communications,
              homework: res.data.homework,
              timetableSlots: res.data.timetableSlots,
              publishedExamSchedules: res.data.publishedExamSchedules,
            });
          }
        } else {
          const res = await api.getParentDashboard(studentIdOverride);
          if (res?.data) {
            setParentData(res.data);
            if (res.data.selectedChild?.id) {
              setSelectedStudentId(res.data.selectedChild.id);
            }
          }
        }
      } catch (err) {
        setErrorMsg(
          err instanceof MobileApiError ? err.message : "Unable to load workspace.",
        );
      } finally {
        setDashboardLoading(false);
        setRefreshing(false);
      }
    },
    [api, session],
  );

  useEffect(() => {
    if (session) {
      void loadRoleDashboard(selectedStudentId);
    }
    // Load when session becomes active
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token]);

  const handleAuthenticated = useCallback(
    async (nextSession: MobileSessionPayload, rememberMe: boolean) => {
      setErrorMsg(null);
      setSession(nextSession);
      setActiveScreen("home");
      setTeacherScreen("home");
      if (rememberMe) {
        await SecureStore.setItemAsync(
          SESSION_STORAGE_KEY,
          JSON.stringify(nextSession),
        ).catch(() => {});
      }
    },
    [],
  );

  const rtl = isMobileRtl(locale);
  const stitch = getStitchPalette(isDark);
  const bg = stitch.background;
  const card = stitch.surfaceContainerLowest;
  const subCard = isDark ? stitch.surfaceContainerLow : "#F8FAFC";
  const border = isDark ? stitch.border : "rgba(109, 40, 217, 0.14)";
  const textPrimary = stitch.textPrimary;
  const textMuted = stitch.textMuted;

  if (hydratingSession) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: bg, padding: 16 }]}>
        <MobileDashboardSkeleton isDark={isDark} />
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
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
    );
  }

  if (session.user.mustChangePassword) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
        <MandatoryPasswordChangeView
          session={session}
          api={api}
          onPasswordUpdated={(updatedSession) => {
            void handleAuthenticated(updatedSession, true);
          }}
          onSignOut={() => void api.logout().finally(() => void clearStoredSession())}
        />
      </SafeAreaView>
    );
  }

  const selectedChild = parentData?.selectedChild ?? null;
  const att = parentData?.attendanceSummary;
  const fee = parentData?.feeSummary;

  const isScreenHeaderSubPage = isStaffOrTeacherRole
    ? teacherScreen !== "home"
    : activeScreen !== "home";
  const unreadNoticesCount = parentData?.communications?.length ?? 0;
  const attBadgeText =
    typeof att?.attendancePercentage === "number"
      ? `${att.attendancePercentage.toFixed(1)}%`
      : null;

  const contentArea = (
    <>
      {/* Top Header */}
      {isScreenHeaderSubPage ? (
        <View
          style={[
            styles.header,
            { backgroundColor: card, borderBottomColor: border, borderBottomWidth: 1 },
          ]}
        >
          <View style={styles.subHeaderRow}>
            <Pressable
              onPress={() =>
                isStaffOrTeacherRole ? setTeacherScreen("home") : setActiveScreen("home")
              }
              style={[styles.backBtn, { backgroundColor: subCard, borderColor: border }]}
            >
              <MaterialIcons name="arrow-back" size={20} color={textPrimary} />
            </Pressable>
            <Text style={[styles.subHeaderTitle, { color: textPrimary }]}>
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
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.avatarCircle}
            >
              <Text style={styles.avatarText}>
                {(isStaffOrTeacherRole
                  ? teacherData?.teacher?.fullName || session.user.name
                  : selectedChild?.studentName || session.user.name
                )
                  .slice(0, 1)
                  .toUpperCase()}
              </Text>
            </LinearGradient>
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
                <MaterialIcons name="waving-hand" size={20} color={STITCH_COLORS.neonCyan} />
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
                onPress={() => setActiveScreen("attendance")}
                style={styles.stitchAttPill}
              >
                <View style={styles.stitchAttDot} />
                <Text style={styles.stitchAttText}>{attBadgeText}</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() =>
                isStaffOrTeacherRole ? setTeacherScreen("tasks") : setActiveScreen("notices")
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
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadRoleDashboard(selectedStudentId, true)}
          />
        }
      >
        {session.lifecycle.state === "SUSPENDED" ? (
          <View style={[styles.card, { backgroundColor: card, borderColor: "#E11D48" }]}>
            <Text style={styles.errorText}>
              School workspace subscription is currently suspended. Please contact your school administration.
            </Text>
          </View>
        ) : dashboardLoading && !parentData && !teacherData ? (
          <MobileDashboardSkeleton isDark={isDark} />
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
              onNavigateTeacher={setTeacherScreen}
              onChangeLocale={setLocale}
              onChangeThemeMode={setThemeMode}
              onChangeFontSize={setFontSize}
              onLoadSettings={() => api.getMobileSettings()}
              onUpdateSettings={(payload) => api.updateMobileSettings(payload)}
              onSignOut={() => void api.logout().finally(() => void clearStoredSession())}
            />
          ) : (
            <TeacherDashboardView
              isDark={isDark}
              session={session}
              teacherData={teacherData}
              activeScreen={teacherScreen}
              onNavigate={setTeacherScreen}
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
                      onPress={() => {
                        setSelectedStudentId(child.studentId);
                        void loadRoleDashboard(child.studentId);
                      }}
                      style={[
                        styles.childChip,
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

            {activeScreen === "home" && (
              isParentRole ? (
                <ParentHomeView
                  isDark={isDark}
                  locale={locale}
                  session={session}
                  parentData={parentData}
                  selectedStudentId={selectedStudentId}
                  onSelectChild={(id) => {
                    setSelectedStudentId(id);
                    void loadRoleDashboard(id);
                  }}
                  onNavigate={setActiveScreen}
                />
              ) : (
                <StudentHomeDashboardView
                  isDark={isDark}
                  session={session}
                  data={parentData}
                  onNavigate={setActiveScreen}
                />
              )
            )}

            {activeScreen === "children" && (
              <MyChildrenView
                isDark={isDark}
                locale={locale}
                session={session}
                parentData={parentData}
                selectedStudentId={selectedStudentId}
                onSelectChild={(id) => {
                  setSelectedStudentId(id);
                  void loadRoleDashboard(id);
                }}
                onNavigate={setActiveScreen}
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
                onNavigate={setActiveScreen}
              />
            )}

            {activeScreen === "subjects" && (
              <SubjectsWorkflowView
                isDark={isDark}
                session={session}
                data={parentData}
                onNavigate={setActiveScreen}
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
                onNavigate={setActiveScreen}
                onRequestEditChild={async ({ studentName, admissionNumber, fieldUpdates }) => {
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
                onNavigate={setActiveScreen}
                onSignOut={() => void api.logout().finally(() => void clearStoredSession())}
              />
            )}
          </View>
        )}
      </ScrollView>

      {/* Glowing Dark Tab Bar */}
      {isStaffOrTeacherRole ? (
        <View style={styles.stitchTabBar}>
          {(
            [
              { id: "home" as const, icon: "home" as const, label: tMobile(locale, "tabs.home") },
              { id: "classes" as const, icon: "menu-book" as const, label: "Classes" },
              { id: "students" as const, icon: "fact-check" as const, label: "Attendance" },
              { id: "tasks" as const, icon: "grading" as const, label: "Grading" },
              { id: "profile" as const, icon: "person" as const, label: "Profile" },
            ] as const
          ).map((tab) => {
            const active = teacherScreen === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setTeacherScreen(tab.id)}
                style={[styles.stitchTabItem, active && styles.stitchTabItemActive]}
              >
                <MaterialIcons
                  name={tab.icon}
                  size={22}
                  color={active ? "#FFFFFF" : "rgba(255, 255, 255, 0.78)"}
                />
                <Text
                  style={[
                    styles.tabLabel,
                    { color: active ? "#FFFFFF" : "rgba(255, 255, 255, 0.78)" },
                  ]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : isParentRole ? (
        <View style={styles.stitchTabBar}>
          {(
            [
              { id: "home" as const, icon: "home" as const, label: tMobile(locale, "tabs.home") },
              { id: "children" as const, icon: "groups" as const, label: "Children" },
              { id: "fees" as const, icon: "credit-card" as const, label: tMobile(locale, "tabs.fees") },
              { id: "notices" as const, icon: "notifications" as const, label: "Notice" },
              { id: "profile" as const, icon: "person" as const, label: "Profile" },
            ] as const
          ).map((tab) => {
            const active = activeScreen === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveScreen(tab.id)}
                style={[styles.stitchTabItem, active && styles.stitchTabItemActive]}
              >
                <MaterialIcons
                  name={tab.icon}
                  size={22}
                  color={active ? "#FFFFFF" : "rgba(255, 255, 255, 0.78)"}
                />
                <Text
                  style={[
                    styles.tabLabel,
                    { color: active ? "#FFFFFF" : "rgba(255, 255, 255, 0.78)" },
                  ]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.stitchTabBar}>
          {(
            [
              { id: "home" as const, icon: "home" as const, label: tMobile(locale, "tabs.home") },
              { id: "academics" as const, icon: "menu-book" as const, label: "Academics" },
              { id: "subjects" as const, icon: "grid-view" as const, label: "Modules" },
              { id: "fees" as const, icon: "credit-card" as const, label: tMobile(locale, "tabs.fees") },
              { id: "profile" as const, icon: "person" as const, label: "Profile" },
            ] as const
          ).map((tab) => {
            const active = activeScreen === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveScreen(tab.id)}
                style={[styles.stitchTabItem, active && styles.stitchTabItemActive]}
              >
                <MaterialIcons
                  name={tab.icon}
                  size={22}
                  color={active ? "#FFFFFF" : "rgba(255, 255, 255, 0.78)"}
                />
                <Text
                  style={[
                    styles.tabLabel,
                    { color: active ? "#FFFFFF" : "rgba(255, 255, 255, 0.78)" },
                  ]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg, direction: rtl ? "rtl" : "ltr" }]}>
      {isScreenHeaderSubPage ? (
        contentArea
      ) : (
        <LinearGradient
          colors={STITCH_GRADIENTS.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ flex: 1 }}
        >
          {contentArea}
        </LinearGradient>
      )}
    </SafeAreaView>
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
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: "rgba(15, 12, 41, 0.95)",
    borderTopWidth: 1,
    borderTopColor: "rgba(157, 77, 255, 0.4)",
  },
  stitchTabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 6,
    borderRadius: 12,
  },
  stitchTabItemActive: {
    backgroundColor: STITCH_COLORS.gradientStart,
  },
  subHeaderRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  subHeaderTitle: { fontSize: 17, fontWeight: "700", fontFamily: "Archivo-Bold" },
  body: { padding: 16, flexGrow: 1 },
  card: { padding: 16, borderRadius: 18, borderWidth: 1, gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  subtitle: { fontSize: 12.5, lineHeight: 18 },
  errorText: { color: "#E11D48", fontSize: 12, fontWeight: "700" },
  childChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, gap: 2 },
  kpiRow: { flexDirection: "row", gap: 10 },
  kpiBox: { flex: 1, padding: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
  kpiLabel: { fontSize: 11, fontWeight: "700" },
  kpiValue: { fontSize: 20, fontWeight: "800" },
  listRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 9, borderTopWidth: 1 },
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
