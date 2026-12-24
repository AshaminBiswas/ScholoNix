import React, { useMemo, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  ChevronRight,
  FileCheck2,
  FileText,
  Filter,
  FlaskConical,
  GraduationCap,
  Laptop,
  Layers,
  Search,
  SearchX,
  Users,
  X,
} from "lucide-react-native";
import {
  getTeacherAppThemeTokens,
  RADII,
  resolveActiveStaffAppMode,
  SPACING,
} from "@scholonix/mobile-shared";
import { SkeletonBlock, configureSmoothLayout } from "@scholonix/mobile-ui";
import {
  AnimatedScaleTile,
  ErrorBanner,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StaggeredSection,
  StatusBadge,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

interface SubjectSummary {
  name: string;
  type: "Main Subject" | "Subject";
  classes: string[];
  studentsCount: number;
  weeklyPeriods: number;
}

const webNoOutline =
  Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as never) : undefined;

function normalizeAssignedClassLabel(raw: string): string {
  const parts = raw
    .split(/[-–·]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]} – ${parts[1]}`;
  }
  return raw.trim();
}

export default function TeacherSubjectsScreen() {
  const { t } = useTranslation();
  const { mode } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);
  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState({
    classFilter: "ALL",
    typeFilter: "ALL",
  });
  const [draftFilters, setDraftFilters] = useState(appliedFilters);
  const [selectedSubject, setSelectedSubject] = useState<SubjectSummary | null>(null);
  const [showAllActivities, setShowAllActivities] = useState(false);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
    staleTime: 30_000,
  });

  const portal = portalQuery.data;

  const subjects = useMemo<SubjectSummary[]>(() => {
    const assignments = portal?.classAssignments ?? [];
    const roster = portal?.rosterStudents ?? [];
    const fallbackClasses = new Set<string>();
    for (const s of roster) {
      fallbackClasses.add(`${s.className} – ${s.sectionName}`);
    }
    for (const c of portal?.teacher?.assignedClasses ?? []) {
      const normalized = normalizeAssignedClassLabel(c);
      if (normalized) fallbackClasses.add(normalized);
    }

    const map = new Map<string, { classes: Set<string>; isMain: boolean; periods: number }>();

    for (const a of assignments) {
      const subName = a.subjectName?.trim();
      if (!subName || subName.toLowerCase() === "class teacher") continue;
      const entry = map.get(subName) ?? {
        classes: new Set<string>(),
        isMain: false,
        periods: 0,
      };
      const clsLbl = `${a.className} – ${a.sectionName || "A"}`;
      entry.classes.add(clsLbl);
      if (a.isClassTeacher) entry.isMain = true;
      entry.periods += a.weeklyPeriods ?? 0;
      map.set(subName, entry);
    }

    // Fallback subjects listed directly on teacher profile
    for (const sub of portal?.teacher?.subjects ?? []) {
      const trimmed = sub?.trim();
      if (!trimmed || trimmed.toLowerCase() === "class teacher") continue;
      if (!map.has(trimmed)) {
        const matchedRosterClasses = new Set<string>();
        for (const s of roster) {
          if (s.subjectName && s.subjectName.trim().toLowerCase() === trimmed.toLowerCase()) {
            matchedRosterClasses.add(`${s.className} – ${s.sectionName}`);
          }
        }
        const clsSet = matchedRosterClasses.size > 0 ? matchedRosterClasses : new Set(fallbackClasses);
        map.set(trimmed, {
          classes: clsSet,
          isMain: map.size === 0,
          periods: 0,
        });
      }
    }

    return Array.from(map.entries()).map(([name, info], idx) => {
      const classesArr = Array.from(info.classes);
      const stuCount = roster.filter((s) =>
        classesArr.includes(`${s.className} – ${s.sectionName}`),
      ).length;
      return {
        name,
        type: info.isMain || idx === 0 ? "Main Subject" : "Subject",
        classes: classesArr,
        studentsCount: stuCount,
        weeklyPeriods: info.periods,
      };
    });
  }, [portal]);

  const classFilterOpts = useMemo(() => {
    const set = new Set<string>();
    for (const sub of subjects) {
      for (const c of sub.classes) set.add(c);
    }
    return Array.from(set);
  }, [subjects]);

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects.filter((s) => {
      if (appliedFilters.classFilter !== "ALL" && !s.classes.includes(appliedFilters.classFilter)) {
        return false;
      }
      if (appliedFilters.typeFilter !== "ALL" && s.type !== appliedFilters.typeFilter) {
        return false;
      }
      if (!q) return true;
      return s.name.toLowerCase().includes(q);
    });
  }, [appliedFilters, searchQuery, subjects]);

  const recentActivities = useMemo(() => {
    const items: Array<{
      id: string;
      kind: "log" | "hw" | "paper";
      title: string;
      subtitle: string;
      timeText: string;
      route: string;
    }> = [];

    for (const log of (portal?.dailyClassLogs ?? []).slice(0, 4)) {
      items.push({
        id: `log-${log.id}`,
        kind: "log",
        title: "Lesson Plan Added",
        subtitle: `${log.subjectName} – ${log.className} – ${log.sectionName}`,
        timeText: log.sessionDate,
        route: "/(driver)/teacher-schedule?tab=daily",
      });
    }
    for (const hw of (portal?.homeworkAssignments ?? []).slice(0, 3)) {
      items.push({
        id: `hw-${hw.id}`,
        kind: "hw",
        title: `Topic Assigned: ${hw.title}`,
        subtitle: `${hw.subject} – ${hw.className} – ${hw.sectionName}`,
        timeText: hw.assignedOn,
        route: "/(driver)/teacher-homework",
      });
    }
    for (const qp of (portal?.questionPapers ?? []).slice(0, 3)) {
      items.push({
        id: `qp-${qp.id}`,
        kind: "paper",
        title: `Study / Exam Paper: ${qp.title}`,
        subtitle: `${qp.subjectName} – ${qp.className} – ${qp.sectionName}`,
        timeText: qp.createdAt.slice(0, 10),
        route: "/(driver)/teacher-marks?tab=papers",
      });
    }
    return items;
  }, [portal]);

  const hasFilters =
    appliedFilters.classFilter !== "ALL" || appliedFilters.typeFilter !== "ALL";

  const resetAll = () => {
    configureSmoothLayout();
    setSearchQuery("");
    const empty = { classFilter: "ALL", typeFilter: "ALL" };
    setAppliedFilters(empty);
    setDraftFilters(empty);
  };

  if (staffMode !== "TEACHER") return null;

  const subjectVisual = (name: string, idx: number) => {
    const lower = name.toLowerCase();
    const palette = [
      { bar: tokens.primary, bg: tokens.lavenderBg, fg: tokens.primary },
      { bar: tokens.electricBlue, bg: tokens.blueTintBg, fg: tokens.electricBlue },
      { bar: tokens.warning, bg: tokens.warningTintBg, fg: tokens.warning },
      { bar: tokens.teal, bg: tokens.tealTintBg, fg: tokens.teal },
    ][idx % 4]!;

    let icon = <BookOpen size={22} color={palette.fg} />;
    if (lower.includes("math")) icon = <Calculator size={22} color={palette.fg} />;
    else if (lower.includes("sci") || lower.includes("phys") || lower.includes("chem"))
      icon = <FlaskConical size={22} color={palette.fg} />;
    else if (lower.includes("comp") || lower.includes("tech"))
      icon = <Laptop size={22} color={palette.fg} />;

    return { ...palette, icon };
  };

  const hero = (
    <TeacherPageHeroHeader
      title={t("teacher.subjectsTitle")}
      icon={<BookOpen size={22} color="#FFFFFF" />}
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
                onChangeText={setSearchQuery}
                placeholder={t("teacher.searchSubjectsPlaceholder")}
                placeholderTextColor={tokens.textMuted}
                style={[styles.searchInput, webNoOutline, { color: tokens.textPrimary }]}
              />
              {searchQuery.length > 0 ? (
                <Pressable
                  onPress={() => setSearchQuery("")}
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
            accessibilityLabel={t("teacher.filterSubjects")}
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

      {/* Active Filter Summary Chips */}
      {hasFilters ? (
        <View style={styles.wrapChips}>
          {appliedFilters.classFilter !== "ALL" ? (
            <View style={[styles.activeTag, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                {appliedFilters.classFilter}
              </Text>
            </View>
          ) : null}
          {appliedFilters.typeFilter !== "ALL" ? (
            <View style={[styles.activeTag, { backgroundColor: tokens.lavenderBg }]}>
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: tokens.primary }}>
                {appliedFilters.typeFilter}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Assigned Subjects List */}
      {portalQuery.isLoading && filteredSubjects.length === 0 ? (
        <View style={{ gap: 10 }}>
          {[0, 1, 2, 3].map((idx) => (
            <SkeletonBlock key={idx} mode={mode} height={92} borderRadius={20} />
          ))}
        </View>
      ) : null}
      {filteredSubjects.length === 0 && !portalQuery.isLoading ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={[styles.emptyIconCircle, { backgroundColor: tokens.lavenderBg }]}>
            <SearchX size={24} color={tokens.primary} />
          </View>
          <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
            No matching subjects found
          </Text>
          <Text style={{ fontSize: 12, color: tokens.textMuted, textAlign: "center" }}>
            Try adjusting your search or filter selection.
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
          {filteredSubjects.map((sub, idx) => {
            const vis = subjectVisual(sub.name, idx);
            return (
              <StaggeredSection key={sub.name} index={idx}>
                <AnimatedScaleTile
                  onPress={() => setSelectedSubject(sub)}
                  style={[
                    styles.subjectCard,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={styles.subjectLeft}>
                    <View style={[styles.accentBar, { backgroundColor: vis.bar }]} />
                    <View style={[styles.iconSquare, { backgroundColor: vis.bg }]}>{vis.icon}</View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.subTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                        {sub.name}
                      </Text>
                      <View style={styles.metaRow}>
                        <GraduationCap size={13} color={tokens.textMuted} />
                        <Text style={[styles.subMeta, { color: tokens.textMuted }]}>
                          {sub.classes.length} {sub.classes.length === 1 ? "Class" : "Classes"}
                        </Text>
                        <Text style={{ color: tokens.textMuted, fontSize: 11 }}>|</Text>
                        <Users size={13} color={tokens.textMuted} />
                        <Text style={[styles.subMeta, { color: tokens.textMuted }]}>
                          {sub.studentsCount} Students
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.subjectRight}>
                    <View style={[styles.typeBadge, { backgroundColor: tokens.successTintBg }]}>
                      <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.successTintText }}>
                        {sub.type === "Main Subject"
                          ? t("teacher.mainSubjectBadge")
                          : t("teacher.subjectBadge")}
                      </Text>
                    </View>
                    <ChevronRight size={17} color={tokens.textMuted} />
                  </View>
                </AnimatedScaleTile>
              </StaggeredSection>
            );
          })}
        </View>
      )}

      {/* Recent Activities */}
      <StaggeredSection index={3}>
        <View
          style={[
            styles.activityCard,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={{ fontSize: 15, fontWeight: "800", color: tokens.textPrimary }}>
              {t("teacher.recentActivities")}
            </Text>
            <Pressable
              onPress={() => {
                configureSmoothLayout();
                setShowAllActivities((p) => !p);
              }}
              style={[styles.seeAllPill, webNoOutline]}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primary }}>
                {showAllActivities ? "Show Less" : t("teacher.seeAll")}
              </Text>
              <ArrowRight size={14} color={tokens.primary} />
            </Pressable>
          </View>

          {recentActivities.length === 0 ? (
            <Text style={{ fontSize: 12, color: tokens.textMuted }}>
              Log daily class topics, assign homework, or upload question papers to see recent subject activity here.
            </Text>
          ) : (
            (showAllActivities ? recentActivities : recentActivities.slice(0, 3)).map((act) => {
              const vis =
                act.kind === "log"
                  ? {
                      bg: tokens.successTintBg,
                      icon: <FileCheck2 size={18} color={tokens.success} />,
                    }
                  : act.kind === "hw"
                    ? {
                        bg: tokens.blueTintBg,
                        icon: <FileText size={18} color={tokens.electricBlue} />,
                      }
                    : {
                        bg: tokens.lavenderBg,
                        icon: <Layers size={18} color={tokens.primary} />,
                      };
              return (
                <AnimatedScaleTile
                  key={act.id}
                  onPress={() => router.push(act.route as Href)}
                  style={[
                    styles.activityItem,
                    { backgroundColor: tokens.surfaceCard, borderColor: tokens.surfaceBorder },
                  ]}
                >
                  <View style={[styles.actIconBox, { backgroundColor: vis.bg }]}>{vis.icon}</View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={{ fontSize: 13, fontWeight: "700", color: tokens.textPrimary }}
                      numberOfLines={1}
                    >
                      {act.title}
                    </Text>
                    <Text
                      style={{ fontSize: 11.5, color: tokens.textMuted, marginTop: 1 }}
                      numberOfLines={1}
                    >
                      {act.subtitle}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 11, color: tokens.textMuted, fontWeight: "600" }}>
                    {act.timeText}
                  </Text>
                </AnimatedScaleTile>
              );
            })
          )}
        </View>
      </StaggeredSection>

      {/* Filter Subjects Sheet */}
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
                {t("teacher.filterSubjects")}
              </Text>
              <Pressable onPress={() => setFilterOpen(false)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <View style={{ gap: 14 }}>
              <View style={{ gap: 6 }}>
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Assigned Class</Text>
                <View style={styles.wrapChips}>
                  {["ALL", ...classFilterOpts].map((val) => {
                    const active = draftFilters.classFilter === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => setDraftFilters((d) => ({ ...d, classFilter: val }))}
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
                <Text style={[styles.filterLabel, { color: tokens.textMuted }]}>Subject Type</Text>
                <View style={styles.wrapChips}>
                  {(["ALL", "Main Subject", "Subject"] as const).map((val) => {
                    const active = draftFilters.typeFilter === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => setDraftFilters((d) => ({ ...d, typeFilter: val }))}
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

      {/* Subject Detail Sheet */}
      <Modal
        visible={Boolean(selectedSubject)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedSubject(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.surfaceBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                  {selectedSubject?.name}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.textMuted }}>
                  {selectedSubject?.classes.join(", ") || "Assigned Subject"} ·{" "}
                  {selectedSubject?.studentsCount ?? 0} Students ·{" "}
                  {selectedSubject?.weeklyPeriods || 0} periods/wk
                </Text>
              </View>
              <Pressable onPress={() => setSelectedSubject(null)} style={webNoOutline}>
                <X size={20} color={tokens.textMuted} />
              </Pressable>
            </View>

            <View style={styles.wrapChips}>
              {selectedSubject?.classes.map((cls) => (
                <StatusBadge key={cls} label={cls} tone="brand" />
              ))}
            </View>

            <View style={{ gap: 8 }}>
              <PrimaryButton
                label={t("teacher.logClassSession")}
                onPress={() => {
                  setSelectedSubject(null);
                  router.push("/(driver)/teacher-schedule?tab=daily" as Href);
                }}
              />
              <PrimaryButton
                label={t("teacher.toolQuestionBank")}
                variant="secondary"
                onPress={() => {
                  setSelectedSubject(null);
                  router.push("/(driver)/teacher-marks?tab=papers" as Href);
                }}
              />
              <PrimaryButton
                label={t("teacher.toolLibrary")}
                variant="secondary"
                onPress={() => {
                  setSelectedSubject(null);
                  router.push("/(driver)/teacher-resources" as Href);
                }}
              />
            </View>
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
    shadowColor: "#080B63",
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
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  pinkDot: { position: "absolute", top: 10, right: 10, width: 8, height: 8, borderRadius: 4 },
  activeTag: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 5 },
  subjectCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  subjectLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  accentBar: { width: 4, height: 46, borderRadius: 4 },
  iconSquare: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  subTitle: { fontSize: 15, fontWeight: "700" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 },
  subMeta: { fontSize: 11.5, fontWeight: "500" },
  subjectRight: { flexDirection: "row", alignItems: "center", gap: 4 },
  typeBadge: { borderRadius: RADII.pill, paddingHorizontal: 9, paddingVertical: 4 },
  activityCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    shadowColor: "#080B63",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4,
  },
  seeAllPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, paddingVertical: 3 },
  activityItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 9,
  },
  actIconBox: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  emptyCard: { borderRadius: 22, borderWidth: 1, padding: 24, alignItems: "center", gap: 8 },
  emptyIconCircle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  resetPillBtn: { borderRadius: RADII.pill, paddingHorizontal: 14, paddingVertical: 8, marginTop: 4 },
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
});
