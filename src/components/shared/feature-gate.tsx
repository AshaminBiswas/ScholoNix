"use client";

import React from "react";
import { Lock } from "lucide-react";
import {
  FEATURE_MODULE_DEFINITIONS,
  type EffectiveTenantEntitlements,
  type FeatureModuleKey,
} from "@/modules/platform/feature-engine";

export function FeatureGate({
  moduleKey,
  entitlements,
  children,
  fallback,
}: {
  moduleKey: FeatureModuleKey;
  entitlements: EffectiveTenantEntitlements | null | undefined;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const isEnabled = entitlements ? Boolean(entitlements.modules?.[moduleKey]) : true;
  if (isEnabled) {
    return <>{children}</>;
  }

  if (fallback !== undefined) {
    return <>{fallback}</>;
  }

  const def = FEATURE_MODULE_DEFINITIONS.find((m) => m.key === moduleKey);
  return (
    <div
      role="region"
      aria-label={`${def?.name ?? moduleKey} locked`}
      className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-8 text-center dark:border-[#334155] dark:bg-[#0B1222]"
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B35F5] dark:bg-[#23194B] dark:text-[#A78BFA]">
        <Lock className="h-5 w-5" aria-hidden="true" />
      </div>
      <h4 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
        {def?.name ?? moduleKey} is not enabled
      </h4>
      <p className="mt-1 max-w-md text-xs text-[#475569] dark:text-[#94A3B8]">
        This capability is not included in your current {entitlements?.planName ?? "school"} plan.
        Contact your school administrator or upgrade your subscription to unlock it.
      </p>
    </div>
  );
}
