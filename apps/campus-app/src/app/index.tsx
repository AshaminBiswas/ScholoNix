import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
import { AuthWorkflow } from "../components/auth-workflow";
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

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://scholonix.com";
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
  const bg = isDark ? "#0A0F1F" : "#F5F3FF";
  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  if (hydratingSession) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: bg, alignItems: "center" }]}>
        <ActivityIndicator color="#6D28D9" size="large" />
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

  const selectedChild = parentData?.selectedChild ?? null;
  const att = parentData?.attendanceSummary;
  const fee = parentData?.feeSummary;

  const isScreenHeaderSubPage = isStaffOrTeacherRole
    ? teacherScreen !== "home"
    : activeScreen !== "home";

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg, direction: rtl ? "rtl" : "ltr" }]}>
      {/* Top Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: card, borderBottomColor: border, borderBottomWidth: 1 },
        ]}
      >
        {isScreenHeaderSubPage ? (
          <View style={styles.subHeaderRow}>
            <Pressable
              onPress={() =>
                isStaffOrTeacherRole ? setTeacherScreen("home") : setActiveScreen("home")
              }
              style={styles.backBtn}
            >
              <Text style={[styles.backBtnText, { color: textPrimary }]}>←</Text>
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
        ) : (
          <View style={styles.homeHeaderRow}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>
                {(isStaffOrTeacherRole
                  ? teacherData?.teacher?.fullName || session.user.name
                  : selectedChild?.studentName || session.user.name
                )
                  .slice(0, 1)
                  .toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.greetingText, { color: textPrimary }]} numberOfLines={1}>
                Hi,{" "}
                {isStaffOrTeacherRole
                  ? teacherData?.teacher?.fullName || session.user.name
                  : isParentRole
                    ? session.user.name
                    : selectedChild?.studentName || session.user.name}{" "}
                👋
              </Text>
              <Text style={[styles.headerMeta, { color: textMuted }]} numberOfLines={1}>
                {isStaffOrTeacherRole
                  ? `${teacherData?.teacher?.designation || session.user.role} · ${session.school.name}`
                  : isParentRole
                    ? `Parent · ${session.school.name}`
                    : selectedChild
                      ? `${selectedChild.grade} – Section ${selectedChild.section}`
                      : session.school.name}
              </Text>
            </View>
            <Pressable
              onPress={() =>
                isStaffOrTeacherRole ? setTeacherScreen("tasks") : setActiveScreen("notices")
              }
              style={[styles.bellBtn, { backgroundColor: subCard, borderColor: border }]}
            >
              <Text style={{ fontSize: 16 }}>🔔</Text>
            </Pressable>
          </View>
        )}
      </View>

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
          <View style={[styles.card, { backgroundColor: card, alignItems: "center", paddingVertical: 32 }]}>
            <ActivityIndicator color="#6D28D9" />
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

      {/* Role-Based Bottom 5-Item Navigation Bar */}
      {isStaffOrTeacherRole ? (
        <View style={[styles.tabBar, { backgroundColor: card, borderTopColor: border }]}>
          <Pressable onPress={() => setTeacherScreen("home")} style={styles.tabItem}>
            <Text style={styles.tabIcon}>🏠</Text>
            <Text style={[styles.tabLabel, { color: teacherScreen === "home" ? "#6D28D9" : textMuted }]}>
              {tMobile(locale, "tabs.home")}
            </Text>
          </Pressable>
          <Pressable onPress={() => setTeacherScreen("classes")} style={styles.tabItem}>
            <Text style={styles.tabIcon}>🏫</Text>
            <Text style={[styles.tabLabel, { color: teacherScreen === "classes" ? "#6D28D9" : textMuted }]}>
              Classes
            </Text>
          </Pressable>
          <Pressable onPress={() => setTeacherScreen("home")} style={styles.centerFab}>
            <Text style={styles.centerFabIcon}>⊞</Text>
          </Pressable>
          <Pressable onPress={() => setTeacherScreen("timetable")} style={styles.tabItem}>
            <Text style={styles.tabIcon}>🗓️</Text>
            <Text style={[styles.tabLabel, { color: teacherScreen === "timetable" ? "#6D28D9" : textMuted }]}>
              Timetable
            </Text>
          </Pressable>
          <Pressable onPress={() => setTeacherScreen("profile")} style={styles.tabItem}>
            <Text style={styles.tabIcon}>👤</Text>
            <Text style={[styles.tabLabel, { color: teacherScreen === "profile" ? "#6D28D9" : textMuted }]}>
              Profile
            </Text>
          </Pressable>
        </View>
      ) : isParentRole ? (
        <View style={[styles.tabBar, { backgroundColor: card, borderTopColor: border }]}>
          <Pressable onPress={() => setActiveScreen("home")} style={styles.tabItem}>
            <Text style={styles.tabIcon}>🏠</Text>
            <Text style={[styles.tabLabel, { color: activeScreen === "home" ? "#6366F1" : textMuted }]}>
              {tMobile(locale, "tabs.home")}
            </Text>
          </Pressable>
          <Pressable onPress={() => setActiveScreen("children")} style={styles.tabItem}>
            <Text style={styles.tabIcon}>👨‍👩‍👧</Text>
            <Text style={[styles.tabLabel, { color: activeScreen === "children" ? "#6366F1" : textMuted }]}>
              Children
            </Text>
          </Pressable>
          <Pressable onPress={() => setActiveScreen("fees")} style={styles.tabItem}>
            <Text style={styles.tabIcon}>💳</Text>
            <Text style={[styles.tabLabel, { color: activeScreen === "fees" ? "#6366F1" : textMuted }]}>
              {tMobile(locale, "tabs.fees")}
            </Text>
          </Pressable>
          <Pressable onPress={() => setActiveScreen("notices")} style={styles.tabItem}>
            <Text style={styles.tabIcon}>🔔</Text>
            <Text style={[styles.tabLabel, { color: activeScreen === "notices" ? "#6366F1" : textMuted }]}>
              Updates
            </Text>
          </Pressable>
          <Pressable onPress={() => setActiveScreen("profile")} style={styles.tabItem}>
            <Text style={styles.tabIcon}>👤</Text>
            <Text style={[styles.tabLabel, { color: activeScreen === "profile" ? "#6366F1" : textMuted }]}>
              Profile
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.tabBar, { backgroundColor: card, borderTopColor: border }]}>
        <Pressable onPress={() => setActiveScreen("home")} style={styles.tabItem}>
          <Text style={styles.tabIcon}>🏠</Text>
          <Text
            style={[
              styles.tabLabel,
              { color: activeScreen === "home" ? "#6D28D9" : textMuted },
            ]}
          >
            {tMobile(locale, "tabs.home")}
          </Text>
        </Pressable>

        <Pressable onPress={() => setActiveScreen("academics")} style={styles.tabItem}>
          <Text style={styles.tabIcon}>📖</Text>
          <Text
            style={[
              styles.tabLabel,
              { color: activeScreen === "academics" ? "#6D28D9" : textMuted },
            ]}
          >
            Academics
          </Text>
        </Pressable>

        <Pressable onPress={() => setActiveScreen("home")} style={styles.centerFab}>
          <Text style={styles.centerFabIcon}>⊞</Text>
        </Pressable>

        <Pressable onPress={() => setActiveScreen("fees")} style={styles.tabItem}>
          <Text style={styles.tabIcon}>💳</Text>
          <Text
            style={[
              styles.tabLabel,
              { color: activeScreen === "fees" ? "#6D28D9" : textMuted },
            ]}
          >
            {tMobile(locale, "tabs.fees")}
          </Text>
        </Pressable>

        <Pressable onPress={() => setActiveScreen("profile")} style={styles.tabItem}>
          <Text style={styles.tabIcon}>👤</Text>
          <Text
            style={[
              styles.tabLabel,
              { color: activeScreen === "profile" ? "#6D28D9" : textMuted },
            ]}
          >
            Profile
          </Text>
        </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingVertical: 12 },
  homeHeaderRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#6D28D9",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#FFFFFF", fontSize: 16, fontWeight: "900" },
  greetingText: { fontSize: 15, fontWeight: "800" },
  headerMeta: { fontSize: 11.5, fontWeight: "600", marginTop: 1 },
  bellBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  subHeaderRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  backBtn: { paddingVertical: 4, paddingRight: 8 },
  backBtnText: { fontSize: 20, fontWeight: "800" },
  subHeaderTitle: { fontSize: 17, fontWeight: "800" },
  body: { padding: 14, flexGrow: 1 },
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
  centerFab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#6D28D9",
    alignItems: "center",
    justifyContent: "center",
    marginTop: -12,
    shadowColor: "#6D28D9",
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  centerFabIcon: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
});
