"use client";

import React from "react";
import {
  SchoolWorkspaceShell,
  type SchoolShellSchool,
  type SchoolShellUser,
} from "@/modules/school/components/school-workspace-shell";
import type {
  AcademicNavSection,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";
import { AcademicsManagementWorkspace } from "./academics-management-workspace";

export function SchoolAcademicsWorkspaceClient({
  school,
  user,
  initialSnapshot,
  initialSection,
  permissions,
}: {
  school: SchoolShellSchool;
  user: SchoolShellUser;
  initialSnapshot: AcademicWorkspaceSnapshot;
  initialSection: AcademicNavSection;
  permissions: {
    canWrite: boolean;
    canManageSettings: boolean;
  };
}) {
  return (
    <SchoolWorkspaceShell
      school={school}
      user={user}
      activeNav="academics"
      activeAcademicSection={initialSection}
    >
      <AcademicsManagementWorkspace
        initialSnapshot={initialSnapshot}
        initialSection={initialSection}
        permissions={permissions}
        onNavigateSection={(sec) => {
          if (typeof window === "undefined") return;
          const base = `/${encodeURIComponent(school.slug)}/academics`;
          const target = sec === "explorer" ? base : `${base}/${sec}`;
          if (window.location.pathname !== target) {
            window.history.replaceState(window.history.state, "", target);
          }
        }}
      />
    </SchoolWorkspaceShell>
  );
}
