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
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [dislikedIds, setDislikedIds] = useState<Record<string, boolean>>({});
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
    const categories: Array<{
      label: string;
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
      filter: TypeFilter;
    }> = [
      { label: "Notes", icon: "description", color: STITCH_COLORS.gradientStart, filter: "NOTES" },
      { label: "E-Books", icon: "menu-book", color: STITCH_COLORS.skyAccent, filter: "PDF" },
      { label: "Worksheets", icon: "assignment", color: STITCH_COLORS.emeraldAccent, filter: "WORKSHEET" },
      { label: "Video Lessons", icon: "smart-display", color: STITCH_COLORS.roseAccent, filter: "VIDEO" },
      { label: "Presentations", icon: "slideshow", color: STITCH_COLORS.amberAccent, filter: "PRESENTATION" },
      { label: "Question Bank", icon: "quiz", color: STITCH_COLORS.gradientStart, filter: "ALL" },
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
          <MaterialIcons name="library-books" size={36} color={STITCH_COLORS.neonCyan} />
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
                style={[styles.stitchCatTile, { alignItems: "center", justifyContent: "center", paddingVertical: 14 }]}
              >
                <MaterialIcons name={cat.icon} size={28} color={cat.color} />
                <Text style={[styles.itemTitle, { color: "#0F172A", textAlign: "center" }]}>
                  {cat.label}
                </Text>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        <View style={{ gap: 8 }}>
          <View style={[styles.rowBetween, { paddingHorizontal: 4 }]}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>Recently Added</Text>
            <Pressable
              onPress={() => {
                setSubjectTab("all");
                setSubScreen("subjects");
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#FFFFFF" }}>
                View All
              </Text>
            </Pressable>
          </View>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.stitchGroupedCard}
          >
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
      </View>
    );
  }

  // SCREEN 2: Subjects & Downloaded (Stitch Gradient Design)
  if (subScreen === "subjects") {
    const subjectIconMeta = (subject: string, idx: number): {
      icon: keyof typeof MaterialIcons.glyphMap;
      color: string;
    } => {
      const s = subject.toLowerCase();
      if (s.includes("math")) return { icon: "functions", color: STITCH_COLORS.gradientStart };
      if (s.includes("sci")) return { icon: "science", color: STITCH_COLORS.amberAccent };
      if (s.includes("eng")) return { icon: "menu-book", color: STITCH_COLORS.skyAccent };
      if (s.includes("social") || s.includes("hist") || s.includes("geo"))
        return { icon: "public", color: STITCH_COLORS.emeraldAccent };
      if (s.includes("hindi") || s.includes("lang") || s.includes("sans"))
        return { icon: "translate", color: STITCH_COLORS.roseAccent };
      if (s.includes("comp") || s.includes("it"))
        return { icon: "computer", color: STITCH_COLORS.gradientStart };
      const palette: Array<{ icon: keyof typeof MaterialIcons.glyphMap; color: string }> = [
        { icon: "functions", color: STITCH_COLORS.gradientStart },
        { icon: "science", color: STITCH_COLORS.amberAccent },
        { icon: "menu-book", color: STITCH_COLORS.skyAccent },
        { icon: "public", color: STITCH_COLORS.emeraldAccent },
      ];
      return palette[idx % palette.length];
    };

    const savedCount = Object.keys(savedIds).length;

    return (
      <View style={{ gap: 12 }}>
        <Pressable
          onPress={() => setSubScreen("hub")}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="chevron-left" size={22} color="#FFFFFF" />
          </View>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>Study Materials</Text>
        </Pressable>

        {/* Search Bar */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <LinearGradient
            colors={STITCH_GRADIENTS.pastelCard}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              borderRadius: 9999,
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              paddingHorizontal: 14,
              paddingVertical: 8,
            }}
          >
            <MaterialIcons name="search" size={20} color="#334155" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search subject or material..."
              placeholderTextColor="#475569"
              style={{ flex: 1, fontSize: 14, color: "#0F172A", padding: 0 }}
            />
          </LinearGradient>

          <Pressable
            onPress={() => {
              if (searchQuery) setSearchQuery("");
              else setSubjectTab((prev) => (prev === "all" ? "downloaded" : "all"));
            }}
            accessibilityLabel="Filter materials"
          >
            <LinearGradient
              colors={STITCH_GRADIENTS.pastelCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name={searchQuery ? "close" : "filter-list"} size={20} color={STITCH_COLORS.gradientStart} />
            </LinearGradient>
          </Pressable>
        </View>

        {/* 2-Tab Segmented Control */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {(
            [
              { id: "all", label: "All Subjects" },
              { id: "downloaded", label: savedCount > 0 ? `Downloaded (${savedCount})` : "Downloaded" },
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
                style={{
                  flex: 1,
                  borderRadius: 9999,
                  paddingVertical: 7,
                  alignItems: "center",
                  backgroundColor: active ? "#FFFFFF" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: active ? STITCH_COLORS.gradientStart : "#334155",
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {/* Subjects List */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.stitchGroupedCard}
        >
          {subjects.length > 0 ? (
            subjects.map((subj, idx) => {
              const meta = subjectIconMeta(subj.name, idx);
              return (
                <Pressable
                  key={subj.name}
                  onPress={() => {
                    setSelectedSubject(subj.name);
                    setTypeFilter("ALL");
                    setSubScreen("subject_items");
                  }}
                  style={[
                    styles.stitchListRow,
                    idx > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: "rgba(148, 163, 184, 0.4)",
                    },
                  ]}
                >
                  <MaterialIcons name={meta.icon} size={26} color={meta.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: "#0F172A" }]} numberOfLines={1}>
                      {subj.name}
                    </Text>
                    <Text
                      style={[styles.itemSub, { color: "#334155", fontVariant: ["tabular-nums"] }]}
                      numberOfLines={1}
                    >
                      {subj.count} Materials
                    </Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={22} color="#334155" />
                </Pressable>
              );
            })
          ) : (
            <View style={{ padding: 16 }}>
              <Text style={[styles.itemSub, { color: "#334155" }]}>No matching subjects found.</Text>
            </View>
          )}
        </LinearGradient>
      </View>
    );
  }

  // SCREEN 3: Subject Materials (Stitch Gradient Design)
  if (subScreen === "subject_items") {
    const subjLower = selectedSubject.toLowerCase();
    const bannerIcon: keyof typeof MaterialIcons.glyphMap = subjLower.includes("math")
      ? "functions"
      : subjLower.includes("sci")
        ? "science"
        : subjLower.includes("eng")
          ? "menu-book"
          : subjLower.includes("social") || subjLower.includes("hist")
            ? "public"
            : subjLower.includes("hindi")
              ? "translate"
              : subjLower.includes("comp")
                ? "computer"
                : "library-books";

    return (
      <View style={{ gap: 12 }}>
        <Pressable
          onPress={() => setSubScreen("subjects")}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="chevron-left" size={22} color="#FFFFFF" />
          </View>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }} numberOfLines={1}>
            {selectedSubject}
          </Text>
        </Pressable>

        {/* Glowing Gradient Subject Banner */}
        <LinearGradient
          colors={STITCH_GRADIENTS.cta}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.stitchBannerCard}
        >
          <MaterialIcons name={bannerIcon} size={34} color={STITCH_COLORS.neonCyan} />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{selectedSubject}</Text>
            <Text style={styles.heroSub}>
              {subjectItems.length} Materials
            </Text>
          </View>
        </LinearGradient>

        {/* Material Type Filter Pills */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {(
            [
              { id: "ALL", label: `All (${subjectItems.length})` },
              { id: "NOTES", label: "Notes" },
              { id: "WORKSHEET", label: "Sheets" },
              { id: "VIDEO", label: "Videos" },
            ] as const
          ).map((f) => {
            const active = typeFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setTypeFilter(f.id)}
                style={{
                  flex: 1,
                  borderRadius: 9999,
                  paddingVertical: 7,
                  alignItems: "center",
                  backgroundColor: active ? "#FFFFFF" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: active ? STITCH_COLORS.gradientStart : "#334155",
                  }}
                  numberOfLines={1}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {/* Materials List */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.stitchGroupedCard}
        >
          {subjectItems.length > 0 ? (
            subjectItems.map((item, idx) => {
              const t = item.resourceType.toUpperCase();
              const isVid = isVideoResource(item);
              const iconName: keyof typeof MaterialIcons.glyphMap = isVid
                ? "play-circle"
                : t === "PRESENTATION"
                  ? "slideshow"
                  : t === "WORKSHEET"
                    ? "description"
                    : "picture-as-pdf";
              const iconColor = isVid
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
                    <Text
                      style={[styles.itemSub, { color: "#334155", fontVariant: ["tabular-nums"] }]}
                      numberOfLines={1}
                    >
                      {item.resourceType} • {formatBytes(item.fileSizeBytes)}
                    </Text>
                  </View>
                  <Pressable onPress={() => handleDownloadOrOpen(item)} hitSlop={8}>
                    <MaterialIcons
                      name={isVid ? "play-circle" : "download"}
                      size={23}
                      color={STITCH_COLORS.gradientStart}
                    />
                  </Pressable>
                </Pressable>
              );
            })
          ) : (
            <View style={{ padding: 16 }}>
              <Text style={[styles.itemSub, { color: "#334155" }]}>
                No resources match this filter.
              </Text>
            </View>
          )}
        </LinearGradient>
      </View>
    );
  }

  // SCREEN 4: Document / Notes Reader (Stitch Gradient Design)
  if (subScreen === "reader" && activeResource) {
    const isSaved = Boolean(savedIds[activeResource.id]);
    return (
      <View style={{ gap: 14 }}>
        {/* Contextual Header */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <Pressable
            onPress={() => setSubScreen("subject_items")}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="Go back"
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={{ flex: 1, fontSize: 16, fontWeight: "700", color: "#FFFFFF", textAlign: "center" }} numberOfLines={1}>
            {activeResource.title}
          </Text>
          <Pressable
            onPress={() => handleDownloadOrOpen(activeResource)}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityLabel="More options"
          >
            <MaterialIcons name={isSaved ? "bookmark" : "more-vert"} size={20} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* Document Viewer Toolbar */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            borderRadius: 999,
            backgroundColor: "rgba(15, 12, 41, 0.6)",
            borderWidth: 1,
            borderColor: "rgba(157, 77, 255, 0.4)",
            paddingHorizontal: 16,
            paddingVertical: 8,
          }}
        >
          <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
            {activeResource.resourceType} • {Math.round(readerScale * 100)}%
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Pressable
              onPress={() => setReaderScale((s) => Math.max(0.85, Number((s - 0.1).toFixed(2))))}
              hitSlop={8}
              accessibilityLabel="Zoom out"
            >
              <MaterialIcons name="zoom-out" size={20} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => setReaderScale((s) => Math.min(1.3, Number((s + 0.1).toFixed(2))))}
              hitSlop={8}
              accessibilityLabel="Zoom in"
            >
              <MaterialIcons name="zoom-in" size={20} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => setReaderScale((s) => (s === 1 ? 1.15 : 1))}
              hitSlop={8}
              accessibilityLabel="Toggle zoom fit"
            >
              <MaterialIcons name="fullscreen" size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        {/* Document Page Card */}
        <View
          style={{
            borderRadius: 16,
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.45)",
            padding: 16,
            gap: 12,
          }}
        >
          <View
            style={{
              borderRadius: 12,
              backgroundColor: "rgba(124, 58, 237, 0.14)",
              padding: 12,
              alignItems: "center",
              gap: 2,
            }}
          >
            <Text style={{ fontSize: 15, fontWeight: "700", color: STITCH_COLORS.gradientStart }}>
              {activeResource.subjectName}
            </Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
              {activeResource.title}
            </Text>
          </View>

          <Text
            style={{
              fontSize: Math.round(14 * readerScale),
              lineHeight: Math.round(21 * readerScale),
              color: "#1E293B",
            }}
          >
            {activeResource.noteContent ||
              activeResource.description ||
              "Open or download the attached document using the Download button below."}
          </Text>

          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: "#E2E8F0",
              paddingTop: 8,
              flexDirection: "row",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ fontSize: 11, color: "#64748B", fontVariant: ["tabular-nums"] }}>
              Size: {formatBytes(activeResource.fileSizeBytes)}
            </Text>
            <Text style={{ fontSize: 11, color: STITCH_COLORS.gradientStart, fontWeight: "700" }}>
              {isSaved ? "Saved Offline" : "Tap Download to Save"}
            </Text>
          </View>
        </View>

        {/* Bottom Action Buttons */}
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Pressable onPress={() => handleDownloadOrOpen(activeResource)} style={{ flex: 1 }}>
            <LinearGradient
              colors={STITCH_GRADIENTS.cta}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{
                height: 46,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.5)",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <MaterialIcons name="download" size={20} color="#FFFFFF" />
              <Text style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "700" }}>Download</Text>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() =>
              void Share.share({
                message: `${activeResource.title} (${activeResource.subjectName})`,
              }).catch(() => {})
            }
            style={{
              flex: 1,
              height: 46,
              borderRadius: 999,
              backgroundColor: "rgba(15, 12, 41, 0.35)",
              borderWidth: 1,
              borderColor: "rgba(34, 211, 238, 0.4)",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <MaterialIcons name="share" size={20} color="#FFFFFF" />
            <Text style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "700" }}>Share</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // SCREEN 5: Video Lesson (Stitch Gradient Design)
  if (subScreen === "video" && activeResource) {
    const isLiked = Boolean(likedIds[activeResource.id]);
    const isDisliked = Boolean(dislikedIds[activeResource.id]);
    const isSaved = Boolean(savedIds[activeResource.id]);
    const relatedItems = items.filter(
      (i) => i.subjectName === activeResource.subjectName && i.id !== activeResource.id,
    );

    return (
      <View style={{ gap: 16 }}>
        {/* Contextual Header */}
        <Pressable
          onPress={() => setSubScreen("subject_items")}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: "rgba(157, 77, 255, 0.45)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialIcons name="chevron-left" size={24} color="#FFFFFF" />
          </View>
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>Video Lesson</Text>
        </Pressable>

        {/* Glowing Video Player Frame */}
        <View
          style={{
            borderRadius: 20,
            overflow: "hidden",
            backgroundColor: STITCH_COLORS.bgDeep,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.5)",
          }}
        >
          <LinearGradient
            colors={STITCH_GRADIENTS.hero}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              minHeight: 180,
              padding: 20,
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
            }}
          >
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF", textAlign: "center" }}>
              {activeResource.title}
            </Text>
            <View
              style={{
                borderRadius: 999,
                backgroundColor: "rgba(15, 12, 41, 0.55)",
                borderWidth: 1,
                borderColor: "rgba(34, 211, 238, 0.4)",
                paddingHorizontal: 12,
                paddingVertical: 4,
              }}
            >
              <Text style={{ fontSize: 12, color: "#FFFFFF", fontWeight: "600" }}>
                {activeResource.subjectName} • {activeResource.uploadedByName}
              </Text>
            </View>
            <Pressable
              onPress={() => handleDownloadOrOpen(activeResource)}
              accessibilityLabel="Play video"
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: "rgba(255, 255, 255, 0.95)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialIcons name="play-arrow" size={34} color={STITCH_COLORS.gradientStart} />
            </Pressable>
          </LinearGradient>

          {/* Player Controls Bar */}
          <View style={{ paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "rgba(15, 12, 41, 0.92)", gap: 6 }}>
            <View style={{ height: 5, width: "100%", borderRadius: 999, backgroundColor: "rgba(186, 230, 253, 0.25)", overflow: "hidden" }}>
              <LinearGradient
                colors={[STITCH_COLORS.neonCyan, STITCH_COLORS.gradientMid]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={{ height: "100%", width: "33%", borderRadius: 999 }}
              />
            </View>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 11, color: "#FFFFFF", fontVariant: ["tabular-nums"] }}>
                Tap Play to Open Video
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <MaterialIcons name="volume-up" size={18} color="#FFFFFF" />
                <Pressable onPress={() => handleDownloadOrOpen(activeResource)} hitSlop={8}>
                  <MaterialIcons name="fullscreen" size={18} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        {/* Lesson Title & Engagement Pills */}
        <View style={{ gap: 10 }}>
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#FFFFFF" }}>
              {activeResource.title}
            </Text>
            <Text style={{ fontSize: 12, color: "rgba(255, 255, 255, 0.9)", fontVariant: ["tabular-nums"] }}>
              {activeResource.subjectName} • {formatBytes(activeResource.fileSizeBytes)}
            </Text>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Pressable
              onPress={() => {
                setLikedIds((prev) => ({ ...prev, [activeResource.id]: !isLiked }));
                if (!isLiked) setDislikedIds((prev) => ({ ...prev, [activeResource.id]: false }));
              }}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                }}
              >
                <MaterialIcons
                  name="thumb-up"
                  size={17}
                  color={isLiked ? STITCH_COLORS.gradientStart : "#334155"}
                />
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A", fontVariant: ["tabular-nums"] }}>
                  {isLiked ? "Liked" : "Like"}
                </Text>
              </LinearGradient>
            </Pressable>

            <Pressable
              onPress={() => {
                setDislikedIds((prev) => ({ ...prev, [activeResource.id]: !isDisliked }));
                if (!isDisliked) setLikedIds((prev) => ({ ...prev, [activeResource.id]: false }));
              }}
              accessibilityLabel="Dislike"
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                }}
              >
                <MaterialIcons
                  name="thumb-down"
                  size={17}
                  color={isDisliked ? STITCH_COLORS.roseAccent : "#334155"}
                />
              </LinearGradient>
            </Pressable>

            <Pressable
              onPress={() => setSavedIds((prev) => ({ ...prev, [activeResource.id]: !isSaved }))}
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                }}
              >
                <MaterialIcons
                  name={isSaved ? "bookmark" : "bookmark-border"}
                  size={17}
                  color={STITCH_COLORS.gradientStart}
                />
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                  {isSaved ? "Saved" : "Save"}
                </Text>
              </LinearGradient>
            </Pressable>

            <Pressable
              onPress={() =>
                void Share.share({
                  message: `${activeResource.title}: ${activeResource.externalUrl || ""}`,
                }).catch(() => {})
              }
            >
              <LinearGradient
                colors={STITCH_GRADIENTS.pastelCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: "rgba(34, 211, 238, 0.4)",
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                }}
              >
                <MaterialIcons name="share" size={17} color={STITCH_COLORS.gradientStart} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: "#0F172A" }}>Share</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>

        {/* 3-Tab Segmented Control */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flexDirection: "row", borderRadius: 9999, padding: 4, gap: 4 }}
        >
          {(
            [
              { id: "description", label: "Description" },
              { id: "chapters", label: "Chapters" },
              { id: "related", label: "Related" },
            ] as const
          ).map((t) => {
            const active = videoTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setVideoTab(t.id)}
                style={{
                  flex: 1,
                  borderRadius: 9999,
                  paddingVertical: 7,
                  alignItems: "center",
                  backgroundColor: active ? "#FFFFFF" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: active ? STITCH_COLORS.gradientStart : "#334155",
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </LinearGradient>

        {/* Tab Panel */}
        <LinearGradient
          colors={STITCH_GRADIENTS.pastelCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "rgba(34, 211, 238, 0.4)",
            padding: 16,
            gap: 10,
          }}
        >
          {videoTab === "description" ? (
            <>
              <Text style={{ fontSize: 13.5, color: "#334155", lineHeight: 20 }}>
                {activeResource.description ||
                  "Learn key concepts with step-by-step explanations, examples, and revision notes."}
              </Text>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>
                  Topics Covered:
                </Text>
                {[
                  "Core Concept Overview",
                  "Step-by-Step Worked Examples",
                  "Real-life Applications",
                  "Practice & Revision Questions",
                ].map((topic) => (
                  <View key={topic} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <MaterialIcons name="check" size={18} color={STITCH_COLORS.gradientStart} />
                    <Text style={{ fontSize: 12.5, color: "#334155" }}>{topic}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : videoTab === "chapters" ? (
            <View style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A" }}>
                  00:00 • {activeResource.folderName || activeResource.subjectName} Intro
                </Text>
                <Text style={{ fontSize: 12, fontWeight: "600", color: STITCH_COLORS.gradientStart, fontVariant: ["tabular-nums"] }}>
                  Part 1
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A" }}>
                  Worked Examples &amp; Practice
                </Text>
                <Text style={{ fontSize: 12, fontWeight: "600", color: STITCH_COLORS.gradientStart, fontVariant: ["tabular-nums"] }}>
                  Part 2
                </Text>
              </View>
            </View>
          ) : relatedItems.length > 0 ? (
            <View style={{ gap: 8 }}>
              {relatedItems.slice(0, 4).map((rel) => (
                <Pressable
                  key={rel.id}
                  onPress={() => openResource(rel)}
                  style={styles.rowBetween}
                >
                  <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A", flex: 1 }} numberOfLines={1}>
                    {rel.title}
                  </Text>
                  <Text style={{ fontSize: 12, color: STITCH_COLORS.gradientStart, fontWeight: "600" }}>
                    {rel.resourceType}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={{ fontSize: 12.5, color: "#334155" }}>
              No other materials in {activeResource.subjectName} yet.
            </Text>
          )}
        </LinearGradient>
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
