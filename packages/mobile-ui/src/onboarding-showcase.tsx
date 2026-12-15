import React, { useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BarChart3,
  Bus,
  CalendarCheck,
  Check,
  CircleDollarSign,
  GraduationCap,
  Users,
} from "lucide-react-native";
import {
  RADII,
  SPACING,
  getOnboardingThemeTokens,
  type MobileLocale,
  type OnboardingThemeTokens,
  type ResolvedThemeMode,
} from "@scholonix/mobile-shared";
import { CosmicWaveBackdrop, GraduationCapEmblem } from "./cosmic-artwork";
import { useHardwareBack } from "./use-hardware-back";

interface OnboardingShowcaseProps {
  mode: ResolvedThemeMode;
  locale?: MobileLocale;
  onToggleTheme?: () => void;
  onChangeLocale?: (locale: MobileLocale) => void;
  onComplete: () => void;
  isFocused?: boolean;
}

export function OnboardingShowcase({
  mode,
  onComplete,
  isFocused = true,
}: OnboardingShowcaseProps) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const slideWidth = Math.max(width, 320);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [activeStep, setActiveStep] = useState(0);

  const tokens = getOnboardingThemeTokens(mode);

  const goToStep = (stepIndex: number) => {
    const clamped = Math.max(0, Math.min(2, stepIndex));
    setActiveStep(clamped);
    scrollRef.current?.scrollTo({ x: clamped * slideWidth, animated: true });
  };

  useHardwareBack(() => {
    if (activeStep > 0) {
      goToStep(activeStep - 1);
      return true;
    }
    return false;
  }, isFocused);

  const handleMomentumScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const nextStep = Math.round(offsetX / slideWidth);
    if (nextStep >= 0 && nextStep <= 2) {
      setActiveStep(nextStep);
    }
  };

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={tokens.backdropGradient}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <CosmicWaveBackdrop tokens={tokens} mode={mode} />

      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>

        {/* Horizontal 3-Slide Pager */}
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleMomentumScrollEnd}
          scrollEventThrottle={16}
          style={styles.pager}
        >
          {/* SLIDE 1: Welcome */}
          <View style={[styles.slideContainer, { width: slideWidth }]}>
            <View style={styles.slideInner}>
              <View style={styles.spacerTop} />

              <View style={styles.welcomeCenter}>
                <View style={styles.capEmblemWrap}>
                  <GraduationCapEmblem tokens={tokens} width={136} height={112} />
                </View>

                <Text style={[styles.displayTitle, { color: tokens.headlineText }]}>
                  {t("onboarding.brandTitle")}
                </Text>
                <Text style={[styles.brandSubtitle, { color: tokens.subtitleText }]}>
                  {t("onboarding.brandSubtitle")}
                </Text>
                <Text style={[styles.taglineCopy, { color: tokens.bodyText }]}>
                  {t("onboarding.welcomeTagline")}
                </Text>
              </View>

              <View style={styles.footerOnlyDots}>
                <OnboardingDots activeStep={activeStep} onSelectStep={goToStep} tokens={tokens} />
              </View>
            </View>
          </View>

          {/* SLIDE 2: Manage Your School, Effortlessly */}
          <View style={[styles.slideContainer, { width: slideWidth }]}>
            <View style={styles.slideInner}>
              <SchoolDashboardStage tokens={tokens} />

              <View style={styles.copyBlock}>
                <Text style={[styles.headlineLg, { color: tokens.headlineText }]}>
                  {t("onboarding.effortlessTitle")}
                </Text>
                <Text style={[styles.bodyMd, { color: tokens.bodyText }]}>
                  {t("onboarding.effortlessSubtitle")}
                </Text>
              </View>

              <OnboardingFooterControls
                activeStep={activeStep}
                onSelectStep={goToStep}
                onSkip={onComplete}
                ctaLabel={t("onboarding.next")}
                onPrimaryPress={() => goToStep(2)}
                tokens={tokens}
              />
            </View>
          </View>

          {/* SLIDE 3: All-in-One School Management */}
          <View style={[styles.slideContainer, { width: slideWidth }]}>
            <View style={styles.slideInner}>
              <GlassChecklistStage tokens={tokens} />

              <View style={styles.copyBlock}>
                <Text style={[styles.headlineLg, { color: tokens.headlineText }]}>
                  {t("onboarding.allInOneTitle")}
                </Text>
                <Text style={[styles.bodyMd, { color: tokens.bodyText }]}>
                  {t("onboarding.allInOneSubtitle")}
                </Text>
              </View>

              <OnboardingFooterControls
                activeStep={activeStep}
                onSelectStep={goToStep}
                onSkip={onComplete}
                ctaLabel={t("onboarding.getStarted")}
                onPrimaryPress={onComplete}
                tokens={tokens}
              />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function SchoolDashboardStage({ tokens }: { tokens: OnboardingThemeTokens }) {
  const { t } = useTranslation();

  const tiles = [
    {
      key: "students",
      label: t("onboarding.tiles.students"),
      Icon: Users,
      pos: { top: 0, left: 4, transform: [{ rotate: "-3deg" }] },
    },
    {
      key: "academics",
      label: t("onboarding.tiles.academics"),
      Icon: GraduationCap,
      pos: { top: 0, right: 4, transform: [{ rotate: "3deg" }] },
    },
    {
      key: "attendance",
      label: t("onboarding.tiles.attendance"),
      Icon: CalendarCheck,
      pos: { top: 96, left: 0 },
    },
    {
      key: "fees",
      label: t("onboarding.tiles.fees"),
      Icon: CircleDollarSign,
      pos: { top: 96, right: 0 },
    },
    {
      key: "transport",
      label: t("onboarding.tiles.transport"),
      Icon: Bus,
      pos: { top: 192, left: 4 },
    },
    {
      key: "reports",
      label: t("onboarding.tiles.reports"),
      Icon: BarChart3,
      pos: { top: 192, right: 4 },
    },
  ] as const;

  return (
    <View style={styles.stageDashboard}>
      <View
        style={[
          styles.ambientRing,
          { borderColor: tokens.ambientRingBorder },
        ]}
      />

      {/* Central Floating Glass Dashboard */}
      <View
        style={[
          styles.glassDashboard,
          {
            backgroundColor: tokens.glassCardBg,
            borderColor: tokens.glassCardBorder,
          },
        ]}
      >
        <View style={styles.chromeWrap}>
          <View style={styles.chromeDotsRow}>
            <View style={[styles.chromeDot, { backgroundColor: tokens.tileLabel, opacity: 0.85 }]} />
            <View style={[styles.chromeDot, { backgroundColor: tokens.tileLabel, opacity: 0.65 }]} />
            <View style={[styles.chromeDot, { backgroundColor: tokens.tileLabel, opacity: 0.45 }]} />
          </View>
          <View style={[styles.skelBarLong, { backgroundColor: tokens.tileLabel, opacity: 0.25 }]} />
          <View style={[styles.skelBarShort, { backgroundColor: tokens.tileLabel, opacity: 0.16 }]} />
        </View>

        <Svg width={132} height={94} viewBox="0 0 136 96" fill="none">
          <Defs>
            <SvgLinearGradient id="schoolBodyGrad" x1="20" y1="26" x2="116" y2="88" gradientUnits="userSpaceOnUse">
              <Stop offset="0%" stopColor={tokens.emblemPrimary} />
              <Stop offset="100%" stopColor={tokens.emblemAccent} />
            </SvgLinearGradient>
            <SvgLinearGradient id="schoolWingGrad" x1="12" y1="48" x2="40" y2="86" gradientUnits="userSpaceOnUse">
              <Stop offset="0%" stopColor={tokens.emblemPrimary} stopOpacity={0.92} />
              <Stop offset="100%" stopColor={tokens.emblemAccent} stopOpacity={0.85} />
            </SvgLinearGradient>
          </Defs>
          <Path d="M68 6V22" stroke={tokens.emblemPrimary} strokeWidth={2.5} strokeLinecap="round" />
          <Path d="M68 7L84 11.5L68 16V7Z" fill={tokens.emblemPrimary} />

          <Rect x={12} y={48} width={28} height={36} rx={3} fill="url(#schoolWingGrad)" />
          <Rect x={18} y={55} width={6} height={8} rx={1.5} fill="#6815F5" fillOpacity={0.45} />
          <Rect x={28} y={55} width={6} height={8} rx={1.5} fill="#6815F5" fillOpacity={0.45} />
          <Rect x={18} y={68} width={6} height={8} rx={1.5} fill="#6815F5" fillOpacity={0.45} />
          <Rect x={28} y={68} width={6} height={8} rx={1.5} fill="#6815F5" fillOpacity={0.45} />

          <Rect x={96} y={48} width={28} height={36} rx={3} fill="url(#schoolWingGrad)" />
          <Rect x={102} y={55} width={6} height={8} rx={1.5} fill="#6815F5" fillOpacity={0.45} />
          <Rect x={112} y={55} width={6} height={8} rx={1.5} fill="#6815F5" fillOpacity={0.45} />
          <Rect x={102} y={68} width={6} height={8} rx={1.5} fill="#6815F5" fillOpacity={0.45} />
          <Rect x={112} y={68} width={6} height={8} rx={1.5} fill="#6815F5" fillOpacity={0.45} />

          <Rect x={38} y={38} width={60} height={46} rx={3} fill="url(#schoolBodyGrad)" />
          <Path d="M33 38L68 18L103 38H33Z" fill={tokens.emblemPrimary} />
          <Circle cx={68} cy={30} r={4.5} fill="#6815F5" fillOpacity={0.55} />
          <Rect x={46} y={46} width={8} height={10} rx={1.5} fill="#6815F5" fillOpacity={0.4} />
          <Rect x={82} y={46} width={8} height={10} rx={1.5} fill="#6815F5" fillOpacity={0.4} />
          <Rect x={61} y={58} width={14} height={26} rx={2} fill="#6815F5" fillOpacity={0.6} />
          <Rect x={8} y={84} width={120} height={5} rx={2.5} fill={tokens.emblemPrimary} fillOpacity={0.85} />
        </Svg>
      </View>

      {/* 6 Surrounding Glass Module Tiles */}
      {tiles.map((tile) => {
        const TileIcon = tile.Icon;
        return (
          <View
            key={tile.key}
            style={[
              styles.floatingTile,
              tile.pos,
              {
                backgroundColor: tokens.glassTileBg,
                borderColor: tokens.glassTileBorder,
              },
            ]}
          >
            <TileIcon size={20} color={tokens.tileIcon} />
            <Text style={[styles.tileLabel, { color: tokens.tileLabel }]} numberOfLines={1}>
              {tile.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function GlassChecklistStage({ tokens }: { tokens: OnboardingThemeTokens }) {
  const { t } = useTranslation();

  const rows = [
    { key: "students", label: t("onboarding.tiles.students"), Icon: Users },
    { key: "teachers", label: t("onboarding.tiles.teachers"), Icon: GraduationCap },
    { key: "fees", label: t("onboarding.tiles.fees"), Icon: CircleDollarSign },
    { key: "operations", label: t("onboarding.tiles.operations"), Icon: CalendarCheck },
  ] as const;

  return (
    <View style={styles.stageChecklist}>
      {/* Left Translucent Leaf Accent */}
      <Svg
        width={64}
        height={96}
        viewBox="0 0 64 96"
        fill="none"
        style={styles.leafAccent}
        pointerEvents="none"
      >
        <Path d="M44 88C34 62 12 46 6 24C22 30 38 46 46 68" fill="#A52BFF" fillOpacity={0.42} />
        <Path d="M48 84C42 64 46 40 58 24C56 42 54 64 48 84Z" fill="#E83CFF" fillOpacity={0.32} />
      </Svg>

      {/* Main Floating Glass Checklist Card */}
      <View
        style={[
          styles.checklistCard,
          {
            backgroundColor: tokens.glassCardBg,
            borderColor: tokens.glassCardBorder,
          },
        ]}
      >
        {rows.map((row) => {
          const RowIcon = row.Icon;
          return (
            <View
              key={row.key}
              style={[
                styles.checklistRow,
                {
                  backgroundColor: tokens.glassRowBg,
                  borderColor: tokens.glassRowBorder,
                },
              ]}
            >
              <View style={styles.checklistRowLeft}>
                <RowIcon size={18} color={tokens.tileIcon} />
                <Text style={[styles.checklistRowText, { color: tokens.tileLabel }]}>
                  {row.label}
                </Text>
              </View>
              <View style={styles.miniCheckBadge}>
                <Check size={13} color="#FFFFFF" strokeWidth={3} />
              </View>
            </View>
          );
        })}
      </View>

      {/* Floating 3D Graduation Cap (Top Right) */}
      <Svg
        width={106}
        height={90}
        viewBox="0 0 112 96"
        fill="none"
        style={styles.floatingCapSvg}
        pointerEvents="none"
      >
        <Defs>
          <SvgLinearGradient id="cap3dTop" x1="12" y1="12" x2="100" y2="54" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor={tokens.emblemPrimary} />
            <Stop offset="100%" stopColor={tokens.emblemAccent} />
          </SvgLinearGradient>
          <SvgLinearGradient id="cap3dBase" x1="30" y1="42" x2="84" y2="74" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor={tokens.emblemAccent} />
            <Stop offset="100%" stopColor="#6815F5" />
          </SvgLinearGradient>
        </Defs>
        <G transform="rotate(14 56 48)">
          <Path
            d="M32 45V64C32 67 34 69.5 37 70.5L53 76C55 76.7 57 76.7 59 76L75 70.5C78 69.5 80 67 80 64V45L56 54L32 45Z"
            fill="url(#cap3dBase)"
          />
          <Path
            d="M56 14L12 31C10 31.8 10 34.5 12 35.3L53.5 52C55.1 52.6 56.9 52.6 58.5 52L100 35.3C102 34.5 102 31.8 100 31L56 14Z"
            fill="url(#cap3dTop)"
          />
          <Path d="M56 33L88 45V66" stroke={tokens.emblemPrimary} strokeWidth={2.5} strokeLinecap="round" />
          <Rect x={85} y={64} width={6} height={14} rx={3} fill={tokens.emblemAccent} />
        </G>
      </Svg>

      {/* Floating 3D Open Book (Bottom Right) */}
      <Svg
        width={106}
        height={76}
        viewBox="0 0 112 80"
        fill="none"
        style={styles.floatingBookSvg}
        pointerEvents="none"
      >
        <Defs>
          <SvgLinearGradient id="bookPageL" x1="12" y1="18" x2="54" y2="62" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#FFFFFF" />
            <Stop offset="100%" stopColor="#DFD2FF" />
          </SvgLinearGradient>
          <SvgLinearGradient id="bookPageR" x1="56" y1="18" x2="100" y2="62" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#EFEAFF" />
            <Stop offset="100%" stopColor="#C8B0FF" />
          </SvgLinearGradient>
        </Defs>
        <G transform="rotate(-10 56 40)">
          <Path
            d="M10 26L54 16L102 26L96 66L54 58L16 66L10 26Z"
            fill="#6815F5"
            fillOpacity={0.85}
            stroke="#DFD2FF"
            strokeWidth={1.2}
          />
          <Path d="M15 22C29 18 44 20 55 26V58C43 52 28 50 16 55L15 22Z" fill="url(#bookPageL)" />
          <Path d="M97 22C83 18 68 20 57 26V58C69 52 84 50 96 55L97 22Z" fill="url(#bookPageR)" />
          <Path
            d="M24 31C33 29 41 30 48 33M24 39C33 37 41 38 48 41M64 33C71 30 79 29 88 31M64 41C71 38 79 37 88 39"
            stroke="#A52BFF"
            strokeOpacity={0.35}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </G>
      </Svg>

      {/* Large Glowing Circular Checkmark Badge */}
      <LinearGradient
        colors={tokens.checkBadgeColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCheckBadge}
      >
        <Check size={28} color="#FFFFFF" strokeWidth={3} />
      </LinearGradient>
    </View>
  );
}

function OnboardingDots({
  activeStep,
  onSelectStep,
  tokens,
}: {
  activeStep: number;
  onSelectStep: (idx: number) => void;
  tokens: OnboardingThemeTokens;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.dotsRow} accessibilityRole="tablist">
      {[0, 1, 2].map((idx) => {
        const active = idx === activeStep;
        return (
          <Pressable
            key={idx}
            onPress={() => onSelectStep(idx)}
            hitSlop={12}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={
              active
                ? t("onboarding.stepProgress", { current: idx + 1, total: 3 })
                : t("onboarding.goToStep", { step: idx + 1 })
            }
            style={[
              styles.dot,
              {
                backgroundColor: active ? tokens.dotActive : tokens.dotInactive,
                transform: [{ scale: active ? 1.15 : 1 }],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

function OnboardingFooterControls({
  activeStep,
  onSelectStep,
  onSkip,
  ctaLabel,
  onPrimaryPress,
  tokens,
}: {
  activeStep: number;
  onSelectStep: (idx: number) => void;
  onSkip: () => void;
  ctaLabel: string;
  onPrimaryPress: () => void;
  tokens: OnboardingThemeTokens;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.footerWithActions}>
      <OnboardingDots activeStep={activeStep} onSelectStep={onSelectStep} tokens={tokens} />

      <View style={styles.actionRow}>
        <Pressable
          onPress={onSkip}
          hitSlop={8}
          accessibilityRole="button"
          style={styles.skipBtn}
        >
          <Text style={[styles.skipText, { color: tokens.skipText }]}>
            {t("onboarding.skip")}
          </Text>
        </Pressable>

        <Pressable onPress={onPrimaryPress} accessibilityRole="button">
          <LinearGradient
            colors={tokens.ctaGradient}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.ctaPill}
          >
            <Text style={[styles.ctaText, { color: tokens.ctaText }]}>{ctaLabel}</Text>
            <ArrowRight size={18} color={tokens.ctaText} />
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safe: {
    flex: 1,
  },
  topUtilityRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    gap: SPACING.sm,
    zIndex: 20,
  },
  utilityPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  utilityText: {
    fontSize: 11,
    fontWeight: "700",
  },
  pager: {
    flex: 1,
  },
  slideContainer: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.xl,
  },
  slideInner: {
    flex: 1,
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    justifyContent: "space-between",
  },
  spacerTop: {
    height: 24,
  },
  welcomeCenter: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.sm,
  },
  capEmblemWrap: {
    marginBottom: SPACING.xl,
  },
  displayTitle: {
    fontSize: 40,
    lineHeight: 46,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginBottom: SPACING.xs,
    textAlign: "center",
  },
  brandSubtitle: {
    fontSize: 18,
    lineHeight: 26,
    fontWeight: "500",
    marginBottom: 40,
    textAlign: "center",
  },
  taglineCopy: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
    maxWidth: 260,
  },
  footerOnlyDots: {
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: SPACING.md,
  },
  stageDashboard: {
    width: "100%",
    maxWidth: 342,
    height: 264,
    alignSelf: "center",
    justifyContent: "center",
    alignItems: "center",
    marginTop: SPACING.sm,
  },
  ambientRing: {
    position: "absolute",
    left: 16,
    right: 16,
    top: 26,
    bottom: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  glassDashboard: {
    width: 214,
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.md,
    alignItems: "center",
  },
  chromeWrap: {
    width: "100%",
    marginBottom: SPACING.sm,
    gap: 5,
  },
  chromeDotsRow: {
    flexDirection: "row",
    gap: 4,
  },
  chromeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  skelBarLong: {
    width: 48,
    height: 5,
    borderRadius: 3,
  },
  skelBarShort: {
    width: 32,
    height: 5,
    borderRadius: 3,
  },
  floatingTile: {
    position: "absolute",
    width: 82,
    height: 64,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 4,
  },
  tileLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  stageChecklist: {
    width: "100%",
    maxWidth: 330,
    minHeight: 256,
    alignSelf: "center",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: SPACING.md,
    marginTop: SPACING.sm,
  },
  leafAccent: {
    position: "absolute",
    left: 0,
    top: 84,
  },
  checklistCard: {
    width: 228,
    borderRadius: 28,
    borderWidth: 1,
    padding: SPACING.md,
    paddingBottom: 32,
    gap: SPACING.sm,
  },
  checklistRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.sm,
    paddingVertical: 9,
    borderRadius: 16,
    borderWidth: 1,
  },
  checklistRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  checklistRowText: {
    fontSize: 14,
    fontWeight: "500",
  },
  miniCheckBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(165, 43, 255, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  floatingCapSvg: {
    position: "absolute",
    top: -12,
    right: 2,
  },
  floatingBookSvg: {
    position: "absolute",
    bottom: 0,
    right: 0,
  },
  heroCheckBadge: {
    position: "absolute",
    bottom: -4,
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.8)",
    alignItems: "center",
    justifyContent: "center",
  },
  copyBlock: {
    alignItems: "center",
    paddingHorizontal: SPACING.sm,
    gap: SPACING.sm,
  },
  headlineLg: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
    letterSpacing: -0.3,
    textAlign: "center",
  },
  bodyMd: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    maxWidth: 280,
  },
  footerWithActions: {
    alignItems: "center",
    gap: SPACING.xl,
    paddingTop: SPACING.md,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  actionRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  skipBtn: {
    minHeight: 44,
    minWidth: 64,
    justifyContent: "center",
    paddingHorizontal: SPACING.sm,
  },
  skipText: {
    fontSize: 16,
    fontWeight: "500",
  },
  ctaPill: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },
  ctaText: {
    fontSize: 15,
    fontWeight: "700",
  },
});
