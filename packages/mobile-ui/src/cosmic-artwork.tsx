import React, { useId, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient as SvgRadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import type {
  LoginThemeTokens,
  OnboardingThemeTokens,
  ResolvedThemeMode,
} from "@scholonix/mobile-shared";

export function CosmicWaveBackdrop({
  tokens,
  mode,
  variant = "onboarding",
}: {
  tokens: OnboardingThemeTokens;
  mode: ResolvedThemeMode;
  variant?: "onboarding" | "login";
}) {
  const fillOpacity = mode === "dark" ? 0.34 : 0.14;
  return (
    <Svg
      viewBox="0 0 390 844"
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <Defs>
        <SvgLinearGradient id="topWaveGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={tokens.waveTopEnd} stopOpacity={fillOpacity} />
          <Stop offset="60%" stopColor={tokens.waveTopStart} stopOpacity={fillOpacity * 0.6} />
          <Stop offset="100%" stopColor={tokens.waveBottomEnd} stopOpacity={0.05} />
        </SvgLinearGradient>
        <SvgLinearGradient id="topWaveStroke" x1="0%" y1="100%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor={tokens.waveBottomMid} stopOpacity={0.75} />
          <Stop offset="55%" stopColor={tokens.waveTopEnd} stopOpacity={0.85} />
          <Stop offset="100%" stopColor={tokens.waveBottomEnd} stopOpacity={0.9} />
        </SvgLinearGradient>
        <SvgLinearGradient id="bottomWaveGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={tokens.waveBottomStart} stopOpacity={fillOpacity * 1.2} />
          <Stop offset="55%" stopColor={tokens.waveBottomMid} stopOpacity={fillOpacity * 0.9} />
          <Stop offset="100%" stopColor={tokens.waveBottomEnd} stopOpacity={fillOpacity * 0.7} />
        </SvgLinearGradient>
        <SvgLinearGradient id="bottomWaveStroke1" x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor={tokens.waveBottomStart} stopOpacity={0.9} />
          <Stop offset="50%" stopColor={tokens.waveBottomMid} stopOpacity={0.78} />
          <Stop offset="100%" stopColor={tokens.waveBottomEnd} stopOpacity={0.85} />
        </SvgLinearGradient>
      </Defs>

      {variant === "login" ? (
        <>
          <Path
            d="M 390,68 C 300,105 265,195 165,205 C 75,214 25,255 0,305 L 0,0 L 390,0 Z"
            fill="url(#topWaveGrad)"
          />
          <Path
            d="M 390,78 C 295,112 260,205 155,215 C 70,223 24,265 0,315"
            fill="none"
            stroke={tokens.waveTopEnd}
            strokeOpacity={0.22}
            strokeWidth={7}
          />
          <Path
            d="M 390,78 C 295,112 260,205 155,215 C 70,223 24,265 0,315"
            fill="none"
            stroke="url(#topWaveStroke)"
            strokeWidth={2}
          />
          <Path
            d="M 0,685 C 65,740 120,768 195,768 C 270,768 325,735 390,690"
            fill="none"
            stroke={tokens.waveBottomMid}
            strokeOpacity={0.22}
            strokeWidth={8}
          />
          <Path
            d="M 0,685 C 65,740 120,768 195,768 C 270,768 325,735 390,690"
            fill="none"
            stroke="url(#bottomWaveStroke1)"
            strokeWidth={2.2}
          />
        </>
      ) : (
        <>
          <Path
            d="M 390,115 C 315,175 260,260 155,280 C 70,295 25,355 0,405 L 0,0 L 390,0 Z"
            fill="url(#topWaveGrad)"
          />
          <Path
            d="M 390,145 C 310,195 275,275 170,305 C 85,330 35,380 0,435"
            fill="none"
            stroke={tokens.waveTopEnd}
            strokeOpacity={0.2}
            strokeWidth={7}
          />
          <Path
            d="M 390,145 C 310,195 275,275 170,305 C 85,330 35,380 0,435"
            fill="none"
            stroke="url(#topWaveStroke)"
            strokeWidth={2}
          />

          <Path
            d="M 0,565 C 95,585 135,695 235,665 C 315,640 345,595 390,615 L 390,844 L 0,844 Z"
            fill="url(#bottomWaveGrad1)"
          />
          <Path
            d="M 0,565 C 95,585 135,695 235,665 C 315,640 345,595 390,615"
            fill="none"
            stroke={tokens.waveBottomMid}
            strokeOpacity={0.22}
            strokeWidth={8}
          />
          <Path
            d="M 0,565 C 95,585 135,695 235,665 C 315,640 345,595 390,615"
            fill="none"
            stroke="url(#bottomWaveStroke1)"
            strokeWidth={2.2}
          />

          <Path
            d="M 0,720 C 110,745 190,805 275,715 C 325,660 355,650 390,660 L 390,844 L 0,844 Z"
            fill="url(#bottomWaveGrad1)"
            opacity={0.75}
          />
          <Path
            d="M 0,720 C 110,745 190,805 275,715 C 325,660 355,650 390,660"
            fill="none"
            stroke={tokens.waveBottomMid}
            strokeOpacity={0.6}
            strokeWidth={1.6}
          />
        </>
      )}
    </Svg>
  );
}

export function ScholoNixBrandLogo({
  width = 120,
  height = 120,
}: {
  tokens?: OnboardingThemeTokens;
  width?: number;
  height?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const cyanGradId = `snCyanDrop-${uid}`;
  const purpleGradId = `snVioletDrop-${uid}`;
  const bookGradId = `snBookGrad-${uid}`;

  return (
    <Svg width={width} height={height} viewBox="0 0 120 120" fill="none">
      <Defs>
        <SvgLinearGradient id={cyanGradId} x1="60" y1="8" x2="60" y2="50" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#38F8FF" />
          <Stop offset="100%" stopColor="#00C4FF" />
        </SvgLinearGradient>
        <SvgLinearGradient id={purpleGradId} x1="28" y1="22" x2="92" y2="52" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#C84CFF" />
          <Stop offset="100%" stopColor="#6D28F5" />
        </SvgLinearGradient>
        <SvgLinearGradient id={bookGradId} x1="12" y1="42" x2="108" y2="110" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#C948FF" />
          <Stop offset="52%" stopColor="#6815F5" />
          <Stop offset="100%" stopColor="#2667FF" />
        </SvgLinearGradient>
      </Defs>

      {/* Center Tall Cyan Droplet */}
      <Path
        d="M60 10 C53 10 49 16 50.6 23 L57 46 C58 49.5 62 49.5 63 46 L69.4 23 C71 16 67 10 60 10 Z"
        fill={`url(#${cyanGradId})`}
      />

      {/* Left Angled Violet Droplet */}
      <Path
        d="M37 25 C31.5 28 31 35 36.5 40 L51.2 51 C53.8 52.8 56.6 50.4 55.2 47.6 L46.2 29.5 C44 25 40 23.5 37 25 Z"
        fill={`url(#${purpleGradId})`}
      />

      {/* Right Angled Violet Droplet */}
      <Path
        d="M83 25 C88.5 28 89 35 83.5 40 L68.8 51 C66.2 52.8 63.4 50.4 64.8 47.6 L73.8 29.5 C76 25 80 23.5 83 25 Z"
        fill={`url(#${purpleGradId})`}
      />

      {/* Crisp Open Book Base Fill */}
      <Path
        d="M12 58 C12 53 16 50 21 52 L21 48 C21 43 26 40 32 42 C44 46 54 53 60 61 C66 53 76 46 88 42 C94 40 99 43 99 48 L99 52 C104 50 108 53 108 58 V94 C108 99 103 102 97 100 C81 95 69 98 60 110 C51 98 39 95 23 100 C17 102 12 99 12 94 Z"
        fill="#FFFFFF"
      />

      {/* Outer Book Frame */}
      <Path
        d="M21 53 H17 C13.5 53 12 55.5 12 59 V94 C12 98.5 16 101 21 99.5 C37 94.5 49.5 98 60 110 C70.5 98 83 94.5 99 99.5 C104 101 108 98.5 108 94 V59 C108 55.5 106.5 53 103 53 H99"
        stroke={`url(#${bookGradId})`}
        strokeWidth={6.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Inner Lifted Open Book Pages */}
      <Path
        d="M60 62 C52 52 40 46 26 43 C23 42.3 21 44.5 21 47.5 V84.5 C21 87.5 23.2 89.2 26.2 88.5 C40 85.2 51.5 88.5 60 97.5 C68.5 88.5 80 85.2 93.8 88.5 C96.8 89.2 99 87.5 99 84.5 V47.5 C99 44.5 97 42.3 94 43 C80 46 68 52 60 62 Z"
        stroke={`url(#${bookGradId})`}
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="#FFFFFF"
      />

      {/* Center Book Spine Line */}
      <Path
        d="M60 61 V97"
        stroke={`url(#${bookGradId})`}
        strokeWidth={5.5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function GraduationCapEmblem({
  tokens,
  width = 136,
  height = 112,
}: {
  tokens?: OnboardingThemeTokens;
  width?: number;
  height?: number;
}) {
  const size = Math.min(width, height);
  return <ScholoNixBrandLogo tokens={tokens} width={size} height={size} />;
}

export function LoginCampusLandscapeSvg({ tokens }: { tokens: LoginThemeTokens }) {
  return (
    <Svg width="100%" height={140} viewBox="0 0 390 150" preserveAspectRatio="xMidYMax slice" fill="none">
      <Defs>
        <SvgLinearGradient id="campusGround" x1="0" y1="115" x2="390" y2="150" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor={tokens.landscapeGroundStart} stopOpacity={0.45} />
          <Stop offset="100%" stopColor={tokens.landscapeGroundEnd} stopOpacity={0.55} />
        </SvgLinearGradient>
        <SvgLinearGradient id="bldgMain" x1="140" y1="36" x2="250" y2="128" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor={tokens.buildingMainStart} />
          <Stop offset="100%" stopColor={tokens.buildingMainEnd} />
        </SvgLinearGradient>
        <SvgLinearGradient id="bldgSide" x1="100" y1="68" x2="290" y2="128" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor={tokens.buildingSideStart} />
          <Stop offset="100%" stopColor={tokens.buildingSideEnd} />
        </SvgLinearGradient>
      </Defs>

      {/* Subtle Clouds */}
      <Path
        d="M62 46C62 41.5 65.5 38 70 38C71.5 34.5 75 32 79 32C84.5 32 89 36.5 89 42C92.5 42.5 95 45.5 95 49H62V46Z"
        fill={tokens.cloudFill}
      />
      <Path
        d="M294 52C294 48.5 296.8 45.5 300.5 45.5C301.8 42.5 304.8 40.5 308 40.5C312.5 40.5 316 44 316 48.5C319 49 321 51.5 321 54.5H294V52Z"
        fill={tokens.cloudFill}
      />

      {/* Curved Horizon */}
      <Path d="M0 132C95 112 295 112 390 132V150H0V132Z" fill="url(#campusGround)" />
      <Path d="M0 132C95 112 295 112 390 132" stroke={tokens.waveTopEnd} strokeOpacity={0.55} strokeWidth={1.5} />

      {/* Trees */}
      <Rect x={94} y={106} width={3} height={22} rx={1.5} fill={tokens.buildingSideStart} fillOpacity={0.8} />
      <Ellipse cx={95.5} cy={96} rx={12} ry={15} fill="url(#bldgSide)" fillOpacity={0.9} />
      <Rect x={292} y={106} width={3} height={22} rx={1.5} fill={tokens.buildingSideStart} fillOpacity={0.8} />
      <Ellipse cx={293.5} cy={96} rx={12} ry={15} fill="url(#bldgSide)" fillOpacity={0.9} />

      {/* Flagpole */}
      <Path d="M195 18V38" stroke={tokens.buildingMainStart} strokeWidth={2.5} strokeLinecap="round" />
      <Path d="M195 19L215 24.5L195 30V19Z" fill={tokens.buildingMainStart} />

      {/* Left Wing */}
      <Rect x={122} y={72} width={38} height={54} rx={2} fill="url(#bldgSide)" />
      <Rect x={130} y={82} width={8} height={11} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.48} />
      <Rect x={144} y={82} width={8} height={11} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.48} />
      <Rect x={130} y={99} width={8} height={11} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.48} />
      <Rect x={144} y={99} width={8} height={11} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.48} />

      {/* Right Wing */}
      <Rect x={230} y={72} width={38} height={54} rx={2} fill="url(#bldgSide)" />
      <Rect x={238} y={82} width={8} height={11} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.48} />
      <Rect x={252} y={82} width={8} height={11} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.48} />
      <Rect x={238} y={99} width={8} height={11} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.48} />
      <Rect x={252} y={99} width={8} height={11} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.48} />

      {/* Center Building */}
      <Rect x={158} y={58} width={74} height={68} rx={2} fill="url(#bldgMain)" />
      <Path d="M150 58L195 34L240 58H150Z" fill={tokens.buildingMainStart} />
      <Circle cx={195} cy={49} r={5.5} fill={tokens.buildingWindowFill} fillOpacity={0.55} />
      <Rect x={169} y={68} width={10} height={13} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.45} />
      <Rect x={190} y={68} width={10} height={13} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.45} />
      <Rect x={211} y={68} width={10} height={13} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.45} />
      <Rect x={169} y={88} width={10} height={13} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.45} />
      <Rect x={211} y={88} width={10} height={13} rx={1.5} fill={tokens.buildingWindowFill} fillOpacity={0.45} />
      <Rect x={186} y={92} width={18} height={34} rx={2} fill={tokens.buildingWindowFill} fillOpacity={0.7} />

      {/* Steps */}
      <Rect x={116} y={126} width={158} height={4} rx={2} fill={tokens.buildingMainStart} fillOpacity={0.9} />
    </Svg>
  );
}

export function HeaderSchoolBuildingSvg() {
  return (
    <Svg width={144} height={96} viewBox="0 0 160 105" fill="none">
      <Defs>
        <SvgLinearGradient id="hdrBldgMain" x1="50" y1="22" x2="110" y2="96" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FFFFFF" />
          <Stop offset="100%" stopColor="#C8B6FF" />
        </SvgLinearGradient>
        <SvgLinearGradient id="hdrBldgWing" x1="25" y1="50" x2="135" y2="96" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#EFEAFF" />
          <Stop offset="100%" stopColor="#A88EFF" />
        </SvgLinearGradient>
      </Defs>
      <Rect x={20} y={78} width={2.5} height={16} rx={1.2} fill="#DFD2FF" />
      <Ellipse cx={21.2} cy={70} rx={8.5} ry={11} fill="#E5D6FF" fillOpacity={0.9} />
      <Rect x={137} y={78} width={2.5} height={16} rx={1.2} fill="#DFD2FF" />
      <Ellipse cx={138.2} cy={70} rx={8.5} ry={11} fill="#E5D6FF" fillOpacity={0.9} />
      <Path d="M80 12V26" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" />
      <Path d="M80 13L94 17L80 21V13Z" fill="#FFFFFF" />
      <Rect x={34} y={54} width={24} height={38} rx={2} fill="url(#hdrBldgWing)" />
      <Rect x={39} y={61} width={5} height={7} rx={1} fill="#1535D9" fillOpacity={0.45} />
      <Rect x={48} y={61} width={5} height={7} rx={1} fill="#1535D9" fillOpacity={0.45} />
      <Rect x={39} y={73} width={5} height={7} rx={1} fill="#1535D9" fillOpacity={0.45} />
      <Rect x={48} y={73} width={5} height={7} rx={1} fill="#1535D9" fillOpacity={0.45} />
      <Rect x={102} y={54} width={24} height={38} rx={2} fill="url(#hdrBldgWing)" />
      <Rect x={107} y={61} width={5} height={7} rx={1} fill="#1535D9" fillOpacity={0.45} />
      <Rect x={116} y={61} width={5} height={7} rx={1} fill="#1535D9" fillOpacity={0.45} />
      <Rect x={107} y={73} width={5} height={7} rx={1} fill="#1535D9" fillOpacity={0.45} />
      <Rect x={116} y={73} width={5} height={7} rx={1} fill="#1535D9" fillOpacity={0.45} />
      <Rect x={56} y={44} width={48} height={48} rx={2} fill="url(#hdrBldgMain)" />
      <Path d="M51 44L80 26L109 44H51Z" fill="#FFFFFF" />
      <Circle cx={80} cy={37} r={3.5} fill="#1535D9" fillOpacity={0.5} />
      <Rect x={64} y={51} width={6.5} height={8.5} rx={1} fill="#1535D9" fillOpacity={0.42} />
      <Rect x={76.5} y={51} width={6.5} height={8.5} rx={1} fill="#1535D9" fillOpacity={0.42} />
      <Rect x={89} y={51} width={6.5} height={8.5} rx={1} fill="#1535D9" fillOpacity={0.42} />
      <Rect x={74} y={68} width={12} height={24} rx={1.5} fill="#1535D9" fillOpacity={0.65} />
      <Rect x={28} y={92} width={104} height={3} rx={1.5} fill="#FFFFFF" fillOpacity={0.9} />
    </Svg>
  );
}

export function TrophyGoldSvg() {
  return (
    <Svg width={92} height={78} viewBox="0 0 96 80" fill="none">
      <Defs>
        <SvgLinearGradient id="trophyGoldGrad" x1="30" y1="10" x2="66" y2="55" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FFE066" />
          <Stop offset="55%" stopColor="#FFB703" />
          <Stop offset="100%" stopColor="#E07A00" />
        </SvgLinearGradient>
      </Defs>
      <Path
        d="M24 46C18 38 18 26 24 18M24 46C28 42 30 34 28 24"
        stroke="#FBBF24"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Path
        d="M72 46C78 38 78 26 72 18M72 46C68 42 66 34 68 24"
        stroke="#FBBF24"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Path
        d="M35 20H28C25.5 20 24 22.5 24 25C24 29 27 33 34 34"
        stroke="#F59E0B"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <Path
        d="M61 20H68C70.5 20 72 22.5 72 25C72 29 69 33 62 34"
        stroke="#F59E0B"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <Path d="M34 14H62V30C62 38.5 55.5 45 48 45C40.5 45 34 38.5 34 30V14Z" fill="url(#trophyGoldGrad)" />
      <Rect x={45} y={45} width={6} height={10} fill="#F59E0B" />
      <Rect x={37} y={55} width={22} height={6} rx={2} fill="#D97706" />
      <Path d="M20 58L48 63L76 58L72 69L48 73L24 69L20 58Z" fill="#6815F5" />
    </Svg>
  );
}

export function SpeechBubbleDotsSvg() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3C6.9 3 3 6.6 3 11C3 13.1 3.9 15 5.4 16.4L4.2 20.2C4 20.7 4.5 21.1 5 20.9L9.2 19.1C10.1 19.3 11 19.4 12 19.4C17.1 19.4 21 15.8 21 11.2C21 6.6 17.1 3 12 3Z"
        stroke="#FFFFFF"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Circle cx={8.5} cy={11.2} r={1.2} fill="#FFFFFF" />
      <Circle cx={12} cy={11.2} r={1.2} fill="#FFFFFF" />
      <Circle cx={15.5} cy={11.2} r={1.2} fill="#FFFFFF" />
    </Svg>
  );
}

export function PasswordResetLockIllustration() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <Svg width={150} height={104} viewBox="0 0 160 112" fill="none">
      <Defs>
        <SvgLinearGradient id={`fpBack-${uid}`} x1="25" y1="20" x2="125" y2="95" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#A52BFF" stopOpacity={0.45} />
          <Stop offset="100%" stopColor="#1535D9" stopOpacity={0.35} />
        </SvgLinearGradient>
        <SvgLinearGradient id={`fpBody-${uid}`} x1="56" y1="42" x2="104" y2="88" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FFFFFF" />
          <Stop offset="100%" stopColor="#D4C2FF" />
        </SvgLinearGradient>
        <SvgLinearGradient id={`fpCircle-${uid}`} x1="90" y1="58" x2="128" y2="98" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#A52BFF" />
          <Stop offset="100%" stopColor="#6815F5" />
        </SvgLinearGradient>
      </Defs>
      <G transform="rotate(-8 75 55)">
        <Rect
          x={30}
          y={24}
          width={90}
          height={62}
          rx={14}
          fill={`url(#fpBack-${uid})`}
          stroke="#FFFFFF"
          strokeOpacity={0.3}
        />
      </G>
      <Path
        d="M126 24L134 18M130 34L140 33M124 44L131 48"
        stroke="#E5D6FF"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <Path
        d="M64 46V32C64 23.2 71.2 16 80 16C88.8 16 96 23.2 96 32V46"
        stroke="#FFFFFF"
        strokeWidth={8}
        strokeLinecap="round"
      />
      <Rect x={54} y={42} width={52} height={44} rx={12} fill={`url(#fpBody-${uid})`} />
      <Circle cx={80} cy={60} r={5} fill="#6815F5" />
      <Path d="M77.5 62L76 72H84L82.5 62H77.5Z" fill="#6815F5" />
      <Rect
        x={42}
        y={76}
        width={50}
        height={18}
        rx={9}
        fill="#6815F5"
        stroke="#FFFFFF"
        strokeOpacity={0.45}
      />
      <Circle cx={54} cy={85} r={2.3} fill="#FFFFFF" />
      <Circle cx={63} cy={85} r={2.3} fill="#FFFFFF" />
      <Circle cx={72} cy={85} r={2.3} fill="#FFFFFF" />
      <Circle cx={81} cy={85} r={2.3} fill="#FFFFFF" />
      <Circle
        cx={108}
        cy={78}
        r={19}
        fill={`url(#fpCircle-${uid})`}
        stroke="#FFFFFF"
        strokeOpacity={0.65}
        strokeWidth={2}
      />
      <Path
        d="M115 74C113.4 70.6 109.7 68.7 105.9 69.5C101.6 70.4 98.8 74.6 99.7 78.9C100.6 83.2 104.8 86 109.1 85.1C112.1 84.5 114.5 82.3 115.4 79.5"
        stroke="#FFFFFF"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <Path
        d="M116 69V75H110"
        stroke="#FFFFFF"
        strokeWidth={2.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function OtpEnvelopeShieldIllustration() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <Svg width={160} height={104} viewBox="0 0 168 112" fill="none">
      <Defs>
        <SvgLinearGradient id={`envBack-${uid}`} x1="36" y1="22" x2="122" y2="90" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#D4C2FF" />
          <Stop offset="100%" stopColor="#8C5CFF" />
        </SvgLinearGradient>
        <SvgLinearGradient id={`envFront-${uid}`} x1="36" y1="48" x2="122" y2="98" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#EFEAFF" />
          <Stop offset="100%" stopColor="#B996FF" />
        </SvgLinearGradient>
        <SvgLinearGradient id={`shield-${uid}`} x1="100" y1="54" x2="138" y2="100" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#A52BFF" />
          <Stop offset="100%" stopColor="#6815F5" />
        </SvgLinearGradient>
      </Defs>
      <Path
        d="M128 24L136 18M132 34L142 33M126 44L133 48"
        stroke="#FFFFFF"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <Path
        d="M36 44L80 18L124 44V88C124 92.4 120.4 96 116 96H44C39.6 96 36 92.4 36 88V44Z"
        fill={`url(#envBack-${uid})`}
      />
      <Rect x={49} y={20} width={62} height={48} rx={8} fill="#FFFFFF" />
      <Path d="M62 38L66 42M66 38L62 42M64 37V43M61 40H67" stroke="#6815F5" strokeWidth={2} strokeLinecap="round" />
      <Path d="M78 38L82 42M82 38L78 42M80 37V43M77 40H83" stroke="#6815F5" strokeWidth={2} strokeLinecap="round" />
      <Path d="M94 38L98 42M98 38L94 42M96 37V43M93 40H99" stroke="#6815F5" strokeWidth={2} strokeLinecap="round" />
      <Path
        d="M36 46L80 74L124 46V88C124 92.4 120.4 96 116 96H44C39.6 96 36 92.4 36 88V46Z"
        fill={`url(#envFront-${uid})`}
      />
      <Path d="M38 94L68 68M122 94L92 68" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={1.5} />
      <Path
        d="M118 54L136 61V75C136 86 128.4 94.5 118 98C107.6 94.5 100 86 100 75V61L118 54Z"
        fill={`url(#shield-${uid})`}
        stroke="#FFFFFF"
        strokeOpacity={0.75}
        strokeWidth={2}
      />
      <Path
        d="M111 76L116 81L126 70"
        stroke="#FFFFFF"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function UpdatePasswordLockIllustration() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <Svg width={160} height={96} viewBox="0 0 168 104" fill="none">
      <Defs>
        <SvgLinearGradient id={`upTile-${uid}`} x1="26" y1="22" x2="128" y2="88" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#A52BFF" stopOpacity={0.52} />
          <Stop offset="100%" stopColor="#6815F5" stopOpacity={0.22} />
        </SvgLinearGradient>
        <SvgLinearGradient id={`upBody-${uid}`} x1="56" y1="36" x2="108" y2="82" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FFFFFF" />
          <Stop offset="55%" stopColor="#EAE0FF" />
          <Stop offset="100%" stopColor="#B593FF" />
        </SvgLinearGradient>
        <SvgLinearGradient id={`upPill-${uid}`} x1="32" y1="68" x2="102" y2="90" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.95} />
          <Stop offset="100%" stopColor="#D4C2FF" stopOpacity={0.92} />
        </SvgLinearGradient>
        <SvgLinearGradient id={`upBadge-${uid}`} x1="100" y1="54" x2="138" y2="94" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#E83CFF" />
          <Stop offset="100%" stopColor="#6815F5" />
        </SvgLinearGradient>
      </Defs>
      <G transform="rotate(-8 77 53)">
        <Rect
          x={30}
          y={24}
          width={94}
          height={58}
          rx={14}
          fill={`url(#upTile-${uid})`}
          stroke="#FFFFFF"
          strokeOpacity={0.25}
        />
      </G>
      <Path d="M124 22L131 16M128 32L138 31M123 41L130 45" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" />
      <Path
        d="M64 38V27C64 17.6 71.6 10 81 10C90.4 10 98 17.6 98 27V38"
        stroke="#EFEAFF"
        strokeWidth={8.5}
        strokeLinecap="round"
      />
      <Rect x={54} y={34} width={54} height={44} rx={11} fill={`url(#upBody-${uid})`} />
      <Circle cx={81} cy={52} r={5} fill="#4620B8" />
      <Path d="M78.5 55L77 65H85L83.5 55H78.5Z" fill="#4620B8" />
      <Rect
        x={32}
        y={69}
        width={76}
        height={22}
        rx={11}
        fill={`url(#upPill-${uid})`}
        stroke="#FFFFFF"
        strokeOpacity={0.85}
      />
      <Path d="M44 78L48 82M48 78L44 82M46 77V83M43 80H49" stroke="#6815F5" strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M56 78L60 82M60 78L56 82M58 77V83M55 80H61" stroke="#6815F5" strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M68 78L72 82M72 78L68 82M70 77V83M67 80H73" stroke="#6815F5" strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M80 78L84 82M84 78L80 82M82 77V83M79 80H85" stroke="#6815F5" strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M92 78L96 82M96 78L92 82M94 77V83M91 80H97" stroke="#6815F5" strokeWidth={1.8} strokeLinecap="round" />
      <Circle
        cx={118}
        cy={76}
        r={19}
        fill={`url(#upBadge-${uid})`}
        stroke="#FFFFFF"
        strokeOpacity={0.8}
        strokeWidth={2}
      />
      <Path
        d="M111 74C112.2 70.5 115.5 68 119.3 68C123.5 68 127 71 127.8 75"
        stroke="#FFFFFF"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <Path d="M125 74.5L128.2 76.2L129.6 72.8" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <Path
        d="M125 78C123.8 81.5 120.5 84 116.7 84C112.5 84 109 81 108.2 77"
        stroke="#FFFFFF"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <Path d="M111 77.5L107.8 75.8L106.4 79.2" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function SuccessOrbPedestalIllustration() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <Svg width={196} height={142} viewBox="0 0 210 152" fill="none">
      <Defs>
        <SvgRadialGradient id={`prsOrb-${uid}`} cx="62%" cy="34%" r="68%">
          <Stop offset="0%" stopColor="#34D399" />
          <Stop offset="48%" stopColor="#0EA5E9" />
          <Stop offset="82%" stopColor="#6815F5" />
          <Stop offset="100%" stopColor="#A52BFF" />
        </SvgRadialGradient>
        <SvgLinearGradient id={`prsPedTop-${uid}`} x1="42" y1="118" x2="168" y2="134" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#B69CFF" stopOpacity={0.55} />
          <Stop offset="50%" stopColor="#FFFFFF" stopOpacity={0.85} />
          <Stop offset="100%" stopColor="#00D9FF" stopOpacity={0.55} />
        </SvgLinearGradient>
        <SvgLinearGradient id={`prsPedSide-${uid}`} x1="42" y1="126" x2="168" y2="142" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#6815F5" stopOpacity={0.7} />
          <Stop offset="50%" stopColor="#A52BFF" stopOpacity={0.65} />
          <Stop offset="100%" stopColor="#075BFF" stopOpacity={0.7} />
        </SvgLinearGradient>
      </Defs>
      <Path d="M52 38L54 43L59 45L54 47L52 52L50 47L45 45L50 43L52 38Z" stroke="#DFE0FF" strokeOpacity={0.85} strokeWidth={1.3} />
      <Path d="M40 64L42 68L46 70L42 72L40 76L38 72L34 70L38 68L40 64Z" fill="#DFE0FF" fillOpacity={0.85} />
      <Path d="M50 92L52 96L56 98L52 100L50 104L48 100L44 98L48 96L50 92Z" stroke="#DFE0FF" strokeOpacity={0.8} strokeWidth={1.2} />
      <Path d="M164 80L166 85L171 87L166 89L164 94L162 89L157 87L162 85L164 80Z" stroke="#DFE0FF" strokeOpacity={0.85} strokeWidth={1.3} />
      <Path d="M156 102L157.5 105.5L161 107L157.5 108.5L156 112L154.5 108.5L151 107L154.5 105.5L156 102Z" fill="#DFE0FF" fillOpacity={0.85} />
      <Path d="M144 26L149 16M153 33L164 27M157 42L166 43" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" />
      <Path d="M42 126C42 126 42 134 42 134C42 140.5 70.2 145 105 145C139.8 145 168 140.5 168 134V126H42Z" fill={`url(#prsPedSide-${uid})`} />
      <Ellipse cx={105} cy={126} rx={63} ry={11} fill={`url(#prsPedTop-${uid})`} stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={1.2} />
      <Circle cx={105} cy={70} r={46} fill={`url(#prsOrb-${uid})`} stroke="#FFFFFF" strokeOpacity={0.78} strokeWidth={2} />
      <Path d="M84 70.5L98 84.5L127 55.5" stroke="#FFFFFF" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/**
 * Renders the tenant school's uploaded logo image when available, or a crisp
 * monogram school-crest badge derived from the school's name (no SaaS branding).
 */
export function SchoolLogoBadge({
  schoolName,
  logoUrl,
  baseUrl,
  size = 38,
}: {
  schoolName?: string | null;
  logoUrl?: string | null;
  baseUrl?: string | null;
  size?: number;
}) {
  const [imgError, setImgError] = useState(false);
  const rawUrl = typeof logoUrl === "string" ? logoUrl.trim() : "";
  const cleanedUrl =
    rawUrl.startsWith("/") && baseUrl
      ? `${baseUrl.replace(/\/+$/, "")}${rawUrl}`
      : rawUrl;

  const initials = (schoolName || "S")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase() || "S";

  if (cleanedUrl && !imgError) {
    return (
      <View
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Image
          source={{ uri: cleanedUrl }}
          style={{ width: size, height: size }}
          resizeMode="contain"
          onError={() => setImgError(true)}
          alt={schoolName || "School logo"}
          accessibilityLabel={schoolName || "School logo"}
        />
      </View>
    );
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
      accessibilityLabel={schoolName || "School emblem"}
    >
      <Text
        style={{
          color: "#FFFFFF",
          fontWeight: "800",
          fontSize: Math.round(size * 0.45),
          letterSpacing: 0.4,
        }}
        numberOfLines={1}
      >
        {initials}
      </Text>
    </View>
  );
}
