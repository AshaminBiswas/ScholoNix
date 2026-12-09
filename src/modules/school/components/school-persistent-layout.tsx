"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import {
  SchoolWorkspaceShell,
  type SchoolShellSchool,
  type SchoolShellUser,
  type SchoolWorkspaceShellProps,
} from "./school-workspace-shell";

export type SyncedSchoolShellProps = Omit<SchoolWorkspaceShellProps, "children">;

interface SchoolShellLayoutContextValue {
  isInsidePersistentLayout: boolean;
  syncShellProps: (props: SyncedSchoolShellProps) => void;
}

const SchoolShellLayoutContext = createContext<SchoolShellLayoutContextValue>({
  isInsidePersistentLayout: false,
  syncShellProps: () => {},
});

export function useSchoolShellLayoutContext() {
  return useContext(SchoolShellLayoutContext);
}

const NON_WORKSPACE_SEGMENTS = new Set(["login", "student", "parent", "teacher"]);

export function SchoolPersistentLayout({
  initialShell,
  children,
}: {
  initialShell: {
    school: SchoolShellSchool;
    user: SchoolShellUser;
    entitlements?: EffectiveTenantEntitlements;
  } | null;
  children: React.ReactNode;
}) {
  const segment = useSelectedLayoutSegment();
  const [syncedProps, setSyncedProps] = useState<SyncedSchoolShellProps | null>(null);

  const syncShellProps = useCallback((next: SyncedSchoolShellProps) => {
    setSyncedProps(next);
  }, []);

  const contextValue = useMemo<SchoolShellLayoutContextValue>(
    () => ({
      isInsidePersistentLayout: Boolean(initialShell) && (!segment || !NON_WORKSPACE_SEGMENTS.has(segment)),
      syncShellProps,
    }),
    [initialShell, segment, syncShellProps],
  );

  // Portals (/student, /parent, /teacher) and /login use their own dedicated shells
  if (!initialShell || (segment && NON_WORKSPACE_SEGMENTS.has(segment))) {
    return (
      <SchoolShellLayoutContext.Provider value={contextValue}>
        {children}
      </SchoolShellLayoutContext.Provider>
    );
  }

  const inferredNav = (segment as SchoolWorkspaceShellProps["activeNav"]) || "dashboard";
  const mergedProps: SyncedSchoolShellProps = syncedProps
    ? {
        ...syncedProps,
        entitlements: syncedProps.entitlements ?? initialShell.entitlements,
      }
    : {
        school: initialShell.school,
        user: initialShell.user,
        entitlements: initialShell.entitlements,
        activeNav: inferredNav,
      };

  return (
    <SchoolShellLayoutContext.Provider value={contextValue}>
      <SchoolWorkspaceShell {...mergedProps} isPersistentHost>
        {children}
      </SchoolWorkspaceShell>
    </SchoolShellLayoutContext.Provider>
  );
}
