import React, { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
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
          icon: <FileSpreadsheet size={24} color={tokens.primary} />,
          onPress: () => router.push("/(driver)/teacher-schedule?tab=daily" as Href),
        },
        {
          key: "syllabus",
          label: t("teacher.toolSyllabus"),
          icon: <BookOpen size={24} color={tokens.electricBlue} />,
          onPress: () => router.push("/(driver)/teacher-subjects" as Href),
        },
        {
          key: "questionBank",
          label: t("teacher.toolQuestionBank"),
          icon: <Layers size={24} color={tokens.warning} />,
          onPress: () => router.push("/(driver)/teacher-question-bank" as Href),
        },
        {
          key: "gradeResult",
          label: t("teacher.toolGradeResult"),
          icon: <Award size={24} color={tokens.success} />,
          onPress: () => router.push("/(driver)/teacher-marks?tab=official" as Href),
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
          icon: <ClipboardCheck size={24} color={tokens.pink} />,
          onPress: () => router.push("/(driver)/teacher-marks?tab=mock" as Href),
        },
        {
          key: "performance",
          label: t("teacher.toolPerformance"),
          icon: <BarChart3 size={24} color={tokens.electricBlue} />,
          onPress: () => router.push("/(driver)/teacher-marks?tab=mock" as Href),
        },
        {
          key: "reports",
          label: t("teacher.toolReports"),
          icon: <FileText size={24} color={tokens.primary} />,
          onPress: () => router.push("/(driver)/teacher-attendance-reports" as Href),
        },
        {
          key: "notes",
          label: t("teacher.toolNotes"),
          icon: <BookMarked size={24} color={tokens.blueTintText} />,
          onPress: () => router.push("/(driver)/teacher-students" as Href),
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
          icon: <Megaphone size={24} color={tokens.primary} />,
          onPress: () => router.push("/(driver)/teacher-messages?tab=notices" as Href),
        },
        {
          key: "notice",
          label: t("teacher.toolNotice"),
          icon: <FileText size={24} color={tokens.teal} />,
          onPress: () => router.push("/(driver)/teacher-messages?tab=notices" as Href),
        },
        {
          key: "circulars",
          label: t("teacher.toolCirculars"),
          icon: <ClipboardCheck size={24} color={tokens.warning} />,
          onPress: () => router.push("/(driver)/teacher-messages?tab=notifications" as Href),
        },
        {
          key: "event",
          label: t("teacher.toolEvent"),
          icon: <Calendar size={24} color={tokens.pink} />,
          onPress: () => router.push("/(driver)/teacher-messages?tab=events" as Href),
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
          icon: <CalendarCheck size={24} color={tokens.electricBlue} />,
          onPress: () => router.push("/(driver)/teacher-academics?tab=studentLeaves" as Href),
        },
        {
          key: "myLeave",
          label: t("teacher.toolMyLeave"),
          icon: <Clock size={24} color={tokens.primary} />,
          onPress: () => router.push("/(driver)/teacher-academics?tab=myLeave" as Href),
        },
        {
          key: "dutyRoster",
          label: t("teacher.toolDutyRoster"),
          icon: <BadgeCheck size={24} color={tokens.success} />,
          onPress: () => router.push("/(driver)/teacher-schedule?tab=weekly" as Href),
        },
        {
          key: "staffDirectory",
          label: t("teacher.toolStaffDirectory"),
          icon: <Users size={24} color={tokens.blueTintText} />,
          onPress: () => router.push("/(driver)/settings" as Href),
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
          icon: <Library size={24} color={tokens.primary} />,
          onPress: () => router.push("/(driver)/teacher-resources" as Href),
        },
        {
          key: "documents",
          label: t("teacher.toolDocuments"),
          icon: <FolderOpen size={24} color={tokens.warning} />,
          onPress: () => router.push("/(driver)/teacher-marks?tab=papers" as Href),
        },
        {
          key: "helps",
          label: t("teacher.toolHelps"),
          icon: <Headphones size={24} color={tokens.electricBlue} />,
          onPress: () => setSupportOpen(true),
        },
        {
          key: "settings",
          label: t("teacher.toolSettings"),
          icon: <Settings size={24} color={tokens.primary} />,
          onPress: () => router.push("/(driver)/settings" as Href),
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
                    style={[
                      styles.toolTile,
                      {
                        backgroundColor: tokens.tileBg,
                        borderColor: tokens.tileBorder,
                      },
                    ]}
                  >
                    {tool.icon}
                    <Text
                      style={[styles.toolLabel, { color: tokens.textPrimary }]}
                      numberOfLines={2}
                    >
                      {tool.label}
                    </Text>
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
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 22,
    elevation: 4,
  },
  catHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  catTitle: { fontSize: 15, fontWeight: "800" },
  toolsGrid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  toolCell: { width: "25%", padding: 4 },
  toolTile: {
    minHeight: 82,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 6,
  },
  toolLabel: {
    fontSize: 11.5,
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
