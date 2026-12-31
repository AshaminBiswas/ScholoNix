"use client";

import React from "react";
import type { Route } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";

interface WebsiteActionLinkProps {
  action: "login" | "register";
  href: string;
  fallbackHref?: string;
  fallbackLabel?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Renders a Login or Register/Onboarding link only when enabled in Company Admin Panel.
 * When disabled, optionally swaps to a clean Demo/Contact fallback link so layouts stay balanced.
 */
export function WebsiteActionLink({
  action,
  href,
  fallbackHref,
  fallbackLabel,
  className,
  children,
}: WebsiteActionLinkProps) {
  const { showLoginOnWebsite, showRegisterOnWebsite } = useWebsiteConfig();
  const enabled = action === "login" ? showLoginOnWebsite : showRegisterOnWebsite;

  if (enabled) {
    return (
      <Link href={href as Route} className={className}>
        {children}
      </Link>
    );
  }

  if (fallbackHref && fallbackLabel) {
    return (
      <Link href={fallbackHref as Route} className={className}>
        <span>{fallbackLabel}</span>
        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    );
  }

  return null;
}
