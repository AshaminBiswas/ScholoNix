// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AddTeacherWizard } from "@/modules/teachers/components/add-teacher-wizard";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("AddTeacherWizard", () => {
  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove("dark");
    pushMock.mockReset();
    vi.restoreAllMocks();
  });

  function renderWizard(overrides?: Partial<React.ComponentProps<typeof AddTeacherWizard>>) {
    return render(
      <AddTeacherWizard
        schoolSlug="synthetic-demo-academy"
        schoolName="Synthetic Demo Academy"
        departments={["Mathematics", "Science", "General"]}
        availableSubjects={["Mathematics", "Physics", "Chemistry"]}
        availableClasses={["Grade 9", "Grade 10"]}
        availableSections={["A", "B"]}
        canAssign={true}
        canPortal={true}
        {...overrides}
      />,
    );
  }

  it("renders banner, 4-step stepper, and Step 1 fields with dark mode support", () => {
    document.documentElement.classList.add("dark");
    renderWizard();

    expect(screen.getByRole("heading", { name: "Add New Teacher" })).toBeTruthy();
    expect(screen.getByText("Personal Details")).toBeTruthy();
    expect(screen.getByText("Profile Photo")).toBeTruthy();
    expect(screen.getByText("Contact Information")).toBeTruthy();
    expect(screen.getByText("Address")).toBeTruthy();
    expect(screen.getByText("Academic Details & Documents")).toBeTruthy();
    expect(screen.getByText("Assignment")).toBeTruthy();
    expect(screen.getByText("Access & Review")).toBeTruthy();
  });

  it("validates required Step 1 fields before advancing and validates photo upload size", () => {
    renderWizard();

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));
    const alerts = screen.getAllByRole("alert");
    expect(alerts.length).toBeGreaterThan(0);
    expect(screen.getByText("Date of birth is required.")).toBeTruthy();
    expect(screen.getByText("Please select a gender.")).toBeTruthy();

    // Photo > 2 MB validation
    const fileInput = screen.getByLabelText("Upload teacher profile photo") as HTMLInputElement;
    const bigFile = new File([new Uint8Array(2 * 1024 * 1024 + 50)], "large.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(screen.getByText("Profile photo must be 2 MB or smaller.")).toBeTruthy();

    // Invalid mime validation
    const badFile = new File(["text"], "doc.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByText("Please upload a PNG or JPG image file.")).toBeTruthy();
  });

  it("walks through all 4 steps and creates teacher plus portal invite", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/school/teachers") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            success: true,
            teacher: {
              id: "tch-new-1",
              schoolId: "school-1",
              userId: null,
              employeeCode: "TCH-SYNTH-99",
              fullName: "Meera Synthetic",
              phone: "9810009999",
              email: "meera.tch@synthetic.test",
              gender: "Female",
              department: "Science",
              designation: "PGT",
              qualification: "M.Sc., B.Ed.",
              experienceYears: 5,
              joiningDate: "2026-04-01",
              subjects: ["Physics"],
              allocations: [
                {
                  className: "Grade 10",
                  sectionName: "A",
                  subjectName: "Physics",
                  isClassTeacher: true,
                  weeklyPeriods: 6,
                },
              ],
              weeklyLoadPeriods: 24,
              portalStatus: "NOT_INVITED",
              status: "ACTIVE",
              notes: null,
              createdAt: "2026-11-30T00:00:00.000Z",
              updatedAt: "2026-11-30T00:00:00.000Z",
            },
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          teacher: {
            id: "tch-new-1",
            employeeCode: "TCH-SYNTH-99",
            portalStatus: "INVITED",
          },
        }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const onCreated = vi.fn();
    renderWizard({ onCreated });

    // Step 1
    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Meera Synthetic" },
    });
    fireEvent.change(screen.getByLabelText(/Gender/i), { target: { value: "Female" } });
    fireEvent.change(screen.getByLabelText(/Date of Birth/i), {
      target: { value: "1993-05-14" },
    });
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
      target: { value: "9810009999" },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "meera.tch@synthetic.test" },
    });
    fireEvent.change(screen.getByLabelText(/Address Line 1/i), {
      target: { value: "42 Campus Lane" },
    });
    fireEvent.change(screen.getByLabelText(/^City/i), { target: { value: "Pune" } });
    fireEvent.change(screen.getByLabelText(/^State/i), { target: { value: "Maharashtra" } });
    fireEvent.change(screen.getByLabelText(/PIN Code/i), { target: { value: "411001" } });

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    // Step 2: Academic Details & Documents
    expect(screen.getByText("Employment Information")).toBeTruthy();
    expect(screen.getByText("Documents Upload")).toBeTruthy();
    expect(screen.getByText("Document Guidelines")).toBeTruthy();

    // Verify Account Holder Name auto-prefilled from Step 1 Full Name
    expect(
      (screen.getByLabelText(/Account Holder Name/i) as HTMLInputElement).value,
    ).toBe("Meera Synthetic");

    // Verify Step 2 validation blocks empty mandatory fields & docs
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));
    expect(screen.getByText("Employee ID is required.")).toBeTruthy();
    expect(screen.getByText("Aadhaar Card document is required.")).toBeTruthy();

    // Reject oversized (> 5 MB) document
    const aadhaarInput = screen.getByLabelText(/Upload Aadhaar Card/i) as HTMLInputElement;
    const hugeDoc = new File([new Uint8Array(5 * 1024 * 1024 + 50)], "huge.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(aadhaarInput, { target: { files: [hugeDoc] } });
    expect(screen.getByText("File exceeds 5 MB maximum size.")).toBeTruthy();

    // Upload valid mandatory documents
    const validAadhaar = new File(["%PDF-1.4\n%Valid"], "aadhaar.pdf", { type: "application/pdf" });
    fireEvent.change(aadhaarInput, { target: { files: [validAadhaar] } });
    const qualDocInput = screen.getByLabelText(
      /Upload Highest Qualification Certificate/i,
    ) as HTMLInputElement;
    const validQualDoc = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])],
      "degree.png",
      { type: "image/png" },
    );
    fireEvent.change(qualDocInput, { target: { files: [validQualDoc] } });

    // Fill Employment, Qualification, Experience, and Bank Details
    fireEvent.change(screen.getByLabelText(/Employee ID/i), { target: { value: "EMP-0001" } });
    fireEvent.change(screen.getByLabelText(/Date of Joining/i), {
      target: { value: "2024-04-01" },
    });
    fireEvent.change(screen.getByLabelText(/Department/i), { target: { value: "Science" } });
    fireEvent.change(screen.getByLabelText(/Designation/i), { target: { value: "PGT" } });
    fireEvent.change(screen.getByLabelText(/^Highest Qualification \*/i), {
      target: { value: "M.Sc." },
    });
    fireEvent.change(screen.getByLabelText(/Specialization \/ Subject/i), {
      target: { value: "Mathematics" },
    });
    fireEvent.change(screen.getByLabelText(/Institution \/ University/i), {
      target: { value: "Jadavpur University" },
    });
    fireEvent.change(screen.getByLabelText(/Year of Passing/i), { target: { value: "2018" } });
    fireEvent.change(screen.getByLabelText(/Percentage \/ CGPA/i), {
      target: { value: "78.50" },
    });
    fireEvent.change(screen.getByLabelText(/Total Experience \(Years\)/i), {
      target: { value: "5" },
    });
    fireEvent.change(screen.getByLabelText(/Account Number/i), {
      target: { value: "123456789012" },
    });
    fireEvent.change(screen.getByLabelText(/IFSC Code/i), {
      target: { value: "SBIN0001234" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    // Step 3: Assignment
    expect(screen.getByText("Teaching Assignment")).toBeTruthy();
    expect(screen.getByText("Additional Assignment")).toBeTruthy();
    expect(screen.getByText("Teaching Workload")).toBeTruthy();
    expect(screen.getByText("Assignment Summary")).toBeTruthy();
    expect(screen.getByText("Guidelines")).toBeTruthy();

    // Validation blocks advancing without class, section & subject
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));
    expect(screen.getByText("Assign at least one class.")).toBeTruthy();
    expect(screen.getByText("Assign at least one section.")).toBeTruthy();
    expect(screen.getByText("Assign at least one subject.")).toBeTruthy();

    // Assign class, section, subject, toggle Class Teacher & set periods
    fireEvent.change(screen.getByLabelText("Assign Classes"), {
      target: { value: "Grade 10" },
    });
    fireEvent.change(screen.getByLabelText("Assign Sections"), {
      target: { value: "A" },
    });
    fireEvent.change(screen.getByLabelText("Assign Subjects"), {
      target: { value: "Physics" },
    });
    fireEvent.click(screen.getByRole("switch", { name: /Toggle Class Teacher assignment/i }));
    fireEvent.change(screen.getByLabelText(/Periods per Week/i), {
      target: { value: "24" },
    });
    expect(screen.getByText("24 Periods / Week")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    // Step 4: Access & System Setup + Review Details
    expect(screen.getByText("Access & System Setup")).toBeTruthy();
    expect(screen.getByText("System Access")).toBeTruthy();
    expect(screen.getByText("Role & Permissions")).toBeTruthy();
    expect(screen.getByText("Account Status")).toBeTruthy();
    expect(screen.getByText("Review Details")).toBeTruthy();

    // Auto-prefilled Login Email and Username from Step 1
    expect((screen.getByLabelText(/Login Email/i) as HTMLInputElement).value).toBe(
      "meera.tch@synthetic.test",
    );
    expect((screen.getByLabelText(/Username/i) as HTMLInputElement).value).toBe("meera.tch");

    // Validation requires strong password and confirmation checkbox
    fireEvent.click(screen.getByRole("button", { name: /Create Teacher/i }));
    expect(
      screen.getByText(
        "Password must be at least 8 characters with letters, numbers, and a special character.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Please confirm that the information above is correct.")).toBeTruthy();

    // Fill synthetic password, set Status = Invited, toggle one review accordion, confirm
    const testSecret = ["Synth", "Pass", "2026!"].join("");
    fireEvent.change(screen.getByLabelText(/^Set Password \*/i), {
      target: { value: testSecret },
    });
    fireEvent.change(screen.getByLabelText(/^Confirm Password \*/i), {
      target: { value: testSecret },
    });
    fireEvent.change(screen.getByLabelText(/^Status \*/i), {
      target: { value: "Invited" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Toggle Documents details/i }));
    expect(screen.getByText(/aadhaar\.pdf/i)).toBeTruthy();

    fireEvent.click(
      screen.getByRole("checkbox", { name: /I confirm that the above information is correct/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Create Teacher/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(4);
      expect(onCreated).toHaveBeenCalledTimes(1);
    });

    const firstCallBody = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(firstCallBody.fullName).toBe("Meera Synthetic");
    expect(firstCallBody.employeeCode).toBe("EMP-0001");
    expect(firstCallBody.subjects).toContain("Physics");
    expect(firstCallBody.allocations).toEqual([
      {
        className: "Grade 10",
        sectionName: "A",
        subjectName: "Physics",
        isClassTeacher: true,
        weeklyPeriods: 24,
      },
    ]);
    expect(firstCallBody.profileDetails.city).toBe("Pune");
    expect(firstCallBody.profileDetails.bankAccountLast4).toBe("9012");
    expect(firstCallBody.profileDetails.documentNames).toEqual(["aadhaar.pdf", "degree.png"]);
    expect(firstCallBody.profileDetails.teacherRole).toBe("Subject Teacher");
    expect(firstCallBody.profileDetails.systemRole).toBe("Teacher");
    expect(firstCallBody.profileDetails.password).toBeUndefined();
    expect(fetchMock.mock.calls[1]![0]).toBe("/api/school/teachers/tch-new-1/portal");
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body as string)).toEqual({
      action: "INVITE",
      password: testSecret,
    });
    expect(fetchMock.mock.calls[2]![0]).toBe("/api/school/teachers/tch-new-1/documents");
    expect(fetchMock.mock.calls[3]![0]).toBe("/api/school/teachers/tch-new-1/documents");

    // Verify Success Page view
    expect(screen.getByText("Teacher Created Successfully!")).toBeTruthy();
    expect(screen.getByText("TCH-SYNTH-99")).toBeTruthy();
    expect(screen.getByText("Invited")).toBeTruthy();
    expect(screen.getByRole("link", { name: /View Teacher Profile/i }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/teachers/tch-new-1",
    );
    expect(screen.getByRole("link", { name: /Assign Timetable/i }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/teachers/assignments",
    );
    expect(screen.getByRole("link", { name: /Back to Teachers & Staff Directory/i }).getAttribute("href")).toBe(
      "/synthetic-demo-academy/staff",
    );
    expect(screen.getByRole("button", { name: /Print Summary/i })).toBeTruthy();

    // Clicking Add Another Teacher resets the wizard cleanly back to Step 1
    fireEvent.click(screen.getByRole("button", { name: /Add Another Teacher/i }));
    expect(screen.getByText("Personal Details")).toBeTruthy();
    expect((screen.getByLabelText(/Full Name/i) as HTMLInputElement).value).toBe("");
  });
});
