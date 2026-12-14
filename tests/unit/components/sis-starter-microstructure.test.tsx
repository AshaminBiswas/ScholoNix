// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { resolveEffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import { SisPlanMicroStrip } from "@/modules/students/components/sis-plan-micro-strip";
import { StudentBulkImportModal } from "@/modules/students/components/student-bulk-import-modal";
import { StudentIdCardsModal } from "@/modules/students/components/student-modals";
import type { StudentRecord, StudentSettingRecord } from "@/modules/students/types";

const sampleSettings: StudentSettingRecord = {
  schoolId: "sch-test-1",
  defaultSections: ["A", "B"],
  sectionsByGrade: { "Class V": ["A", "B"] },
  rollNumberMode: "AUTO_ALPHA",
  requireTcOnTransfer: true,
  idCardConfig: {
    showBloodGroup: true,
    showGuardianPhone: true,
    showEmergencyContact: true,
    motto: "Learning With Integrity",
  },
  promotionConfig: {
    finalGradeForAlumni: "Class XII",
    autoAssignRollNumbers: true,
  },
};

const sampleStudent: StudentRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  schoolId: "sch-test-1",
  applicationId: null,
  admissionNumber: "ADM2026-0001",
  studentIdNumber: "STU-0001",
  studentName: "Synthetic Student One",
  gender: "Female",
  dateOfBirth: "2015-05-10",
  bloodGroup: "O+",
  nationality: "Indian",
  photoKey: null,
  email: "student1@scholonix.example",
  phone: "+919000000111",
  address: { addressLine1: "10 Campus Road", city: "Bengaluru" },
  guardianName: "Synthetic Guardian",
  guardianRelation: "Mother",
  guardianPhone: "+919000000222",
  guardianEmail: "guardian@scholonix.example",
  guardianDetails: null,
  previousSchool: null,
  academicDetails: null,
  houseName: "Emerald House",
  emergencyContactName: "Synthetic Emergency",
  emergencyContactPhone: "+919000000333",
  medicalNotes: null,
  admissionType: "FRESH",
  admissionDate: "2026-04-01T00:00:00.000Z",
  status: "ACTIVE",
  currentAcademicYear: "2026 – 2027",
  currentGrade: "Class V",
  currentSection: "A",
  currentRollNumber: "1",
  graduationYear: null,
  inactiveReason: null,
  groupIds: [],
  enrollments: [],
  transfers: [],
  createdAt: "2026-04-01T00:00:00.000Z",
  updatedAt: "2026-04-01T00:00:00.000Z",
};

describe("Starter Plan 2: Admissions & SIS Micro-Structure UI", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders plan quota, cross-module navigation links, and respects disabled Feature Engine flags", () => {
    const onSelectLifecycleStatus = vi.fn();
    const customEntitlements = resolveEffectiveTenantEntitlements({
      planTier: "CUSTOM",
      planCode: "custom",
      planName: "Custom Campus",
      schoolLimits: { maxStudents: 800 },
      schoolFeatureOverrides: { enquiries: false },
    });

    render(
      <SisPlanMicroStrip
        schoolSlug="synthetic-school"
        activeArea="students"
        entitlements={customEntitlements}
        totalStudentsCount={40}
        pendingApplicantsCount={3}
        onSelectLifecycleStatus={onSelectLifecycleStatus}
      />,
    );

    expect(screen.getByText(/Custom Campus Plan/i)).toBeTruthy();
    expect(screen.getByText(/Seats: 40 \/ 800 \(5%\)/i)).toBeTruthy();
    expect(screen.getByText("Applicants (3)")).toBeTruthy();
    expect(screen.getByTitle("Locked on current plan").textContent).toContain("Enquiries");

    fireEvent.click(screen.getByRole("button", { name: "WITHDRAWN" }));
    expect(onSelectLifecycleStatus).toHaveBeenCalledWith("WITHDRAWN");
  });

  it("validates CSV rows live and prevents invalid row submission in StudentBulkImportModal", async () => {
    const onImport = vi.fn().mockResolvedValue(undefined);
    render(
      <StudentBulkImportModal
        open
        academicYear="2026 – 2027"
        onClose={vi.fn()}
        onImport={onImport}
      />,
    );

    expect(screen.getByText("CSV Template")).toBeTruthy();
    expect(screen.getByText("Excel (.xls) Template")).toBeTruthy();

    const editor = screen.getByRole("textbox");
    fireEvent.change(editor, {
      target: {
        value:
          "studentName,grade,section,guardianName,guardianPhone,houseName\n" +
          "Synthetic Good Row,Class V,A,Guardian Good,+919000001111,Ruby House\n" +
          ",Class V,B,Guardian Bad,12,Sapphire House\n",
      },
    });

    expect(screen.getByText("1 Valid")).toBeTruthy();
    expect(screen.getByText("1 Needs Attention")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Import 1 Validated Student/i }));
    expect(onImport).toHaveBeenCalledTimes(1);
    expect(onImport.mock.calls[0]?.[0]?.[0]).toMatchObject({
      studentName: "Synthetic Good Row",
      grade: "Class V",
      houseName: "Ruby House",
    });
  });

  it("renders StudentIdCardsModal with Download PDF, Print Cards, House, and Emergency Contact", () => {
    render(
      <StudentIdCardsModal
        students={[sampleStudent]}
        schoolName="Synthetic Academy"
        settings={sampleSettings}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Student ID Cards (1)")).toBeTruthy();
    expect(screen.getByLabelText("Export format")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Download$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Print Cards/i })).toBeTruthy();
    expect(screen.getByText(/Emerald House/i)).toBeTruthy();
    expect(screen.getByText(/\+919000000333/)).toBeTruthy();
  });
});
