import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Path, Stop } from "react-native-svg";

export interface SimpleDonutChartProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  activeColor: string;
  trackColor: string;
  textColor: string;
  subLabel?: string;
  subColor?: string;
}

/**
 * Ultra-lightweight memoized SVG donut indicator for mobile dashboards.
 * Zero heavy charting dependencies — renders instantaneously at 60 FPS on budget Android devices.
 */
export const SimpleDonutChart = React.memo(function SimpleDonutChart({
  percentage,
  size = 64,
  strokeWidth = 7,
  activeColor,
  trackColor,
  textColor,
  subLabel,
  subColor,
}: SimpleDonutChartProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <View style={[styles.donutWrap, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={activeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.donutCenter}>
        <Text
          style={[styles.donutValue, { color: textColor, fontSize: size >= 64 ? 15 : 12 }]}
          numberOfLines={1}
        >
          {clamped}%
        </Text>
        {subLabel ? (
          <Text style={[styles.donutSub, { color: subColor ?? textColor }]} numberOfLines={1}>
            {subLabel}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

export interface SimpleProgressBarProps {
  ratio: number;
  height?: number;
  fillColor: string;
  trackColor: string;
}

export const SimpleProgressBar = React.memo(function SimpleProgressBar({
  ratio,
  height = 8,
  fillColor,
  trackColor,
}: SimpleProgressBarProps) {
  const pct = Math.max(0, Math.min(1, ratio));
  return (
    <View
      style={[
        styles.barTrack,
        {
          height,
          borderRadius: height / 2,
          backgroundColor: trackColor,
        },
      ]}
    >
      <View
        style={{
          height: "100%",
          width: `${Math.round(pct * 100)}%`,
          borderRadius: height / 2,
          backgroundColor: fillColor,
        }}
      />
    </View>
  );
});

export interface SimpleMiniSparklineProps {
  values: readonly number[];
  width?: number;
  height?: number;
  strokeColor: string;
  gradientStartColor?: string;
}

export const SimpleMiniSparkline = React.memo(function SimpleMiniSparkline({
  values,
  width = 160,
  height = 42,
  strokeColor,
  gradientStartColor,
}: SimpleMiniSparklineProps) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  const padX = 4;
  const padY = 5;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const pts = values.map((v, i) => {
    const x = padX + (i / (values.length - 1)) * innerW;
    const y = padY + innerH - ((v - min) / range) * innerH;
    return { x, y };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${pts[pts.length - 1]!.x.toFixed(1)} ${height} L ${pts[0]!.x.toFixed(1)} ${height} Z`;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <SvgLinearGradient id="snxSparkFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={gradientStartColor ?? strokeColor} stopOpacity={0.28} />
          <Stop offset="100%" stopColor={gradientStartColor ?? strokeColor} stopOpacity={0.02} />
        </SvgLinearGradient>
      </Defs>
      <Path d={areaPath} fill="url(#snxSparkFill)" />
      <Path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle
        cx={pts[pts.length - 1]!.x}
        cy={pts[pts.length - 1]!.y}
        r={3.2}
        fill={strokeColor}
      />
    </Svg>
  );
});

const styles = StyleSheet.create({
  donutWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  donutCenter: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  donutValue: {
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  donutSub: {
    fontSize: 9,
    fontWeight: "700",
    marginTop: 1,
  },
  barTrack: {
    width: "100%",
    overflow: "hidden",
  },
});
