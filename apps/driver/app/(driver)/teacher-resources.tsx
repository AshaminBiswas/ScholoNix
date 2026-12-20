import React, { useMemo, useState } from "react";
import { Linking, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ExternalLink, FileText, FolderOpen, Plus, Search, Trash2, X } from "lucide-react-native";
import { getTeacherAppThemeTokens, RADII, resolveActiveStaffAppMode, SPACING, TYPOGRAPHY } from "@scholonix/mobile-shared";
import {
  AppCard,
  ErrorBanner,
  LoadingSkeleton,
  OfflineBanner,
  PrimaryButton,
  ScreenScaffold,
  StatusBadge,
  TeacherPageHeroHeader,
} from "../../src/components/ui";
import { useAppTheme } from "../../src/providers/app-providers";
import { useDriverStore } from "../../src/stores/driver-store";

type ResourceTypeOpt = "PDF" | "NOTES" | "WORKSHEET" | "PRESENTATION";

export default function TeacherResourcesScreen() {
  const { t } = useTranslation();
  const { mode, colors } = useAppTheme();
  const tokens = useMemo(() => getTeacherAppThemeTokens(mode), [mode]);
  const router = useRouter();
  const queryClient = useQueryClient();

  const token = useDriverStore((s) => s.token);
  const user = useDriverStore((s) => s.user);
  const school = useDriverStore((s) => s.school);
  const preferredStaffMode = useDriverStore((s) => s.preferredStaffMode);
  const getClient = useDriverStore((s) => s.getClient);

  const staffMode = resolveActiveStaffAppMode(user, preferredStaffMode);

  const [typeFilter, setTypeFilter] = useState<"ALL" | ResourceTypeOpt>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [notePreview, setNotePreview] = useState<{ title: string; body: string } | null>(null);
  const [title, setTitle] = useState("");
  const [resourceType, setResourceType] = useState<ResourceTypeOpt>("NOTES");
  const [classSectionKey, setClassSectionKey] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const portalQuery = useQuery({
    queryKey: ["teacher-portal", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getTeacherPortal(),
  });

  const resourcesQuery = useQuery({
    queryKey: ["teacher-resources", token],
    enabled: Boolean(token && staffMode === "TEACHER"),
    queryFn: () => getClient().getStudyResourcesWorkspace(),
  });

  const classAssignments = portalQuery.data?.classAssignments ?? [];
  const sectionOptions = useMemo(() => {
    const map = new Map<string, { key: string; className: string; sectionName: string; subjects: string[] }>();
    for (const a of classAssignments) {
      const key = `${a.className}::${a.sectionName || "A"}`;
      const existing = map.get(key) ?? {
        key,
        className: a.className,
        sectionName: a.sectionName || "A",
        subjects: [],
      };
      if (a.subjectName && !existing.subjects.includes(a.subjectName)) {
        existing.subjects.push(a.subjectName);
      }
      map.set(key, existing);
    }
    return Array.from(map.values());
  }, [classAssignments]);

  const activeSec = sectionOptions.find((s) => s.key === classSectionKey) ?? sectionOptions[0] ?? null;

  const allResources = resourcesQuery.data?.workspace?.resources ?? [];
  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allResources.filter((r) => {
      if ((r.status || "ACTIVE") !== "ACTIVE") return false;
      if (typeFilter !== "ALL" && r.resourceType !== typeFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.subjectName.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q)
      );
    });
  }, [allResources, searchQuery, typeFilter]);

  const handlePublishResource = async () => {
    const cleanTitle = title.trim();
    const targetClass = activeSec?.className || classAssignments[0]?.className || "Class I";
    const targetSection = activeSec?.sectionName || classAssignments[0]?.sectionName || "A";
    const targetSubject = subjectName.trim() || activeSec?.subjects[0] || "General";
    if (cleanTitle.length < 2) return;

    setSaving(true);
    setBanner(null);
    try {
      await getClient().postStudyResourceAction({
        action: "CREATE_RESOURCE",
        title: cleanTitle,
        resourceType,
        className: targetClass,
        sectionName: targetSection,
        subjectName: targetSubject,
        noteContent: noteContent.trim() || null,
        externalUrl: externalUrl.trim() || null,
      });
      setTitle("");
      setNoteContent("");
      setExternalUrl("");
      setCreateOpen(false);
      setBanner({ ok: true, text: t("teacher.resourcePublishedMsg") });
      await queryClient.invalidateQueries({ queryKey: ["teacher-resources"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteResource = async (resourceId: string) => {
    setDeletingId(resourceId);
    setBanner(null);
    try {
      await getClient().postStudyResourceAction({ action: "DELETE_RESOURCE", resourceId });
      setBanner({ ok: true, text: t("teacher.resourceDeletedMsg") });
      await queryClient.invalidateQueries({ queryKey: ["teacher-resources"] });
    } catch (err) {
      setBanner({
        ok: false,
        text: err instanceof Error ? err.message : t("common.retry"),
      });
    } finally {
      setDeletingId(null);
    }
  };

  if (staffMode !== "TEACHER") return null;

  const schoolName = portalQuery.data?.schoolInfo?.name || school?.name || t("common.driverAppName");

  const hero = (
    <TeacherPageHeroHeader
      title={t("teacher.resourcesTitle")}
      subtitle={schoolName}
      icon={<FolderOpen size={22} color="#FFFFFF" />}
      onBack={() => router.back()}
      rightAction={
        <Pressable
          onPress={() => {
            if (!classSectionKey && sectionOptions[0]) {
              setClassSectionKey(sectionOptions[0].key);
              if (!subjectName && sectionOptions[0].subjects[0]) {
                setSubjectName(sectionOptions[0].subjects[0]);
              }
            }
            setCreateOpen(true);
          }}
          accessibilityRole="button"
          style={styles.heroAddBtn}
        >
          <Plus size={18} color="#FFFFFF" />
        </Pressable>
      }
    />
  );

  return (
    <ScreenScaffold
      hero={hero}
      overlapOffset={-16}
      refreshing={resourcesQuery.isRefetching}
      onRefresh={() => void resourcesQuery.refetch()}
    >
      <OfflineBanner />

      {banner ? (
        <AppCard
          style={{
            backgroundColor: banner.ok ? colors.successBg : colors.dangerBg,
            borderColor: colors.border,
          }}
        >
          <Text
            style={{
              fontSize: TYPOGRAPHY.captionSize,
              fontWeight: "700",
              color: banner.ok ? colors.successText : colors.dangerText,
            }}
          >
            {banner.text}
          </Text>
        </AppCard>
      ) : null}

      <View
        style={[
          styles.searchBox,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Search size={16} color={colors.textMuted} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search study resources or subject..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.searchInput,
            { color: colors.textPrimary },
            Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
          ]}
        />
      </View>

      <View style={styles.chipRow}>
        {(["ALL", "NOTES", "PDF", "WORKSHEET", "PRESENTATION"] as const).map((tp) => {
          const active = typeFilter === tp;
          return (
            <Pressable
              key={tp}
              onPress={() => setTypeFilter(tp)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? tokens.deepPurple : tokens.surfaceCard,
                  borderColor: active ? tokens.deepPurple : tokens.surfaceBorder,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "800",
                  color: active ? colors.brandOnPrimary : colors.textPrimary,
                }}
              >
                {tp}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {resourcesQuery.isLoading && !resourcesQuery.data ? <LoadingSkeleton /> : null}
      {resourcesQuery.isError ? (
        <ErrorBanner
          message={
            resourcesQuery.error instanceof Error
              ? resourcesQuery.error.message
              : t("common.retry")
          }
          onRetry={() => void resourcesQuery.refetch()}
        />
      ) : null}

      {filteredResources.length === 0 && !resourcesQuery.isLoading ? (
        <AppCard>
          <View style={styles.emptyBox}>
            <FolderOpen size={28} color={colors.brandAccent} />
            <Text style={[styles.caption, { color: colors.textMuted, textAlign: "center" }]}>
              {t("teacher.noResourcesYet")}
            </Text>
            <PrimaryButton
              label={t("teacher.publishResourceTitle")}
              onPress={() => setCreateOpen(true)}
            />
          </View>
        </AppCard>
      ) : (
        filteredResources.map((res) => (
          <AppCard key={res.id}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>{res.title}</Text>
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {res.className}-{res.sectionName} · {res.subjectName} · {res.uploadedByName}
                </Text>
              </View>
              <StatusBadge label={res.resourceType} tone="brand" />
            </View>

            {res.description ? (
              <Text style={[styles.caption, { color: colors.textSecondary }]} numberOfLines={2}>
                {res.description}
              </Text>
            ) : null}

            <View style={styles.actionRow}>
              {res.noteContent ? (
                <Pressable
                  onPress={() =>
                    setNotePreview({ title: res.title, body: res.noteContent || "" })
                  }
                  style={[styles.smallBtn, { borderColor: colors.border, backgroundColor: colors.backgroundSecondary }]}
                >
                  <FileText size={13} color={colors.brandAccent} />
                  <Text style={[styles.smallBtnText, { color: colors.brandAccent }]}>Read Note</Text>
                </Pressable>
              ) : null}

              {res.externalUrl || res.fileName ? (
                <Pressable
                  onPress={() => {
                    const url = res.externalUrl
                      ? res.externalUrl
                      : getClient().resolveResourceDownloadUrl(res.id);
                    void Linking.openURL(url).catch(() => undefined);
                  }}
                  style={[styles.smallBtn, { borderColor: colors.border, backgroundColor: colors.backgroundSecondary }]}
                >
                  <ExternalLink size={13} color={colors.infoText} />
                  <Text style={[styles.smallBtnText, { color: colors.infoText }]}>Open Link / File</Text>
                </Pressable>
              ) : null}

              <Pressable
                disabled={deletingId === res.id}
                onPress={() => void handleDeleteResource(res.id)}
                style={[styles.smallBtn, { borderColor: colors.dangerText, backgroundColor: colors.dangerBg }]}
              >
                <Trash2 size={13} color={colors.dangerText} />
                <Text style={[styles.smallBtnText, { color: colors.dangerText }]}>Delete</Text>
              </Pressable>
            </View>
          </AppCard>
        ))
      )}

      {/* Publish Resource Modal */}
      <Modal
        visible={createOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {t("teacher.publishResourceTitle")}
              </Text>
              <Pressable onPress={() => setCreateOpen(false)}>
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.chipRow}>
              {(["NOTES", "PDF", "WORKSHEET", "PRESENTATION"] as const).map((tp) => {
                const active = resourceType === tp;
                return (
                  <Pressable
                    key={tp}
                    onPress={() => setResourceType(tp)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                        borderColor: active ? colors.brandPrimary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "800",
                        color: active ? colors.brandOnPrimary : colors.textPrimary,
                      }}
                    >
                      {tp}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {sectionOptions.length > 0 ? (
              <View style={styles.chipRow}>
                {sectionOptions.map((sec) => {
                  const active = activeSec?.key === sec.key;
                  return (
                    <Pressable
                      key={sec.key}
                      onPress={() => {
                        setClassSectionKey(sec.key);
                        if (sec.subjects[0]) setSubjectName(sec.subjects[0]);
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.brandPrimary : colors.backgroundSecondary,
                          borderColor: active ? colors.brandPrimary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "800",
                          color: active ? colors.brandOnPrimary : colors.textPrimary,
                        }}
                      >
                        {sec.className}-{sec.sectionName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Title (e.g. Algebra Formula Sheet)"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <TextInput
              value={subjectName}
              onChangeText={setSubjectName}
              placeholder="Subject (e.g. Mathematics)"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <TextInput
              value={noteContent}
              onChangeText={setNoteContent}
              placeholder="Study notes / summary content (optional)"
              placeholderTextColor={colors.textMuted}
              multiline
              style={[
                styles.input,
                { minHeight: 80, textAlignVertical: "top", borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <TextInput
              value={externalUrl}
              onChangeText={setExternalUrl}
              placeholder="External link https://... (optional)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={[
                styles.input,
                { borderColor: colors.border, backgroundColor: colors.backgroundSecondary, color: colors.textPrimary },
              ]}
            />

            <PrimaryButton
              label={t("teacher.publishResourceBtn")}
              onPress={() => void handlePublishResource()}
              loading={saving}
              disabled={title.trim().length < 2}
            />
          </View>
        </View>
      </Modal>

      {/* Note Preview Modal */}
      <Modal
        visible={Boolean(notePreview)}
        transparent
        animationType="fade"
        onRequestClose={() => setNotePreview(null)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {notePreview?.title}
              </Text>
              <Pressable onPress={() => setNotePreview(null)}>
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>
            <Text style={[styles.caption, { color: colors.textSecondary, lineHeight: 20 }]}>
              {notePreview?.body}
            </Text>
          </View>
        </View>
      </Modal>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  heroAddBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.32)",
    alignItems: "center",
    justifyContent: "center",
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  sectionTitle: { fontSize: TYPOGRAPHY.headingSize, fontWeight: "800" },
  itemTitle: { fontSize: TYPOGRAPHY.bodySize, fontWeight: "700" },
  caption: { fontSize: TYPOGRAPHY.captionSize, lineHeight: 18 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.input,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: TYPOGRAPHY.bodySize },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  emptyBox: { alignItems: "center", gap: SPACING.sm, paddingVertical: SPACING.lg },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  smallBtnText: { fontSize: 11, fontWeight: "700" },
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
    gap: SPACING.sm,
    maxHeight: "85%",
  },
  input: {
    minHeight: 44,
    borderRadius: RADII.input,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: TYPOGRAPHY.bodySize,
  },
});
