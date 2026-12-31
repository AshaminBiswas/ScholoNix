"use client";

import React from "react";
import Image from "next/image";
import { AnimatedGradientRing } from "./AnimatedGradientRing";
import styles from "./showcase.module.css";

interface GraduateVisualProps {
  className?: string;
}

export function GraduateVisual({ className = "" }: GraduateVisualProps) {
  return (
    <div
      className={`relative flex items-center justify-center py-8 sm:py-10 lg:py-6 ${className}`.trim()}
    >
      {/* Subtle 40x40 grid fading towards edges */}
      <div
        aria-hidden="true"
        className={`${styles.gridBackdrop} pointer-events-none absolute -inset-4 sm:-inset-8 lg:-inset-10`}
      />

      {/* Ring container (260px–320px mobile, 360px tablet, 430px–460px desktop) */}
      <div className="relative flex aspect-square w-[270px] shrink-0 items-center justify-center sm:w-[320px] md:w-[360px] lg:w-[380px] xl:w-[440px]">
        {/* Independently rotating vibrant hollow ring */}
        <AnimatedGradientRing />

        {/* Female graduate transparent PNG (~110% of ring diameter, hands/cap/legs naturally extend beyond ring) */}
        <div
          className={`${styles.graduateFloat} pointer-events-none relative z-10 flex w-[112%] max-w-none items-center justify-center`}
          style={{ aspectRatio: "1180 / 1333" }}
        >
          <Image
            src="/images/graduate-showcase.webp"
            alt="Smiling monochrome graduate jumping in celebration in front of the ScholoNix gradient ring"
            width={840}
            height={949}
            priority={false}
            sizes="(max-width: 639px) 310px, (max-width: 767px) 360px, (max-width: 1023px) 410px, (max-width: 1279px) 430px, 500px"
            className="h-full w-full select-none object-contain grayscale contrast-[1.04]"
          />
        </div>
      </div>
    </div>
  );
}
