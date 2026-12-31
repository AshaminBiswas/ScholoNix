import React from "react";
import styles from "./showcase.module.css";

interface AnimatedGradientRingProps {
  className?: string;
}

export function AnimatedGradientRing({ className = "" }: AnimatedGradientRingProps) {
  return (
    <div
      aria-hidden="true"
      className={`${styles.gradientRing} pointer-events-none absolute inset-0 h-full w-full rounded-full ${className}`.trim()}
    />
  );
}
