import React, { useEffect, useMemo, useState } from "react";
import {
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { MobileStudyResourceItem } from "@scholonix/mobile-shared";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { MobileListSkeleton } from "./mobile-skeleton";
import { STITCH_COLORS, STITCH_GRADIENTS } from "../theme/stitch-theme";

type StudySubScreen = "hub" | "subjects" | "subject_items" | "reader" | "video";
type TypeFilter = "ALL" | "NOTES" | "WORKSHEET" | "VIDEO" | "PDF" | "PRESENTATION";

interface StudyMaterialsWorkflowProps {
  isDark: boolean;
  apiBaseUrl: string;
  loadResources: () => Promise<{ success: boolean; workspace: { items: MobileStudyResourceItem[] } }>;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "Online";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isVideoResource(item: MobileStudyResourceItem): boolean {
  const url = (item.externalUrl || "").toLowerCase();
  return (
    url.includes("youtube.com") ||
    url.includes("youtu.be") ||
    url.includes("vimeo.com") ||
    item.resourceType.toUpperCase() === "VIDEO"
  );
}

function getResourceIcon(item: MobileStudyResourceItem): string {
  if (isVideoResource(item)) return "▶️";
  const t = item.resourceType.toUpperCase();
  if (t === "WORKSHEET") return "📝";
  if (t === "PRESENTATION") return "📊";
  if (t === "NOTES") return "📒";
  return "📕";
}

export function StudyMaterialsWorkflowView({
  isDark,
  apiBaseUrl,
  loadResources,
}: StudyMaterialsWorkflowProps) {
  const [subScreen, setSubScreen] = useState<StudySubScreen>("hub");
  const [items, setItems] = useState<MobileStudyResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [subjectTab, setSubjectTab] = useState<"all" | "downloaded">("all");
  const [selectedSubject, setSelectedSubject] = useState<string>("All Subjects");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [activeResource, setActiveResource] = useState<MobileStudyResourceItem | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [readerScale, setReaderScale] = useState(1);
  const [videoTab, setVideoTab] = useState<"description" | "chapters" | "related">("description");

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    loadResources()
      .then((res) => {
        if (mounted && res?.workspace?.items) {
          setItems(res.workspace.items);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [loadResources]);

  const card = isDark ? "#0F172A" : "#FFFFFF";
  const subCard = isDark ? "#162038" : "#F8FAFC";
  const border = isDark ? "#1E293B" : "#E2E8F0";
  const textPrimary = isDark ? "#F8FAFC" : "#0F172A";
  const textMuted = isDark ? "#94A3B8" : "#475569";

  const subjects = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const subj = item.subjectName || "General";
      counts.set(subj, (counts.get(subj) ?? 0) + 1);
    }
    const q = searchQuery.trim().toLowerCase();
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .filter((s) => (!q ? true : s.name.toLowerCase().includes(q)));
  }, [items, searchQuery]);

  const subjectItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedSubject !== "All Subjects" && item.subjectName !== selectedSubject) {
        return false;
      }
      if (subjectTab === "downloaded" && !savedIds[item.id]) {
        return false;
      }
      if (typeFilter === "VIDEO" && !isVideoResource(item)) return false;
      if (
        typeFilter !== "ALL" &&
        typeFilter !== "VIDEO" &&
        item.resourceType.toUpperCase() !== typeFilter
      ) {
        return false;
      }
      if (!q) return true;
      return `${item.title} ${item.subjectName} ${item.description ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, savedIds, searchQuery, selectedSubject, subjectTab, typeFilter]);

  const openResource = (item: MobileStudyResourceItem) => {
    setActiveResource(item);
    setSubScreen(isVideoResource(item) ? "video" : "reader");
  };

  const handleDownloadOrOpen = (item: MobileStudyResourceItem) => {
    setSavedIds((prev) => ({ ...prev, [item.id]: true }));
    const targetUrl =
      item.externalUrl ||
      `${apiBaseUrl.replace(/\/+$/, "")}/api/school/resources/${encodeURIComponent(item.id)}/download`;
    void Linking.openURL(targetUrl).catch(() => {});
  };

  if (loading) {
    return <MobileListSkeleton isDark={isDark} rows={4} />;
  }

  // SCREEN 1: Hub
  if (subScreen === "hub") {
    const categories: Array<{ label: string; icon: string; filter: TypeFilter }> = [
      { label: "Notes", icon: "📒", filter: "NOTES" },
      { label: "E-Books", icon: "📕", filter: "PDF" },
      { label: "Worksheets", icon: "📝", filter: "WORKSHEET" },
      { label: "Video Lessons", icon: "▶️", filter: "VIDEO" },
      { label: "Presentations", icon: "📊", filter: "PRESENTATION" },
      { label: "Question Bank", icon: "❓", filter: "ALL" },
    ];

    return (
      <View style={{ gap: 16 }}>
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.stitchBannerCard}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.heroTitle}>Study Materials</Text>
            <Text style={styles.heroSub}>
              Access notes, e-books, worksheets and video lessons for all your subjects.
            </Text>
          </View>
          <MaterialIcons name="school" size={36} color={STITCH_COLORS.neonCyan} />
        </LinearGradient>

        <View style={styles.catGrid}>
          {categories.map((cat) => (
            <Pressable
              key={cat.label}
              onPress={() => {
                setSelectedSubject("All Subjects");
                setTypeFilter(cat.filter);
                setSubScreen("subject_items");
              }}
              style={{ width: "48%", flexGrow: 1 }}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.stitchCatTile}
              >
                <Text style={{ fontSize: 20 }}>{cat.icon}</Text>
                <Text style={[styles.itemTitle, { color: "#0F172A" }]}>{cat.label}</Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.stitchGroupedCard}
        >
          <View style={[styles.rowBetween, { padding: 14, paddingBottom: 8 }]}>
            <Text style={[styles.sectionTitle, { color: "#0F172A" }]}>Recently Added</Text>
            <Pressable
              onPress={() => {
                setSubjectTab("all");
                setSubScreen("subjects");
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
                View All
              </Text>
            </Pressable>
          </View>
          {items.length > 0 ? (
            items.slice(0, 4).map((item, idx) => {
              const t = item.resourceType.toUpperCase();
              const iconName: keyof typeof MaterialIcons.glyphMap = isVideoResource(item)
                ? "play-circle-outline"
                : t === "PRESENTATION"
                  ? "slideshow"
                  : t === "WORKSHEET"
                    ? "description"
                    : "picture-as-pdf";
              const iconColor = isVideoResource(item)
                ? STITCH_COLORS.gradientStart
                : t === "PRESENTATION"
                  ? STITCH_COLORS.amberAccent
                  : t === "WORKSHEET"
                    ? STITCH_COLORS.skyAccent
                    : STITCH_COLORS.roseAccent;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => openResource(item)}
                  style={[
                    styles.stitchListRow,
                    idx > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: "rgba(148, 163, 184, 0.4)",
                    },
                  ]}
                >
                  <MaterialIcons name={iconName} size={26} color={iconColor} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: "#0F172A" }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={[styles.itemSub, { color: "#334155" }]} numberOfLines={1}>
                      {item.subjectName} • {item.resourceType} • {formatBytes(item.fileSizeBytes)}
                    </Text>
                  </View>
                  <Pressable onPress={() => handleDownloadOrOpen(item)} hitSlop={8}>
                    <MaterialIcons
                      name="download"
                      size={22}
                      color={STITCH_COLORS.gradientStart}
                    />
                  </Pressable>
                </Pressable>
              );
            })
          ) : (
            <View style={{ padding: 14, paddingTop: 4 }}>
              <Text style={[styles.itemSub, { color: "#334155" }]}>
                No study materials published for your class yet.
              </Text>
            </View>
          )}
        </LinearGradient>
      </View>
    );
  }

  // SCREEN 2: Subjects & Downloaded
  if (subScreen === "subjects") {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("hub")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Study Materials</Text>
        </Pressable>

        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search subject or material..."
          placeholderTextColor={textMuted}
          style={[styles.searchInput, { color: textPrimary, borderColor: border, backgroundColor: card }]}
        />

        <View style={styles.segmentRow}>
          {(
            [
              { id: "all", label: "All Subjects" },
              { id: "downloaded", label: `Saved (${Object.keys(savedIds).length})` },
            ] as const
          ).map((t) => {
            const active = subjectTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => {
                  setSubjectTab(t.id);
                  if (t.id === "downloaded") {
                    setSelectedSubject("All Subjects");
                    setTypeFilter("ALL");
                    setSubScreen("subject_items");
                  }
                }}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {subjects.length > 0 ? (
          subjects.map((subj) => (
            <Pressable
              key={subj.name}
              onPress={() => {
                setSelectedSubject(subj.name);
                setTypeFilter("ALL");
                setSubScreen("subject_items");
              }}
              style={[styles.subjectCard, { backgroundColor: card, borderColor: border }]}
            >
              <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 18 }}>📘</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]}>{subj.name}</Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>{subj.count} Materials</Text>
              </View>
              <Text style={{ fontSize: 18, color: textMuted }}>›</Text>
            </Pressable>
          ))
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>No matching subjects found.</Text>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 3: Subject Materials
  if (subScreen === "subject_items") {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("subjects")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← {selectedSubject}</Text>
        </Pressable>

        <View style={[styles.bannerSoft, { backgroundColor: isDark ? "#1E1B4B" : "#EDE9FE" }]}>
          <View style={[styles.smallIconBox, { backgroundColor: "#6366F1" }]}>
            <Text style={{ fontSize: 18, color: "#FFFFFF" }}>📚</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.itemTitle, { color: textPrimary }]}>{selectedSubject}</Text>
            <Text style={[styles.itemSub, { color: textMuted }]}>
              {subjectItems.length} learning resources
            </Text>
          </View>
        </View>

        <View style={styles.segmentRow}>
          {(
            [
              { id: "ALL", label: "All" },
              { id: "NOTES", label: "Notes" },
              { id: "WORKSHEET", label: "Worksheets" },
              { id: "VIDEO", label: "Video" },
            ] as const
          ).map((f) => {
            const active = typeFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setTypeFilter(f.id)}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? "#6366F1" : subCard,
                    borderColor: active ? "#6366F1" : border,
                  },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: "800", color: active ? "#FFFFFF" : textPrimary }}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {subjectItems.length > 0 ? (
          subjectItems.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => openResource(item)}
              style={[styles.subjectCard, { backgroundColor: card, borderColor: border }]}
            >
              <View style={[styles.smallIconBox, { backgroundColor: isDark ? "#1E1B4B" : "#EEF2FF" }]}>
                <Text style={{ fontSize: 18 }}>{getResourceIcon(item)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemTitle, { color: textPrimary }]} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={[styles.itemSub, { color: textMuted }]}>
                  {item.resourceType} · {formatBytes(item.fileSizeBytes)}
                </Text>
              </View>
              <Pressable onPress={() => handleDownloadOrOpen(item)}>
                <Text style={{ fontSize: 16, color: "#6366F1" }}>
                  {isVideoResource(item) ? "▶️" : "⬇️"}
                </Text>
              </Pressable>
            </Pressable>
          ))
        ) : (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <Text style={[styles.itemSub, { color: textMuted }]}>No resources match this filter.</Text>
          </View>
        )}
      </View>
    );
  }

  // SCREEN 4: Document / Notes Reader
  if (subScreen === "reader" && activeResource) {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("subject_items")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]} numberOfLines={1}>
            ← {activeResource.title}
          </Text>
        </Pressable>

        <View style={[styles.readerBar, { backgroundColor: isDark ? "#1E293B" : "#334155" }]}>
          <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}>
            {activeResource.resourceType} · {formatBytes(activeResource.fileSizeBytes)}
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable onPress={() => setReaderScale((s) => Math.max(0.85, s - 0.1))}>
              <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>A-</Text>
            </Pressable>
            <Pressable onPress={() => setReaderScale((s) => Math.min(1.3, s + 0.1))}>
              <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>A+</Text>
            </Pressable>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={[styles.bannerSoft, { backgroundColor: isDark ? "#1E1B4B" : "#EDE9FE", flexDirection: "column", alignItems: "flex-start", gap: 4 }]}>
            <Text style={{ fontSize: 13, fontWeight: "800", color: "#6366F1" }}>
              {activeResource.subjectName}
            </Text>
            <Text style={[styles.sectionTitle, { color: textPrimary }]}>{activeResource.title}</Text>
          </View>

          <Text
            style={{
              fontSize: Math.round(13.5 * readerScale),
              lineHeight: Math.round(20 * readerScale),
              color: textPrimary,
            }}
          >
            {activeResource.noteContent ||
              activeResource.description ||
              "Open or download the attached document using the button below."}
          </Text>
        </View>

        <View style={styles.segmentRow}>
          <Pressable
            onPress={() => handleDownloadOrOpen(activeResource)}
            style={styles.primaryBtnFlex}
          >
            <Text style={styles.primaryBtnText}>⬇️  Download</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              void Share.share({
                message: `${activeResource.title} (${activeResource.subjectName})`,
              }).catch(() => {})
            }
            style={[styles.secondaryBtnFlex, { borderColor: border, backgroundColor: card }]}
          >
            <Text style={[styles.itemTitle, { color: textPrimary }]}>🔗  Share</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // SCREEN 5: Video Lesson
  if (subScreen === "video" && activeResource) {
    return (
      <View style={{ gap: 12 }}>
        <Pressable onPress={() => setSubScreen("subject_items")} style={styles.backRow}>
          <Text style={[styles.backText, { color: textPrimary }]}>← Video Lesson</Text>
        </Pressable>

        <Pressable
          onPress={() => handleDownloadOrOpen(activeResource)}
          style={styles.videoPlayerCard}
        >
          <View style={styles.playBtnCircle}>
            <Text style={{ fontSize: 22, color: "#FFFFFF" }}>▶</Text>
          </View>
          <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "800" }}>
            Tap to Watch Video Lesson
          </Text>
        </Pressable>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>{activeResource.title}</Text>
          <Text style={[styles.itemSub, { color: textMuted }]}>
            {activeResource.subjectName} · {activeResource.uploadedByName}
          </Text>

          <View style={styles.segmentRow}>
            <Pressable
              onPress={() => setSavedIds((prev) => ({ ...prev, [activeResource.id]: !prev[activeResource.id] }))}
              style={[styles.segmentBtn, { backgroundColor: subCard, borderColor: border }]}
            >
              <Text style={[styles.itemTitle, { color: textPrimary }]}>
                {savedIds[activeResource.id] ? "🔖 Saved" : "🔖 Save"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() =>
                void Share.share({
                  message: `${activeResource.title}: ${activeResource.externalUrl || ""}`,
                }).catch(() => {})
              }
              style={[styles.segmentBtn, { backgroundColor: subCard, borderColor: border }]}
            >
              <Text style={[styles.itemTitle, { color: textPrimary }]}>🔗 Share</Text>
            </Pressable>
          </View>

          <View style={styles.segmentRow}>
            {(["description", "chapters", "related"] as const).map((t) => {
              const active = videoTab === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => setVideoTab(t)}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? "#6366F1" : subCard,
                      borderColor: active ? "#6366F1" : border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: "800",
                      color: active ? "#FFFFFF" : textPrimary,
                      textTransform: "capitalize",
                    }}
                  >
                    {t}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.itemSub, { color: textMuted }]}>
            {videoTab === "description"
              ? activeResource.description || "Video lesson for class revision and practice."
              : videoTab === "chapters"
                ? `Folder: ${activeResource.folderName || activeResource.subjectName}`
                : `${items.filter((i) => i.subjectName === activeResource.subjectName).length} materials in ${activeResource.subjectName}`}
          </Text>
        </View>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  heroCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#6366F1",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  heroSub: { color: "#E0E7FF", fontSize: 12, fontWeight: "600", marginTop: 3 },
  heroIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  catTile: {
    width: "48%",
    flexGrow: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    alignItems: "center",
    gap: 8,
  },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  linkText: { fontSize: 12, fontWeight: "800", color: "#6366F1" },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  smallIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontSize: 13.5, fontWeight: "700" },
  itemSub: { fontSize: 12, lineHeight: 17 },
  backRow: { paddingVertical: 4 },
  backText: { fontSize: 16, fontWeight: "800" },
  searchInput: { borderWidth: 1, borderRadius: 14, padding: 11, fontSize: 13.5 },
  segmentRow: { flexDirection: "row", gap: 8 },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    alignItems: "center",
  },
  subjectCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  bannerSoft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    padding: 14,
  },
  readerBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  primaryBtnFlex: {
    flex: 1,
    backgroundColor: "#6366F1",
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  secondaryBtnFlex: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: "center",
  },
  videoPlayerCard: {
    height: 175,
    borderRadius: 20,
    backgroundColor: "#1E1B4B",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  playBtnCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#6366F1",
    alignItems: "center",
    justifyContent: "center",
  },
  stitchBannerCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.5)",
    padding: 16,
  },
  stitchCatTile: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 8,
  },
  stitchGroupedCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(34, 211, 238, 0.4)",
    overflow: "hidden",
  },
  stitchListRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
  },
});
