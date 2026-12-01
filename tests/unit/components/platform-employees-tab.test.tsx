// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { PlatformEmployeesTab } from "@/modules/platform/components/platform-employees-tab";
import type { PlatformEmployeeRecord } from "@/modules/platform/types";

function makeMockEmployees(): PlatformEmployeeRecord[] {
  const departments = [
    "Technology",
    "Design",
    "Finance",
    "HR",
    "Operations",
    "Sales",
    "Marketing",
    "Support",
    "Technology",
  ];
  const designations = [
    "Software Engineer",
    "UI/UX Designer",
    "Accountant",
    "HR Executive",
    "Operations Manager",
    "Sales Executive",
    "Marketing Lead",
    "Support Specialist",
    "QA Lead",
  ];
  return departments.map((dept, idx) => ({
    id: `00000000-0000-4000-8000-00000000000${idx + 1}`,
    employeeCode: `EMP00${idx + 1}`,
    fullName: `Synthetic Staff ${idx + 1}`,
    email: `staff${idx + 1}@company.example`,
    phone: `+91 90000 0000${idx + 1}`,
    department: dept,
    designation: designations[idx]!,
    status: idx === 3 ? "ON_LEAVE" : idx === 6 ? "INACTIVE" : "ACTIVE",
    workLocation: "Remote",
    joinedAt: "2026-01-15",
    reportingToId: idx === 0 ? null : "00000000-0000-4000-8000-000000000001",
    linkedAdminId: null,
    avatarUrl: null,
    notes: null,
    source: "employee",
    createdAt: "2026-01-15T00:00:00.000Z",
    updatedAt: "2026-01-15T00:00:00.000Z",
  }));
}

describe("PlatformEmployeesTab", () => {
  let employeesStore: PlatformEmployeeRecord[];

  beforeEach(() => {
    employeesStore = makeMockEmployees();
    document.documentElement.classList.remove("dark");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const method = (init?.method || "GET").toUpperCase();

        if (url === "/api/platform/employees" && method === "GET") {
          return new Response(JSON.stringify({ success: true, employees: employeesStore }), {
            status: 200,
          });
        }
        if (url === "/api/platform/employees" && method === "POST") {
          const body = JSON.parse(String(init?.body || "{}"));
          const nextIdx = employeesStore.length + 1;
          const created: PlatformEmployeeRecord = {
            id: `00000000-0000-4000-8000-000000000${String(90 + nextIdx).padStart(3, "0")}`,
            employeeCode: body.employeeCode || `EMP${String(nextIdx).padStart(3, "0")}`,
            fullName: body.fullName,
            email: body.email,
            phone: body.phone || null,
            department: body.department,
            designation: body.designation,
            status: body.status || "ACTIVE",
            workLocation: body.workLocation || null,
            joinedAt: body.joinedAt || null,
            reportingToId: body.reportingToId || null,
            linkedAdminId: null,
            avatarUrl: null,
            profileData: body.profileData ?? null,
            notes: body.notes || null,
            source: "employee",
            createdAt: "2026-12-01T00:00:00.000Z",
            updatedAt: "2026-12-01T00:00:00.000Z",
          };
          employeesStore = [...employeesStore, created];
          return new Response(JSON.stringify({ success: true, employee: created }), {
            status: 201,
          });
        }
        if (url === "/api/platform/employees" && method === "PATCH") {
          const body = JSON.parse(String(init?.body || "{}"));
          let updatedRecord: PlatformEmployeeRecord | null = null;
          employeesStore = employeesStore.map((item) => {
            if (item.id !== body.id) return item;
            updatedRecord = {
              ...item,
              ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
              ...(body.email !== undefined ? { email: body.email } : {}),
              ...(body.phone !== undefined ? { phone: body.phone } : {}),
              ...(body.department !== undefined ? { department: body.department } : {}),
              ...(body.designation !== undefined ? { designation: body.designation } : {}),
              ...(body.status !== undefined ? { status: body.status } : {}),
              ...(body.workLocation !== undefined ? { workLocation: body.workLocation } : {}),
              ...(body.joinedAt !== undefined ? { joinedAt: body.joinedAt } : {}),
              ...(body.reportingToId !== undefined ? { reportingToId: body.reportingToId } : {}),
              ...(body.profileData !== undefined ? { profileData: body.profileData } : {}),
              ...(body.notes !== undefined ? { notes: body.notes } : {}),
              updatedAt: "2026-12-01T01:00:00.000Z",
            };
            return updatedRecord;
          });
          return new Response(
            JSON.stringify({ success: Boolean(updatedRecord), employee: updatedRecord }),
            { status: updatedRecord ? 200 : 404 },
          );
        }
        if (url.startsWith("/api/platform/audit-logs")) {
          return new Response(
            JSON.stringify({
              success: true,
              logs: [
                {
                  id: "log-1",
                  schoolId: "platform",
                  schoolName: "Platform",
                  actorId: "admin-1",
                  actorName: "Company Admin",
                  action: "PLATFORM_EMPLOYEE_CREATED",
                  entityType: "PlatformEmployee",
                  entityId: "00000000-0000-4000-8000-000000000004",
                  createdAt: "2026-12-01T00:00:00.000Z",
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url === "/api/platform/admins") {
          return new Response(JSON.stringify({ success: true, admins: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders redesigned Employees KPIs, directory table, pagination, sub-views, add modal, and dark mode", async () => {
    const onToast = vi.fn();
    const onNavigateTab = vi.fn();

    render(
      <ThemeProvider>
        <ThemeToggle />
        <PlatformEmployeesTab
          currentPlatformRole="SUPER_ADMIN"
          onNavigateTab={onNavigateTab}
          onToast={onToast}
        />
      </ThemeProvider>,
    );

    expect(screen.getByRole("heading", { name: "Employees", level: 2 })).toBeTruthy();
    expect(screen.getByText("Total Employees")).toBeTruthy();
    expect(screen.getByText("Active Employees")).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("Synthetic Staff 1")).toBeTruthy();
    });

    // Default rows per page is 8: item 9 starts on page 2
    expect(screen.getByText("Showing 1 – 8 of 9 employees")).toBeTruthy();
    expect(screen.queryByText("Synthetic Staff 9")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Synthetic Staff 9")).toBeTruthy();
    expect(screen.getByText("Showing 9 – 9 of 9 employees")).toBeTruthy();

    // Filter by search
    fireEvent.change(screen.getByLabelText("Search employees"), {
      target: { value: "EMP004" },
    });
    expect(screen.getByText("Synthetic Staff 4")).toBeTruthy();
    expect(screen.queryByText("Synthetic Staff 1")).toBeNull();

    // Open Employee 360 full-page profile
    fireEvent.click(screen.getByRole("button", { name: "View Synthetic Staff 4" }));
    expect(screen.getByRole("heading", { name: "Employee Details", level: 2 })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Overview" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Access & Permissions" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Documents" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Activity Log" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Back to Employees/i }));
    expect(screen.getByRole("heading", { name: "Employees", level: 2 })).toBeTruthy();

    // Clear filters & switch views (Departments, Designations, Organization Chart)
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    fireEvent.click(screen.getByRole("tab", { name: "Departments" }));
    expect(screen.getAllByText("Technology").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("tab", { name: "Designations" }));
    expect(screen.getByText("Software Engineer")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Organization Chart" }));
    expect(screen.getByText("Organization Reporting Tree")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "All Employees" }));

    // Add New Employee 5-Step Wizard opens full-page and submits cleanly
    fireEvent.click(screen.getByRole("button", { name: /Add Employee/i }));
    expect(screen.getByRole("heading", { name: "Add New Employee", level: 2 })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Synthetic New Joiner" },
    });
    fireEvent.change(screen.getByLabelText(/Date of Birth/i), {
      target: { value: "1996-05-14" },
    });
    fireEvent.change(screen.getByLabelText(/Gender/i), {
      target: { value: "Female" },
    });
    fireEvent.change(screen.getByLabelText(/^Department/i), {
      target: { value: "Technology" },
    });
    fireEvent.change(screen.getByLabelText(/^Designation/i), {
      target: { value: "Software Engineer" },
    });
    fireEvent.change(screen.getByLabelText(/Employment Type/i), {
      target: { value: "Full-Time" },
    });
    fireEvent.change(screen.getByLabelText(/Date of Joining/i), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText(/Work Location/i), {
      target: { value: "Remote" },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "new.joiner@company.example" },
    });
    fireEvent.change(screen.getByLabelText(/^Phone Number/i), {
      target: { value: "9000012345" },
    });
    fireEvent.change(screen.getByLabelText(/^Address/i), {
      target: { value: "12 Residency Road" },
    });
    fireEvent.change(screen.getByLabelText(/^City/i), {
      target: { value: "Bengaluru" },
    });
    fireEvent.change(screen.getByLabelText(/^State/i), {
      target: { value: "Karnataka" },
    });
    fireEvent.change(screen.getByLabelText(/^PIN Code/i), {
      target: { value: "560001" },
    });
    fireEvent.change(screen.getByLabelText(/Contact Name/i), {
      target: { value: "Guardian Contact" },
    });
    fireEvent.change(screen.getByLabelText(/Relationship/i), {
      target: { value: "Parent" },
    });
    fireEvent.change(screen.getByLabelText(/Contact Number/i), {
      target: { value: "9000054321" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Next: Academic & Experience/i }));
    expect(screen.getByText("Academic Qualifications")).toBeTruthy();

    // Fill Academic Qualification row 1 & add row 2
    fireEvent.change(screen.getByLabelText("Qualification row 1"), {
      target: { value: "Master of Computer Applications (MCA)" },
    });
    fireEvent.change(screen.getByLabelText("Institution row 1"), {
      target: { value: "IIT Delhi" },
    });
    fireEvent.change(screen.getByLabelText("Board or Council row 1"), {
      target: { value: "AICTE" },
    });
    fireEvent.change(screen.getByLabelText("Year of Passing row 1"), {
      target: { value: "2020" },
    });
    fireEvent.change(screen.getByLabelText("Percentage or CGPA row 1"), {
      target: { value: "8.60" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add Qualification/i }));
    expect(screen.getByLabelText("Qualification row 2")).toBeTruthy();

    // Fill Work Experience row 1 and verify auto-calculated duration badge
    fireEvent.change(screen.getByLabelText("Company row 1"), {
      target: { value: "Synthetic Systems Ltd" },
    });
    fireEvent.change(screen.getByLabelText("Job Title row 1"), {
      target: { value: "Software Developer" },
    });
    fireEvent.change(screen.getByLabelText("From month row 1"), {
      target: { value: "2019-01" },
    });
    fireEvent.change(screen.getByLabelText("To month row 1"), {
      target: { value: "2022-03" },
    });
    expect(screen.getByText("3 Years 2 Months")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Previous: Basic Details/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Next: Employment/i }));
    expect(screen.getByText("Employment Information")).toBeTruthy();
    expect(screen.getByText("Bank Account Details")).toBeTruthy();
    expect(screen.getByText("Job & Compensation")).toBeTruthy();
    expect(screen.getByText("Probation & Contract")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Account Holder Name/i), {
      target: { value: "Synthetic New Joiner" },
    });
    fireEvent.change(screen.getByLabelText(/Bank Name/i), {
      target: { value: "HDFC Bank" },
    });
    fireEvent.change(screen.getByLabelText(/Account Number/i), {
      target: { value: "123456789012" },
    });
    fireEvent.change(screen.getByLabelText(/IFSC Code/i), {
      target: { value: "HDFC0001234" },
    });
    fireEvent.change(screen.getByLabelText(/Account Type/i), {
      target: { value: "Savings" },
    });
    fireEvent.change(screen.getByLabelText(/Salary \/ CTC/i), {
      target: { value: "1200000" },
    });
    fireEvent.change(screen.getByLabelText(/Probation Period/i), {
      target: { value: "3 Months" },
    });
    expect(screen.getByRole("button", { name: /Previous: Academic & Experience/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Next: Access & Permissions/i }));
    expect(screen.getByText("System Access")).toBeTruthy();
    expect(screen.getByText("Role & Permissions")).toBeTruthy();
    expect(screen.getByText("Notifications & Preferences")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Work Schedule" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/User Role/i), {
      target: { value: "Administrator" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Generate secure temporary password/i }));
    fireEvent.click(screen.getByRole("button", { name: "Administrator" }));
    fireEvent.change(screen.getByLabelText(/Work Schedule/i), {
      target: { value: "Standard 5-Day (Mon–Fri)" },
    });
    fireEvent.change(screen.getByLabelText(/Weekly Off/i), {
      target: { value: "Saturday & Sunday" },
    });
    expect(screen.getByRole("button", { name: /Previous: Employment/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Next: Review & Create/i }));
    expect(screen.getByText("Review Employee Details")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Employment Details" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Bank Account Details" })).toBeTruthy();
    expect(screen.getByText("••••9012")).toBeTruthy();
    expect(screen.getByText("Granted")).toBeTruthy();
    expect(screen.getByText("08:00 – 17:00 (9 Hours)")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Previous: Access & Permissions/i })).toBeTruthy();

    fireEvent.click(
      screen.getByLabelText(/I confirm that the above information is correct/i),
    );
    fireEvent.click(screen.getByRole("button", { name: "Create Employee" }));

    await waitFor(() => {
      expect(onToast).toHaveBeenCalledWith(
        "success",
        expect.stringContaining("Synthetic New Joiner"),
      );
    });
    await waitFor(() => {
      expect(screen.getByText("Employee Created Successfully!")).toBeTruthy();
    });
    expect(
      screen.getByText("The employee profile has been created and is now active in the system."),
    ).toBeTruthy();
    expect(screen.getByText("EMP010")).toBeTruthy();
    expect(screen.getByText("new.joiner@company.example")).toBeTruthy();
    expect(screen.getByText("Profile Created")).toBeTruthy();
    expect(screen.getByText("Access Configured")).toBeTruthy();
    expect(screen.getByText("Notifications Enabled")).toBeTruthy();
    expect(screen.getByText("Work Schedule Set")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Add Another Employee/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /View Employee Details/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Go to Employees/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Employees", level: 2 })).toBeTruthy();
    });

    // Dark theme toggle updates html root cleanly
    fireEvent.click(screen.getByRole("button", { name: /Switch to dark mode/i }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("supports View Employee Details and Add Another Employee actions from the success state", async () => {
    const onToast = vi.fn();
    const onNavigateTab = vi.fn();

    render(
      <ThemeProvider>
        <PlatformEmployeesTab
          currentPlatformRole="SUPER_ADMIN"
          onNavigateTab={onNavigateTab}
          onToast={onToast}
        />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Synthetic Staff 1")).toBeTruthy();
    });

    const openWizardAndComplete = async (emailVal: string, nameVal: string) => {
      fireEvent.click(screen.getByRole("button", { name: /Add Employee/i }));
      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: nameVal } });
      fireEvent.change(screen.getByLabelText(/Date of Birth/i), { target: { value: "1995-05-10" } });
      fireEvent.change(screen.getByLabelText(/Gender/i), { target: { value: "Female" } });
      fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: emailVal } });
      fireEvent.change(screen.getByLabelText(/Phone Number/i), { target: { value: "9876540011" } });
      fireEvent.change(screen.getByLabelText(/^Address/i), { target: { value: "42 Park Avenue" } });
      fireEvent.change(screen.getByLabelText(/^City/i), { target: { value: "Bengaluru" } });
      fireEvent.change(screen.getByLabelText(/^State/i), { target: { value: "Karnataka" } });
      fireEvent.change(screen.getByLabelText(/PIN Code/i), { target: { value: "560001" } });
      fireEvent.change(screen.getByLabelText(/Contact Name/i), { target: { value: "Synthetic Kin" } });
      fireEvent.change(screen.getByLabelText(/Relationship/i), { target: { value: "Parent" } });
      fireEvent.change(screen.getByLabelText(/Contact Number/i), { target: { value: "9876501122" } });
      fireEvent.change(screen.getByLabelText(/^Department/i), { target: { value: "Design" } });
      fireEvent.change(screen.getByLabelText(/^Designation/i), { target: { value: "UI/UX Designer" } });
      fireEvent.change(screen.getByLabelText(/Employment Type/i), { target: { value: "Full-Time" } });
      fireEvent.change(screen.getByLabelText(/Date of Joining/i), { target: { value: "2026-12-01" } });
      fireEvent.change(screen.getByLabelText(/Work Location/i), { target: { value: "Remote" } });
      fireEvent.click(screen.getByRole("button", { name: /Next: Academic & Experience/i }));

      fireEvent.click(screen.getByLabelText(/I don't have any work experience/i));
      fireEvent.click(screen.getByRole("button", { name: /Next: Employment/i }));

      fireEvent.change(screen.getByLabelText(/Account Holder Name/i), { target: { value: nameVal } });
      fireEvent.change(screen.getByLabelText(/Bank Name/i), { target: { value: "HDFC Bank" } });
      fireEvent.change(screen.getByLabelText(/Account Number/i), { target: { value: "112233445566" } });
      fireEvent.change(screen.getByLabelText(/IFSC Code/i), { target: { value: "HDFC0001234" } });
      fireEvent.change(screen.getByLabelText(/Account Type/i), { target: { value: "Savings" } });
      fireEvent.change(screen.getByLabelText(/Probation Period/i), { target: { value: "3 Months" } });
      fireEvent.click(screen.getByRole("button", { name: /Next: Access & Permissions/i }));

      fireEvent.change(screen.getByLabelText(/User Role/i), { target: { value: "Teacher" } });
      fireEvent.click(screen.getByRole("button", { name: /Generate secure temporary password/i }));
      fireEvent.change(screen.getByLabelText(/Work Schedule/i), {
        target: { value: "Standard 5-Day (Mon–Fri)" },
      });
      fireEvent.change(screen.getByLabelText(/Weekly Off/i), {
        target: { value: "Saturday & Sunday" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Next: Review & Create/i }));

      fireEvent.click(screen.getByLabelText(/I confirm that the above information is correct/i));
      fireEvent.click(screen.getByRole("button", { name: "Create Employee" }));

      await waitFor(() => {
        expect(screen.getByText("Employee Created Successfully!")).toBeTruthy();
      });
    };

    await openWizardAndComplete("second.joiner@example.test", "Synthetic Second Joiner");

    // Clicking Add Another Employee resets cleanly back to Step 1
    fireEvent.click(screen.getByRole("button", { name: /Add Another Employee/i }));
    expect(screen.getByText("Personal Information")).toBeTruthy();
    expect((screen.getByLabelText(/Full Name/i) as HTMLInputElement).value).toBe("");

    // Cancel back to directory, run wizard again, and click View Employee Details
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await openWizardAndComplete("third.joiner@example.test", "Synthetic Third Joiner");

    fireEvent.click(screen.getByRole("button", { name: /View Employee Details/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Employee Details", level: 2 })).toBeTruthy();
      expect(screen.getByRole("heading", { name: "Synthetic Third Joiner" })).toBeTruthy();
    });

    // Verify Employee 360 Overview cards & Quick Actions
    expect(screen.getByText("Personal Information")).toBeTruthy();
    expect(screen.getByText("Employment Information")).toBeTruthy();
    expect(screen.getByText("Contact Information")).toBeTruthy();
    expect(screen.getByText("Bank & Payroll Details")).toBeTruthy();
    expect(screen.getByText("Quick Actions")).toBeTruthy();

    // Update Work Schedule quick modal saves & updates Employee 360
    fireEvent.click(screen.getByRole("button", { name: /Update Work Schedule/i }));
    expect(screen.getByRole("dialog", { name: "Update work schedule" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save Schedule" }));
    await waitFor(() => {
      expect(onToast).toHaveBeenCalledWith(
        "success",
        expect.stringContaining("Updated work schedule"),
      );
    });

    // Add a Document in Documents tab & verify persistence
    fireEvent.click(screen.getByRole("tab", { name: "Documents" }));
    fireEvent.click(screen.getByRole("button", { name: /Add Document/i }));
    fireEvent.change(screen.getByPlaceholderText(/Signed Appointment Letter/i), {
      target: { value: "Appointment Letter" },
    });
    fireEvent.change(screen.getByPlaceholderText(/appointment-letter\.pdf/i), {
      target: { value: "appointment.pdf" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Document" }));
    await waitFor(() => {
      expect(screen.getByText("Appointment Letter")).toBeTruthy();
    });

    // Check Activity Log tab loads audit entries
    fireEvent.click(screen.getByRole("tab", { name: "Activity Log" }));
    await waitFor(() => {
      expect(screen.getByText("Employee Activity & Audit History")).toBeTruthy();
    });

    // Return to Employees directory
    fireEvent.click(screen.getByRole("button", { name: /Back to Employees/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Employees", level: 2 })).toBeTruthy();
    });
  });
});
