import React, { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Award,
  BadgeCheck,
  BarChart3,
  BookMarked,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarCheck,
  Clock,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  Headphones,
  Layers,
  LayoutGrid,
  Library,
  Megaphone,
  MessageSquare,
  Settings,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
} from "@scholonix/mobile-shared";
import {
  AnimatedScaleTile,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  StatusBadge,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

interface ToolTileDef {
  key: string;
  label: string;
  gradient: readonly [string, string];
  icon: React.ReactNode;
  onPress: () => void;
}

export default function TeacherMoreScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [supportOpen, setSupportOpen] = useState(false);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketDesc, setTicketDesc] = useState("");
  const [ticketBusy, setTicketBusy] = useState(false);
  const [ticketBanner, setTicketBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const supportQuery = useQuery({
    queryKey: ["teacher-support-tickets", token],
    enabled: Boolean(token && supportOpen && staffMode === "TEACHER"),
    queryFn: () => getClient().getSupportTickets(),
  });

  if (staffMode !== "TEACHER") return null;

  const handleSubmitTicket = async () => {
    const sub = ticketSubject.trim();
    const desc = ticketDesc.trim();
    if (sub.length < 3 || desc.length < 8) {
      setTicketBanner({ ok: false, text: "Enter a clear subject and description (min 8 chars)." });
      return;
    }
    setTicketBusy(true);
    setTicketBanner(null);
    try {
      await getClient().postSupportAction({
        action: "CREATE_TICKET",
        category: "TEACHER_PORTAL",
        subject: sub,
        description: desc,
        priority: "MEDIUM",
      });
      setTicketSubject("");
      setTicketDesc("");
      setTicketBanner({ ok: true, text: "Support ticket submitted to school administration." });
      await queryClient.invalidateQueries({ queryKey: ["teacher-support-tickets"] });
    } catch (err) {
      setTicketBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setTicketBusy(false);
    }
  };

  const categories: Array<{
    key: string;
    title: string;
    headerIcon: React.ReactNode;
    tools: ToolTileDef[];
  }> = [
    {
      key: "academic",
      title: t("teacher.catAcademic"),
      headerIcon: <GraduationCap size={19} color={tokens.primary} />,
      tools: [
        {
          key: "lessonPlan",
          label: t("teacher.toolLessonPlan"),
          gradient: tokens.tileGradients.attendance,
          icon: <FileSpreadsheet size={22} color={tokens.tileIcons.attendance} />,
          onPress: () => router.push("/(driver)/teacher-lesson-plans" as Href),
        },
        {
          key: "syllabus",
          label: t("teacher.toolSyllabus"),
          gradient: tokens.tileGradients.results,
          icon: <BookOpen size={22} color={tokens.tileIcons.results} />,
          onPress: () => router.push("/(driver)/teacher-syllabus" as Href),
        },
        {
          key: "questionBank",
          label: t("teacher.toolQuestionBank"),
          gradient: tokens.tileGradients.fees,
          icon: <Layers size={22} color={tokens.tileIcons.fees} />,
          onPress: () => router.push("/(driver)/teacher-question-bank" as Href),
        },
        {
          key: "gradeResult",
          label: t("teacher.toolGradeResult"),
          gradient: tokens.tileGradients.transport,
          icon: <Award size={22} color={tokens.tileIcons.transport} />,
          onPress: () => router.push("/(driver)/teacher-grade-result" as Href),
        },
      ],
    },
    {
      key: "assessment",
      title: t("teacher.catStudentAssessment"),
      headerIcon: <Users size={19} color={tokens.primary} />,
      tools: [
        {
          key: "assessment",
          label: t("teacher.toolAssessment"),
          gradient: tokens.tileGradients.notices,
          icon: <ClipboardCheck size={22} color={tokens.tileIcons.notices} />,
          onPress: () => router.push("/(driver)/teacher-assessments" as Href),
        },
        {
          key: "performance",
          label: t("teacher.toolPerformance"),
          gradient: tokens.tileGradients.events,
          icon: <BarChart3 size={22} color={tokens.tileIcons.events} />,
          onPress: () => router.push("/(driver)/teacher-performance" as Href),
        },
        {
          key: "reports",
          label: t("teacher.toolReports"),
          gradient: tokens.tileGradients.homework,
          icon: <FileText size={22} color={tokens.tileIcons.homework} />,
          onPress: () => router.push("/(driver)/teacher-reports" as Href),
        },
        {
          key: "notes",
          label: t("teacher.toolNotes"),
          gradient: tokens.tileGradients.study,
          icon: <BookMarked size={22} color={tokens.tileIcons.study} />,
          onPress: () => router.push("/(driver)/teacher-student-notes" as Href),
        },
      ],
    },
    {
      key: "communication",
      title: t("teacher.catCommunication"),
      headerIcon: <MessageSquare size={19} color={tokens.primary} />,
      tools: [
        {
          key: "announcement",
          label: t("teacher.toolAnnouncement"),
          gradient: tokens.tileGradients.attendance,
          icon: <Megaphone size={22} color={tokens.tileIcons.attendance} />,
          onPress: () => router.push("/(driver)/teacher-messages?tab=notices" as Href),
        },
        {
          key: "notice",
          label: t("teacher.toolNotice"),
          gradient: tokens.tileGradients.transport,
          icon: <FileText size={22} color={tokens.tileIcons.transport} />,
          onPress: () => router.push("/(driver)/teacher-notice-board" as Href),
        },
        {
          key: "circulars",
          label: t("teacher.toolCirculars"),
          gradient: tokens.tileGradients.fees,
          icon: <ClipboardCheck size={22} color={tokens.tileIcons.fees} />,
          onPress: () => router.push("/(driver)/teacher-circulars" as Href),
        },
        {
          key: "event",
          label: t("teacher.toolEvent"),
          gradient: tokens.tileGradients.notices,
          icon: <Calendar size={22} color={tokens.tileIcons.notices} />,
          onPress: () => router.push("/(driver)/teacher-calendar-events" as Href),
        },
      ],
    },
    {
      key: "administrative",
      title: t("teacher.catAdministrative"),
      headerIcon: <Briefcase size={19} color={tokens.primary} />,
      tools: [
        {
          key: "leaveApplication",
          label: t("teacher.toolLeaveApplication"),
          gradient: tokens.tileGradients.results,
          icon: <CalendarCheck size={22} color={tokens.tileIcons.results} />,
          onPress: () => router.push("/(driver)/teacher-academics?tab=studentLeaves" as Href),
        },
        {
          key: "myLeave",
          label: t("teacher.toolMyLeave"),
          gradient: tokens.tileGradients.homework,
          icon: <Clock size={22} color={tokens.tileIcons.homework} />,
          onPress: () => router.push("/(driver)/teacher-leave" as Href),
        },
        {
          key: "dutyRoster",
          label: t("teacher.toolDutyRoster"),
          gradient: tokens.tileGradients.transport,
          icon: <BadgeCheck size={22} color={tokens.tileIcons.transport} />,
          onPress: () => router.push("/(driver)/teacher-duty-roster" as Href),
        },
        {
          key: "staffDirectory",
          label: t("teacher.toolStaffDirectory"),
          gradient: tokens.tileGradients.events,
          icon: <Users size={22} color={tokens.tileIcons.events} />,
          onPress: () => router.push("/(driver)/teacher-staff-directory" as Href),
        },
      ],
    },
    {
      key: "resourcesSupport",
      title: t("teacher.catResourcesSupport"),
      headerIcon: <Layers size={19} color={tokens.primary} />,
      tools: [
        {
          key: "library",
          label: t("teacher.toolLibrary"),
          gradient: tokens.tileGradients.study,
          icon: <Library size={22} color={tokens.tileIcons.study} />,
          onPress: () => router.push("/(driver)/teacher-library" as Href),
        },
        {
          key: "documents",
          label: t("teacher.toolDocuments"),
          gradient: tokens.tileGradients.fees,
          icon: <FolderOpen size={22} color={tokens.tileIcons.fees} />,
          onPress: () => router.push("/(driver)/teacher-documents" as Href),
        },
        {
          key: "helps",
          label: t("teacher.toolHelps"),
          gradient: tokens.tileGradients.events,
          icon: <Headphones size={22} color={tokens.tileIcons.events} />,
          onPress: () => router.push("/(driver)/teacher-help-support" as Href),
        },
        {
          key: "settings",
          label: t("teacher.toolSettings"),
          gradient: tokens.tileGradients.attendance,
          icon: <Settings size={22} color={tokens.tileIcons.attendance} />,
          onPress: () => router.push("/(driver)/teacher-app-settings" as Href),
        },
      ],
    },
  ];

  const hero = (
    <TeacherPageHeroHeader
      title={t("teacher.moreTitle")}
      subtitle={t("teacher.moreSubtitle")}
      icon={<LayoutGrid size={22} color="#FFFFFF" />}
      onBack={() => router.replace("/(driver)/teacher-home" as Href)}
    />
  );

  return (
    <ScreenScaffold hero={hero} overlapOffset={-16}>
      {categories.map((cat, idx) => (
        <StaggeredSection key={cat.key} index={idx}>
          <View
            style={[
              styles.categoryCard,
              {
                backgroundColor: tokens.surfaceCard,
                borderColor: tokens.surfaceBorder,
              },
            ]}
          >
            <View style={styles.catHeader}>
              {cat.headerIcon}
              <Text style={[styles.catTitle, { color: tokens.textPrimary }]}>{cat.title}</Text>
            </View>

            <View style={styles.toolsGrid}>
              {cat.tools.map((tool) => (
                <View key={tool.key} style={styles.toolCell}>
                  <AnimatedScaleTile
                    onPress={tool.onPress}
                    accessibilityLabel={tool.label}
                  >
                    <LinearGradient
                      colors={tool.gradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 0.9, y: 1 }}
                      style={[
                        styles.toolTile,
                        { borderColor: tokens.tileBorder },
                      ]}
                    >
                      {tool.icon}
                      <Text
                        style={[styles.toolLabel, { color: tokens.textPrimary }]}
                        numberOfLines={2}
                      >
                        {tool.label}
                      </Text>
                    </LinearGradient>
                  </AnimatedScaleTile>
                </View>
              ))}
            </View>
          </View>
        </StaggeredSection>
      ))}

      {/* Help & Support Ticket Modal */}
      <Modal
        visible={supportOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSupportOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={styles.catHeader}>
                <Headphones size={18} color={tokens.primary} />
                <Text style={[styles.catTitle, { color: tokens.textPrimary }]}>
                  {t("campus.supportTitle")}
                </Text>
              </View>
              <Pressable onPress={() => setSupportOpen(false)} accessibilityRole="button">
                <X size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10 }}>
              <TextInput
                value={ticketSubject}
                onChangeText={setTicketSubject}
                placeholder={t("campus.ticketSubject")}
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.surfaceCard,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />
              <TextInput
                value={ticketDesc}
                onChangeText={setTicketDesc}
                placeholder={t("campus.ticketDescription")}
                placeholderTextColor={tokens.textMuted}
                multiline
                style={[
                  styles.input,
                  {
                    minHeight: 80,
                    textAlignVertical: "top",
                    backgroundColor: tokens.surfaceCard,
                    borderColor: tokens.surfaceBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />

              {ticketBanner ? (
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: ticketBanner.ok ? tokens.successTintText : "#DC2626",
                  }}
                >
                  {ticketBanner.text}
                </Text>
              ) : null}

              <PrimaryButton
                label={t("campus.createTicket")}
                onPress={() => void handleSubmitTicket()}
                loading={ticketBusy}
              />

              {(supportQuery.data?.tickets ?? []).slice(0, 5).map((tk) => (
                <View
                  key={tk.ticketCode}
                  style={[styles.ticketRow, { borderTopColor: tokens.surfaceBorder }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.toolLabel, { color: tokens.textPrimary, textAlign: "left" }]}>
                      {tk.subject}
                    </Text>
                    <Text style={{ fontSize: 11, color: tokens.textMuted }}>{tk.ticketCode}</Text>
                  </View>
                  <StatusBadge
                    label={tk.status}
                    tone={tk.status === "RESOLVED" ? "success" : "info"}
                  />
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  categoryCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  catHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  catTitle: { fontSize: 15, fontWeight: "800" },
  toolsGrid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  toolCell: { width: "25%", padding: 4 },
  toolTile: {
    minHeight: 74,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 11,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  toolLabel: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.52)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  input: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  ticketRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
  },
});
