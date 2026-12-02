// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DocumentsCertificatesWorkspace } from "@/modules/documents/components/documents-certificates-workspace";
import type { DocumentsWorkspaceSnapshot } from "@/modules/documents/types";

function buildWorkspace(overrides?: Partial<DocumentsWorkspaceSnapshot>): DocumentsWorkspaceSnapshot {
  return {
    schoolId: "sch-1",
    schoolName: "Heritage Academy",
    schoolSlug: "heritage",
    canManageDocuments: true,
    canIssueCertificates: true,
    viewerRole: "SCHOOL_ADMIN",
    summary: {
      totalDocuments: 2,
      studentDocumentsCount: 1,
      teacherDocumentsCount: 1,
      verifiedDocumentsCount: 1,
      totalCertificatesIssued: 1,
      bonafideCount: 1,
      characterCount: 0,
      transferCount: 0,
    },
    documents: [
      {
        id: "doc-stu-1",
        schoolId: "sch-1",
        ownerType: "STUDENT",
        ownerId: "stu-1",
        ownerName: "Aarav Mehta",
        ownerCode: "ADM-2026-001",
        ownerSubLabel: "Class VIII - A",
        documentTitle: "Aarav Birth Certificate",
        category: "BIRTH_CERTIFICATE",
        storageKey: "sch-1/documents/abc/birth.pdf",
        fileName: "birth.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 24576,
        externalUrl: null,
        verificationStatus: "PENDING",
        verifiedByName: null,
        verifiedAt: null,
        remarks: null,
        uploadedByUserId: "adm-1",
        uploadedByName: "Principal",
        uploadedAt: "2026-12-01T10:00:00.000Z",
        updatedAt: "2026-12-01T10:00:00.000Z",
        downloadCount: 0,
      },
      {
        id: "doc-tch-1",
        schoolId: "sch-1",
        ownerType: "TEACHER",
        ownerId: "tch-1",
        ownerName: "Mrs. Kavita Nair",
        ownerCode: "EMP-101",
        ownerSubLabel: "Mathematics",
        documentTitle: "MSc Qualification Degree",
        category: "DEGREE_QUALIFICATION",
        storageKey: "sch-1/documents/def/degree.pdf",
        fileName: "degree.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 40960,
        externalUrl: null,
        verificationStatus: "VERIFIED",
        verifiedByName: "Principal",
        verifiedAt: "2026-12-01T11:00:00.000Z",
        remarks: "Checked original",
        uploadedByUserId: "adm-1",
        uploadedByName: "Principal",
        uploadedAt: "2026-12-01T09:00:00.000Z",
        updatedAt: "2026-12-01T11:00:00.000Z",
        downloadCount: 2,
      },
    ],
    templates: [
      {
        type: "BONAFIDE",
        title: "Bonafide Student Certificate",
        headerLine: "To Whomsoever It May Concern",
        bodyTemplate: "This certifies {{studentName}} ({{admissionNumber}}) at {{schoolName}}.",
        signatoryName: "Principal",
        signatoryTitle: "Head of Institution",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
      {
        type: "CHARACTER",
        title: "Character Certificate",
        headerLine: "To Whomsoever It May Concern",
        bodyTemplate: "Character of {{studentName}} has been {{conductNote}}.",
        signatoryName: "Principal",
        signatoryTitle: "Head of Institution",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
      {
        type: "TRANSFER",
        title: "Transfer Certificate (TC)",
        headerLine: "School Leaving & Transfer Record",
        bodyTemplate: "TC for {{studentName}} leaving on {{leavingDate}}.",
        signatoryName: "Principal",
        signatoryTitle: "Head of Institution",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
    ],
    certificates: [
      {
        id: "cert-1",
        schoolId: "sch-1",
        certificateNumber: "BON-2026-0001",
        certificateType: "BONAFIDE",
        title: "Bonafide Student Certificate",
        headerLine: "To Whomsoever It May Concern",
        studentId: "stu-1",
        studentName: "Aarav Mehta",
        admissionNumber: "ADM-2026-001",
        className: "Class VIII",
        sectionName: "A",
        academicYear: "2026 – 2027",
        guardianName: "Guardian Mehta",
        issueDate: "2026-12-02",
        leavingDate: null,
        reason: "Scholarship application",
        conductNote: "Good and exemplary",
        renderedBody: "This certifies Aarav Mehta (ADM-2026-001) at Heritage Academy.",
        signatoryName: "Principal",
        signatoryTitle: "Head of Institution",
        status: "ISSUED",
        revokeReason: null,
        issuedByUserId: "adm-1",
        issuedByName: "Principal",
        createdAt: "2026-12-02T09:00:00.000Z",
        updatedAt: "2026-12-02T09:00:00.000Z",
      },
    ],
    studentOptions: [
      {
        id: "stu-1",
        studentName: "Aarav Mehta",
        admissionNumber: "ADM-2026-001",
        className: "Class VIII",
        sectionName: "A",
      },
    ],
    teacherOptions: [
      {
        id: "tch-1",
        fullName: "Mrs. Kavita Nair",
        employeeCode: "EMP-101",
        department: "Mathematics",
      },
    ],
    ...overrides,
  };
}

describe("Documents & Certificates Micro-Structure UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders dual light/dark cards, repository filter & document verify action", async () => {
    const initial = buildWorkspace();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        workspace: {
          ...initial,
          summary: { ...initial.summary, verifiedDocumentsCount: 2 },
          documents: initial.documents.map((d) =>
            d.id === "doc-stu-1" ? { ...d, verificationStatus: "VERIFIED" as const } : d,
          ),
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(
      <DocumentsCertificatesWorkspace initialWorkspace={initial} planTier="ESSENTIAL" />,
    );

    expect(screen.getByText("Documents & Certificates – Core")).toBeTruthy();
    expect(container.querySelector(".dark\\:bg-\\[\\#141731\\]\\/95")).toBeTruthy();
    expect(container.querySelector(".dark\\:text-\\[\\#F3F5FF\\]")).toBeTruthy();

    expect(screen.getByText("Aarav Birth Certificate")).toBeTruthy();
    expect(screen.getByText("MSc Qualification Degree")).toBeTruthy();

    // Filter to TEACHER only
    fireEvent.change(screen.getByLabelText("Filter documents by owner"), {
      target: { value: "TEACHER" },
    });
    expect(screen.queryByText("Aarav Birth Certificate")).toBeNull();
    expect(screen.getByText("MSc Qualification Degree")).toBeTruthy();

    // Filter back to ALL and verify PENDING student doc
    fireEvent.change(screen.getByLabelText("Filter documents by owner"), {
      target: { value: "ALL" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/school/documents",
        expect.objectContaining({ method: "POST" }),
      );
    });
    const callBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}"));
    expect(callBody).toMatchObject({
      action: "VERIFY_DOCUMENT",
      documentId: "doc-stu-1",
      verificationStatus: "VERIFIED",
    });
  });

  it("switches to Generate Certificate, Certificate Templates, and Certificate History tabs and executes actions", async () => {
    const initial = buildWorkspace();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, workspace: initial }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<DocumentsCertificatesWorkspace initialWorkspace={initial} planTier="ESSENTIAL" />);

    const getPostCalls = () =>
      fetchMock.mock.calls.filter(
        ([url, init]) => url === "/api/school/documents" && init?.method === "POST",
      );

    // 1. Generate Transfer Certificate
    fireEvent.click(screen.getByRole("tab", { name: "Generate Certificate" }));
    fireEvent.change(screen.getByLabelText("Certificate Type"), {
      target: { value: "TRANSFER" },
    });
    fireEvent.change(screen.getByLabelText("Leaving Date (TC)"), {
      target: { value: "2026-12-20" },
    });
    fireEvent.change(screen.getByLabelText("Purpose / Reason"), {
      target: { value: "Family transfer" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Generate Official Certificate" }));

    await waitFor(() => expect(getPostCalls()).toHaveLength(1));
    const genBody = JSON.parse(String(getPostCalls()[0]?.[1]?.body ?? "{}"));
    expect(genBody).toMatchObject({
      action: "GENERATE_CERTIFICATE",
      certificateType: "TRANSFER",
      studentId: "stu-1",
      leavingDate: "2026-12-20",
      reason: "Family transfer",
    });

    // 2. Customize Template
    fireEvent.click(screen.getByRole("tab", { name: "Certificate Templates" }));
    fireEvent.change(screen.getByLabelText("Template Title"), {
      target: { value: "Updated Bonafide Certificate" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Template" }));

    await waitFor(() => expect(getPostCalls()).toHaveLength(2));
    const tplBody = JSON.parse(String(getPostCalls()[1]?.[1]?.body ?? "{}"));
    expect(tplBody).toMatchObject({
      action: "UPDATE_TEMPLATE",
      type: "BONAFIDE",
      title: "Updated Bonafide Certificate",
    });

    // 3. Certificate History download link & revoke action
    fireEvent.click(screen.getByRole("tab", { name: "Certificate History (1)" }));
    const pdfLink = screen.getByRole("link", { name: "Download PDF" });
    expect(pdfLink.getAttribute("href")).toBe("/api/school/documents/certificates/cert-1/pdf");

    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    await waitFor(() => expect(getPostCalls()).toHaveLength(3));
    const revokeBody = JSON.parse(String(getPostCalls()[2]?.[1]?.body ?? "{}"));
    expect(revokeBody).toMatchObject({
      action: "REVOKE_CERTIFICATE",
      certificateId: "cert-1",
    });
  });
});
