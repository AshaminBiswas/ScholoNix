import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Bell,
  BellRing,
  Bus,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Crosshair,
  Headset,
  MapPin,
  Maximize2,
  Megaphone,
  Menu,
  Minus,
  Navigation,
  Phone,
  Plus,
  Radio,
  RefreshCw,
  Route as RouteIcon,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react-native";
import {
  getTransportThemeTokens,
  SPACING,
  type MobileLocale,
  type MobileTransportInfo,
  type MobileTransportStop,
  type MobileTransportUpdateItem,
  type PortalStudentSummary,
  type ResolvedThemeMode,
  type TransportBadgePalette,
  type TransportThemeTokens,
} from "@scholonix/mobile-shared";
import { TransportSkeleton } from "./skeleton";
import { MapLibreMobileMap } from "./maplibre-mobile-map";
import {
  USE_NATIVE_DRIVER,
  useSmoothFocusEntrance,
  useSmoothKeyTransition,
} from "./smooth-motion";
import { StudentAvatar } from "./student-avatar";
import { useHardwareBack } from "./use-hardware-back";

export type TransportSubView = "hub" | "bus" | "route" | "driver" | "updates";
export type TransportUpdateFilter = "ALL" | "LIVE" | "ALERT" | "ANNOUNCEMENT";

export interface TransportWardOption {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
}

export interface LiveStreamPosition {
  lat: number | null;
  lng: number | null;
  speedKmh: number | null;
  heading?: number | null;
  accuracyM?: number | null;
  liveStage?: string | null;
  etaMinutes?: number | null;
  distanceRemainingMeters?: number | null;
  nextStopName?: string | null;
  deviatedFromRoute?: boolean;
  status: string;
  updatedAt: string;
}

export interface TransportViewProps {
  mode: ResolvedThemeMode;
  locale: MobileLocale;
  guardianName: string;
  roleLabel: string;
  unreadCount?: number;
  selectedChild: PortalStudentSummary | null;
  childrenList?: TransportWardOption[];
  onSelectChild?: (studentId: string) => void;
  transport: MobileTransportInfo | null;
  livePosition: LiveStreamPosition | null;
  liveEvents?: MobileTransportUpdateItem[];
  streamStatus?: "live" | "reconnecting" | "offline";
  isLoading: boolean;
  isRefreshing: boolean;
  errorMessage: string | null;
  isOffline?: boolean;
  schoolPhone?: string | null;
  notificationPermissionStatus?: "granted" | "denied" | "undetermined" | "unavailable";
  onRequestNotificationPermission?: () => Promise<boolean> | boolean;
  isFocused?: boolean;
  onRefresh: () => void;
  onOpenMenu?: () => void;
  onOpenNotifications?: () => void;
  onCallPhone?: (phoneNumber: string, label?: string) => void;
  onCopyText?: (value: string) => Promise<boolean> | boolean;
  onSubmitSupportIssue?: (payload: {
    subject: string;
    description: string;
  }) => Promise<void>;
}

function formatTimeLabel(isoOrText: string | null | undefined, locale: MobileLocale): string {
  if (!isoOrText) return "—";
  const parsed = new Date(isoOrText);
  if (Number.isNaN(parsed.getTime())) return isoOrText;
  const tag = locale === "hi" ? "hi-IN" : locale === "ar" ? "ar-EG" : "en-US";
  return parsed.toLocaleTimeString(tag, { hour: "numeric", minute: "2-digit" });
}

function formatDateTimeLabel(isoOrText: string | null | undefined, locale: MobileLocale): string {
  if (!isoOrText) return "—";
  const parsed = new Date(isoOrText);
  if (Number.isNaN(parsed.getTime())) return isoOrText;
  const tag = locale === "hi" ? "hi-IN" : locale === "ar" ? "ar-EG" : "en-US";
  return parsed.toLocaleString(tag, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function deriveJourneyProgress(
  livePos: LiveStreamPosition | null,
  transport: MobileTransportInfo | null,
): { stageIndex: number; progressFraction: number; etaMinutes: number | null } {
  const statusUpper = (livePos?.status || transport?.activeTrip?.status || "IDLE").toUpperCase();
  if (statusUpper === "COMPLETED") {
    return { stageIndex: 3, progressFraction: 1, etaMinutes: 0 };
  }
  if (statusUpper !== "IN_PROGRESS" && statusUpper !== "SOS_ALERT") {
    return { stageIndex: -1, progressFraction: 0.08, etaMinutes: null };
  }

  const stops = transport?.stops ?? [];
  const yourStopIdx = Math.max(
    0,
    stops.findIndex(
      (s) =>
        s.stopName.trim().toLowerCase() === (transport?.yourStop || "").trim().toLowerCase(),
    ),
  );
  const checkpointsCount = transport?.activeTrip?.checkpointsCount ?? 0;

  let fraction = 0.42;
  if (stops.length > 1) {
    fraction = Math.min(0.92, Math.max(0.2, (checkpointsCount + 1) / (stops.length + 1)));
  } else if (livePos?.lat != null && livePos?.lng != null) {
    // Deterministic gentle progression from coordinates when exact stop lat/lng isn't stored
    const coordSeed = Math.abs(Math.sin(livePos.lat * 100 + livePos.lng * 100));
    fraction = 0.28 + coordSeed * 0.56;
  }

  const stageIndex = fraction >= 0.85 ? 2 : fraction >= 0.35 ? 1 : 0;
  const stopGap = Math.max(1, yourStopIdx + 1 - checkpointsCount);
  const speed = Math.max(18, livePos?.speedKmh ?? 26);
  const etaMinutes = Math.max(2, Math.round((stopGap * 4.5 * 26) / speed));

  return { stageIndex, progressFraction: fraction, etaMinutes };
}

function SchoolBusHeroIllustration({ isDark }: { isDark: boolean }) {
  const glassStroke = isDark ? "rgba(191, 219, 254, 0.35)" : "rgba(255, 255, 255, 0.42)";
  return (
    <Svg width={124} height={84} viewBox="0 0 124 84" fill="none">
      <Defs>
        <SvgLinearGradient id="heroBldg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.34} />
          <Stop offset="100%" stopColor="#A5B4FC" stopOpacity={0.14} />
        </SvgLinearGradient>
        <SvgLinearGradient id="heroBus" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#FDE047" />
          <Stop offset="100%" stopColor="#F59E0B" />
        </SvgLinearGradient>
      </Defs>
      {/* School silhouette */}
      <Rect x={14} y={24} width={44} height={46} rx={6} fill="url(#heroBldg)" stroke={glassStroke} strokeWidth={1.2} />
      <Path d="M10 26L36 10L62 26H10Z" fill="#FFFFFF" fillOpacity={0.28} stroke={glassStroke} strokeWidth={1.2} />
      <Rect x={24} y={36} width={8} height={8} rx={2} fill="#FFFFFF" fillOpacity={0.62} />
      <Rect x={40} y={36} width={8} height={8} rx={2} fill="#FFFFFF" fillOpacity={0.62} />
      <Rect x={31} y={52} width={10} height={18} rx={3} fill="#FFFFFF" fillOpacity={0.45} />
      {/* Road */}
      <Rect x={6} y={68} width={112} height={6} rx={3} fill="#FFFFFF" fillOpacity={0.24} />
      {/* Yellow School Bus */}
      <Rect x={52} y={34} width={62} height={31} rx={9} fill="url(#heroBus)" />
      <Rect x={58} y={40} width={13} height={11} rx={3} fill="#0F172A" fillOpacity={0.78} />
      <Rect x={74} y={40} width={13} height={11} rx={3} fill="#0F172A" fillOpacity={0.78} />
      <Rect x={90} y={40} width={17} height={12} rx={3} fill="#E0F2FE" fillOpacity={0.92} />
      <Rect x={54} y={55} width={58} height={4} rx={2} fill="#78350F" fillOpacity={0.45} />
      <Circle cx={67} cy={67} r={6.5} fill="#0F172A" />
      <Circle cx={67} cy={67} r={2.5} fill="#E2E8F0" />
      <Circle cx={99} cy={67} r={6.5} fill="#0F172A" />
      <Circle cx={99} cy={67} r={2.5} fill="#E2E8F0" />
      <Circle cx={112} cy={52} r={2.5} fill="#FEF08A" />
    </Svg>
  );
}

interface InteractiveRouteMapProps {
  tokens: TransportThemeTokens;
  stops: MobileTransportStop[];
  yourStop: string | null;
  schoolLabel: string;
  yourStopLabel: string;
  progressFraction: number;
  isLiveActive: boolean;
  isSos: boolean;
  speedKmh: number | null;
  lat: number | null;
  lng: number | null;
  updatedLabel: string;
  compact?: boolean;
  onExpand?: () => void;
  onRefresh?: () => void;
}

function InteractiveRouteMap({
  tokens,
  stops,
  yourStop,
  schoolLabel,
  yourStopLabel,
  progressFraction,
  isLiveActive,
  isSos,
  speedKmh,
  lat,
  lng,
  updatedLabel,
  compact = false,
  onExpand,
  onRefresh,
}: InteractiveRouteMapProps) {
  const [zoom, setZoom] = useState<number>(1);
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isLiveActive && !isSos) {
      pulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1200,
          easing: Easing.out(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 900,
          easing: Easing.in(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isLiveActive, isSos, pulseAnim]);

  // Bezier control points mapped cleanly inside viewBox 0..320 x 0..170
  const mapWidth = 320;
  const mapHeight = compact ? 168 : 210;
  const yMid = mapHeight * 0.56;
  const startX = 34;
  const endX = 286;

  // Quadratic curve from school (34, yMid+24) via mid curve (160, yMid-58) to your stop (286, yMid+6)
  const p0 = { x: startX, y: yMid + 22 };
  const p1 = { x: 162, y: Math.max(36, yMid - 58) };
  const p2 = { x: endX, y: yMid + 4 };

  const evalCurve = (t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    const u = 1 - clamped;
    return {
      x: u * u * p0.x + 2 * u * clamped * p1.x + clamped * clamped * p2.x,
      y: u * u * p0.y + 2 * u * clamped * p1.y + clamped * clamped * p2.y,
    };
  };

  const busPoint = evalCurve(progressFraction);
  const stopNodes = useMemo(() => {
    const list = stops.slice(0, 5);
    return list.map((s, idx) => {
      const t = list.length === 1 ? 0.65 : (idx + 1) / (list.length + 1);
      const pos = evalCurve(t);
      const isUserStop =
        Boolean(yourStop) &&
        s.stopName.trim().toLowerCase() === (yourStop || "").trim().toLowerCase();
      return { stop: s, x: pos.x, y: pos.y, t, isUserStop };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops, yourStop, mapHeight]);

  const busPctLeft = `${Math.round((busPoint.x / mapWidth) * 100)}%`;
  const busPctTop = `${Math.round((busPoint.y / mapHeight) * 100)}%`;

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.55],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0],
  });

  return (
    <View
      style={[
        styles.mapContainer,
        {
          height: mapHeight,
          backgroundColor: tokens.mapBg,
          borderColor: tokens.innerCardBorder,
        },
      ]}
    >
      <View
        style={{
          flex: 1,
          transform: [{ scale: zoom }],
        }}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${mapWidth} ${mapHeight}`}
          preserveAspectRatio="xMidYMid slice"
        >
          {/* Subtle city map grid */}
          {[40, 80, 120, 160, 200, 240, 280].map((gx) => (
            <Line
              key={`vx-${gx}`}
              x1={gx}
              y1={0}
              x2={gx}
              y2={mapHeight}
              stroke={tokens.mapGridStroke}
              strokeWidth={1}
            />
          ))}
          {[35, 70, 105, 140, 175].map((gy) => (
            <Line
              key={`hz-${gy}`}
              x1={0}
              y1={gy}
              x2={mapWidth}
              y2={gy}
              stroke={tokens.mapGridStroke}
              strokeWidth={1}
            />
          ))}

          {/* Decorative roads */}
          <Path
            d={`M0 ${yMid - 28} L${mapWidth} ${yMid - 12}`}
            stroke={tokens.mapRoadBase}
            strokeWidth={7}
            strokeLinecap="round"
          />
          <Path
            d={`M110 0 L132 ${mapHeight}`}
            stroke={tokens.mapRoadBase}
            strokeWidth={6}
          />
          <Path
            d={`M225 0 L205 ${mapHeight}`}
            stroke={tokens.mapRoadBase}
            strokeWidth={6}
          />

          {/* Base upcoming route curve */}
          <Path
            d={`M${p0.x} ${p0.y} Q${p1.x} ${p1.y} ${p2.x} ${p2.y}`}
            stroke={tokens.mapRouteUpcoming}
            strokeWidth={5}
            strokeDasharray="6 5"
            strokeLinecap="round"
            fill="none"
          />

          {/* Active route curve */}
          <Path
            d={`M${p0.x} ${p0.y} Q${p1.x} ${p1.y} ${p2.x} ${p2.y}`}
            stroke={isSos ? tokens.badgeSos.dot : tokens.mapRouteActive}
            strokeWidth={4.5}
            strokeLinecap="round"
            fill="none"
            strokeOpacity={isLiveActive || isSos ? 0.95 : 0.45}
          />

          {/* Intermediate stop markers */}
          {stopNodes.map((node, index) => (
            <G key={node.stop.id}>
              <Circle
                cx={node.x}
                cy={node.y}
                r={node.isUserStop ? 6.5 : 5}
                fill={node.isUserStop ? tokens.mapHomePinBg : tokens.mapStopPinBg}
                stroke="#FFFFFF"
                strokeWidth={2}
              />
              <SvgText
                x={node.x}
                y={node.y + 3}
                fontSize={7.5}
                fontWeight="700"
                fill="#FFFFFF"
                textAnchor="middle"
              >
                {index + 1}
              </SvgText>
            </G>
          ))}

          {/* School Origin Pin */}
          <Circle
            cx={p0.x}
            cy={p0.y}
            r={9}
            fill={tokens.mapSchoolPinBg}
            stroke="#FFFFFF"
            strokeWidth={2.5}
          />
          <Rect
            x={p0.x - 18}
            y={p0.y + 13}
            width={44}
            height={16}
            rx={6}
            fill={tokens.mapLabelBg}
          />
          <SvgText
            x={p0.x + 4}
            y={p0.y + 24}
            fontSize={8.5}
            fontWeight="700"
            fill={tokens.mapLabelFg}
            textAnchor="middle"
          >
            {schoolLabel.slice(0, 9)}
          </SvgText>

          {/* Student Stop / Destination Pin */}
          <Circle
            cx={p2.x}
            cy={p2.y}
            r={9}
            fill={tokens.mapHomePinBg}
            stroke="#FFFFFF"
            strokeWidth={2.5}
          />
          <Rect
            x={p2.x - 32}
            y={p2.y + 13}
            width={58}
            height={16}
            rx={6}
            fill={tokens.mapLabelBg}
          />
          <SvgText
            x={p2.x - 3}
            y={p2.y + 24}
            fontSize={8.5}
            fontWeight="700"
            fill={tokens.mapLabelFg}
            textAnchor="middle"
          >
            {yourStopLabel.slice(0, 11)}
          </SvgText>
        </Svg>

        {/* Animated Live Bus Beacon */}
        <View
          pointerEvents="none"
          style={[
            styles.busBeaconAnchor,
            {
              left: busPctLeft as `${number}%`,
              top: busPctTop as `${number}%`,
            },
          ]}
        >
          {isLiveActive || isSos ? (
            <Animated.View
              style={[
                styles.busBeaconHalo,
                {
                  backgroundColor: isSos ? tokens.badgeSos.dot : tokens.badgeLive.dot,
                  opacity: pulseOpacity,
                  transform: [{ scale: pulseScale }],
                },
              ]}
            />
          ) : null}
          <View
            style={[
              styles.busMarkerPill,
              {
                backgroundColor: isSos ? tokens.badgeSos.dot : tokens.mapBusMarkerBg,
                borderColor: "#FFFFFF",
              },
            ]}
          >
            <Bus size={14} color={isSos ? "#FFFFFF" : tokens.mapBusMarkerFg} />
          </View>
        </View>
      </View>

      {/* Top-right Map Controls */}
      <View style={styles.mapControlsCol}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom in route map"
          onPress={() => setZoom((z) => Math.min(1.6, Number((z + 0.2).toFixed(2))))}
          style={[
            styles.mapControlBtn,
            { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder },
          ]}
        >
          <Plus size={14} color={tokens.textPrimary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom out route map"
          onPress={() => setZoom((z) => Math.max(0.9, Number((z - 0.2).toFixed(2))))}
          style={[
            styles.mapControlBtn,
            { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder },
          ]}
        >
          <Minus size={14} color={tokens.textPrimary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset route map zoom"
          onPress={() => setZoom(1)}
          style={[
            styles.mapControlBtn,
            { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder },
          ]}
        >
          <Crosshair size={14} color={tokens.textPrimary} />
        </Pressable>
        {onExpand ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Expand route map"
            onPress={onExpand}
            style={[
              styles.mapControlBtn,
              { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder },
            ]}
          >
            <Maximize2 size={13} color={tokens.textAccent} />
          </Pressable>
        ) : null}
      </View>

      {/* Bottom-left live telemetry stamp */}
      <Pressable
        onPress={onRefresh}
        disabled={!onRefresh}
        style={[
          styles.mapStatusChip,
          { backgroundColor: tokens.mapLabelBg, borderColor: tokens.cardBorder },
        ]}
      >
        <Navigation
          size={11}
          color={isSos ? tokens.badgeSos.dot : isLiveActive ? tokens.badgeLive.dot : tokens.textAccent}
        />
        <Text style={[styles.mapStatusText, { color: tokens.mapLabelFg }]} numberOfLines={1}>
          {updatedLabel}
          {typeof speedKmh === "number" && isLiveActive ? ` · ${speedKmh} km/h` : ""}
          {lat != null && lng != null ? ` (${lat.toFixed(3)}, ${lng.toFixed(3)})` : ""}
        </Text>
        {onRefresh ? <RefreshCw size={10} color={tokens.textMuted} /> : null}
      </Pressable>
    </View>
  );
}

export function TransportView({
  mode,
  locale,
  guardianName,
  roleLabel,
  unreadCount = 0,
  selectedChild,
  childrenList = [],
  onSelectChild,
  transport,
  livePosition,
  liveEvents = [],
  streamStatus = "offline",
  isLoading,
  isRefreshing,
  errorMessage,
  isOffline = false,
  schoolPhone,
  notificationPermissionStatus = "granted",
  onRequestNotificationPermission,
  isFocused = true,
  onRefresh,
  onOpenMenu,
  onOpenNotifications,
  onCallPhone,
  onCopyText,
  onSubmitSupportIssue,
}: TransportViewProps) {
  const { t } = useTranslation();
  const tokens = useMemo(() => getTransportThemeTokens(mode), [mode]);
  const isDark = mode === "dark";
  const isRtl = locale === "ar";
  const BackChevron = isRtl ? ArrowRight : ArrowLeft;
  const ForwardChevron = isRtl ? ArrowLeft : ChevronRight;

  const [subView, setSubView] = useState<TransportSubView>("hub");
  const [followBus, setFollowBus] = useState(true);
  const [wardDropdownOpen, setWardDropdownOpen] = useState(false);
  const [updateFilter, setUpdateFilter] = useState<TransportUpdateFilter>("ALL");
  const [expandedMapOpen, setExpandedMapOpen] = useState(false);
  const [selectedUpdate, setSelectedUpdate] = useState<MobileTransportUpdateItem | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportSubject, setReportSubject] = useState("");
  const [reportMessage, setReportMessage] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [permissionDismissed, setPermissionDismissed] = useState(false);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const trackingCardYRef = useRef(0);

  const focusEntrance = useSmoothFocusEntrance(isFocused);
  const transitionAnim = useSmoothKeyTransition(`${subView}-${selectedChild?.id ?? "none"}`);

  useEffect(() => {
    if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  useEffect(() => {
    if (isFocused) {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [isFocused]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const navigateSubView = (target: TransportSubView) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSubView(target);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  useHardwareBack(() => {
    if (reportModalOpen) {
      setReportModalOpen(false);
      return true;
    }
    if (selectedUpdate) {
      setSelectedUpdate(null);
      return true;
    }
    if (expandedMapOpen) {
      setExpandedMapOpen(false);
      return true;
    }
    if (wardDropdownOpen) {
      setWardDropdownOpen(false);
      return true;
    }
    if (subView !== "hub") {
      navigateSubView("hub");
      return true;
    }
    return false;
  });

  const handleCall = (phone: string | null | undefined, label?: string) => {
    if (!phone || !phone.trim()) {
      showToast(t("transport.dialUnavailableToast"));
      return;
    }
    if (onCallPhone) {
      onCallPhone(phone.trim(), label);
    }
  };

  const handleCopyPhone = async (phone: string | null | undefined) => {
    if (!phone || !phone.trim()) {
      showToast(t("transport.dialUnavailableToast"));
      return;
    }
    const ok = onCopyText ? await onCopyText(phone.trim()) : false;
    showToast(ok ? t("transport.phoneCopiedToast") : phone.trim());
  };

  const handleEnableAlerts = async () => {
    if (!onRequestNotificationPermission) return;
    const granted = await onRequestNotificationPermission();
    if (granted) {
      showToast(t("transport.alertsEnabledToast"));
      setPermissionDismissed(true);
    }
  };

  const handleSubmitIssue = async () => {
    if (!onSubmitSupportIssue || reportSubject.trim().length < 3 || reportMessage.trim().length < 5) {
      return;
    }
    setReportBusy(true);
    try {
      await onSubmitSupportIssue({
        subject: reportSubject.trim(),
        description: reportMessage.trim(),
      });
      setReportSubject("");
      setReportMessage("");
      setReportModalOpen(false);
      showToast(t("transport.reportSubmittedToast"));
    } catch {
      showToast(t("transport.reportFailedToast"));
    } finally {
      setReportBusy(false);
    }
  };

  const effectiveLiveStatus = (
    livePosition?.status ||
    transport?.activeTrip?.status ||
    "IDLE"
  ).toUpperCase();
  const effectiveStage = (
    livePosition?.liveStage ||
    transport?.activeTrip?.liveStage ||
    ""
  ).toUpperCase();
  const effectiveSpeed = livePosition?.speedKmh ?? transport?.activeTrip?.speedKmh ?? null;
  const effectiveHeading = livePosition?.heading ?? transport?.activeTrip?.heading ?? null;
  const effectiveAccuracy = livePosition?.accuracyM ?? transport?.activeTrip?.accuracyM ?? null;
  const effectiveLat = livePosition?.lat ?? transport?.activeTrip?.currentLat ?? null;
  const effectiveLng = livePosition?.lng ?? transport?.activeTrip?.currentLng ?? null;
  const effectiveUpdatedAt = livePosition?.updatedAt ?? transport?.activeTrip?.updatedAt ?? null;
  const staleMs = effectiveUpdatedAt ? Date.now() - new Date(effectiveUpdatedAt).getTime() : Infinity;
  const isStaleGps = Boolean(transport?.activeTrip && staleMs > 90_000);

  const isSos = effectiveLiveStatus === "SOS_ALERT";
  const isCompleted = effectiveLiveStatus === "COMPLETED";
  const isCancelled = effectiveLiveStatus === "CANCELLED" || effectiveStage === "TRIP_CANCELLED";
  const isPaused = effectiveLiveStatus === "PAUSED";
  const isLiveActive = effectiveLiveStatus === "IN_PROGRESS" && !isStaleGps;

  const statusBadge: TransportBadgePalette = isSos
    ? tokens.badgeSos
    : isCancelled || isStaleGps
      ? tokens.badgeAlert
      : isLiveActive
        ? tokens.badgeLive
        : isPaused
          ? tokens.badgeProgress
          : isCompleted
            ? tokens.badgeUpcoming
            : tokens.badgeIdle;

  const resolveTwelveStageLabel = () => {
    if (isSos) return t("transport.statusSos");
    if (isCancelled) return t("transport.statusCancelled");
    if (isCompleted || effectiveStage === "COMPLETED") return t("transport.statusCompleted");
    if (isPaused) return t("transport.statusPaused");
    if (isStaleGps && transport?.activeTrip) return t("transport.statusGpsOffline");
    switch (effectiveStage) {
      case "WAITING_FOR_DRIVER":
        return t("transport.statusWaitingDriver");
      case "TRIP_STARTED":
        return t("transport.statusTripStarted");
      case "APPROACHING_PICKUP":
        return t("transport.statusApproachingPickup");
      case "STUDENT_PICKED_UP":
        return t("transport.statusPickedUp");
      case "APPROACHING_SCHOOL":
        return t("transport.statusApproachingSchool");
      case "ARRIVED_AT_SCHOOL":
        return t("transport.statusArrivedSchool");
      case "RETURN_TRIP":
        return t("transport.statusReturnTrip");
      case "ON_ROUTE":
        return t("transport.statusOnRoute");
      default:
        return effectiveLiveStatus === "IN_PROGRESS"
          ? t("transport.statusOnRoute")
          : transport?.assigned
            ? t("transport.statusWaitingDriver")
            : t("transport.statusIdle");
    }
  };
  const statusText = resolveTwelveStageLabel();

  const connStateLabel = isOffline
    ? t("transport.connOffline")
    : isStaleGps
      ? t("transport.connOutdated")
      : effectiveAccuracy != null && effectiveAccuracy > 100
        ? t("transport.connWeakSignal")
        : streamStatus === "reconnecting"
          ? t("transport.connReconnecting")
          : isLiveActive
            ? t("transport.connLive")
            : statusText;

  const connBadge: TransportBadgePalette = isOffline
    ? tokens.badgeSos
    : isStaleGps || (effectiveAccuracy != null && effectiveAccuracy > 100)
      ? tokens.badgeAlert
      : streamStatus === "reconnecting"
        ? tokens.badgeProgress
        : isLiveActive
          ? tokens.badgeLive
          : tokens.badgeIdle;

  const updatedLabel = effectiveUpdatedAt
    ? t("transport.updatedAtTime", { time: formatTimeLabel(effectiveUpdatedAt, locale) })
    : t("transport.updatedJustNow");

  const { stageIndex, progressFraction, etaMinutes: derivedEta } = useMemo(
    () => deriveJourneyProgress(livePosition, transport),
    [livePosition, transport],
  );
  const etaMinutes = isStaleGps
    ? null
    : (livePosition?.etaMinutes ?? transport?.activeTrip?.eta?.etaMinutes ?? derivedEta);
  const distanceRemainingMeters = isStaleGps
    ? null
    : (livePosition?.distanceRemainingMeters ??
      transport?.activeTrip?.eta?.distanceRemainingMeters ??
      null);

  const mergedUpdates = useMemo(() => {
    const map = new Map<string, MobileTransportUpdateItem>();
    for (const ev of liveEvents) map.set(ev.id, ev);
    for (const item of transport?.updates ?? []) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }, [liveEvents, transport?.updates]);

  const filteredUpdates = useMemo(() => {
    if (updateFilter === "ALL") return mergedUpdates;
    return mergedUpdates.filter((u) => u.category === updateFilter);
  }, [mergedUpdates, updateFilter]);

  const stops = transport?.stops ?? [];
  const totalCapacity = transport?.capacity ?? 40;
  const allocatedSeats = transport?.allocatedSeats ?? (transport?.assigned ? 1 : 0);
  const availableSeats = Math.max(0, totalCapacity - allocatedSeats);
  const supportPhone = transport?.emergencyContact || schoolPhone || transport?.driverPhone;

  const greetingText = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return t("dashboard.goodMorning");
    if (h < 17) return t("dashboard.goodAfternoon");
    return t("dashboard.goodEvening");
  }, [t]);

  const subViewTitle =
    subView === "bus"
      ? t("transport.busDetailsTitle")
      : subView === "route"
        ? t("transport.routeDetailsTitle")
        : subView === "driver"
          ? t("transport.driverInfoTitle")
          : subView === "updates"
            ? t("transport.updatesTitle")
            : t("transport.title");

  return (
    <LinearGradient colors={tokens.canvasGradient} style={styles.root}>
      <Animated.View style={[styles.root, focusEntrance]}>
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={tokens.textAccent}
              colors={[tokens.textAccent]}
            />
          }
        >
          {/* Cosmic Header — no redundant ScholoNix logo/school name */}
          <LinearGradient
            colors={tokens.headerGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroHeader}
          >
            <SafeAreaView edges={["top"]} style={styles.heroSafeArea}>
              <View style={[styles.heroTopRow, isRtl && styles.rowReverse]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={subView !== "hub" ? t("common.back") : "Menu"}
                  onPress={() => {
                    if (subView !== "hub") {
                      navigateSubView("hub");
                    } else if (onOpenMenu) {
                      onOpenMenu();
                    }
                  }}
                  style={styles.heroIconBtn}
                >
                  {subView !== "hub" ? (
                    <BackChevron size={20} color="#FFFFFF" />
                  ) : (
                    <Menu size={20} color="#FFFFFF" />
                  )}
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("dashboard.notificationsTitle")}
                  onPress={onOpenNotifications}
                  style={styles.heroIconBtn}
                >
                  <Bell size={20} color="#FFFFFF" />
                  {unreadCount > 0 ? <View style={styles.bellDot} /> : null}
                </Pressable>
              </View>

              <View style={[styles.heroMainRow, isRtl && styles.rowReverse]}>
                <View style={styles.heroTextCol}>
                  <Text style={styles.greetingSub}>{greetingText}</Text>
                  <Text style={styles.greetingName} numberOfLines={1}>
                    {guardianName || roleLabel}
                  </Text>
                  <View style={styles.rolePill}>
                    <Text style={styles.rolePillText}>{roleLabel}</Text>
                  </View>
                </View>
                <SchoolBusHeroIllustration isDark={isDark} />
              </View>
            </SafeAreaView>
          </LinearGradient>

          {/* Overlapping Child Switcher Card */}
          <View style={styles.overlapWrap}>
            <Pressable
              disabled={childrenList.length <= 1}
              onPress={() => {
                if (childrenList.length > 1) {
                  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  setWardDropdownOpen((prev) => !prev);
                }
              }}
              style={[
                styles.wardCard,
                {
                  backgroundColor: tokens.glassCardBg,
                  borderColor: tokens.glassCardBorder,
                },
              ]}
            >
              <View style={[styles.wardRow, isRtl && styles.rowReverse]}>
                <StudentAvatar
                  name={selectedChild?.studentName || guardianName}
                  photoUrl={selectedChild?.photoUrl}
                  size={48}
                />
                <View style={styles.wardMeta}>
                  <Text style={[styles.wardName, { color: tokens.textPrimary }]} numberOfLines={1}>
                    {selectedChild?.studentName || guardianName}
                  </Text>
                  <Text style={[styles.wardSub, { color: tokens.textMuted }]} numberOfLines={1}>
                    {selectedChild
                      ? `${selectedChild.currentGrade}${selectedChild.currentSection ? ` · ${selectedChild.currentSection}` : ""}`
                      : roleLabel}
                  </Text>
                </View>
                {childrenList.length > 1 ? (
                  <ChevronDown
                    size={20}
                    color={tokens.textAccent}
                    style={{ transform: [{ rotate: wardDropdownOpen ? "180deg" : "0deg" }] }}
                  />
                ) : null}
              </View>

              {wardDropdownOpen && childrenList.length > 1 ? (
                <View style={[styles.wardDropdownList, { borderTopColor: tokens.divider }]}>
                  {childrenList.map((ward) => {
                    const active = ward.studentId === selectedChild?.id;
                    return (
                      <Pressable
                        key={ward.studentId}
                        onPress={() => {
                          setWardDropdownOpen(false);
                          onSelectChild?.(ward.studentId);
                        }}
                        style={[
                          styles.wardOption,
                          {
                            backgroundColor: active ? tokens.innerCardBg : "transparent",
                          },
                        ]}
                      >
                        <View style={styles.wardMeta}>
                          <Text style={[styles.wardOptionName, { color: tokens.textPrimary }]}>
                            {ward.studentName}
                          </Text>
                          <Text style={[styles.wardOptionSub, { color: tokens.textMuted }]}>
                            {ward.grade}
                            {ward.section ? ` · ${ward.section}` : ""}
                          </Text>
                        </View>
                        {active ? <CheckCircle2 size={18} color={tokens.textAccent} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </Pressable>
          </View>

          <View style={styles.bodyContainer}>
            {/* Section Title / Subview Back Bar */}
            <View style={[styles.sectionHeaderRow, isRtl && styles.rowReverse]}>
              <View style={[styles.sectionTitleWrap, isRtl && styles.rowReverse]}>
                {subView !== "hub" ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => navigateSubView("hub")}
                    style={[
                      styles.subBackBtn,
                      {
                        backgroundColor: tokens.cardBg,
                        borderColor: tokens.cardBorder,
                      },
                    ]}
                  >
                    <BackChevron size={16} color={tokens.textPrimary} />
                  </Pressable>
                ) : (
                  <View style={[styles.sectionIconChip, { backgroundColor: tokens.shortcutLiveBg }]}>
                    <Bus size={17} color={tokens.shortcutLiveFg} />
                  </View>
                )}
                <Text style={[styles.sectionHeading, { color: tokens.textPrimary }]}>
                  {subViewTitle}
                </Text>
              </View>

              {transport?.assigned ? (
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: statusBadge.bg,
                      borderColor: statusBadge.border,
                    },
                  ]}
                >
                  <View style={[styles.statusDot, { backgroundColor: statusBadge.dot }]} />
                  <Text style={[styles.statusPillText, { color: statusBadge.fg }]}>
                    {statusText}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Offline or Error Notice */}
            {isOffline ? (
              <View
                style={[
                  styles.noticeBanner,
                  {
                    backgroundColor: tokens.badgeAlert.bg,
                    borderColor: tokens.badgeAlert.border,
                  },
                ]}
              >
                <AlertTriangle size={16} color={tokens.badgeAlert.fg} />
                <Text style={[styles.noticeBannerText, { color: tokens.badgeAlert.fg }]}>
                  {t("common.offlineBanner")}
                </Text>
              </View>
            ) : null}

            {errorMessage ? (
              <View
                style={[
                  styles.noticeBanner,
                  {
                    backgroundColor: tokens.badgeSos.bg,
                    borderColor: tokens.badgeSos.border,
                  },
                ]}
              >
                <AlertTriangle size={16} color={tokens.badgeSos.fg} />
                <Text style={[styles.noticeBannerText, { color: tokens.badgeSos.fg }]}>
                  {errorMessage}
                </Text>
                <Pressable onPress={onRefresh} style={styles.retryLinkBtn}>
                  <Text style={[styles.retryLinkText, { color: tokens.badgeSos.fg }]}>
                    {t("common.retry")}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Notification Permission Opt-In Prompt when undetermined/denied */}
            {!permissionDismissed &&
            onRequestNotificationPermission &&
            (notificationPermissionStatus === "undetermined" ||
              notificationPermissionStatus === "denied") ? (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: tokens.cardBg,
                    borderColor: tokens.badgeProgress.border,
                  },
                ]}
              >
                <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
                  <View style={[styles.iconRow, { flex: 1 }]}>
                    <View
                      style={[
                        styles.inlineIconBox,
                        { backgroundColor: tokens.badgeProgress.bg },
                      ]}
                    >
                      <BellRing size={17} color={tokens.badgeProgress.fg} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {t("transport.alertsPermissionTitle")}
                      </Text>
                      <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                        {t("transport.alertsPermissionBody")}
                      </Text>
                    </View>
                  </View>
                </View>
                <View style={styles.dualBtnRow}>
                  <Pressable
                    onPress={() => void handleEnableAlerts()}
                    style={{ flex: 1 }}
                  >
                    <LinearGradient colors={tokens.ctaGradient} style={styles.primaryBtn}>
                      <Text style={[styles.primaryBtnText, { color: tokens.ctaText }]}>
                        {t("transport.alertsPermissionCta")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                  <Pressable
                    onPress={() => setPermissionDismissed(true)}
                    style={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: tokens.secondaryBtnBg,
                        borderColor: tokens.secondaryBtnBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: tokens.secondaryBtnFg }]}>
                      {t("common.cancel")}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {/* Skeleton Body on Initial Load */}
            {isLoading && !transport ? (
              <TransportSkeleton mode={mode} />
            ) : !transport?.assigned ? (
              <Animated.View style={[styles.stack, transitionAnim]}>
                <View
                  style={[
                    styles.card,
                    styles.emptyCard,
                    { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                  ]}
                >
                  <View style={[styles.emptyIconCircle, { backgroundColor: tokens.shortcutLiveBg }]}>
                    <Bus size={28} color={tokens.shortcutLiveFg} />
                  </View>
                  <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                    {t("transport.unassignedTitle")}
                  </Text>
                  <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                    {t("transport.unassignedBody")}
                  </Text>
                </View>

                {/* Transport Assistance even when unassigned */}
                <TransportAssistanceCard
                  tokens={tokens}
                  t={t}
                  supportPhone={supportPhone}
                  onCallPhone={(label) => handleCall(supportPhone, label)}
                  onOpenReport={() => setReportModalOpen(true)}
                />
              </Animated.View>
            ) : (
              <Animated.View style={[styles.stack, transitionAnim]}>
                {/* VIEW 1: MAIN HUB */}
                {subView === "hub" ? (
                  <>
                    {/* 5 Quick Shortcut Cards */}
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.shortcutRow}
                    >
                      {[
                        {
                          key: "live",
                          label: t("transport.shortcutLive"),
                          bg: tokens.shortcutLiveBg,
                          fg: tokens.shortcutLiveFg,
                          icon: <MapPin size={18} color={tokens.shortcutLiveFg} />,
                          onPress: () =>
                            scrollRef.current?.scrollTo({
                              y: Math.max(0, trackingCardYRef.current - 12),
                              animated: true,
                            }),
                        },
                        {
                          key: "bus",
                          label: t("transport.shortcutBus"),
                          bg: tokens.shortcutBusBg,
                          fg: tokens.shortcutBusFg,
                          icon: <Bus size={18} color={tokens.shortcutBusFg} />,
                          onPress: () => navigateSubView("bus"),
                        },
                        {
                          key: "routes",
                          label: t("transport.shortcutRoutes"),
                          bg: tokens.shortcutRouteBg,
                          fg: tokens.shortcutRouteFg,
                          icon: <RouteIcon size={18} color={tokens.shortcutRouteFg} />,
                          onPress: () => navigateSubView("route"),
                        },
                        {
                          key: "driver",
                          label: t("transport.shortcutDriver"),
                          bg: tokens.shortcutDriverBg,
                          fg: tokens.shortcutDriverFg,
                          icon: <UserCheck size={18} color={tokens.shortcutDriverFg} />,
                          onPress: () => navigateSubView("driver"),
                        },
                        {
                          key: "updates",
                          label: t("transport.shortcutUpdates"),
                          bg: tokens.shortcutUpdatesBg,
                          fg: tokens.shortcutUpdatesFg,
                          icon: <Megaphone size={18} color={tokens.shortcutUpdatesFg} />,
                          onPress: () => navigateSubView("updates"),
                        },
                      ].map((item) => (
                        <Pressable
                          key={item.key}
                          onPress={item.onPress}
                          style={[
                            styles.shortcutTile,
                            {
                              backgroundColor: tokens.cardBg,
                              borderColor: tokens.cardBorder,
                            },
                          ]}
                        >
                          <View style={[styles.shortcutIconBox, { backgroundColor: item.bg }]}>
                            {item.icon}
                          </View>
                          <Text
                            style={[styles.shortcutLabel, { color: tokens.textPrimary }]}
                            numberOfLines={2}
                          >
                            {item.label}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>

                    {/* Live Bus Tracking Card */}
                    <View
                      onLayout={(e) => {
                        trackingCardYRef.current = e.nativeEvent.layout.y;
                      }}
                      style={[
                        styles.card,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
                        <View style={styles.iconRow}>
                          <Radio
                            size={17}
                            color={
                              isSos
                                ? tokens.badgeSos.dot
                                : isLiveActive
                                  ? tokens.badgeLive.dot
                                  : tokens.textAccent
                            }
                          />
                          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                            {t("transport.liveTrackingHeading")}
                          </Text>
                        </View>
                          <View
                            style={[
                              styles.miniStatusPill,
                              {
                                backgroundColor: connBadge.bg,
                                borderColor: connBadge.border,
                              },
                            ]}
                          >
                            <View style={[styles.statusDot, { backgroundColor: connBadge.dot }]} />
                            <Text style={[styles.miniStatusText, { color: connBadge.fg }]}>
                              {connStateLabel}
                            </Text>
                          </View>
                      </View>

                      {/* Bus Summary Sub-card */}
                      <View
                        style={[
                          styles.busSummaryBox,
                          {
                            backgroundColor: tokens.innerCardBg,
                            borderColor: tokens.innerCardBorder,
                          },
                        ]}
                      >
                        <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={[styles.busNumberText, { color: tokens.textPrimary }]}>
                              {t("transport.busNoLabel", {
                                bus: transport.busNumber || transport.registrationNumber || "—",
                              })}
                            </Text>
                            <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                              {t("transport.routeLabel", {
                                route: transport.routeName || transport.routeCode || "—",
                              })}
                            </Text>
                            <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                              {t("transport.driverLine", {
                                driver: transport.driverName || "—",
                              })}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.etaBox,
                              {
                                backgroundColor: tokens.cardBg,
                                borderColor: tokens.cardBorder,
                              },
                            ]}
                          >
                            <Clock size={13} color={tokens.textAccent} />
                            <Text style={[styles.etaLabel, { color: tokens.textMuted }]}>
                              {t("transport.etaToStop")} ({t("transport.etaEstimateNote")})
                            </Text>
                            <Text style={[styles.etaValue, { color: tokens.textPrimary }]}>
                              {etaMinutes != null
                                ? t("transport.etaMinutes", { min: etaMinutes })
                                : t("transport.etaScheduled")}
                            </Text>
                          </View>
                        </View>

                        <View style={[styles.telemetryChipsRow, { borderTopColor: tokens.divider }]}>
                          <Text style={[styles.telemetryMetaChip, { color: tokens.textMuted }]}>
                            {t("transport.speedLabel")}:{" "}
                            <Text style={{ color: tokens.textPrimary, fontWeight: "800" }}>
                              {effectiveSpeed != null ? `${Math.round(effectiveSpeed)} km/h` : "—"}
                            </Text>
                          </Text>
                          <Text style={[styles.telemetryMetaChip, { color: tokens.textMuted }]}>
                            {t("transport.distanceRemainingLabel")}:{" "}
                            <Text style={{ color: tokens.textPrimary, fontWeight: "800" }}>
                              {distanceRemainingMeters != null
                                ? `${(distanceRemainingMeters / 1000).toFixed(1)} km`
                                : "—"}
                            </Text>
                          </Text>
                          <Text style={[styles.telemetryMetaChip, { color: tokens.textMuted }]}>
                            {t("transport.accuracyLabel")}:{" "}
                            <Text style={{ color: tokens.textPrimary, fontWeight: "800" }}>
                              {effectiveAccuracy != null ? `±${Math.round(effectiveAccuracy)}m` : "—"}
                            </Text>
                          </Text>
                        </View>
                      </View>

                      {transport.liveGpsEnabled === false ? (
                        <View
                          style={[
                            styles.noticeBanner,
                            {
                              backgroundColor: tokens.badgeUpcoming.bg,
                              borderColor: tokens.badgeUpcoming.border,
                            },
                          ]}
                        >
                          <Navigation size={14} color={tokens.badgeUpcoming.fg} />
                          <Text style={[styles.noticeBannerText, { color: tokens.badgeUpcoming.fg }]}>
                            {t("transport.liveGpsLockedNote")}
                          </Text>
                        </View>
                      ) : null}

                      {/* Interactive Live MapLibre Map (falls back cleanly when coordinates not set yet) */}
                      {(effectiveLat != null && effectiveLng != null) ||
                      stops.some((s) => s.lat != null && s.lng != null) ||
                      (transport.schoolLat != null && transport.schoolLng != null) ? (
                        <MapLibreMobileMap
                          mode={mode}
                          tokens={tokens}
                          height={215}
                          bus={
                            effectiveLat != null && effectiveLng != null
                              ? {
                                  lat: effectiveLat,
                                  lng: effectiveLng,
                                  heading: effectiveHeading,
                                  speedKmh: effectiveSpeed,
                                  accuracyM: effectiveAccuracy,
                                  label: transport.busNumber || undefined,
                                  isSos,
                                  isStale: isStaleGps,
                                }
                              : null
                          }
                          stops={stops
                            .filter((s) => s.lat != null && s.lng != null)
                            .map((s) => ({
                              id: s.id,
                              name: s.stopName,
                              lat: s.lat!,
                              lng: s.lng!,
                              order: s.sequenceOrder,
                              isHighlighted:
                                Boolean(transport.yourStop) &&
                                s.stopName.trim().toLowerCase() ===
                                  (transport.yourStop || "").trim().toLowerCase(),
                            }))}
                          schoolCoord={
                            transport.schoolLat != null && transport.schoolLng != null
                              ? {
                                  lat: transport.schoolLat,
                                  lng: transport.schoolLng,
                                  name: transport.schoolName,
                                }
                              : null
                          }
                          routeCoordinates={transport.routeGeometryJson}
                          followBus={followBus}
                          onFollowBusChange={setFollowBus}
                          updatedLabel={updatedLabel}
                          onExpand={() => setExpandedMapOpen(true)}
                          onRefresh={onRefresh}
                        />
                      ) : (
                        <InteractiveRouteMap
                          tokens={tokens}
                          stops={stops}
                          yourStop={transport.yourStop}
                          schoolLabel={t("transport.schoolLabel")}
                          yourStopLabel={transport.yourStop || t("transport.yourStopShort")}
                          progressFraction={progressFraction}
                          isLiveActive={isLiveActive}
                          isSos={isSos}
                          speedKmh={effectiveSpeed}
                          lat={effectiveLat}
                          lng={effectiveLng}
                          updatedLabel={updatedLabel}
                          compact
                          onExpand={() => setExpandedMapOpen(true)}
                          onRefresh={onRefresh}
                        />
                      )}

                      {/* 4-Stage Journey Timeline */}
                      <View style={styles.timelineStageRow}>
                        {[
                          {
                            label: t("transport.stageDeparted"),
                            time:
                              stageIndex >= 0
                                ? formatTimeLabel(transport.activeTrip?.startedAt, locale)
                                : transport.pickupTime || "—",
                          },
                          {
                            label: t("transport.stageOnRoute"),
                            time: stageIndex >= 1 ? formatTimeLabel(effectiveUpdatedAt, locale) : "—",
                          },
                          {
                            label: t("transport.stageNearStop"),
                            time: stageIndex >= 2 ? t("transport.etaMinutes", { min: 3 }) : "—",
                          },
                          {
                            label: t("transport.stageArrived"),
                            time:
                              stageIndex >= 3
                                ? formatTimeLabel(effectiveUpdatedAt, locale)
                                : transport.dropTime || "—",
                          },
                        ].map((step, idx) => {
                          const done = stageIndex > idx || stageIndex === 3;
                          const current = stageIndex === idx && stageIndex < 3;
                          const nodeBg = done
                            ? tokens.badgeLive.bg
                            : current
                              ? tokens.badgeUpcoming.bg
                              : tokens.innerCardBg;
                          const nodeBorder = done
                            ? tokens.badgeLive.dot
                            : current
                              ? tokens.badgeUpcoming.dot
                              : tokens.cardBorder;
                          const nodeFg = done
                            ? tokens.badgeLive.fg
                            : current
                              ? tokens.badgeUpcoming.fg
                              : tokens.textMuted;

                          return (
                            <View key={step.label} style={styles.timelineStageItem}>
                              <View
                                style={[
                                  styles.timelineNode,
                                  {
                                    backgroundColor: nodeBg,
                                    borderColor: nodeBorder,
                                  },
                                ]}
                              >
                                {done ? (
                                  <Check size={12} color={nodeFg} />
                                ) : current ? (
                                  <Bus size={12} color={nodeFg} />
                                ) : (
                                  <Clock size={11} color={nodeFg} />
                                )}
                              </View>
                              <Text
                                style={[
                                  styles.timelineStageLabel,
                                  {
                                    color:
                                      done || current ? tokens.textPrimary : tokens.textMuted,
                                  },
                                ]}
                                numberOfLines={1}
                              >
                                {step.label}
                              </Text>
                              <Text
                                style={[styles.timelineStageTime, { color: tokens.textMuted }]}
                                numberOfLines={1}
                              >
                                {step.time}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </View>

                    {/* Today's Transport Info */}
                    <View
                      style={[
                        styles.card,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <View style={styles.iconRow}>
                        <Calendar size={17} color={tokens.textAccent} />
                        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          {t("transport.todayInfoTitle")}
                        </Text>
                      </View>
                      <View style={styles.gridTwo}>
                        <MetricTile
                          tokens={tokens}
                          label={t("transport.pickupTimeLabel")}
                          value={transport.pickupTime || "—"}
                          icon={<Clock size={15} color={tokens.shortcutLiveFg} />}
                          iconBg={tokens.shortcutLiveBg}
                        />
                        <MetricTile
                          tokens={tokens}
                          label={t("transport.dropTimeLabel")}
                          value={transport.dropTime || "—"}
                          icon={<Bus size={15} color={tokens.shortcutDriverFg} />}
                          iconBg={tokens.shortcutDriverBg}
                        />
                      </View>
                      <View style={styles.gridTwo}>
                        <MetricTile
                          tokens={tokens}
                          label={t("transport.routeShortLabel")}
                          value={transport.routeCode || transport.routeName || "—"}
                          icon={<RouteIcon size={15} color={tokens.shortcutRouteFg} />}
                          iconBg={tokens.shortcutRouteBg}
                        />
                        <MetricTile
                          tokens={tokens}
                          label={t("transport.seatOrRefLabel")}
                          value={transport.allocationRef || transport.tripMode || "BOTH_WAYS"}
                          icon={<BadgeCheck size={15} color={tokens.shortcutUpdatesFg} />}
                          iconBg={tokens.shortcutUpdatesBg}
                        />
                      </View>
                    </View>

                    {/* Transport Assistance */}
                    <TransportAssistanceCard
                      tokens={tokens}
                      t={t}
                      supportPhone={supportPhone}
                      onCallPhone={(label) => handleCall(supportPhone, label)}
                      onOpenReport={() => setReportModalOpen(true)}
                    />
                  </>
                ) : null}

                {/* VIEW 2: BUS DETAILS */}
                {subView === "bus" ? (
                  <>
                    <View
                      style={[
                        styles.card,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
                        <View style={styles.iconRow}>
                          <View style={[styles.largeBusBadge, { backgroundColor: tokens.shortcutBusBg }]}>
                            <Bus size={24} color={tokens.shortcutBusFg} />
                          </View>
                          <View>
                            <Text style={[styles.heroEntityTitle, { color: tokens.textPrimary }]}>
                              {transport.busNumber || transport.registrationNumber || "—"}
                            </Text>
                            <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                              {transport.registrationNumber || "—"}
                            </Text>
                          </View>
                        </View>

                        <View
                          style={[
                            styles.miniStatusPill,
                            {
                              backgroundColor:
                                transport.vehicleStatus === "MAINTENANCE"
                                  ? tokens.badgeAlert.bg
                                  : tokens.badgeLive.bg,
                              borderColor:
                                transport.vehicleStatus === "MAINTENANCE"
                                  ? tokens.badgeAlert.border
                                  : tokens.badgeLive.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniStatusText,
                              {
                                color:
                                  transport.vehicleStatus === "MAINTENANCE"
                                    ? tokens.badgeAlert.fg
                                    : tokens.badgeLive.fg,
                              },
                            ]}
                          >
                            {transport.vehicleStatus === "MAINTENANCE"
                              ? "Maintenance"
                              : t("transport.statusActive")}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.kvCard, { backgroundColor: tokens.innerCardBg, borderColor: tokens.innerCardBorder }]}>
                        <KeyValueRow tokens={tokens} label={t("transport.modelLabel")} value={transport.busNumber || "—"} />
                        <KeyValueRow
                          tokens={tokens}
                          label={t("transport.capacityLabel")}
                          value={t("transport.capacitySeats", { count: totalCapacity })}
                        />
                        <KeyValueRow
                          tokens={tokens}
                          label={t("transport.typeLabel")}
                          value={transport.vehicleType || "BUS"}
                        />
                        <KeyValueRow
                          tokens={tokens}
                          label={t("transport.routeShortLabel")}
                          value={transport.routeName || "—"}
                          last
                        />
                      </View>
                    </View>

                    <View style={styles.gridTwo}>
                      <MetricTile
                        tokens={tokens}
                        label={t("transport.studentsLabel")}
                        value={String(allocatedSeats)}
                        icon={<Users size={15} color={tokens.shortcutLiveFg} />}
                        iconBg={tokens.shortcutLiveBg}
                      />
                      <MetricTile
                        tokens={tokens}
                        label={t("transport.availableLabel")}
                        value={String(availableSeats)}
                        icon={<CheckCircle2 size={15} color={tokens.shortcutDriverFg} />}
                        iconBg={tokens.shortcutDriverBg}
                      />
                    </View>

                    <View style={styles.gridTwo}>
                      <MetricTile
                        tokens={tokens}
                        label={t("transport.tripModeLabel")}
                        value={String(transport.tripMode || "BOTH_WAYS").replace(/_/g, " ")}
                        icon={<Compass size={15} color={tokens.shortcutRouteFg} />}
                        iconBg={tokens.shortcutRouteBg}
                      />
                      <MetricTile
                        tokens={tokens}
                        label={t("transport.statusLabel")}
                        value={t("transport.statusInService")}
                        icon={<ShieldCheck size={15} color={tokens.badgeLive.fg} />}
                        iconBg={tokens.badgeLive.bg}
                      />
                    </View>

                    <View
                      style={[
                        styles.card,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {t("transport.vehicleInfoHeading")}
                      </Text>
                      <View style={[styles.kvCard, { backgroundColor: tokens.innerCardBg, borderColor: tokens.innerCardBorder }]}>
                        <KeyValueRow
                          tokens={tokens}
                          label={t("transport.registrationNo")}
                          value={transport.registrationNumber || "—"}
                        />
                        <KeyValueRow
                          tokens={tokens}
                          label={t("transport.allocatedRef")}
                          value={transport.allocationRef || "Active Roster"}
                        />
                        <KeyValueRow
                          tokens={tokens}
                          label={t("transport.attendantLabel")}
                          value={transport.attendantName || "Assigned On Route"}
                        />
                        <KeyValueRow
                          tokens={tokens}
                          label={t("transport.emergencyDesk")}
                          value={transport.emergencyContact || schoolPhone || "—"}
                          last
                        />
                      </View>
                    </View>

                    <View
                      style={[
                        styles.card,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {t("transport.assignedRouteTimings")}
                      </Text>
                      <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                        {transport.routeName} · {stops.length} stops
                      </Text>
                      <View style={styles.gridTwo}>
                        <MetricTile
                          tokens={tokens}
                          label={t("transport.pickupTimeLabel")}
                          value={transport.pickupTime || "—"}
                          icon={<Clock size={15} color={tokens.shortcutLiveFg} />}
                          iconBg={tokens.shortcutLiveBg}
                        />
                        <MetricTile
                          tokens={tokens}
                          label={t("transport.dropTimeLabel")}
                          value={transport.dropTime || "—"}
                          icon={<Clock size={15} color={tokens.shortcutDriverFg} />}
                          iconBg={tokens.shortcutDriverBg}
                        />
                      </View>

                      <View style={styles.dualBtnRow}>
                        <Pressable
                          onPress={() => navigateSubView("hub")}
                          style={{ flex: 1 }}
                        >
                          <LinearGradient colors={tokens.ctaGradient} style={styles.primaryBtn}>
                            <MapPin size={15} color={tokens.ctaText} />
                            <Text style={[styles.primaryBtnText, { color: tokens.ctaText }]}>
                              {t("transport.liveTrackingBtn")}
                            </Text>
                          </LinearGradient>
                        </Pressable>
                        <Pressable
                          onPress={() => navigateSubView("route")}
                          style={[
                            styles.secondaryBtn,
                            {
                              flex: 1,
                              backgroundColor: tokens.secondaryBtnBg,
                              borderColor: tokens.secondaryBtnBorder,
                            },
                          ]}
                        >
                          <RouteIcon size={15} color={tokens.secondaryBtnFg} />
                          <Text style={[styles.secondaryBtnText, { color: tokens.secondaryBtnFg }]}>
                            {t("transport.viewRouteBtn")}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  </>
                ) : null}

                {/* VIEW 3: ROUTE DETAILS */}
                {subView === "route" ? (
                  <>
                    <View
                      style={[
                        styles.card,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.heroEntityTitle, { color: tokens.textPrimary }]}>
                            {transport.routeName || "School Route"}
                          </Text>
                          <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                            {transport.routeCode} · {t("transport.routeOverviewStops", { count: stops.length })}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.miniStatusPill,
                            {
                              backgroundColor: tokens.badgeProgress.bg,
                              borderColor: tokens.badgeProgress.border,
                            },
                          ]}
                        >
                          <Text style={[styles.miniStatusText, { color: tokens.badgeProgress.fg }]}>
                            {transport.busNumber || "BUS"}
                          </Text>
                        </View>
                      </View>

                      {(effectiveLat != null && effectiveLng != null) ||
                      stops.some((s) => s.lat != null && s.lng != null) ||
                      (transport.schoolLat != null && transport.schoolLng != null) ? (
                        <MapLibreMobileMap
                          mode={mode}
                          tokens={tokens}
                          height={220}
                          bus={
                            effectiveLat != null && effectiveLng != null
                              ? {
                                  lat: effectiveLat,
                                  lng: effectiveLng,
                                  heading: effectiveHeading,
                                  speedKmh: effectiveSpeed,
                                  accuracyM: effectiveAccuracy,
                                  isSos,
                                  isStale: isStaleGps,
                                }
                              : null
                          }
                          stops={stops
                            .filter((s) => s.lat != null && s.lng != null)
                            .map((s) => ({
                              id: s.id,
                              name: s.stopName,
                              lat: s.lat!,
                              lng: s.lng!,
                              order: s.sequenceOrder,
                              isHighlighted:
                                Boolean(transport.yourStop) &&
                                s.stopName.trim().toLowerCase() ===
                                  (transport.yourStop || "").trim().toLowerCase(),
                            }))}
                          schoolCoord={
                            transport.schoolLat != null && transport.schoolLng != null
                              ? {
                                  lat: transport.schoolLat,
                                  lng: transport.schoolLng,
                                  name: transport.schoolName,
                                }
                              : null
                          }
                          routeCoordinates={transport.routeGeometryJson}
                          followBus={followBus}
                          onFollowBusChange={setFollowBus}
                          updatedLabel={updatedLabel}
                          onExpand={() => setExpandedMapOpen(true)}
                          onRefresh={onRefresh}
                        />
                      ) : (
                        <InteractiveRouteMap
                          tokens={tokens}
                          stops={stops}
                          yourStop={transport.yourStop}
                          schoolLabel={t("transport.schoolLabel")}
                          yourStopLabel={transport.yourStop || t("transport.yourStopShort")}
                          progressFraction={progressFraction}
                          isLiveActive={isLiveActive}
                          isSos={isSos}
                          speedKmh={effectiveSpeed}
                          lat={effectiveLat}
                          lng={effectiveLng}
                          updatedLabel={updatedLabel}
                          onExpand={() => setExpandedMapOpen(true)}
                          onRefresh={onRefresh}
                        />
                      )}

                      <View style={styles.gridTwo}>
                        <MetricTile
                          tokens={tokens}
                          label={t("transport.pickupTimeLabel")}
                          value={transport.pickupTime || "—"}
                          icon={<Clock size={15} color={tokens.shortcutLiveFg} />}
                          iconBg={tokens.shortcutLiveBg}
                        />
                        <MetricTile
                          tokens={tokens}
                          label={t("transport.dropTimeLabel")}
                          value={transport.dropTime || "—"}
                          icon={<Clock size={15} color={tokens.shortcutDriverFg} />}
                          iconBg={tokens.shortcutDriverBg}
                        />
                      </View>
                    </View>

                    {/* Route Stops Timeline */}
                    <View
                      style={[
                        styles.card,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
                        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                          {t("transport.stopsTimelineHeading")}
                        </Text>
                        <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                          {stops.length} stops
                        </Text>
                      </View>

                      {stops.map((stop, idx) => {
                        const isYourStop =
                          Boolean(transport.yourStop) &&
                          stop.stopName.trim().toLowerCase() ===
                            (transport.yourStop || "").trim().toLowerCase();
                        const completedByTrip =
                          isCompleted ||
                          (isLiveActive && idx < Math.floor(progressFraction * stops.length));
                        const pill = isYourStop
                          ? tokens.badgeUpcoming
                          : completedByTrip
                            ? tokens.badgeLive
                            : tokens.badgeProgress;
                        const pillLabel = isYourStop
                          ? t("transport.stopYourStop")
                          : completedByTrip
                            ? idx === 0
                              ? t("transport.stopDeparted")
                              : t("transport.stopCompleted")
                            : t("transport.stopUpcoming");

                        return (
                          <View key={stop.id} style={styles.stopTimelineRow}>
                            <View style={styles.stopNumCol}>
                              <View
                                style={[
                                  styles.stopNumCircle,
                                  {
                                    backgroundColor: pill.bg,
                                    borderColor: pill.border,
                                  },
                                ]}
                              >
                                <Text style={[styles.stopNumText, { color: pill.fg }]}>
                                  {stop.sequenceOrder || idx + 1}
                                </Text>
                              </View>
                              {idx < stops.length - 1 ? (
                                <View
                                  style={[
                                    styles.stopVerticalLine,
                                    { backgroundColor: tokens.divider },
                                  ]}
                                />
                              ) : null}
                            </View>

                            <View
                              style={[
                                styles.stopContentBox,
                                {
                                  backgroundColor: isYourStop
                                    ? tokens.innerCardBg
                                    : "transparent",
                                  borderColor: isYourStop
                                    ? tokens.badgeUpcoming.border
                                    : tokens.divider,
                                },
                              ]}
                            >
                              <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
                                <Text
                                  style={[styles.stopNameText, { color: tokens.textPrimary }]}
                                  numberOfLines={1}
                                >
                                  {stop.stopName}
                                </Text>
                                <View
                                  style={[
                                    styles.miniStatusPill,
                                    { backgroundColor: pill.bg, borderColor: pill.border },
                                  ]}
                                >
                                  <Text style={[styles.miniStatusText, { color: pill.fg }]}>
                                    {pillLabel}
                                  </Text>
                                </View>
                              </View>
                              <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                                {t("transport.pickupTimeLabel")}: {stop.pickupTime} ·{" "}
                                {t("transport.dropTimeLabel")}: {stop.dropTime}
                              </Text>
                              {stop.landmark ? (
                                <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                                  {stop.landmark}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                        );
                      })}

                      <View style={styles.dualBtnRow}>
                        <Pressable
                          onPress={() => navigateSubView("hub")}
                          style={{ flex: 1 }}
                        >
                          <LinearGradient colors={tokens.ctaGradient} style={styles.primaryBtn}>
                            <MapPin size={15} color={tokens.ctaText} />
                            <Text style={[styles.primaryBtnText, { color: tokens.ctaText }]}>
                              {t("transport.liveTrackingBtn")}
                            </Text>
                          </LinearGradient>
                        </Pressable>
                        <Pressable
                          onPress={() => navigateSubView("updates")}
                          style={[
                            styles.secondaryBtn,
                            {
                              flex: 1,
                              backgroundColor: tokens.secondaryBtnBg,
                              borderColor: tokens.secondaryBtnBorder,
                            },
                          ]}
                        >
                          <Megaphone size={15} color={tokens.secondaryBtnFg} />
                          <Text style={[styles.secondaryBtnText, { color: tokens.secondaryBtnFg }]}>
                            {t("transport.updatesTitle")}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  </>
                ) : null}

                {/* VIEW 4: DRIVER INFORMATION */}
                {subView === "driver" ? (
                  <>
                    <View
                      style={[
                        styles.card,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
                        <View style={[styles.iconRow, { flex: 1 }]}>
                          <View
                            style={[
                              styles.largeBusBadge,
                              { backgroundColor: tokens.shortcutDriverBg },
                            ]}
                          >
                            <UserCheck size={24} color={tokens.shortcutDriverFg} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.heroEntityTitle, { color: tokens.textPrimary }]}>
                              {transport.driverName || "Assigned Driver"}
                            </Text>
                            <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                              {t("transport.driverRoleTitle")}
                            </Text>
                          </View>
                        </View>
                        <View
                          style={[
                            styles.miniStatusPill,
                            {
                              backgroundColor: tokens.badgeLive.bg,
                              borderColor: tokens.badgeLive.border,
                            },
                          ]}
                        >
                          <CheckCircle2 size={12} color={tokens.badgeLive.fg} />
                          <Text style={[styles.miniStatusText, { color: tokens.badgeLive.fg }]}>
                            {t("transport.driverVerified")}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.kvCard,
                          {
                            backgroundColor: tokens.innerCardBg,
                            borderColor: tokens.innerCardBorder,
                          },
                        ]}
                      >
                        <KeyValueRow
                          tokens={tokens}
                          label={t("transport.assignedBusLine", { bus: "" }).replace(": ", "")}
                          value={transport.busNumber || transport.registrationNumber || "—"}
                        />
                        <KeyValueRow
                          tokens={tokens}
                          label={t("transport.assignedRouteLine", { route: "" }).replace(": ", "")}
                          value={transport.routeName || "—"}
                          last
                        />
                      </View>

                      <View style={styles.dualBtnRow}>
                        <Pressable
                          onPress={() =>
                            handleCall(transport.driverPhone, transport.driverName || "Driver")
                          }
                          style={{ flex: 1 }}
                        >
                          <LinearGradient colors={tokens.ctaGradient} style={styles.primaryBtn}>
                            <Phone size={15} color={tokens.ctaText} />
                            <Text style={[styles.primaryBtnText, { color: tokens.ctaText }]}>
                              {t("transport.callDriverBtn")}
                            </Text>
                          </LinearGradient>
                        </Pressable>
                        <Pressable
                          onPress={() => setReportModalOpen(true)}
                          style={[
                            styles.secondaryBtn,
                            {
                              flex: 1,
                              backgroundColor: tokens.secondaryBtnBg,
                              borderColor: tokens.secondaryBtnBorder,
                            },
                          ]}
                        >
                          <Headset size={15} color={tokens.secondaryBtnFg} />
                          <Text style={[styles.secondaryBtnText, { color: tokens.secondaryBtnFg }]}>
                            {t("transport.messageDriverBtn")}
                          </Text>
                        </Pressable>
                      </View>
                    </View>

                    {/* Driver & Vehicle Summary */}
                    <View style={styles.gridTwo}>
                      <MetricTile
                        tokens={tokens}
                        label={t("transport.routeShortLabel")}
                        value={transport.routeCode || "—"}
                        icon={<RouteIcon size={15} color={tokens.shortcutRouteFg} />}
                        iconBg={tokens.shortcutRouteBg}
                      />
                      <MetricTile
                        tokens={tokens}
                        label={t("transport.gpsBroadcastLabel")}
                        value={isLiveActive ? t("transport.gpsActive") : t("transport.gpsReady")}
                        icon={<Radio size={15} color={tokens.badgeLive.fg} />}
                        iconBg={tokens.badgeLive.bg}
                      />
                    </View>

                    {/* Contact Information with Copy */}
                    <View
                      style={[
                        styles.card,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {t("transport.contactInfoHeading")}
                      </Text>

                      <View
                        style={[
                          styles.contactRowCard,
                          {
                            backgroundColor: tokens.innerCardBg,
                            borderColor: tokens.innerCardBorder,
                          },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                            {t("transport.mobileNumberLabel")}
                          </Text>
                          <Text style={[styles.contactValueText, { color: tokens.textPrimary }]}>
                            {transport.driverPhone || "Not listed"}
                          </Text>
                        </View>
                        {transport.driverPhone ? (
                          <View style={styles.iconRow}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Copy driver phone number"
                              onPress={() => void handleCopyPhone(transport.driverPhone)}
                              style={[
                                styles.roundActionBtn,
                                {
                                  backgroundColor: tokens.cardBg,
                                  borderColor: tokens.cardBorder,
                                },
                              ]}
                            >
                              <Copy size={15} color={tokens.textAccent} />
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Call driver"
                              onPress={() =>
                                handleCall(transport.driverPhone, transport.driverName || "Driver")
                              }
                              style={[
                                styles.roundActionBtn,
                                {
                                  backgroundColor: tokens.badgeLive.bg,
                                  borderColor: tokens.badgeLive.border,
                                },
                              ]}
                            >
                              <Phone size={15} color={tokens.badgeLive.fg} />
                            </Pressable>
                          </View>
                        ) : null}
                      </View>

                      {transport.attendantName ? (
                        <View
                          style={[
                            styles.contactRowCard,
                            {
                              backgroundColor: tokens.innerCardBg,
                              borderColor: tokens.innerCardBorder,
                            },
                          ]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
                              {t("transport.attendantLabel")}
                            </Text>
                            <Text style={[styles.contactValueText, { color: tokens.textPrimary }]}>
                              {transport.attendantName}
                              {transport.attendantPhone ? ` · ${transport.attendantPhone}` : ""}
                            </Text>
                          </View>
                          {transport.attendantPhone ? (
                            <Pressable
                              onPress={() =>
                                handleCall(transport.attendantPhone, transport.attendantName || undefined)
                              }
                              style={[
                                styles.roundActionBtn,
                                {
                                  backgroundColor: tokens.badgeLive.bg,
                                  borderColor: tokens.badgeLive.border,
                                },
                              ]}
                            >
                              <Phone size={15} color={tokens.badgeLive.fg} />
                            </Pressable>
                          ) : null}
                        </View>
                      ) : null}
                    </View>

                    {/* Verification & Fleet Status */}
                    <View
                      style={[
                        styles.card,
                        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                      ]}
                    >
                      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                        {t("transport.verificationHeading")}
                      </Text>
                      <View style={styles.gridTwo}>
                        <VerificationBadgeCard
                          tokens={tokens}
                          label={t("transport.rosterVerified")}
                          status={t("transport.driverVerified")}
                        />
                        <VerificationBadgeCard
                          tokens={tokens}
                          label={t("transport.statusLabel")}
                          status={t("transport.statusActive")}
                        />
                      </View>
                    </View>

                    <TransportAssistanceCard
                      tokens={tokens}
                      t={t}
                      supportPhone={supportPhone}
                      onCallPhone={(label) => handleCall(supportPhone, label)}
                      onOpenReport={() => setReportModalOpen(true)}
                    />
                  </>
                ) : null}

                {/* VIEW 5: TRANSPORT UPDATES */}
                {subView === "updates" ? (
                  <>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.filterPillsRow}
                    >
                      {(
                        [
                          { key: "ALL", label: t("transport.filterAll") },
                          { key: "LIVE", label: t("transport.filterLive") },
                          { key: "ALERT", label: t("transport.filterAlerts") },
                          { key: "ANNOUNCEMENT", label: t("transport.filterAnnouncements") },
                        ] as const
                      ).map((tab) => {
                        const active = updateFilter === tab.key;
                        return (
                          <Pressable
                            key={tab.key}
                            onPress={() => setUpdateFilter(tab.key)}
                            style={[
                              styles.filterPillWrap,
                              !active && {
                                backgroundColor: tokens.cardBg,
                                borderColor: tokens.cardBorder,
                                borderWidth: 1,
                              },
                            ]}
                          >
                            {active ? (
                              <LinearGradient
                                colors={tokens.activeTabGradient}
                                style={styles.filterPillActive}
                              >
                                <Text style={[styles.filterPillText, { color: tokens.ctaText }]}>
                                  {tab.label}
                                </Text>
                              </LinearGradient>
                            ) : (
                              <Text style={[styles.filterPillText, { color: tokens.textPrimary }]}>
                                {tab.label}
                              </Text>
                            )}
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    {filteredUpdates.length === 0 ? (
                      <View
                        style={[
                          styles.card,
                          styles.emptyCard,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
                        ]}
                      >
                        <View
                          style={[
                            styles.emptyIconCircle,
                            { backgroundColor: tokens.shortcutUpdatesBg },
                          ]}
                        >
                          <Megaphone size={24} color={tokens.shortcutUpdatesFg} />
                        </View>
                        <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                          {t("transport.noUpdatesTitle")}
                        </Text>
                        <Text style={[styles.emptyBody, { color: tokens.textMuted }]}>
                          {t("transport.noUpdatesBody")}
                        </Text>
                      </View>
                    ) : (
                      filteredUpdates.map((item) => {
                        const palette =
                          item.category === "ALERT"
                            ? tokens.badgeAlert
                            : item.category === "ANNOUNCEMENT"
                              ? tokens.badgeAnnouncement
                              : item.badge === "In Progress"
                                ? tokens.badgeProgress
                                : tokens.badgeLive;

                        return (
                          <Pressable
                            key={item.id}
                            onPress={() => setSelectedUpdate(item)}
                            style={[
                              styles.updateCard,
                              {
                                backgroundColor: tokens.cardBg,
                                borderColor: tokens.cardBorder,
                              },
                            ]}
                          >
                            <View
                              style={[styles.updateAccentBar, { backgroundColor: palette.dot }]}
                            />
                            <View style={styles.updateBody}>
                              <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
                                <View style={styles.iconRow}>
                                  <Text
                                    style={[styles.updateTitle, { color: tokens.textPrimary }]}
                                    numberOfLines={1}
                                  >
                                    {item.title}
                                  </Text>
                                  {item.unread ? (
                                    <View
                                      style={[
                                        styles.unreadDot,
                                        { backgroundColor: palette.dot },
                                      ]}
                                    />
                                  ) : null}
                                </View>
                                <View
                                  style={[
                                    styles.miniStatusPill,
                                    { backgroundColor: palette.bg, borderColor: palette.border },
                                  ]}
                                >
                                  <Text style={[styles.miniStatusText, { color: palette.fg }]}>
                                    {item.badge}
                                  </Text>
                                </View>
                              </View>
                              <Text
                                style={[styles.cardSubText, { color: tokens.textMuted }]}
                                numberOfLines={2}
                              >
                                {item.message}
                              </Text>
                              <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
                                <Text style={[styles.timestampText, { color: tokens.textMuted }]}>
                                  {formatDateTimeLabel(item.timestamp, locale)}
                                </Text>
                                <ForwardChevron size={15} color={tokens.textAccent} />
                              </View>
                            </View>
                          </Pressable>
                        );
                      })
                    )}
                  </>
                ) : null}
              </Animated.View>
            )}
          </View>
        </ScrollView>

        {/* Floating Toast Feedback */}
        {toastMsg ? (
          <View
            pointerEvents="none"
            style={[styles.toastPill, { backgroundColor: tokens.toastBg }]}
          >
            <CheckCircle2 size={15} color={tokens.toastFg} />
            <Text style={[styles.toastText, { color: tokens.toastFg }]}>{toastMsg}</Text>
          </View>
        ) : null}
      </Animated.View>

      {/* Modal 1: Expanded Interactive Route Map */}
      <Modal
        visible={expandedMapOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setExpandedMapOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("transport.expandMapLabel")}
              </Text>
              <Pressable onPress={() => setExpandedMapOpen(false)} style={styles.modalCloseBtn}>
                <X size={18} color={tokens.textPrimary} />
              </Pressable>
            </View>
            {(effectiveLat != null && effectiveLng != null) ||
            stops.some((s) => s.lat != null && s.lng != null) ||
            (transport?.schoolLat != null && transport?.schoolLng != null) ? (
              <MapLibreMobileMap
                mode={mode}
                tokens={tokens}
                height={340}
                bus={
                  effectiveLat != null && effectiveLng != null
                    ? {
                        lat: effectiveLat,
                        lng: effectiveLng,
                        heading: effectiveHeading,
                        speedKmh: effectiveSpeed,
                        accuracyM: effectiveAccuracy,
                        isSos,
                        isStale: isStaleGps,
                      }
                    : null
                }
                stops={stops
                  .filter((s) => s.lat != null && s.lng != null)
                  .map((s) => ({
                    id: s.id,
                    name: s.stopName,
                    lat: s.lat!,
                    lng: s.lng!,
                    order: s.sequenceOrder,
                    isHighlighted:
                      Boolean(transport?.yourStop) &&
                      s.stopName.trim().toLowerCase() ===
                        (transport?.yourStop || "").trim().toLowerCase(),
                  }))}
                schoolCoord={
                  transport?.schoolLat != null && transport?.schoolLng != null
                    ? {
                        lat: transport.schoolLat,
                        lng: transport.schoolLng,
                        name: transport.schoolName,
                      }
                    : null
                }
                routeCoordinates={transport?.routeGeometryJson}
                followBus={followBus}
                onFollowBusChange={setFollowBus}
                updatedLabel={updatedLabel}
                onRefresh={onRefresh}
              />
            ) : (
              <InteractiveRouteMap
                tokens={tokens}
                stops={stops}
                yourStop={transport?.yourStop ?? null}
                schoolLabel={t("transport.schoolLabel")}
                yourStopLabel={transport?.yourStop || t("transport.yourStopShort")}
                progressFraction={progressFraction}
                isLiveActive={isLiveActive}
                isSos={isSos}
                speedKmh={effectiveSpeed}
                lat={effectiveLat}
                lng={effectiveLng}
                updatedLabel={updatedLabel}
                onRefresh={onRefresh}
              />
            )}
            <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
              {t("transport.expandedMapSubtitle", {
                count: stops.length,
                route: transport?.routeName || "Route",
              })}
            </Text>
          </View>
        </View>
      </Modal>

      {/* Modal 2: Update Detail Modal */}
      <Modal
        visible={Boolean(selectedUpdate)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedUpdate(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
              <View style={styles.iconRow}>
                <Bus size={18} color={tokens.textAccent} />
                <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                  {selectedUpdate?.title}
                </Text>
              </View>
              <Pressable onPress={() => setSelectedUpdate(null)} style={styles.modalCloseBtn}>
                <X size={18} color={tokens.textPrimary} />
              </Pressable>
            </View>
            <Text style={[styles.timestampText, { color: tokens.textMuted }]}>
              {formatDateTimeLabel(selectedUpdate?.timestamp, locale)}
            </Text>
            <Text style={[styles.modalBodyText, { color: tokens.textPrimary }]}>
              {selectedUpdate?.message}
            </Text>
            <Pressable
              onPress={() => {
                setSelectedUpdate(null);
                navigateSubView("route");
              }}
            >
              <LinearGradient colors={tokens.ctaGradient} style={styles.primaryBtn}>
                <RouteIcon size={15} color={tokens.ctaText} />
                <Text style={[styles.primaryBtnText, { color: tokens.ctaText }]}>
                  {t("transport.viewRouteDetailsCta")}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Modal 3: Report Issue Ticket Modal */}
      <Modal
        visible={reportModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setReportModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: tokens.modalBg, borderColor: tokens.cardBorder },
            ]}
          >
            <View style={[styles.rowBetween, isRtl && styles.rowReverse]}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                {t("transport.reportModalTitle")}
              </Text>
              <Pressable onPress={() => setReportModalOpen(false)} style={styles.modalCloseBtn}>
                <X size={18} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>
                {t("transport.reportSubjectLabel")}
              </Text>
              <TextInput
                value={reportSubject}
                onChangeText={setReportSubject}
                placeholder={t("transport.reportSubjectPlaceholder")}
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.textInput,
                  Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                  {
                    backgroundColor: tokens.inputBg,
                    borderColor: tokens.inputBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>
                {t("transport.reportMessageLabel")}
              </Text>
              <TextInput
                value={reportMessage}
                onChangeText={setReportMessage}
                placeholder={t("transport.reportMessagePlaceholder")}
                placeholderTextColor={tokens.textMuted}
                multiline
                style={[
                  styles.textArea,
                  Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
                  {
                    backgroundColor: tokens.inputBg,
                    borderColor: tokens.inputBorder,
                    color: tokens.textPrimary,
                  },
                ]}
              />
            </View>

            <Pressable
              disabled={
                reportBusy || reportSubject.trim().length < 3 || reportMessage.trim().length < 5
              }
              onPress={() => void handleSubmitIssue()}
              style={{
                opacity:
                  reportBusy || reportSubject.trim().length < 3 || reportMessage.trim().length < 5
                    ? 0.55
                    : 1,
              }}
            >
              <LinearGradient colors={tokens.ctaGradient} style={styles.primaryBtn}>
                <Text style={[styles.primaryBtnText, { color: tokens.ctaText }]}>
                  {t("transport.reportSubmitBtn")}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

function MetricTile({
  tokens,
  label,
  value,
  icon,
  iconBg,
}: {
  tokens: TransportThemeTokens;
  label: string;
  value: string;
  icon: React.ReactNode;
  iconBg: string;
}) {
  return (
    <View
      style={[
        styles.metricTile,
        { backgroundColor: tokens.innerCardBg, borderColor: tokens.innerCardBorder },
      ]}
    >
      <View style={[styles.metricIconCircle, { backgroundColor: iconBg }]}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.metricLabel, { color: tokens.textMuted }]} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[styles.metricValue, { color: tokens.textPrimary }]} numberOfLines={1}>
          {value}
        </Text>
      </View>
    </View>
  );
}

function KeyValueRow({
  tokens,
  label,
  value,
  last = false,
}: {
  tokens: TransportThemeTokens;
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View
      style={[
        styles.kvRow,
        !last && { borderBottomWidth: 1, borderBottomColor: tokens.divider },
      ]}
    >
      <Text style={[styles.kvLabel, { color: tokens.textMuted }]}>{label}</Text>
      <Text style={[styles.kvValue, { color: tokens.textPrimary }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function VerificationBadgeCard({
  tokens,
  label,
  status,
}: {
  tokens: TransportThemeTokens;
  label: string;
  status: string;
}) {
  return (
    <View
      style={[
        styles.metricTile,
        { backgroundColor: tokens.innerCardBg, borderColor: tokens.innerCardBorder },
      ]}
    >
      <View style={[styles.metricIconCircle, { backgroundColor: tokens.badgeLive.bg }]}>
        <CheckCircle2 size={15} color={tokens.badgeLive.fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.metricLabel, { color: tokens.textMuted }]} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[styles.metricValue, { color: tokens.badgeLive.fg }]} numberOfLines={1}>
          {status}
        </Text>
      </View>
    </View>
  );
}

function TransportAssistanceCard({
  tokens,
  t,
  supportPhone,
  onCallPhone,
  onOpenReport,
}: {
  tokens: TransportThemeTokens;
  t: (key: string) => string;
  supportPhone?: string | null;
  onCallPhone: (label: string) => void;
  onOpenReport: () => void;
}) {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: tokens.cardBg, borderColor: tokens.cardBorder },
      ]}
    >
      <View style={styles.rowBetween}>
        <View style={styles.iconRow}>
          <Headset size={17} color={tokens.textAccent} />
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
            {t("transport.assistanceTitle")}
          </Text>
        </View>
        <Text style={[styles.cardSubText, { color: tokens.textMuted }]}>
          {t("transport.assistanceSubtitle")}
        </Text>
      </View>

      <View style={styles.assistBtnRow}>
        <Pressable
          onPress={() => onCallPhone(t("transport.transportOfficeBtn"))}
          style={[
            styles.assistBtn,
            {
              backgroundColor: tokens.innerCardBg,
              borderColor: tokens.innerCardBorder,
            },
          ]}
        >
          <Headset size={15} color={tokens.textAccent} />
          <Text style={[styles.assistBtnLabel, { color: tokens.textPrimary }]} numberOfLines={1}>
            {supportPhone ? t("transport.transportOfficeBtn") : t("transport.callSchoolBtn")}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => onCallPhone(t("transport.callSchoolBtn"))}
          style={[
            styles.assistBtn,
            {
              backgroundColor: tokens.badgeLive.bg,
              borderColor: tokens.badgeLive.border,
            },
          ]}
        >
          <Phone size={15} color={tokens.badgeLive.fg} />
          <Text style={[styles.assistBtnLabel, { color: tokens.badgeLive.fg }]} numberOfLines={1}>
            {t("transport.callSchoolBtn")}
          </Text>
        </Pressable>

        <Pressable
          onPress={onOpenReport}
          style={[
            styles.assistBtn,
            {
              backgroundColor: tokens.badgeAlert.bg,
              borderColor: tokens.badgeAlert.border,
            },
          ]}
        >
          <AlertTriangle size={15} color={tokens.badgeAlert.fg} />
          <Text style={[styles.assistBtnLabel, { color: tokens.badgeAlert.fg }]} numberOfLines={1}>
            {t("transport.reportIssueBtn")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { paddingBottom: 112 },
  heroHeader: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 42,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  heroSafeArea: { gap: SPACING.md },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: SPACING.xs,
  },
  rowReverse: { flexDirection: "row-reverse" },
  heroIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  bellDot: {
    position: "absolute",
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FB7185",
    borderWidth: 1.5,
    borderColor: "#1535D9",
  },
  heroMainRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  heroTextCol: { flex: 1, gap: 3 },
  greetingSub: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 13,
    fontWeight: "600",
  },
  greetingName: {
    color: "#FFFFFF",
    fontSize: 21,
    fontWeight: "800",
  },
  rolePill: {
    alignSelf: "flex-start",
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  rolePillText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  overlapWrap: {
    paddingHorizontal: SPACING.lg,
    marginTop: -26,
  },
  wardCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
  },
  wardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  wardMeta: { flex: 1, gap: 2 },
  wardName: { fontSize: 16, fontWeight: "800" },
  wardSub: { fontSize: 12, fontWeight: "600" },
  wardDropdownList: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 6,
  },
  wardOption: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    padding: 10,
  },
  wardOptionName: { fontSize: 14, fontWeight: "700" },
  wardOptionSub: { fontSize: 11, fontWeight: "500" },
  bodyContainer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.md,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  sectionIconChip: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  subBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeading: { fontSize: 19, fontWeight: "800" },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusPillText: { fontSize: 11, fontWeight: "700" },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeBannerText: { flex: 1, fontSize: 12, fontWeight: "600" },
  retryLinkBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  retryLinkText: { fontSize: 12, fontWeight: "800", textDecorationLine: "underline" },
  stack: { gap: SPACING.md },
  shortcutRow: { gap: 10, paddingVertical: 2 },
  shortcutTile: {
    width: 88,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 8,
  },
  shortcutIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  shortcutLabel: {
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  iconRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  inlineIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  cardSubText: { fontSize: 12, fontWeight: "500", lineHeight: 17 },
  miniStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  miniStatusText: { fontSize: 11, fontWeight: "700" },
  busSummaryBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  busNumberText: { fontSize: 15, fontWeight: "800" },
  etaBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: "center",
    gap: 2,
    minWidth: 84,
  },
  etaLabel: { fontSize: 10, fontWeight: "600" },
  etaValue: { fontSize: 13, fontWeight: "800" },
  mapContainer: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  busBeaconAnchor: {
    position: "absolute",
    marginLeft: -16,
    marginTop: -16,
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  busBeaconHalo: {
    position: "absolute",
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  busMarkerPill: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  mapControlsCol: {
    position: "absolute",
    top: 8,
    right: 8,
    gap: 5,
  },
  mapControlBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  mapStatusChip: {
    position: "absolute",
    left: 8,
    bottom: 8,
    maxWidth: "82%",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  mapStatusText: { fontSize: 10, fontWeight: "700", flexShrink: 1 },
  timelineStageRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
    paddingTop: 2,
  },
  timelineStageItem: { flex: 1, alignItems: "center", gap: 4 },
  timelineNode: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  timelineStageLabel: { fontSize: 11, fontWeight: "700", textAlign: "center" },
  timelineStageTime: { fontSize: 10, fontWeight: "600", textAlign: "center" },
  gridTwo: { flexDirection: "row", gap: 10 },
  metricTile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
  },
  metricIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  metricLabel: { fontSize: 11, fontWeight: "600" },
  metricValue: { fontSize: 13, fontWeight: "800" },
  assistBtnRow: { flexDirection: "row", gap: 8 },
  assistBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 6,
  },
  assistBtnLabel: { fontSize: 11, fontWeight: "700" },
  emptyCard: { alignItems: "center", paddingVertical: 28, gap: 10 },
  emptyIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "800", textAlign: "center" },
  emptyBody: { fontSize: 13, fontWeight: "500", textAlign: "center", lineHeight: 19 },
  largeBusBadge: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  heroEntityTitle: { fontSize: 16, fontWeight: "800" },
  kvCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  kvRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 11,
    gap: 12,
  },
  kvLabel: { fontSize: 12, fontWeight: "600" },
  kvValue: { fontSize: 13, fontWeight: "700", flexShrink: 1, textAlign: "right" },
  dualBtnRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  primaryBtnText: { fontSize: 13, fontWeight: "800" },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: "700" },
  stopTimelineRow: { flexDirection: "row", gap: 12, alignItems: "stretch" },
  stopNumCol: { alignItems: "center", width: 28 },
  stopNumCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  stopNumText: { fontSize: 11, fontWeight: "800" },
  stopVerticalLine: { width: 2, flex: 1, marginVertical: 4 },
  stopContentBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    marginBottom: 8,
    gap: 3,
  },
  stopNameText: { fontSize: 13, fontWeight: "800", flex: 1 },
  contactRowCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderWidth: 1,
    borderRadius: 15,
    padding: 12,
  },
  contactValueText: { fontSize: 14, fontWeight: "800" },
  roundActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  filterPillsRow: { gap: 8, paddingVertical: 2 },
  filterPillWrap: { borderRadius: 999, overflow: "hidden" },
  filterPillActive: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  updateCard: {
    flexDirection: "row",
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },
  updateAccentBar: { width: 5 },
  updateBody: { flex: 1, padding: 13, gap: 6 },
  updateTitle: { fontSize: 14, fontWeight: "800", flexShrink: 1 },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  timestampText: { fontSize: 11, fontWeight: "600" },
  toastPill: {
    position: "absolute",
    bottom: 92,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  toastText: { fontSize: 12, fontWeight: "700" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(8, 11, 36, 0.62)",
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.lg,
  },
  modalSheet: {
    width: "100%",
    maxWidth: 440,
    borderRadius: 24,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  modalTitle: { fontSize: 16, fontWeight: "800", flex: 1 },
  modalCloseBtn: { padding: 4 },
  modalBodyText: { fontSize: 13, fontWeight: "500", lineHeight: 20 },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: "700" },
  textInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 13,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 92,
    textAlignVertical: "top",
    fontSize: 13,
  },
  telemetryChipsRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
  },
  telemetryMetaChip: {
    fontSize: 11,
    fontWeight: "600",
  },
});
