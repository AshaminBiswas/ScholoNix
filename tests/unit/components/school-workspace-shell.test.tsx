// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SchoolWorkspaceShell } from "@/modules/school/components/school-workspace-shell";
import { Card } from "@/components/ui/card";
import { StudentKpiCard } from "@/modules/students/components/student-charts-and-cards";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe("SchoolWorkspaceShell single-tenant & in-portal help links", () => {
  afterEach(() => {
    cleanup();
  });

  const school = {
    id: "11111111-1111-1111-1111-111111111111",
    name: "Synthetic Demo Academy",
    slug: "synthetic-demo-academy",
    code: "SDA-101",
    affiliationBoard: "CBSE",
  };
  const user = {
    id: "22222222-2222-2222-2222-222222222222",
    name: "Synthetic Principal",
    displayRole: "School Admin",
    avatarInitials: "SP",
    email: "admin@scholonix.example",
    phone: "+919000000001",
  };

  it("renders only the authenticated school identity without a multi-school switcher dropdown", () => {
    render(
      <SchoolWorkspaceShell school={school} user={user} activeNav="dashboard">
        <div>Workspace Content</div>
      </SchoolWorkspaceShell>,
    );

    expect(screen.getAllByText("Synthetic Demo Academy").length).toBeGreaterThanOrEqual(1);
    expect(document.querySelector("#school-switcher-dropdown-btn")).toBeNull();
    expect(screen.queryByText(/Select Registered School/i)).toBeNull();
  });

  it("removes help icon button from top nav bar while keeping in-portal /{schoolSlug}/help links", () => {
    render(
      <SchoolWorkspaceShell school={school} user={user} activeNav="dashboard">
        <div>Workspace Content</div>
      </SchoolWorkspaceShell>,
    );

    const helpBtn = document.querySelector("#school-portal-help-btn");
    expect(helpBtn).toBeNull();
    expect(screen.queryByText("Need Help or Have Suggestions?")).toBeNull();

    const inPortalHelpLinks = Array.from(document.querySelectorAll("a")).filter(
      (el) => el.getAttribute("href") === "/synthetic-demo-academy/help",
    );
    expect(inPortalHelpLinks.length).toBeGreaterThanOrEqual(1);

    const allLinks = Array.from(document.querySelectorAll("a"));
    expect(allLinks.filter((el) => {
      const href = el.getAttribute("href");
      return href === "/help" || href === "/contact" || href === "/feedback" || href === "/dashboard";
    })).toHaveLength(0);
  });

  it("removes School Web Panel text and provides a fixed scrollable sidebar open by default with a toggle button", async () => {
    const userActor = userEvent.setup();
    render(
      <SchoolWorkspaceShell school={school} user={user} activeNav="dashboard">
        <div>Workspace Content</div>
      </SchoolWorkspaceShell>,
    );

    expect(screen.queryByText("School Web Panel")).toBeNull();

    const sidebar = document.querySelector("#school-sidebar");
    expect(sidebar).not.toBeNull();
    expect(sidebar?.className).toContain("fixed");
    expect(sidebar?.className).toContain("lg:translate-x-0");

    const scrollableBody = sidebar?.querySelector(".overflow-y-auto");
    expect(scrollableBody).not.toBeNull();
    expect(scrollableBody?.className).toContain("school-menu-scrollbar");

    const desktopToggle = document.querySelector("#desktop-sidebar-toggle-btn") as HTMLButtonElement;
    expect(desktopToggle).not.toBeNull();
    expect(desktopToggle.getAttribute("aria-expanded")).toBe("true");
    expect(sidebar?.className).toContain("lg:w-[224px]");

    await userActor.click(desktopToggle);
    expect(desktopToggle.getAttribute("aria-expanded")).toBe("false");
    expect(sidebar?.className).toContain("lg:w-[68px]");

    await userActor.click(desktopToggle);
    expect(desktopToggle.getAttribute("aria-expanded")).toBe("true");
    expect(sidebar?.className).toContain("lg:w-[224px]");
  });

  it("renders Admissions as a dropdown closed by default that toggles open on click", async () => {
    const userActor = userEvent.setup();
    render(
      <SchoolWorkspaceShell school={school} user={user} activeNav="dashboard">
        <div>Workspace Content</div>
      </SchoolWorkspaceShell>,
    );

    const admissionsBtn = document.querySelector("#admissions-dropdown-btn") as HTMLButtonElement;
    expect(admissionsBtn).not.toBeNull();
    expect(admissionsBtn.getAttribute("aria-expanded")).toBe("false");
    expect(document.querySelector("#admissions-submenu")).toBeNull();
    expect(screen.queryByRole("button", { name: "Admission Checklist" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Admission Checklist" })).toBeNull();

    await userActor.click(admissionsBtn);
    expect(admissionsBtn.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector("#admissions-submenu")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Student Information" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/admissions?tab=overview",
    );
    expect(screen.getByRole("link", { name: "Admission Enquiries" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/admissions?tab=enquiries",
    );
    expect(screen.getByRole("link", { name: "New Admission" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/admissions?tab=new-admission",
    );
    expect(screen.queryByRole("link", { name: "Admission Checklist" })).toBeNull();
    expect(screen.getByRole("link", { name: "ID Card Generation" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/admissions?tab=id-cards",
    );
    expect(screen.getByRole("link", { name: "Student Archive & History" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/admissions?tab=archive",
    );
    expect(screen.queryByRole("link", { name: "Document Repository" })).toBeNull();
    expect(screen.getByRole("link", { name: "Admission Settings" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/admissions?tab=settings",
    );

    await userActor.click(admissionsBtn);
    expect(admissionsBtn.getAttribute("aria-expanded")).toBe("false");
    expect(document.querySelector("#admissions-submenu")).toBeNull();
  });

  it("switches Admissions tabs client-side without full navigation when onSelectAdmissionsTab is provided", async () => {
    const userActor = userEvent.setup();
    const onSelectAdmissionsTab = vi.fn();

    render(
      <SchoolWorkspaceShell
        school={school}
        user={user}
        activeNav="admissions"
        activeAdmissionsTab="overview"
        onSelectAdmissionsTab={onSelectAdmissionsTab}
      >
        <div>Admissions Body</div>
      </SchoolWorkspaceShell>,
    );

    const newAdmissionLink = screen.getByRole("link", { name: "New Admission" });
    await userActor.click(newAdmissionLink);
    expect(onSelectAdmissionsTab).toHaveBeenCalledWith("new-admission");

    await userActor.click(screen.getByRole("link", { name: "Admission Settings" }));
    expect(onSelectAdmissionsTab).toHaveBeenCalledWith("settings");
  });

  it("renders the header theme toggle button and toggles dark class standalone", async () => {
    document.documentElement.className = "";
    localStorage.clear();
    const userActor = userEvent.setup();

    render(
      <SchoolWorkspaceShell school={school} user={user} activeNav="dashboard">
        <div>Workspace Content</div>
      </SchoolWorkspaceShell>,
    );

    const toggle = screen.getByTestId("theme-toggle");
    expect(toggle).toBeInTheDocument();

    await userActor.click(toggle);
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    await userActor.click(toggle);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("renders redesigned 7-item Academics dropdown and Students, Parents, Teachers direct sidebar links", async () => {
    const userActor = userEvent.setup();
    render(
      <SchoolWorkspaceShell school={school} user={user} activeNav="dashboard">
        <div>Workspace Content</div>
      </SchoolWorkspaceShell>,
    );

    expect(document.querySelector("#students-dropdown-btn")).toBeNull();
    expect(document.querySelector("#parents-submenu")).toBeNull();

    // Direct top-level Students, Parents, Teachers links match sidebar structure
    expect(screen.getByRole("link", { name: "Students" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/students",
    );
    expect(screen.getByRole("link", { name: "Parents" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/parents",
    );
    expect(screen.getByRole("link", { name: "Teachers" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/teachers",
    );

    const academicsBtn = document.querySelector("#academics-dropdown-btn") as HTMLButtonElement;
    expect(academicsBtn).not.toBeNull();
    expect(academicsBtn.getAttribute("aria-expanded")).toBe("false");

    await userActor.click(academicsBtn);
    expect(academicsBtn.getAttribute("aria-expanded")).toBe("true");
    expect(
      screen.getByRole("link", { name: "Academic Year & Terms" }).getAttribute("href"),
    ).toBe("/synthetic-demo-academy/academics/years");
    expect(
      screen.getByRole("link", { name: "Classes & Sections" }).getAttribute("href"),
    ).toBe("/synthetic-demo-academy/academics/classes");
    expect(
      screen.getByRole("link", { name: "Subjects & Groups" }).getAttribute("href"),
    ).toBe("/synthetic-demo-academy/academics/subjects");
    expect(
      screen.getByRole("link", { name: "Teacher Assignments" }).getAttribute("href"),
    ).toBe("/synthetic-demo-academy/academics/assignments");
    expect(
      screen.getByRole("link", { name: "Timetable" }).getAttribute("href"),
    ).toBe("/synthetic-demo-academy/academics/timetable");
    expect(
      screen.getByRole("link", { name: "Academic Calendar" }).getAttribute("href"),
    ).toBe("/synthetic-demo-academy/academics/calendar");
    expect(
      screen.getByRole("link", { name: "School Events" }).getAttribute("href"),
    ).toBe("/synthetic-demo-academy/academics/events");
  });

  it("switches Academics people & sections client-side without full navigation when callbacks are provided", async () => {
    const userActor = userEvent.setup();
    const onSelectAcademicsNav = vi.fn();
    const onSelectAcademicSection = vi.fn();

    render(
      <SchoolWorkspaceShell
        school={school}
        user={user}
        activeNav="academics"
        activeAcademicSection="overview"
        onSelectAcademicsNav={onSelectAcademicsNav}
        onSelectAcademicSection={onSelectAcademicSection}
      >
        <div>Academics Body</div>
      </SchoolWorkspaceShell>,
    );

    await userActor.click(screen.getByRole("link", { name: "Teachers" }));
    expect(onSelectAcademicsNav).toHaveBeenCalledWith("teachers");

    await userActor.click(screen.getByRole("link", { name: "Students" }));
    expect(onSelectAcademicsNav).toHaveBeenCalledWith("students");

    await userActor.click(screen.getByRole("link", { name: "Parents" }));
    expect(onSelectAcademicsNav).toHaveBeenCalledWith("parents");

    await userActor.click(screen.getByRole("link", { name: "Classes & Sections" }));
    expect(onSelectAcademicSection).toHaveBeenCalledWith("classes");

    await userActor.click(screen.getByRole("link", { name: "Academics" }));
    expect(onSelectAcademicSection).toHaveBeenCalledWith("overview");
  });

  it("renders Staff navigation dropdown linked with Add Teachers (/teachers/new) and Staff sub-routes", async () => {
    const userActor = userEvent.setup();
    render(
      <SchoolWorkspaceShell school={school} user={user} activeNav="dashboard">
        <div>Dashboard Body</div>
      </SchoolWorkspaceShell>,
    );

    const staffLink = screen.getByRole("link", { name: "Staff" });
    expect(staffLink.getAttribute("href")).toBe("/synthetic-demo-academy/staff");

    const toggleBtn = document.querySelector("#staff-dropdown-btn") as HTMLButtonElement;
    expect(toggleBtn).not.toBeNull();
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("false");

    await userActor.click(toggleBtn);
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("true");

    const addTeacherLink = screen.getByRole("link", { name: /Add Teachers/i });
    expect(addTeacherLink.getAttribute("href")).toBe("/synthetic-demo-academy/teachers/new");
    expect(screen.getByRole("link", { name: "Staff Directory" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/staff",
    );
    expect(screen.getByRole("link", { name: "Teachers Directory" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/teachers",
    );

    const attendanceLink = screen.getByRole("link", { name: "Attendance" });
    expect(attendanceLink.getAttribute("href")).toBe("/synthetic-demo-academy/attendance");
  });

  it("auto-expands Staff submenu and highlights Add Teachers when activeSubNav='add-teacher'", () => {
    render(
      <SchoolWorkspaceShell
        school={school}
        user={user}
        activeNav="teachers"
        activeSubNav="add-teacher"
      >
        <div>Wizard Body</div>
      </SchoolWorkspaceShell>,
    );

    const addTeacherLink = screen.getByRole("link", { name: /Add Teachers/i });
    expect(addTeacherLink.getAttribute("aria-current")).toBe("page");
    expect(addTeacherLink.getAttribute("href")).toBe("/synthetic-demo-academy/teachers/new");
  });

  it("renders Homepage atmospheric canvas, frosted glass chrome, and gradient active nav styling in Light & Dark mode", () => {
    const { container } = render(
      <SchoolWorkspaceShell school={school} user={user} activeNav="dashboard">
        <div>Themed Workspace Body</div>
      </SchoolWorkspaceShell>,
    );

    const outer = container.firstElementChild;
    expect(outer?.className).toContain("bg-transparent");
    expect(container.querySelector('[aria-hidden="true"].fixed.inset-0.-z-10')).not.toBeNull();
    expect(container.querySelector("header")?.className).toContain("surface-glass-chrome");
    expect(document.querySelector("#school-sidebar")?.className).toContain("surface-glass-chrome");

    const dashboardLink = screen.getByRole("link", { name: "Dashboard" });
    expect(dashboardLink.className).toContain("bg-gradient-to-r");
    expect(dashboardLink.className).toContain("from-[#7C3AED]");

    const { container: cardWrap } = render(
      <div>
        <Card data-testid="shared-card">Card Content</Card>
        <StudentKpiCard
          label="Enrolled Students"
          value={480}
          tone="sky"
          icon={<span data-testid="kpi-icon" />}
          subtitle="Active roster"
        />
      </div>,
    );
    const sharedCard = screen.getByTestId("shared-card");
    expect(sharedCard.className).toContain("bg-gradient-to-br");
    expect(sharedCard.className).toContain("backdrop-blur-md");
    expect(sharedCard.className).toContain("dark:from-[#141731]/95");

    const kpiCard = cardWrap.querySelectorAll("div > div")[1] as HTMLElement;
    expect(kpiCard.className).toContain("backdrop-blur-md");
    expect(kpiCard.className).toContain("bg-gradient-to-br");
    expect(screen.getByTestId("kpi-icon").parentElement?.className).toContain("ring-1");
  });

  it("supports sectioned menu groups, Attendance & Settings accordions, Mini Icon Rail flyouts, Notifications popover & Profile dropdown", async () => {
    const userActor = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          workspace: {
            notices: [
              {
                id: "n-1",
                title: "Annual Sports Meet Schedule",
                category: "NOTICE",
                priority: "IMPORTANT",
                publishDate: "2026-12-02",
              },
            ],
            summary: { unreadNotifications: 1 },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    render(
      <SchoolWorkspaceShell school={school} user={user} activeNav="dashboard" noticeCount={1}>
        <div>Redesigned Body</div>
      </SchoolWorkspaceShell>,
    );

    // 1. Section headers rendered cleanly
    expect(screen.getByText("Admissions & Growth")).toBeInTheDocument();
    expect(screen.getByText("Academics & Recognition")).toBeInTheDocument();
    expect(screen.getByText("Campus Operations")).toBeInTheDocument();
    expect(screen.getByText("Governance & Settings")).toBeInTheDocument();

    // 2. Attendance & Settings expandable accordions
    const attToggle = document.querySelector("#attendance-dropdown-btn") as HTMLButtonElement;
    await userActor.click(attToggle);
    expect(attToggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: "Correction Requests" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/attendance/corrections",
    );

    const settingsToggle = document.querySelector("#settings-dropdown-btn") as HTMLButtonElement;
    await userActor.click(settingsToggle);
    expect(settingsToggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: "Security & Audit Log" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/settings?tab=security",
    );

    // 3. Interactive Notification Bell popover fetches announcements & closes on Escape
    const notifBtn = document.querySelector("#notifications-dropdown-btn") as HTMLButtonElement;
    await userActor.click(notifBtn);
    expect(document.querySelector("#notifications-popover")).not.toBeNull();
    expect(await screen.findByText("Annual Sports Meet Schedule")).toBeInTheDocument();
    await userActor.keyboard("{Escape}");
    expect(document.querySelector("#notifications-popover")).toBeNull();

    // 4. Upgraded User Profile menu shows Security & RBAC shortcuts
    const profileBtn = document.querySelector("#user-menu-dropdown-btn") as HTMLButtonElement;
    await userActor.click(profileBtn);
    expect(document.querySelector("#user-menu-popover")).not.toBeNull();
    expect(screen.getByRole("menuitem", { name: /Security & Password/i }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/settings?tab=security",
    );
    expect(screen.getByRole("menuitem", { name: /Roles & Access Control/i }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/settings?tab=roles",
    );
    await userActor.keyboard("{Escape}");
    expect(document.querySelector("#user-menu-popover")).toBeNull();

    // 5. Collapse to 76px Mini Icon Rail and open floating flyout submenu
    const collapseBtn = document.querySelector("#desktop-sidebar-toggle-btn") as HTMLButtonElement;
    await userActor.click(collapseBtn);
    const admissionsRailBtn = document.querySelector("#admissions-dropdown-btn") as HTMLButtonElement;
    await userActor.click(admissionsRailBtn);
    expect(document.querySelector("#rail-flyout-admissions")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Admission Settings" }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/admissions?tab=settings",
    );

    fetchSpy.mockRestore();
  });
});
