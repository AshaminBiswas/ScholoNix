import React from "react";

export function AtmosphericBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      aria-hidden="true"
    >
      {/* 1. Base Gradient Canvas (Stitch Pastel Light & Stitch Deep Hero Dark) */}
      <div
        className="absolute inset-0 opacity-100 dark:opacity-0 transition-opacity duration-300"
        style={{
          background: "linear-gradient(135deg, #F5F3FF 0%, #E9D5FF 36%, #C7D2FE 72%, #BAE6FD 100%)",
        }}
      />
      <div
        className="absolute inset-0 opacity-0 dark:opacity-100 transition-opacity duration-300"
        style={{
          background: "linear-gradient(135deg, #0F0C29 0%, #2E1065 46%, #1E3A8A 82%, #0E7490 100%)",
        }}
      />

      {/* 2. Top-Left Stitch Violet (#6D28D9 / #9D4DFF) Ambient Aurora Glow */}
      <div className="absolute -top-36 -left-36 h-[680px] w-[680px] rounded-full bg-gradient-to-br from-[#E9D5FF]/80 via-[#C7D2FE]/65 to-transparent blur-[120px] dark:from-[#9D4DFF]/28 dark:via-[#6D28D9]/18 dark:to-transparent" />

      {/* 3. Top-Right Stitch Cyan (#22D3EE / #BAE6FD) Ambient Aurora Glow */}
      <div className="absolute -top-36 right-[-10%] h-[740px] w-[740px] rounded-full bg-gradient-to-bl from-[#BAE6FD]/85 via-[#E0F2FE]/70 to-[#E9D5FF]/35 blur-[130px] dark:from-[#22D3EE]/22 dark:via-[#2563EB]/16 dark:to-[#6D28D9]/14" />

      {/* 4. Mid-Left Stitch Purple Ambient Light */}
      <div className="absolute top-[35%] -left-36 h-[580px] w-[580px] rounded-full bg-gradient-to-r from-[#E9D5FF]/70 to-transparent blur-[120px] dark:from-[#6D28D9]/24 dark:to-transparent" />

      {/* 5. Mid-Right Stitch Cyan-Blue Ambient Light */}
      <div className="absolute top-[48%] -right-24 h-[620px] w-[620px] rounded-full bg-gradient-to-l from-[#BAE6FD]/75 to-transparent blur-[130px] dark:from-[#22D3EE]/16 dark:to-transparent" />

      {/* 6. Lower Center Indigo-Violet Ambient Radial Light */}
      <div className="absolute bottom-[-10%] left-[20%] h-[580px] w-[780px] rounded-full bg-gradient-to-t from-[#C7D2FE]/60 via-[#E9D5FF]/45 to-transparent blur-[120px] dark:from-[#2563EB]/22 dark:via-[#0F0C29]/30 dark:to-transparent" />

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
            <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#E0F2FE" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="wavePurpleDesign" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E9D5FF" stopOpacity="0.88" />
            <stop offset="60%" stopColor="#C7D2FE" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#F5F3FF" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="waveWhiteDesign" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#F5F3FF" stopOpacity="0.78" />
          </linearGradient>
          <linearGradient id="waveCyanDark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0E7490" stopOpacity="0.45" />
            <stop offset="50%" stopColor="#2563EB" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#0F0C29" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id="wavePurpleDark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6D28D9" stopOpacity="0.45" />
            <stop offset="60%" stopColor="#2E1065" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#0F0C29" stopOpacity="0.24" />
          </linearGradient>
          <linearGradient id="waveSurfaceDark" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#16103B" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#0F0C29" stopOpacity="0.96" />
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
