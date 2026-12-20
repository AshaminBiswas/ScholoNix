import React, { useEffect, useMemo, useState } from "react";
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  MessageSquare,
  Phone,
  Search,
  UserSearch,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
  type TeacherRosterStudentItem,
} from "@scholonix/mobile-shared";
import { configureSmoothLayout } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type RemarkKind = "REMARK" | "TASK" | "ACHIEVEMENT";
type StatusFilter = "ALL" | "PRESENT" | "ABSENT" | "LATE";

const REMARK_KINDS: RemarkKind[] = ["REMARK", "TASK", "ACHIEVEMENT"];
const PAGE_SIZE = 10;

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function initialsOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? "")
      .join("")
      .toUpperCase() || "ST"
  );
}

function getVisiblePages(current: number, total: number): Array<number | "..."> {
  if (total <= 5) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | "..."> = [1];
  if (current > 3) pages.push("...");
  for (let p = Math.max(2, current - 1); p <= Math.min(total - 1, current + 1); p += 1) {
    pages.push(p);
  }
  if (current < total - 2) pages.push("...");
  pages.push(total);
  return pages;
}

export default function TeacherStudentsScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const sendTeacherAction = useDriverStore((s) => s.sendTeacherAction);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeClassChip, setActiveClassChip] = useState<string>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Filter Bottom Sheet State
  const [filterOpen, setFilterOpen] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState({
    grade: "ALL",
    section: "ALL",
    status: "ALL" as StatusFilter,
    sort: "roll" as "roll" | "name",
  });
  const [draftFilters, setDraftFilters] = useState(appliedFilters);

  // Student Detail & Remark Modal
  const [selectedStudent, setSelectedStudent] = useState<TeacherRosterStudentItem | null>(null);
  const [remarkTarget, setRemarkTarget] = useState<TeacherRosterStudentItem | null>(null);
  const [remarkKind, setRemarkKind] = useState<RemarkKind>("REMARK");
  const [remarkTitle, setRemarkTitle] = useState("");
  const [remarkBody, setRemarkBody] = useState("");
  const [savingRemark, setSavingRemark] = useState(false);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!toastMsg) return;
    const id = setTimeout(() => setToastMsg(null), 2400);
    return () => clearTimeout(id);
  }, [toastMsg]);

  const portal = portalQuery.data;
  const roster = useMemo(() => portal?.rosterStudents ?? [], [portal?.rosterStudents]);

  // Lookup today's attendance status per student when marked
  const todayStatusByStudentId = useMemo(() => {
    const map = new Map<string, "PRESENT" | "ABSENT" | "LATE">();
    for (const sess of portal?.todayAttendanceSessions ?? []) {
      if (!sess.statusByStudentId) continue;
      for (const [stuId, st] of Object.entries(sess.statusByStudentId)) {
        if (st === "PRESENT" || st === "ABSENT" || st === "LATE") {
          map.set(stuId, st);
        }
      }
    }
    return map;
  }, [portal?.todayAttendanceSessions]);

  const classChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const stu of roster) {
      const lbl = `${stu.className} – ${stu.sectionName}`;
      counts.set(lbl, (counts.get(lbl) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([label, count]) => ({ label, count }));
  }, [roster]);

  const gradeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const stu of roster) set.add(stu.className);
    return Array.from(set);
  }, [roster]);

  const sectionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const stu of roster) set.add(stu.sectionName);
    return Array.from(set);
  }, [roster]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = roster.filter((stu) => {
      const classLabel = `${stu.className} – ${stu.sectionName}`;
      const todayStatus = todayStatusByStudentId.get(stu.studentId);
      if (activeClassChip !== "ALL" && classLabel !== activeClassChip) return false;
      if (appliedFilters.grade !== "ALL" && stu.className !== appliedFilters.grade) return false;
      if (appliedFilters.section !== "ALL" && stu.sectionName !== appliedFilters.section) return false;
      if (appliedFilters.status !== "ALL") {
        if (appliedFilters.status === "PRESENT") {
          if (todayStatus === "ABSENT" || todayStatus === "LATE") return false;
        } else if (todayStatus !== appliedFilters.status) {
          return false;
        }
      }
      if (!q) return true;
      return (
        stu.studentName.toLowerCase().includes(q) ||
        stu.admissionNumber.toLowerCase().includes(q) ||
        (stu.rollNumber ?? "").toLowerCase().includes(q) ||
        classLabel.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (appliedFilters.sort === "name") {
        return a.studentName.localeCompare(b.studentName);
      }
      return (a.rollNumber ?? a.admissionNumber).localeCompare(b.rollNumber ?? b.admissionNumber);
    });
  }, [activeClassChip, appliedFilters, roster, searchQuery, todayStatusByStudentId]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedStudents = filteredStudents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const hasFilters =
    appliedFilters.grade !== "ALL" ||
    appliedFilters.section !== "ALL" ||
    appliedFilters.status !== "ALL" ||
    appliedFilters.sort !== "roll";
  const pageSequence = getVisiblePages(safePage, totalPages);

  const resetAll = () => {
    configureSmoothLayout();
    setSearchQuery("");
    setActiveClassChip("ALL");
    const empty = {
      grade: "ALL",
      section: "ALL",
      status: "ALL" as StatusFilter,
      sort: "roll" as const,
    };
    setAppliedFilters(empty);
    setDraftFilters(empty);
    setCurrentPage(1);
  };

  const handleCallGuardian = (stu: TeacherRosterStudentItem) => {
    if (!stu.guardianPhone) {
      setToastMsg(`${stu.studentName}: Guardian phone number not available.`);
      return;
    }
    setToastMsg(`Calling ${stu.guardianName || stu.studentName}...`);
    void Linking.openURL(`tel:${stu.guardianPhone}`).catch(() => {
      setToastMsg(`Dial ${stu.guardianPhone}`);
    });
  };

  const handleSaveRemark = async () => {
    if (!remarkTarget || remarkBody.trim().length < 3) return;
    setSavingRemark(true);
    try {
      await sendTeacherAction(
        {
          action: "ADD_STUDENT_REMARK",
          studentId: remarkTarget.studentId,
          kind: remarkKind,
          title: remarkTitle.trim() || null,
          body: remarkBody.trim(),
        },
        false,
      );
      setRemarkTarget(null);
      setRemarkTitle("");
      setRemarkBody("");
      setToastMsg(t("teacher.remarkSavedMsg"));
      await queryClient.invalidateQueries({ queryKey: ["teacher-portal"] });
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : t("common.retry"));
    } finally {
      setSavingRemark(false);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const accents = [
    { bar: tokens.primary, bg: tokens.lavenderBg, fg: tokens.primary },
    { bar: tokens.electricBlue, bg: tokens.blueTintBg, fg: tokens.electricBlue },
    { bar: tokens.warning, bg: tokens.warningTintBg, fg: tokens.warning },
    { bar: tokens.pink, bg: tokens.pinkTintBg, fg: tokens.pink },
  ] as const;

  const hero = (
    <TeacherPageHeroHeader
      title={t("teacher.studentsTitle")}
      icon={<Users size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={0}
      refreshing={portalQuery.isRefetching}
      onRefresh={() => void portalQuery.refetch()}
    >
      <OfflineBanner />
      {portalQuery.isError ? (
        <ErrorBanner
          message={portalQuery.error instanceof Error ? portalQuery.error.message : t("common.retry")}
          onRetry={() => void portalQuery.refetch()}
        />
      ) : null}

      {/* Search & Filter Row */}
      <StaggeredSection index={0}>
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchOuter,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={[styles.searchInner, { backgroundColor: tokens.lavenderBg }]}>
              <Search size={18} color={tokens.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={(val) => {
                  setSearchQuery(val);
                  setCurrentPage(1);
                }}
                placeholder={t("teacher.searchStudentsPlaceholder")}
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
              />
              {searchQuery.length > 0 ? (
                <Pressable
                  onPress={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  accessibilityLabel="Clear search"
                  style={webNoOutline}
                >
                  <X size={16} color={tokens.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>

          <AnimatedScaleTile
            onPress={() => {
              setDraftFilters(appliedFilters);
              setFilterOpen(true);
            }}
            accessibilityLabel={t("teacher.filterStudents")}
            style={[
              styles.filterBtn,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <Filter size={20} color={tokens.primary} />
            {hasFilters ? <View style={[styles.pinkDot, { backgroundColor: tokens.pink }]} /> : null}
          </AnimatedScaleTile>
        </View>
      </StaggeredSection>

      {/* Class Filter Chips */}
      <StaggeredSection index={1}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          <AnimatedScaleTile
            onPress={() => {
              configureSmoothLayout();
              setActiveClassChip("ALL");
              setCurrentPage(1);
            }}
          >
            {activeClassChip === "ALL" ? (
              <LinearGradient
                colors={[tokens.deepPurple, tokens.electricBlue]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.classChipGrad}
              >
                <Text style={styles.classChipTextActive}>{t("teacher.allStudentsChip")}</Text>
              </LinearGradient>
            ) : (
              <View
                style={[
                  styles.classChip,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.surfaceBorder,
                  },
                ]}
              >
                <Text style={[styles.classChipText, { color: tokens.textPrimary }]}>
                  {t("teacher.allStudentsChip")}
                </Text>
              </View>
            )}
          </AnimatedScaleTile>

          {classChips.map((chip) => {
            const active = activeClassChip === chip.label;
            const formattedLabel = /^class\b/i.test(chip.label)
              ? `${chip.label} (${chip.count})`
              : `Class ${chip.label} (${chip.count})`;
            return (
              <AnimatedScaleTile
                key={chip.label}
                onPress={() => {
                  configureSmoothLayout();
                  setActiveClassChip(chip.label);
                  setCurrentPage(1);
                }}
              >
                {active ? (
                  <LinearGradient
                    colors={[tokens.deepPurple, tokens.electricBlue]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.classChipGrad}
                  >
                    <Text style={styles.classChipTextActive}>{formattedLabel}</Text>
                  </LinearGradient>
                ) : (
                  <View
                    style={[
                      styles.classChip,
                      {
                        backgroundColor: tokens.surfaceElevated,
                        borderColor: tokens.surfaceBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.classChipText, { color: tokens.textPrimary }]}>
                      {formattedLabel}
                    </Text>
                  </View>
                )}
              </AnimatedScaleTile>
            );
          })}
        </ScrollView>
      </StaggeredSection>

      {/* Active Filter Summary Chips (when filter sheet selections applied) */}
      {hasFilters ? (
        <View style={styles.wrapChips}>
          {appliedFilters.grade !== "ALL" ? (
            <View style={[styles.activeTag, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                {appliedFilters.grade}
              </Text>
            </View>
          ) : null}
          {appliedFilters.section !== "ALL" ? (
            <View style={[styles.activeTag, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                Section {appliedFilters.section}
              </Text>
            </View>
          ) : null}
          {appliedFilters.status !== "ALL" ? (
            <View style={[styles.activeTag, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                {appliedFilters.status === "PRESENT" ? "Active / Present" : appliedFilters.status}
              </Text>
            </View>
          ) : null}
          {appliedFilters.sort === "name" ? (
            <View style={[styles.activeTag, { backgroundColor: tokens.blueTintBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.blueTintText }}>
                Sorted A–Z
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {toastMsg ? (
        <View style={[styles.toastBanner, { backgroundColor: tokens.successTintBg }]}>
          <CheckCircle2 size={15} color={tokens.successTintText} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.successTintText, flex: 1 }}>
            {toastMsg}
          </Text>
        </View>
      ) : null}

      {/* Students List */}
      {pagedStudents.length === 0 && !portalQuery.isLoading ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={[styles.emptyIconCircle, { backgroundColor: tokens.lavenderBg }]}>
            <UserSearch size={24} color={tokens.primary} />
          </View>
          <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
            No students found
          </Text>
          <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
            Try changing your search or filters.
          </Text>
          <Pressable
            onPress={resetAll}
            style={[styles.resetPillBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
              {t("teacher.clearFilters")}
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {pagedStudents.map((stu, idx) => {
            const theme = accents[idx % accents.length]!;
            const todayStatus = todayStatusByStudentId.get(stu.studentId);
            const badgeLabel =
              todayStatus === "ABSENT"
                ? "Absent"
                : todayStatus === "LATE"
                  ? "Late"
                  : "Active";
            const badgeBg =
              todayStatus === "ABSENT"
                ? tokens.pinkTintBg
                : todayStatus === "LATE"
                  ? tokens.warningTintBg
                  : tokens.successTintBg;
            const badgeFg =
              todayStatus === "ABSENT"
                ? tokens.pinkTintText
                : todayStatus === "LATE"
                  ? tokens.warningTintText
                  : tokens.successTintText;

            return (
              <StaggeredSection key={stu.studentId} index={idx}>
                <AnimatedScaleTile
                  onPress={() => setSelectedStudent(stu)}
                  style={[
                    styles.studentCard,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={styles.studentLeft}>
                    <View style={[styles.accentBar, { backgroundColor: theme.bar }]} />
                    <View style={[styles.avatarCircle, { backgroundColor: theme.bg }]}>
                      <Text style={{ fontSize: 13, fontWeight: "800", color: theme.fg }}>
                        {initialsOf(stu.studentName)}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.studentName, { color: tokens.textPrimary }]} numberOfLines={1}>
                        {stu.studentName}
                      </Text>
                      <Text style={[styles.studentMeta, { color: tokens.textMuted }]} numberOfLines={1}>
                        Roll No: {stu.rollNumber || stu.admissionNumber} | Class: {stu.className} –{" "}
                        {stu.sectionName}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.studentRight}>
                    <View style={[styles.activePill, { backgroundColor: badgeBg }]}>
                      <Text style={{ fontSize: 10.5, fontWeight: "700", color: badgeFg }}>
                        {badgeLabel}
                      </Text>
                    </View>

                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        handleCallGuardian(stu);
                      }}
                      accessibilityLabel={`Call ${stu.studentName} guardian`}
                      style={[
                        styles.miniCircle,
                        webNoOutline,
                        {
                          backgroundColor: tokens.lavenderBg,
                          opacity: stu.guardianPhone ? 1 : 0.55,
                        },
                      ]}
                    >
                      <Phone size={14} color={tokens.primary} />
                    </Pressable>

                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        setRemarkTarget(stu);
                      }}
                      accessibilityLabel={`Add remark for ${stu.studentName}`}
                      style={[
                        styles.miniCircle,
                        webNoOutline,
                        { backgroundColor: tokens.blueTintBg },
                      ]}
                    >
                      <MessageSquare size={14} color={tokens.electricBlue} />
                    </Pressable>

                    <ChevronRight size={17} color={tokens.textMuted} />
                  </View>
                </AnimatedScaleTile>
              </StaggeredSection>
            );
          })}
        </View>
      )}

      {/* Pagination Row */}
      {filteredStudents.length > 0 ? (
        <View style={styles.paginationRow}>
          <Text style={{ fontSize: 12, fontWeight: "500", color: tokens.textMuted }}>
            Showing {(safePage - 1) * PAGE_SIZE + 1} –{" "}
            {Math.min(safePage * PAGE_SIZE, filteredStudents.length)} of {filteredStudents.length}{" "}
            students
          </Text>
          <View style={styles.pageBtnsRow}>
            <Pressable
              disabled={safePage <= 1}
              onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
              accessibilityLabel="Previous page"
              style={[
                styles.pageBtn,
                webNoOutline,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.surfaceBorder,
                  opacity: safePage <= 1 ? 0.45 : 1,
                },
              ]}
            >
              <ChevronLeft size={15} color={tokens.textPrimary} />
            </Pressable>

            {pageSequence.map((entry, idx) =>
              entry === "..." ? (
                <Text
                  key={`ellipsis-${idx}`}
                  style={{ paddingHorizontal: 3, fontSize: 12, color: tokens.textMuted }}
                >
                  ...
                </Text>
              ) : (
                <Pressable
                  key={entry}
                  onPress={() => setCurrentPage(entry)}
                  style={[
                    styles.pageBtn,
                    webNoOutline,
                    {
                      backgroundColor: entry === safePage ? tokens.deepPurple : tokens.surfaceElevated,
                      borderColor: entry === safePage ? tokens.deepPurple : tokens.surfaceBorder,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: entry === safePage ? "#FFFFFF" : tokens.textPrimary,
                    }}
                  >
                    {entry}
                  </Text>
                </Pressable>
              ),
            )}

            <Pressable
              disabled={safePage >= totalPages}
              onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              accessibilityLabel="Next page"
              style={[
                styles.pageBtn,
                webNoOutline,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.surfaceBorder,
                  opacity: safePage >= totalPages ? 0.45 : 1,
                },
              ]}
            >
              <ChevronRight size={15} color={tokens.textPrimary} />
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Filter Bottom Sheet */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("teacher.filterStudents")}
              </Text>
              <Pressable onPress={() => setFilterOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <View style={{ gap: 14 }}>
              <View style={{ gap: 6 }}>
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Class / Grade</Text>
                <View style={styles.wrapChips}>
                  {["ALL", ...gradeOptions].map((val) => {
                    const active = draftFilters.grade === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => setDraftFilters((d) => ({ ...d, grade: val }))}
                        style={[
                          styles.sheetChip,
                          webNoOutline,
                          { backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {val === "ALL" ? "All" : val}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Section</Text>
                <View style={styles.wrapChips}>
                  {["ALL", ...sectionOptions].map((val) => {
                    const active = draftFilters.section === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => setDraftFilters((d) => ({ ...d, section: val }))}
                        style={[
                          styles.sheetChip,
                          webNoOutline,
                          { backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {val === "ALL" ? "All" : `Section ${val}`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>
                  Today&apos;s Status
                </Text>
                <View style={styles.wrapChips}>
                  {(
                    [
                      { val: "ALL", lbl: "All" },
                      { val: "PRESENT", lbl: "Active / Present" },
                      { val: "ABSENT", lbl: "Absent" },
                      { val: "LATE", lbl: "Late" },
                    ] as Array<{ val: StatusFilter; lbl: string }>
                  ).map((opt) => {
                    const active = draftFilters.status === opt.val;
                    return (
                      <Pressable
                        key={opt.val}
                        onPress={() => setDraftFilters((d) => ({ ...d, status: opt.val }))}
                        style={[
                          styles.sheetChip,
                          webNoOutline,
                          { backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {opt.lbl}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Sort By</Text>
                <View style={styles.wrapChips}>
                  {[
                    { val: "roll" as const, lbl: "Roll Number" },
                    { val: "name" as const, lbl: "Name (A–Z)" },
                  ].map((opt) => {
                    const active = draftFilters.sort === opt.val;
                    return (
                      <Pressable
                        key={opt.val}
                        onPress={() => setDraftFilters((d) => ({ ...d, sort: opt.val }))}
                        style={[
                          styles.sheetChip,
                          webNoOutline,
                          { backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: active ? "#FFFFFF" : tokens.textPrimary,
                          }}
                        >
                          {opt.lbl}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            <View style={styles.sheetFooter}>
              <Pressable
                onPress={() => {
                  resetAll();
                  setFilterOpen(false);
                }}
                style={[
                  styles.sheetBtn,
                  webNoOutline,
                  {
                    borderWidth: 1,
                    borderColor: tokens.surfaceBorder,
                    backgroundColor: tokens.surfaceCard,
                  },
                ]}
              >
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}>
                  {t("teacher.resetFilters")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setAppliedFilters(draftFilters);
                  setCurrentPage(1);
                  setFilterOpen(false);
                }}
                style={[{ flex: 1 }, webNoOutline]}
              >
                <LinearGradient
                  colors={[tokens.deepPurple, tokens.electricBlue]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.sheetBtn}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                    {t("teacher.applyFilters")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Student Profile & Guardian Actions Modal */}
      <Modal
        visible={Boolean(selectedStudent)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedStudent(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                <View style={[styles.avatarCircle, { backgroundColor: tokens.lavenderBg }]}>
                  <Text style={{ fontSize: 14, fontWeight: "800", color: tokens.primary }}>
                    {initialsOf(selectedStudent?.studentName ?? "")}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.modalTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                    {selectedStudent?.studentName}
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.textMuted }} numberOfLines={1}>
                    Class {selectedStudent?.className} – {selectedStudent?.sectionName} · Roll{" "}
                    {selectedStudent?.rollNumber || "—"} · Adm {selectedStudent?.admissionNumber}
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => setSelectedStudent(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <View
              style={[
                styles.detailBox,
                { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
              ]}
            >
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: tokens.textPrimary }}>
                Guardian: {selectedStudent?.guardianName || "—"}
              </Text>
              <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                Phone: {selectedStudent?.guardianPhone || "—"}
              </Text>
              {selectedStudent?.subjectName ? (
                <Text style={{ fontSize: 12, color: tokens.primary, fontWeight: "700" }}>
                  Subject: {selectedStudent.subjectName}
                </Text>
              ) : null}
            </View>

            <View style={{ gap: 8 }}>
              <PrimaryButton
                label={t("teacher.addRemarkBtn")}
                onPress={() => {
                  const target = selectedStudent;
                  setSelectedStudent(null);
                  setRemarkTarget(target);
                }}
              />
              {selectedStudent?.guardianPhone ? (
                <PrimaryButton
                  label={t("teacher.callParentBtn")}
                  variant="secondary"
                  onPress={() => {
                    if (selectedStudent) handleCallGuardian(selectedStudent);
                  }}
                />
              ) : null}
              <Pressable
                onPress={() => {
                  setSelectedStudent(null);
                  router.push("/(driver)/teacher-attendance" as Href);
                }}
                style={[styles.quickAttendBtn, webNoOutline, { backgroundColor: tokens.lavenderBg }]}
              >
                <CalendarCheck size={16} color={tokens.primary} />
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primary }}>
                  {t("teacher.markAttendance")}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Student Remark Modal */}
      <Modal
        visible={Boolean(remarkTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setRemarkTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("teacher.addRemarkBtn")} · {remarkTarget?.studentName}
              </Text>
              <Pressable onPress={() => setRemarkTarget(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <View style={styles.wrapChips}>
              {REMARK_KINDS.map((kind) => {
                const active = remarkKind === kind;
                return (
                  <Pressable
                    key={kind}
                    onPress={() => setRemarkKind(kind)}
                    style={[
                      styles.sheetChip,
                      webNoOutline,
                      { backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: active ? "#FFFFFF" : tokens.textPrimary,
                      }}
                    >
                      {kind}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={remarkTitle}
              onChangeText={setRemarkTitle}
              placeholder="Title (optional)"
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.remarkInput,
                webNoOutline,
                {
                  backgroundColor: tokens.surfaceCard,
                  borderColor: tokens.surfaceBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <TextInput
              value={remarkBody}
              onChangeText={setRemarkBody}
              placeholder={t("teacher.remarkPlaceholder")}
              placeholderTextColor={tokens.textMuted}
              multiline
              style={[
                styles.remarkInput,
                webNoOutline,
                {
                  minHeight: 80,
                  textAlignVertical: "top",
                  backgroundColor: tokens.surfaceCard,
                  borderColor: tokens.surfaceBorder,
                  color: tokens.textPrimary,
                },
              ]}
            />

            <PrimaryButton
              label={t("teacher.saveRemarkBtn")}
              onPress={() => void handleSaveRemark()}
              loading={savingRemark}
              disabled={remarkBody.trim().length < 3}
            />
          </View>
        </View>
      </Modal>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchOuter: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    padding: 4,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  searchInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 10,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 12.5, paddingVertical: 0 },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  pinkDot: { position: "absolute", top: 10, right: 10, width: 8, height: 8, borderRadius: 4 },
  chipsRow: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  classChipGrad: {
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    shadowColor: "#7028E4",
    shadowOpacity: 0.28,
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 12,
    elevation: 4,
  },
  classChipTextActive: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  classChip: { borderRadius: RADII.pill, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  classChipText: { fontSize: 12, fontWeight: "700" },
  activeTag: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 5 },
  toastBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  studentCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 12,
    shadowColor: "#4920B8",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  studentLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 9 },
  accentBar: { width: 4, height: 46, borderRadius: 4 },
  avatarCircle: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  studentName: { fontSize: 14.5, fontWeight: "700" },
  studentMeta: { fontSize: 11.5, fontWeight: "500", marginTop: 2 },
  studentRight: { flexDirection: "row", alignItems: "center", gap: 5 },
  activePill: { borderRadius: RADII.pill, paddingHorizontal: 8, paddingVertical: 3 },
  miniCircle: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  emptyCard: { borderRadius: 22, borderWidth: 1, padding: 24, alignItems: "center", gap: 8 },
  emptyIconCircle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  resetPillBtn: { borderRadius: RADII.pill, paddingHorizontal: 14, paddingVertical: 8, marginTop: 4 },
  paginationRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 6,
  },
  pageBtnsRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  pageBtn: {
    minWidth: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.45)", justifyContent: "flex-end" },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: SPACING.lg,
    gap: 14,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalTitle: { fontSize: 17, fontWeight: "800" },
  filterLabel: { fontSize: 12, fontWeight: "700" },
  wrapChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sheetChip: { borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 7 },
  sheetFooter: { flexDirection: "row", gap: 10 },
  sheetBtn: { flex: 1, borderRadius: RADII.pill, paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  detailBox: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 4 },
  quickAttendBtn: {
    minHeight: 44,
    borderRadius: RADII.button,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  remarkInput: {
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
});
