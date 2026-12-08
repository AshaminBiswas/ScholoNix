// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StudyResourcesWorkspace } from "@/modules/resources/components/study-resources-workspace";
import type { StudyResourcesWorkspaceSnapshot } from "@/modules/resources/types";

function buildWorkspace(): StudyResourcesWorkspaceSnapshot {
  return {
    schoolId: "sch-1",
    schoolName: "Sunrise Public School",
    schoolSlug: "sunrise",
    canUpload: true,
    canManageAll: false,
    viewerUserId: "tch-user-1",
    availableClasses: [
      { name: "Class V", sections: ["A", "B"] },
      { name: "Class VI", sections: ["A"] },
    ],
    availableSubjects: ["Science", "Mathematics"],
    summary: {
      totalResources: 2,
      pdfCount: 1,
      notesCount: 1,
      worksheetCount: 0,
      presentationCount: 0,
      folderCount: 1,
      totalDownloads: 14,
    },
    folders: [
      {
        folderKey: "class v::science",
        className: "Class V",
        sectionName: "A",
        subjectName: "Science",
        resourceCount: 2,
        pdfCount: 1,
        notesCount: 1,
        worksheetCount: 0,
        presentationCount: 0,
        latestUploadAt: "2026-12-02T08:00:00.000Z",
      },
    ],
    resources: [
      {
        id: "res-1",
        schoolId: "sch-1",
        title: "Plant Cells PDF Guide",
        description: "Diagram sheet",
        resourceType: "PDF",
        className: "Class V",
        sectionName: "A",
        subjectName: "Science",
        folderName: "Class V · Science",
        storageKey: "sch-1/resources/abc/plant.pdf",
        fileName: "plant.pdf",
        fileExtension: "pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 245760,
        noteContent: null,
        externalUrl: null,
        uploadedByUserId: "tch-user-1",
        uploadedByName: "Prof. Arjun Nair",
        uploadedByRole: "TEACHER",
        status: "ACTIVE",
        downloadCount: 9,
        uploadedAt: "2026-12-02T08:00:00.000Z",
        updatedAt: "2026-12-02T08:00:00.000Z",
      },
      {
        id: "res-2",
        schoolId: "sch-1",
        title: "Chapter 2 Key Notes",
        description: null,
        resourceType: "NOTES",
        className: "Class V",
        sectionName: "ALL",
        subjectName: "Science",
        folderName: "Class V · Science",
        storageKey: null,
        fileName: null,
        fileExtension: "txt",
        mimeType: "text/plain",
        fileSizeBytes: 1200,
        noteContent: "Revision points",
        externalUrl: null,
        uploadedByUserId: "tch-user-1",
        uploadedByName: "Prof. Arjun Nair",
        uploadedByRole: "TEACHER",
        status: "ACTIVE",
        downloadCount: 5,
        uploadedAt: "2026-12-02T07:00:00.000Z",
        updatedAt: "2026-12-02T07:00:00.000Z",
      },
    ],
  };
}

describe("Starter Plan 11: Study Resources Micro-Structure & Light/Dark UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders subject/class folders, drilldown resource list, download links, and Light/Dark classes", () => {
    const { container } = render(
      <StudyResourcesWorkspace initialWorkspace={buildWorkspace()} planTier="Essential" />,
    );

    expect(screen.getByText("Science")).toBeTruthy();
    expect(screen.getByText("2 files")).toBeTruthy();

    // Open folder -> All Files view
    fireEvent.click(screen.getByRole("button", { name: /Science/i }));
    expect(screen.getAllByText("Plant Cells PDF Guide").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Chapter 2 Key Notes").length).toBeGreaterThan(0);

    const dlLinks = screen.getAllByRole("link", { name: /Download/i });
    expect(dlLinks[0]?.getAttribute("href")).toBe("/api/school/resources/res-1/download");

    // Verify dual Light & Dark mode classes
    const html = container.innerHTML;
    expect(html).toContain("dark:bg-[#0F172A]/95");
    expect(html).toContain("dark:text-[#F8FAFC]");
  });

  it("supports uploading study material via multipart upload + metadata submission", async () => {
    const initial = buildWorkspace();
    const fetchMock = vi.spyOn(global, "fetch").mockImplementation(async (url, init) => {
      if (String(url).includes("/api/school/resources/upload")) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            uploaded: {
              storageKey: "sch-1/resources/new/worksheet.pdf",
              fileName: "worksheet.pdf",
              fileExtension: "pdf",
              mimeType: "application/pdf",
              fileSizeBytes: 512,
            },
          }),
        } as Response;
      }
      if (String(url).includes("/api/school/resources") && init?.method === "POST") {
        return {
          ok: true,
          json: async () => ({ success: true, resource: initial.resources[0] }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({ success: true, workspace: initial }),
      } as Response;
    });

    render(<StudyResourcesWorkspace initialWorkspace={initial} planTier="Essential" />);

    fireEvent.click(screen.getByRole("tab", { name: /Upload Material/i }));
    fireEvent.change(screen.getByLabelText("Resource Title"), {
      target: { value: "Force & Motion Worksheet" },
    });
    fireEvent.change(screen.getByLabelText("Resource Type"), {
      target: { value: "WORKSHEET" },
    });
    fireEvent.change(screen.getByLabelText(/Or Direct Study Notes Text/i), {
      target: { value: "Solve exercises 1-10." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Publish Study Material/i }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          (c) =>
            String(c[0]).includes("/api/school/resources") &&
            c[1]?.method === "POST" &&
            String(c[1]?.body ?? "").includes("CREATE_RESOURCE"),
        ),
      ).toBe(true),
    );
  });
});
