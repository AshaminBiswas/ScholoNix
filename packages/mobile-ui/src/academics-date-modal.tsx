import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ChevronLeft, ChevronRight, X } from "lucide-react-native";
import type { AcademicsThemeTokens, MobileLocale } from "@scholonix/mobile-shared";
import { USE_NATIVE_DRIVER } from "./smooth-motion";

export interface AcademicsDateModalProps {
  visible: boolean;
  valueIso: string; // YYYY-MM-DD
  minIso?: string;
  locale: MobileLocale;
  tokens: AcademicsThemeTokens;
  title: string;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
}

function parseIsoParts(iso: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    if (y >= 1970 && mo >= 0 && mo <= 11 && d >= 1 && d <= 31) {
      return { year: y, month: mo, day: d };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

export function formatIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function AcademicDatePickerModal({
  visible,
  valueIso,
  minIso,
  locale,
  tokens,
  title,
  onSelect,
  onClose,
}: AcademicsDateModalProps) {
  const parsed = useMemo(() => parseIsoParts(valueIso), [valueIso]);
  const [cursorYear, setCursorYear] = useState(parsed.year);
  const [cursorMonth, setCursorMonth] = useState(parsed.month);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const webNoOutline =
    Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as never)
      : undefined;

  useEffect(() => {
    if (visible) {
      setCursorYear(parsed.year);
      setCursorMonth(parsed.month);
      fadeAnim.setValue(0);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    }
  }, [fadeAnim, parsed.month, parsed.year, visible]);

  const localeTag = locale === "hi" ? "hi-IN" : locale === "bn" ? "bn-IN" : locale === "ar" ? "ar-EG" : "en-US";

  const monthHeading = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(localeTag, {
        month: "long",
        year: "numeric",
      }).format(new Date(cursorYear, cursorMonth, 1));
    } catch {
      return `${cursorYear}-${String(cursorMonth + 1).padStart(2, "0")}`;
    }
  }, [cursorMonth, cursorYear, localeTag]);

  const weekdayHeaders = ["S", "M", "T", "W", "T", "F", "S"];

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(cursorYear, cursorMonth, 1).getDay();
    const totalDays = new Date(cursorYear, cursorMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= totalDays; d += 1) {
      cells.push({ day: d, iso: formatIsoDate(cursorYear, cursorMonth, d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
    }
    const rows: Array<Array<{ day: number | null; iso: string | null }>> = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [cursorMonth, cursorYear]);

  const shiftMonth = (delta: number) => {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        style={[styles.backdrop, { backgroundColor: tokens.modalOverlayBg }]}
      >
        <Pressable onPress={(e) => e.stopPropagation()} style={styles.sheetOuter}>
          <Animated.View
            style={[
              styles.card,
              {
                backgroundColor: tokens.modalBg,
                borderColor: tokens.modalBorder,
                opacity: fadeAnim,
                transform: [
                  {
                    scale: fadeAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.96, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.headerRow}>
              <Text style={[styles.title, { color: tokens.textPrimary }]}>{title}</Text>
              <Pressable onPress={onClose} style={[styles.closeBtn, webNoOutline]}>
                <X size={18} color={tokens.textMuted} />
              </Pressable>
            </View>

            <View style={styles.monthBar}>
              <Pressable
                onPress={() => shiftMonth(-1)}
                style={[styles.navBtn, { backgroundColor: tokens.periodBadge.bg }, webNoOutline]}
              >
                <ChevronLeft size={18} color={tokens.textRoyal} />
              </Pressable>
              <Text style={[styles.monthText, { color: tokens.textPrimary }]}>
                {monthHeading}
              </Text>
              <Pressable
                onPress={() => shiftMonth(1)}
                style={[styles.navBtn, { backgroundColor: tokens.periodBadge.bg }, webNoOutline]}
              >
                <ChevronRight size={18} color={tokens.textRoyal} />
              </Pressable>
            </View>

            <View style={styles.weekHeaderRow}>
              {weekdayHeaders.map((w, idx) => (
                <Text key={`${w}-${idx}`} style={[styles.weekdayText, { color: tokens.textMuted }]}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.gridWrap}>
              {calendarCells.map((row, rIdx) => (
                <View key={`row-${rIdx}`} style={styles.gridRow}>
                  {row.map((cell, cIdx) => {
                    if (!cell.day || !cell.iso) {
                      return <View key={`blank-${rIdx}-${cIdx}`} style={styles.daySlot} />;
                    }
                    const selected = cell.iso === valueIso;
                    const disabled = Boolean(minIso && cell.iso < minIso);
                    return (
                      <Pressable
                        key={cell.iso}
                        disabled={disabled}
                        onPress={() => {
                          onSelect(cell.iso!);
                          onClose();
                        }}
                        style={[
                          styles.dayBtn,
                          selected
                            ? { backgroundColor: tokens.activeTabGradient[1] }
                            : null,
                          disabled ? { opacity: 0.35 } : null,
                          webNoOutline,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayNum,
                            {
                              color: selected ? "#FFFFFF" : tokens.textPrimary,
                              fontWeight: selected ? "800" : "600",
                            },
                          ]}
                        >
                          {cell.day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 18,
  },
  sheetOuter: {
    width: "100%",
    maxWidth: 360,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    shadowColor: "#080B63",
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  monthBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  monthText: {
    fontSize: 15,
    fontWeight: "700",
  },
  weekHeaderRow: {
    flexDirection: "row",
  },
  weekdayText: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
  },
  gridWrap: {
    gap: 4,
  },
  gridRow: {
    flexDirection: "row",
  },
  daySlot: {
    flex: 1,
    height: 38,
  },
  dayBtn: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dayNum: {
    fontSize: 13.5,
    fontVariant: ["tabular-nums"],
  },
});
