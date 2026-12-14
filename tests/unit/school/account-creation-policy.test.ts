import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  PERSONAL_CONTACT_REQUIRED_MESSAGE,
  MINOR_PORTAL_RESTRICTION_MESSAGE,
  hasPersonalStudentContact,
  isClassNineOrAbove,
  isParentOnlyGrade,
  isStudentPortalRestricted,
} from "@/modules/students/minor-policy";
import { ValidationError } from "@/lib/errors";
import { studentRepository } from "@/server/school/student-repository";
import { provisionExistingStudentPortal } from "@/server/school/student-portal-provisioning";
import { teacherService } from "@/server/school/teacher-service";
import { teacherRepository } from "@/server/school/teacher-repository";
import * as emailService from "@/server/notifications/email-service";

describe("Parent, Student & Teacher Account Creation Policy", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("Grade classification (Class IX+ vs below Class IX)", () => {
    it("treats Nursery through Class VIII as parent-only grades", () => {
      for (const grade of [
        "Nursery",
        "LKG",
        "UKG",
        "Class I",
        "Class 5",
        "Class VIII",
        "Grade 8",
        "8",
      ]) {
        expect(isClassNineOrAbove(grade)).toBe(false);
        expect(isParentOnlyGrade(grade)).toBe(true);
        expect(isStudentPortalRestricted({ grade, dateOfBirth: "2008-01-01" })).toBe(true);
      }
    });

    it("treats Class IX through Class XII as eligible for separate student login", () => {
      for (const grade of [
        "Class IX",
        "IX",
        "9",
        "Grade 9",
        "Class X",
        "10",
        "Class XI",
        "11",
        "Class XII",
        "12",
      ]) {
        expect(isClassNineOrAbove(grade)).toBe(true);
        expect(isParentOnlyGrade(grade)).toBe(false);
        expect(isStudentPortalRestricted({ grade, dateOfBirth: "2012-05-10" })).toBe(false);
      }
    });
  });

  describe("Personal contact verification for Class IX+ students", () => {
    it("requires both a personal email and personal phone distinct from guardian", () => {
      expect(
        hasPersonalStudentContact({
          studentEmail: "student9@example.com",
          studentPhone: "+919876543210",
          guardianEmail: "parent@example.com",
          guardianPhone: "+919111111111",
        }),
      ).toBe(true);

      // Missing email or phone
      expect(
        hasPersonalStudentContact({
          studentEmail: "",
          studentPhone: "+919876543210",
          guardianEmail: "parent@example.com",
          guardianPhone: "+919111111111",
        }),
      ).toBe(false);
      expect(
        hasPersonalStudentContact({
          studentEmail: "student9@example.com",
          studentPhone: null,
          guardianEmail: "parent@example.com",
          guardianPhone: "+919111111111",
        }),
      ).toBe(false);

      // Shared with guardian email or phone
      expect(
        hasPersonalStudentContact({
          studentEmail: "parent@example.com",
          studentPhone: "+919876543210",
          guardianEmail: "parent@example.com",
          guardianPhone: "+919111111111",
        }),
      ).toBe(false);
      expect(
        hasPersonalStudentContact({
          studentEmail: "student9@example.com",
          studentPhone: "+91 91111-11111",
          guardianEmail: "parent@example.com",
          guardianPhone: "+919111111111",
        }),
      ).toBe(false);
    });
  });

  describe("provisionExistingStudentPortal enforcement", () => {
    it("creates only parent account for Class VIII even if student contact is provided", async () => {
      vi.spyOn(studentRepository, "getStudentById").mockResolvedValue({
        id: "stu-8",
        schoolId: "sc_test_1",
        studentName: "Aarav Class 8",
        dateOfBirth: "2012-01-01",
        currentGrade: "Class VIII",
        phone: "+919800000001",
        email: "aarav8@example.com",
        guardianName: "Parent Eight",
        guardianPhone: "+919800000002",
        guardianEmail: "parent8@example.com",
        userId: null,
      } as Awaited<ReturnType<typeof studentRepository.getStudentById>>);

      const res = await provisionExistingStudentPortal("sc_test_1", "stu-8", {
        target: "BOTH",
      });

      expect(res.createdParentAccount).toBe(true);
      expect(res.createdStudentAccount).toBe(false);
      expect(res.studentPortalSkippedReason).toBe(MINOR_PORTAL_RESTRICTION_MESSAGE);
    });

    it("creates only parent account for Class IX without personal email & phone", async () => {
      vi.spyOn(studentRepository, "getStudentById").mockResolvedValue({
        id: "stu-9a",
        schoolId: "sc_test_1",
        studentName: "Riya Class 9",
        dateOfBirth: "2011-01-01",
        currentGrade: "Class IX",
        phone: null,
        email: null,
        guardianName: "Parent Nine",
        guardianPhone: "+919800000009",
        guardianEmail: "parent9@example.com",
        userId: null,
      } as Awaited<ReturnType<typeof studentRepository.getStudentById>>);

      const res = await provisionExistingStudentPortal("sc_test_1", "stu-9a", {
        target: "BOTH",
      });

      expect(res.createdParentAccount).toBe(true);
      expect(res.createdStudentAccount).toBe(false);
      expect(res.studentPortalSkippedReason).toBe(PERSONAL_CONTACT_REQUIRED_MESSAGE);

      await expect(
        provisionExistingStudentPortal("sc_test_1", "stu-9a", { target: "STUDENT" }),
      ).rejects.toThrow(ValidationError);
    });

    it("creates both parent and student accounts for Class IX with distinct personal email & phone", async () => {
      vi.spyOn(studentRepository, "getStudentById").mockResolvedValue({
        id: "stu-9b",
        schoolId: "sc_test_1",
        studentName: "Kabir Class 9",
        dateOfBirth: "2011-01-01",
        currentGrade: "Class IX",
        phone: "+919800000099",
        email: "kabir9@example.com",
        guardianName: "Parent Kabir",
        guardianPhone: "+919800000010",
        guardianEmail: "parent.kabir@example.com",
        userId: null,
      } as Awaited<ReturnType<typeof studentRepository.getStudentById>>);

      const emailSpy = vi
        .spyOn(emailService, "sendTransactionalEmail")
        .mockResolvedValue({ success: true, messageId: "msg-9b", simulated: true });

      const res = await provisionExistingStudentPortal("sc_test_1", "stu-9b", {
        target: "BOTH",
      });

      expect(res.createdParentAccount).toBe(true);
      expect(res.createdStudentAccount).toBe(true);
      expect(res.studentPortalSkippedReason).toBeNull();
      expect(res.emailedParent).toBe(true);
      expect(res.emailedStudent).toBe(true);
      expect(emailSpy).toHaveBeenCalledTimes(2);
      expect(emailSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "parent.kabir@example.com",
          text: expect.stringContaining("User ID / Login: parent.kabir@example.com"),
        }),
      );
      expect(emailSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "kabir9@example.com",
          text: expect.stringContaining("Password: "),
        }),
      );
    });
  });

  describe("Teacher separate school-linked app account provisioning", () => {
    it("auto-provisions a school-linked portal account for every created teacher", async () => {
      vi.spyOn(teacherRepository, "createTeacher").mockResolvedValue({
        id: "tch-1",
        schoolId: "sc_test_1",
        name: "Ms. Anita Sharma",
        phone: "+919811112222",
        email: "anita@testschool.edu",
      } as never);
      const portalSpy = vi
        .spyOn(teacherRepository, "updatePortalAccess")
        .mockResolvedValue({
          id: "tch-1",
          schoolId: "sc_test_1",
          portalStatus: "ACTIVE",
        } as never);

      const result = await teacherService.createTeacher(
        {
          userId: "usr-admin",
          userName: "Admin",
          role: "SCHOOL_ADMIN",
          schoolId: "sc_test_1",
          schoolSlug: "test-school",
          schoolName: "Test School",
        },
        {
          name: "Ms. Anita Sharma",
          phone: "+919811112222",
          email: "anita@testschool.edu",
          designation: "PGT Mathematics",
        } as never,
      );

      expect(result.id).toBe("tch-1");
      expect(portalSpy).toHaveBeenCalledWith(
        "sc_test_1",
        "tch-1",
        "ACTIVATE",
        expect.objectContaining({ password: expect.any(String) }),
      );
    });
  });
});
