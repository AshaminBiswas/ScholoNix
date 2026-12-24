import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Pattern,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import { getChatThemeDefinition, type ChatThemeId } from "./config/chatThemeRegistry";
import type { MessagingPalette } from "./theme";

/**
 * Sky-textured, structured architectural/geometric SVG wallpaper for each of the
 * 5 canonical ScholoNix chatroom themes. Applied ONLY inside the chat message area —
 * header, composer, and surrounding sections stay strictly aligned with the app theme.
 */
export const ChatBackgroundArt = React.memo(function ChatBackgroundArt({
  themeId,
  palette: _palette,
  opacity = 1,
}: {
  themeId: ChatThemeId;
  palette?: MessagingPalette;
  tileSize?: number;
  opacity?: number;
}) {
  void _palette;
  const def = getChatThemeDefinition(themeId);
  const dotPatternId = `snx_sky_dots_${def.id}`;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 360 760"
        preserveAspectRatio="xMidYMid slice"
      >
        <Defs>
          {/* Subtle atmospheric dot/grid texture shared across sky themes */}
          <Pattern
            id={dotPatternId}
            patternUnits="userSpaceOnUse"
            width={28}
            height={28}
          >
            <Circle
              cx={14}
              cy={14}
              r={0.85}
              fill={def.isDark ? "#FFFFFF" : def.outgoingBubble}
              opacity={def.isDark ? 0.14 : 0.08}
            />
          </Pattern>

          <LinearGradient id="cl-sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <Stop offset="65%" stopColor="#F9FAFE" stopOpacity="1" />
            <Stop offset="100%" stopColor="#F1F3FC" stopOpacity="1" />
          </LinearGradient>
          <RadialGradient id="cl-halo" cx="82%" cy="14%" r="48%">
            <Stop offset="0%" stopColor="#6335E8" stopOpacity="0.06" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>

          <LinearGradient id="pd-sky" x1="0" y1="0" x2="0.6" y2="1">
            <Stop offset="0%" stopColor="#FBF4FF" stopOpacity="1" />
            <Stop offset="48%" stopColor="#F2E2FF" stopOpacity="1" />
            <Stop offset="100%" stopColor="#DFBAFA" stopOpacity="1" />
          </LinearGradient>
          <RadialGradient id="pd-glow" cx="76%" cy="18%" r="52%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
            <Stop offset="100%" stopColor="#C084FC" stopOpacity="0" />
          </RadialGradient>

          <LinearGradient id="ob-sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#F0F9FF" stopOpacity="1" />
            <Stop offset="45%" stopColor="#D8F0FF" stopOpacity="1" />
            <Stop offset="100%" stopColor="#A9DCFF" stopOpacity="1" />
          </LinearGradient>
          <RadialGradient id="ob-sun" cx="24%" cy="16%" r="46%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <Stop offset="45%" stopColor="#E0F2FE" stopOpacity="0.4" />
            <Stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </RadialGradient>

          <LinearGradient id="ng-sky" x1="0" y1="0" x2="0.2" y2="1">
            <Stop offset="0%" stopColor="#F4FCF6" stopOpacity="1" />
            <Stop offset="55%" stopColor="#E5F6E9" stopOpacity="1" />
            <Stop offset="100%" stopColor="#CBEAD2" stopOpacity="1" />
          </LinearGradient>
          <RadialGradient id="ng-sun" cx="78%" cy="12%" r="44%">
            <Stop offset="0%" stopColor="#FFFBEB" stopOpacity="0.78" />
            <Stop offset="100%" stopColor="#6EE7B7" stopOpacity="0" />
          </RadialGradient>

          <LinearGradient id="dm-sky" x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0%" stopColor="#0D0E21" stopOpacity="1" />
            <Stop offset="52%" stopColor="#141531" stopOpacity="1" />
            <Stop offset="100%" stopColor="#211A49" stopOpacity="1" />
          </LinearGradient>
          <RadialGradient id="dm-moon-glow" cx="76%" cy="16%" r="42%">
            <Stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.26" />
            <Stop offset="55%" stopColor="#3B2B85" stopOpacity="0.1" />
            <Stop offset="100%" stopColor="#101124" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        {def.artStyle === "none" ? (
          <>
            <Rect x={0} y={0} width={360} height={760} fill="url(#cl-sky)" />
            <Rect x={0} y={0} width={360} height={760} fill="url(#cl-halo)" />
            <Rect x={0} y={0} width={360} height={760} fill={`url(#${dotPatternId})`} />
            {/* Minimal structured arcs & wispy lines */}
            <G stroke="#6335E8" strokeWidth={0.9} fill="none" opacity={0.11}>
              <Path d="M-20 120 Q180 40 380 140" />
              <Path d="M-20 620 Q170 550 380 650" />
              <Circle cx={302} cy={104} r={42} strokeDasharray="3 5" />
              <Circle cx={302} cy={104} r={22} />
              {/* Crisp structural prism & paper-plane trail */}
              <Polygon points="56,220 74,230 56,240 38,230" />
              <Path d="M40 500 Q120 450 220 490" strokeDasharray="4 5" />
              <Path d="M224 490 L240 482 L231 499 L229 492 Z" />
            </G>
            {/* Delicate soft sky clouds */}
            <G fill="#E6E9F7" opacity={0.55}>
              <Path d="M18 190 C28 175 56 175 68 188 C82 186 96 196 92 208 H12 C8 202 10 194 18 190 Z" />
              <Path d="M242 548 C254 532 288 532 302 546 C318 544 334 554 328 568 H234 C228 560 232 552 242 548 Z" />
            </G>
          </>
        ) : null}

        {def.artStyle === "purple-ribbons" ? (
          <>
            <Rect x={0} y={0} width={360} height={760} fill="url(#pd-sky)" />
            <Rect x={0} y={0} width={360} height={760} fill="url(#pd-glow)" />
            <Rect x={0} y={0} width={360} height={760} fill={`url(#${dotPatternId})`} />
            {/* Flowing twilight clouds */}
            <G fill="#FFFFFF" opacity={0.42}>
              <Path d="M-12 162 C18 134 68 136 92 162 C118 158 140 176 132 194 H-12 Z" />
              <Path d="M214 252 C238 228 286 226 308 250 C334 246 364 260 368 280 H206 Z" />
              <Path d="M36 472 C62 448 112 446 134 468 C156 466 172 478 166 492 H28 Z" />
            </G>
            {/* Structured geometric celestial arches & ribbons */}
            <Path
              d="M210 -10 C295 45 275 185 375 235 L375 -10 Z"
              fill="#C084FC"
              opacity={0.28}
            />
            <G stroke="#7E3AF2" strokeWidth={1} fill="none" opacity={0.18}>
              <Circle cx={278} cy={126} r={54} strokeDasharray="3 5" />
              <Circle cx={278} cy={126} r={30} />
              <Path d="M88 310 L118 286 L148 310 L118 334 Z" />
              <Line x1={118} y1={286} x2={118} y2={334} />
              {/* Campus dome/arch silhouette structure along bottom */}
              <Path d="M38 648 V606 A30 30 0 0 1 98 606 V648" />
              <Path d="M124 648 V592 A52 52 0 0 1 228 592 V648" />
              <Line x1={176} y1={524} x2={176} y2={540} />
              <Path d="M254 648 V608 A26 26 0 0 1 306 608 V648" />
              <Path d="M180 185 L183 194 L192 197 L183 200 L180 209 L177 200 L168 197 L177 194 Z" />
              <Path d="M62 418 L64 424 L70 426 L64 428 L62 434 L60 428 L54 426 L60 424 Z" />
            </G>
            <Path
              d="M-20 578 C95 528 190 676 375 562 L375 780 L-20 780 Z"
              fill="#C084FC"
              opacity={0.28}
            />
            <Path
              d="M-20 654 C120 606 220 726 380 622 L380 780 L-20 780 Z"
              fill="#A855F7"
              opacity={0.22}
            />
          </>
        ) : null}

        {def.artStyle === "ocean-waves" ? (
          <>
            <Rect x={0} y={0} width={360} height={760} fill="url(#ob-sky)" />
            <Rect x={0} y={0} width={360} height={760} fill="url(#ob-sun)" />
            <Rect x={0} y={0} width={360} height={760} fill={`url(#${dotPatternId})`} />
            {/* Layered atmospheric sky clouds */}
            <G fill="#FFFFFF" opacity={0.56}>
              <Path d="M24 146 C44 122 86 122 108 144 C132 140 156 156 150 174 H14 Z" />
              <Path d="M206 196 C230 170 278 170 302 194 C328 190 356 206 348 224 H196 Z" />
              <Path d="M84 374 C102 356 138 356 156 372 C176 370 194 382 188 394 H76 Z" />
            </G>
            {/* Structured navigation grid, compass, & horizon geometry */}
            <G stroke="#0756C9" strokeWidth={0.95} fill="none" opacity={0.14}>
              <Circle cx={86} cy={122} r={22} />
              <Circle cx={284} cy={312} r={46} strokeDasharray="4 6" />
              <Circle cx={284} cy={312} r={24} />
              <Line x1={284} y1={258} x2={284} y2={366} />
              <Line x1={230} y1={312} x2={338} y2={312} />
              <Path d="M284 282 L290 306 L314 312 L290 318 L284 342 L278 318 L254 312 L278 306 Z" />
              {/* Suspension arch / coastal horizon lines */}
              <Path d="M-10 562 Q90 486 180 562 T370 562" />
              <Line x1={90} y1={486} x2={90} y2={582} />
              <Line x1={270} y1={486} x2={270} y2={582} />
              <Path d="M120 436 Q130 426 140 436 Q150 426 160 436" />
            </G>
            {/* Silky layered ocean waves */}
            <Path
              d="M-10 582 C85 524 185 650 375 568 L375 775 L-10 775 Z"
              fill="#8FD3FC"
              opacity={0.46}
            />
            <Path
              d="M-10 632 C110 688 220 572 375 642 L375 775 L-10 775 Z"
              fill="#38BDF8"
              opacity={0.38}
            />
            <Path
              d="M-10 694 C95 654 245 734 375 680 L375 775 L-10 775 Z"
              fill="#0EA5E9"
              opacity={0.36}
            />
          </>
        ) : null}

        {def.artStyle === "botanical-leaves" ? (
          <>
            <Rect x={0} y={0} width={360} height={760} fill="url(#ng-sky)" />
            <Rect x={0} y={0} width={360} height={760} fill="url(#ng-sun)" />
            <Rect x={0} y={0} width={360} height={760} fill={`url(#${dotPatternId})`} />
            {/* Morning sky clouds */}
            <G fill="#FFFFFF" opacity={0.58}>
              <Path d="M18 148 C40 124 84 126 106 148 C130 144 152 158 146 174 H10 Z" />
              <Path d="M210 398 C232 376 276 376 296 396 C320 392 342 406 336 420 H202 Z" />
            </G>
            {/* Structured greenhouse trellis / geometric botanical lines */}
            <G stroke="#07834D" strokeWidth={0.95} fill="none" opacity={0.14}>
              <Polygon points="84,254 114,271 114,305 84,322 54,305 54,271" />
              <Polygon points="114,305 144,322 144,356 114,373 84,356 84,322" />
              <Circle cx={280} cy={190} r={34} strokeDasharray="3 5" />
              <Path d="M20 558 Q180 492 340 564" />
            </G>
            {/* Soft rolling meadow hills */}
            <Path
              d="M-15 628 Q105 572 225 636 T380 612 V775 H-15 Z"
              fill="#A7DEB3"
              opacity={0.42}
            />
            {/* Top-right botanical leaves */}
            <G opacity={0.54}>
              <Path d="M285 -15 C265 45 280 95 340 120 C355 60 335 12 285 -15 Z" fill="#7FD18E" />
              <Path d="M368 30 C320 42 292 75 282 118 C326 112 362 82 368 30 Z" fill="#59BA6F" opacity={0.78} />
              <Path d="M350 96 C322 116 310 142 308 172 C338 164 360 138 350 96 Z" fill="#8AD89A" opacity={0.62} />
              <Path d="M292 8 C306 46 318 76 334 112" stroke="#FFFFFF" strokeWidth={1.5} opacity={0.65} fill="none" />
              <Path d="M356 42 C330 68 308 90 288 112" stroke="#FFFFFF" strokeWidth={1.4} opacity={0.65} fill="none" />
            </G>
            {/* Bottom-left botanical cluster */}
            <G opacity={0.6}>
              <Path d="M-14 555 C55 572 95 628 98 698 C36 680 -6 632 -14 555 Z" fill="#62BE74" />
              <Path d="M34 522 C52 572 44 624 14 662 C-16 616 -10 562 34 522 Z" fill="#8BD899" opacity={0.72} />
              <Path d="M-10 660 C55 648 112 678 148 738 C86 756 26 734 -10 660 Z" fill="#4EAF65" opacity={0.65} />
              <Path d="M-2 572 C32 612 64 652 92 690" stroke="#FFFFFF" strokeWidth={1.5} opacity={0.6} fill="none" />
            </G>
            <G opacity={0.44}>
              <Path d="M372 585 C308 612 275 668 272 745 C332 732 372 678 372 585 Z" fill="#7FD18E" />
              <Path d="M362 606 C328 652 300 694 278 734" stroke="#FFFFFF" strokeWidth={1.4} opacity={0.55} fill="none" />
            </G>
          </>
        ) : null}

        {def.artStyle === "dark-contours" ? (
          <>
            <Rect x={0} y={0} width={360} height={760} fill="url(#dm-sky)" />
            <Rect x={0} y={0} width={360} height={760} fill="url(#dm-moon-glow)" />
            <Rect x={0} y={0} width={360} height={760} fill={`url(#${dotPatternId})`} />
            {/* Starry night sky + crescent moon */}
            <Path d="M276 82 A20 20 0 1 0 294 114 A15 15 0 1 1 276 82 Z" fill="#E9D5FF" opacity={0.34} />
            <G fill="#FFFFFF" opacity={0.42}>
              <Circle cx={48} cy={88} r={1.4} />
              <Circle cx={116} cy={142} r={1.8} />
              <Circle cx={194} cy={92} r={1.2} />
              <Circle cx={322} cy={186} r={1.6} />
              <Circle cx={72} cy={276} r={1.5} />
              <Circle cx={228} cy={244} r={1.3} />
              <Circle cx={154} cy={386} r={1.4} />
              <Circle cx={304} cy={432} r={1.7} />
              <Circle cx={42} cy={494} r={1.3} />
            </G>
            {/* Structured constellation wireframes & observatory dome horizon */}
            <G stroke="#A78BFA" strokeWidth={0.95} fill="none" opacity={0.2}>
              <Line x1={48} y1={88} x2={116} y2={142} strokeDasharray="3 4" />
              <Line x1={116} y1={142} x2={194} y2={92} strokeDasharray="3 4" />
              <Circle cx={278} cy={104} r={44} strokeDasharray="3 6" />
              <Path d="M54 646 V604 A34 34 0 0 1 122 604 V646" />
              <Path d="M168 646 V596 A44 44 0 0 1 256 596 V646" />
              <Path d="M276 646 V614 A22 22 0 0 1 320 614 V646" />
              <Path d="M220 330 L223 339 L232 342 L223 345 L220 354 L217 345 L208 342 L217 339 Z" />
            </G>
            {/* Subtle deep indigo silk wave contours */}
            <Path
              d="M210 180 C295 240 245 375 375 430 L375 100 C300 120 265 140 210 180 Z"
              fill="#2B2466"
              opacity={0.3}
            />
            <Path
              d="M-15 588 C115 538 215 680 375 568 L375 775 L-15 775 Z"
              fill="#27215C"
              opacity={0.44}
            />
            <Path
              d="M-15 656 C135 620 235 735 375 648 L375 775 L-15 775 Z"
              fill="#3B2B85"
              opacity={0.28}
            />
          </>
        ) : null}
      </Svg>
    </View>
  );
});
