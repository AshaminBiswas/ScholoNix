import React from "react";

export function AtmosphericBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      aria-hidden="true"
    >
      {/* 1. Base Gradient Canvas (adapts between Pure White/Subtle Surface/Cyan Light and Deep Navy Slate Dark) */}
      <div
        className="absolute inset-0 opacity-100 dark:opacity-0 transition-opacity duration-300"
        style={{
          background: "linear-gradient(125deg, #FFFFFF 0%, #F7F9FC 42%, #F6F2FF 74%, #EFFAFF 100%)",
        }}
      />
      <div
        className="absolute inset-0 opacity-0 dark:opacity-100 transition-opacity duration-300"
        style={{
          background: "linear-gradient(125deg, #070C18 0%, #0B1222 48%, #0F172A 100%)",
        }}
      />

      {/* 2. Top-Left Soft Tinted Purple (#7A38E5 / #F6F2FF) Ambient Aurora Glow */}
      <div className="absolute -top-36 -left-36 h-[680px] w-[680px] rounded-full bg-gradient-to-br from-[#E4D8FD]/75 via-[#F6F2FF]/65 to-transparent blur-[120px] dark:from-[#7A38E5]/25 dark:via-[#4666E5]/15 dark:to-transparent" />

      {/* 3. Top-Right Soft Accent Cyan (#29D8F5 / #EFFAFF) Ambient Aurora Glow */}
      <div className="absolute -top-36 right-[-10%] h-[740px] w-[740px] rounded-full bg-gradient-to-bl from-[#CBEBFA]/85 via-[#EFFAFF]/70 to-[#F6F2FF]/35 blur-[130px] dark:from-[#1FA2FF]/22 dark:via-[#29D8F5]/14 dark:to-[#4666E5]/12" />

      {/* 4. Mid-Left Subtle Purple Ambient Light */}
      <div className="absolute top-[35%] -left-36 h-[580px] w-[580px] rounded-full bg-gradient-to-r from-[#F6F2FF]/75 to-transparent blur-[120px] dark:from-[#7A38E5]/18 dark:to-transparent" />

      {/* 5. Mid-Right Subtle Cyan-Blue Ambient Light */}
      <div className="absolute top-[48%] -right-24 h-[620px] w-[620px] rounded-full bg-gradient-to-l from-[#EFFAFF]/80 to-transparent blur-[130px] dark:from-[#29D8F5]/14 dark:to-transparent" />

      {/* 6. Lower Center Indigo-Purple Ambient Radial Light */}
      <div className="absolute bottom-[-10%] left-[20%] h-[580px] w-[780px] rounded-full bg-gradient-to-t from-[#E4D8FD]/55 via-[#F7F9FC]/45 to-transparent blur-[120px] dark:from-[#4666E5]/18 dark:via-[#0F172A]/25 dark:to-transparent" />

      {/* 7. Layered Landscape Rolling Wave Ribbons */}
      <svg
        className="absolute bottom-0 left-0 right-0 w-full max-w-full overflow-hidden opacity-90 drop-shadow-sm dark:opacity-55"
        viewBox="0 0 1440 360"
        fill="none"
        preserveAspectRatio="none"
        style={{ height: "300px" }}
      >
        <defs>
          <linearGradient id="waveCyanDesign" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#CBEBFA" stopOpacity="0.92" />
            <stop offset="50%" stopColor="#EFFAFF" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="wavePurpleDesign" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E4D8FD" stopOpacity="0.88" />
            <stop offset="60%" stopColor="#F6F2FF" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#F7F9FC" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="waveWhiteDesign" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#F7F9FC" stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id="waveCyanDark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0D3B5E" stopOpacity="0.55" />
            <stop offset="50%" stopColor="#0F2A4A" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#0B162C" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id="wavePurpleDark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2E1B63" stopOpacity="0.55" />
            <stop offset="60%" stopColor="#1B1945" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id="waveSurfaceDark" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0F172A" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#070C18" stopOpacity="0.96" />
          </linearGradient>
        </defs>

        {/* Light Mode Waves */}
        <g className="dark:hidden">
          <path
            d="M0 160C200 110 380 200 560 165C740 130 920 70 1100 110C1280 150 1360 130 1440 120V360H0V160Z"
            fill="url(#waveCyanDesign)"
          />
          <path
            d="M0 215C180 160 340 250 510 200C680 150 860 190 1020 170C1200 150 1340 220 1440 190V360H0V215Z"
            fill="url(#wavePurpleDesign)"
          />
          <path
            d="M0 275C240 225 460 310 690 260C920 210 1140 280 1440 245V360H0V275Z"
            fill="url(#waveWhiteDesign)"
          />
        </g>

        {/* Dark Mode Waves */}
        <g className="hidden dark:inline">
          <path
            d="M0 160C200 110 380 200 560 165C740 130 920 70 1100 110C1280 150 1360 130 1440 120V360H0V160Z"
            fill="url(#waveCyanDark)"
          />
          <path
            d="M0 215C180 160 340 250 510 200C680 150 860 190 1020 170C1200 150 1340 220 1440 190V360H0V215Z"
            fill="url(#wavePurpleDark)"
          />
          <path
            d="M0 275C240 225 460 310 690 260C920 210 1140 280 1440 245V360H0V275Z"
            fill="url(#waveSurfaceDark)"
          />
        </g>
      </svg>
    </div>
  );
}
