import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { portalService } from "@/server/school/portal-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { sessionService } from "@/server/auth/session-service";

import { STUDENT_MARK_STATUSES } from "@/modules/attendance/schemas";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const portalActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_HELPDESK_REQUEST"),
    studentId: z.string().trim().optional().nullable(),
    category: z.enum(["ATTENDANCE", "EXAMS", "FEES", "TIMETABLE", "TRANSPORT", "GENERAL"]),
    subject: z.string().trim().min(3, "Subject must be at least 3 characters.").max(120),
    message: z.string().trim().min(5, "Message must be at least 5 characters.").max(1000),
  }),
  z.object({
    action: z.literal("MARK_NOTIFICATION_READ"),
    notificationId: z.string().trim().optional().nullable(),
  }),
  z.object({
    action: z.literal("UPDATE_HELPDESK_STATUS"),
    requestId: z.string().trim().min(1),
    status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED"]),
    replyNote: z.string().trim().max(500).optional().nullable(),
  }),
  z.object({
    action: z.literal("MARK_CLASS_ATTENDANCE"),
    attendanceDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().max(120).optional(),
    overrideHoliday: z.boolean().optional(),
    correctionReason: z.string().trim().max(400).optional().nullable(),
    entries: z
      .array(
        z.object({
          studentId: z.string().uuid(),
          status: z.enum(STUDENT_MARK_STATUSES),
          remarks: z.string().trim().max(255).optional().nullable(),
        }),
      )
      .min(1)
      .max(300),
  }),
  z.object({
    action: z.literal("SAVE_EXAM_MARKS"),
    examId: z.string().trim().min(1),
    paperId: z.string().trim().min(1),
    reason: z.string().trim().max(240).optional().nullable(),
    entries: z
      .array(
        z.object({
          studentId: z.string().trim().min(1),
          marksObtained: z.number().finite().min(0).nullable(),
          isAbsent: z.boolean().default(false),
          remarks: z.string().trim().max(240).optional().nullable(),
        }),
      )
      .min(1)
      .max(300),
  }),
  z.object({
    action: z.literal("SUBMIT_LEAVE_REQUEST"),
    teacherId: z.string().trim().optional().nullable(),
    academicYear: z.string().trim().max(32).optional().nullable(),
    leaveType: z.enum(["CASUAL", "SICK", "MEDICAL", "EARNED", "PERSONAL", "DUTY", "UNPAID"]),
    durationMode: z.enum(["FULL", "HALF"]).optional().default("FULL"),
    halfDaySession: z.enum(["FIRST_HALF", "SECOND_HALF"]).optional().nullable(),
    fromDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    toDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    reason: z.string().trim().min(5, "Please explain the leave reason (min 5 chars).").max(800),
    contactNumber: z.string().trim().max(32).optional().nullable(),
    alternateContact: z.string().trim().max(32).optional().nullable(),
    saveAsDraft: z.boolean().optional().default(false),
    attachments: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(120),
          fileName: z.string().trim().min(1).max(180),
          fileSizeBytes: z.number().int().min(0).max(20_000_000).default(0),
          mimeType: z.string().trim().max(120).optional().nullable(),
          storageKey: z.string().trim().max(400).optional().nullable(),
          storageProvider: z.string().trim().max(32).optional().nullable(),
        }),
      )
      .max(5)
      .optional()
      .default([]),
  }),
  z.object({
    action: z.literal("UPDATE_LEAVE_REQUEST"),
    requestId: z.string().trim().min(1),
    leaveType: z.enum(["CASUAL", "SICK", "MEDICAL", "EARNED", "PERSONAL", "DUTY", "UNPAID"]).optional(),
    durationMode: z.enum(["FULL", "HALF"]).optional(),
    halfDaySession: z.enum(["FIRST_HALF", "SECOND_HALF"]).optional().nullable(),
    fromDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional(),
    toDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional(),
    reason: z.string().trim().min(5).max(800).optional(),
    contactNumber: z.string().trim().max(32).optional().nullable(),
    alternateContact: z.string().trim().max(32).optional().nullable(),
    saveAsDraft: z.boolean().optional(),
    attachments: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(120),
          fileName: z.string().trim().min(1).max(180),
          fileSizeBytes: z.number().int().min(0).max(20_000_000).default(0),
          mimeType: z.string().trim().max(120).optional().nullable(),
          storageKey: z.string().trim().max(400).optional().nullable(),
          storageProvider: z.string().trim().max(32).optional().nullable(),
        }),
      )
      .max(5)
      .optional(),
  }),
  z.object({
    action: z.literal("WITHDRAW_LEAVE_REQUEST"),
    requestId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("REQUEST_LEAVE_CANCELLATION"),
    requestId: z.string().trim().min(1),
    reason: z.string().trim().min(3, "Provide a cancellation reason.").max(500),
  }),
  z.object({
    action: z.literal("REVIEW_LEAVE_REQUEST"),
    requestId: z.string().trim().min(1),
    status: z.enum(["APPROVED", "REJECTED", "CANCELLED"]),
    reviewerNote: z.string().trim().max(400).optional().nullable(),
    substituteTeacherName: z.string().trim().max(120).optional().nullable(),
  }),
  z.object({
    action: z.literal("UPDATE_LEAVE_POLICY"),
    academicYear: z.string().trim().max(32).optional(),
    minNoticeHours: z.number().int().min(0).max(720).optional(),
    maxConsecutiveDays: z.number().int().min(1).max(90).optional(),
    retrospectiveMedicalDays: z.number().int().min(0).max(30).optional(),
    reportingAuthority: z.string().trim().max(120).optional(),
    finalApprover: z.string().trim().max(120).optional(),
    expectedTurnaround: z.string().trim().max(80).optional(),
    emergencyNote: z.string().trim().max(500).optional(),
    categories: z
      .array(
        z.object({
          leaveType: z.enum(["CASUAL", "SICK", "MEDICAL", "EARNED", "PERSONAL", "DUTY", "UNPAID"]),
          label: z.string().trim().min(2).max(80),
          annualQuota: z.number().int().min(0).max(120),
          allowHalfDay: z.boolean(),
          requiresDocumentAfterDays: z.number().int().min(0).max(30).nullable(),
          carryForwardMax: z.number().int().min(0).max(60),
          description: z.string().trim().max(300),
        }),
      )
      .max(10)
      .optional(),
  }),
  z.object({
    action: z.literal("SUBMIT_STUDENT_LEAVE_REQUEST"),
    studentId: z.string().trim().optional().nullable(),
    leaveType: z.string().trim().min(2).max(60),
    startDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    endDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    reason: z.string().trim().min(5, "Please explain the leave reason (min 5 chars).").max(250),
    attachmentName: z.string().trim().max(180).optional().nullable(),
    attachmentMimeType: z.string().trim().max(120).optional().nullable(),
    attachmentSizeBytes: z.number().int().min(0).max(5 * 1024 * 1024).optional().nullable(),
    attachmentDataUrl: z.string().max(2_500_000).optional().nullable(),
  }),
  z.object({
    action: z.literal("CANCEL_STUDENT_LEAVE_REQUEST"),
    requestId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("REVIEW_STUDENT_LEAVE_REQUEST"),
    requestId: z.string().trim().min(1),
    status: z.enum(["APPROVED", "REJECTED"]),
    reviewerNote: z.string().trim().max(400).optional().nullable(),
  }),
  z.object({
    action: z.literal("ASSIGN_CLASS_HOMEWORK"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subject: z.string().trim().min(1).max(100),
    title: z.string().trim().min(2).max(240),
    assignedOn: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional(),
    dueDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    remarks: z.string().trim().max(240).optional().nullable(),
    instructions: z.string().trim().max(4000).optional().nullable(),
    submissionType: z.enum(["FILE", "LINK", "TEXT"]).optional().default("FILE"),
    targetMode: z.enum(["ALL", "SELECTED"]).optional().default("ALL"),
    targetStudentIds: z.array(z.string().uuid()).max(300).optional().default([]),
    attachments: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(260),
          name: z.string().trim().min(1).max(200),
          mimeType: z.string().trim().max(120).optional().nullable(),
          sizeBytes: z.number().int().min(0).max(10 * 1024 * 1024).optional().nullable(),
          sizeLabel: z.string().trim().max(40).optional().nullable(),
          storageKey: z.string().trim().max(300).optional().nullable(),
          externalUrl: z.string().trim().max(500).optional().nullable(),
        }),
      )
      .max(5)
      .optional()
      .default([]),
    draftId: z.string().trim().max(120).optional().nullable(),
  }),
  z.object({
    action: z.literal("SAVE_HOMEWORK_DRAFT"),
    id: z.string().trim().max(120).optional().nullable(),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subject: z.string().trim().max(100).default(""),
    title: z.string().trim().max(240).default(""),
    instructions: z.string().max(4000).default(""),
    assignedOn: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    dueDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    submissionType: z.enum(["FILE", "LINK", "TEXT"]).default("FILE"),
    targetMode: z.enum(["ALL", "SELECTED"]).default("ALL"),
    targetStudentIds: z.array(z.string().uuid()).max(300).default([]),
    attachments: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(260),
          name: z.string().trim().min(1).max(200),
          mimeType: z.string().trim().max(120).optional().nullable(),
          sizeBytes: z.number().int().min(0).max(10 * 1024 * 1024).optional().nullable(),
          sizeLabel: z.string().trim().max(40).optional().nullable(),
          storageKey: z.string().trim().max(300).optional().nullable(),
          externalUrl: z.string().trim().max(500).optional().nullable(),
        }),
      )
      .max(5)
      .default([]),
  }),
  z.object({
    action: z.literal("DELETE_HOMEWORK_DRAFT"),
    draftId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("SEND_HOMEWORK_REMINDER"),
    homeworkId: z.string().uuid(),
    studentId: z.string().uuid(),
    homeworkTitle: z.string().trim().min(1).max(240),
    message: z.string().trim().max(500).optional().nullable(),
  }),
  z.object({
    action: z.literal("SAVE_HOMEWORK_SETTINGS"),
    creationPermission: z.boolean(),
    editAssigned: z.boolean(),
    cutoffTime: z.string().trim().regex(/^\d{2}:\d{2}$/, "Use HH:MM"),
    autoLock: z.boolean(),
    allowedSubmissionTypes: z.array(z.enum(["FILE", "LINK", "TEXT"])).min(1).max(3),
    allowedFileTypes: z.array(z.string().trim().min(1).max(16)).min(1).max(10),
    maxFileSizeMb: z.number().int().min(1).max(100),
    maxFilesPerSubmission: z.number().int().min(1).max(20),
    assignNotify: z.boolean(),
    submitNotify: z.boolean(),
    reminderLead: z.string().trim().min(2).max(60),
  }),
  z.object({
    action: z.literal("UPDATE_HOMEWORK_SUBMISSION_STATUS"),
    homeworkIds: z.array(z.string().uuid()).min(1).max(300),
    status: z.enum(["PENDING", "SUBMITTED"]),
    remarks: z.string().trim().max(240).optional().nullable(),
  }),
  z.object({
    action: z.literal("DELETE_CLASS_HOMEWORK"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subject: z.string().trim().min(1).max(100),
    title: z.string().trim().min(1).max(240),
    assignedOn: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    dueDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
  }),
  z.object({
    action: z.literal("ADD_STUDENT_REMARK"),
    studentId: z.string().uuid(),
    kind: z.enum(["REMARK", "TASK", "ACHIEVEMENT"]).default("REMARK"),
    title: z.string().trim().max(120).optional().nullable(),
    body: z.string().trim().min(3).max(800),
  }),
  z.object({
    action: z.literal("UPDATE_STUDENT_PERMITTED_FIELDS"),
    studentId: z.string().uuid(),
    rollNumber: z.string().trim().max(30).optional().nullable(),
    status: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]).optional(),
  }),
  z.object({
    action: z.literal("LOG_DAILY_CLASS"),
    sessionDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    periodNumber: z.number().int().min(1).max(15),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().min(1).max(100),
    topicTaught: z.string().trim().min(2).max(240),
    summary: z.string().trim().max(1000).optional().nullable(),
    homeworkNote: z.string().trim().max(400).optional().nullable(),
  }),
  z.object({
    action: z.literal("SAVE_MOCK_EXAM"),
    id: z.string().trim().optional().nullable(),
    title: z.string().trim().min(2).max(160),
    examType: z.string().trim().max(60).optional().nullable(),
    academicSession: z.string().trim().max(40).optional().nullable(),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("ALL"),
    subjectName: z.string().trim().min(1).max(100),
    scheduledDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    startTime: z.string().trim().max(16).optional().nullable(),
    endTime: z.string().trim().max(16).optional().nullable(),
    venue: z.string().trim().max(120).optional().nullable(),
    durationMinutes: z.number().int().min(5).max(360).default(45),
    examMode: z.enum(["Offline", "Online", "Hybrid"]).optional().nullable(),
    totalMarks: z.number().finite().positive().max(1000),
    passingMarks: z.number().finite().min(0).max(1000),
    gradingSystem: z.string().trim().max(40).optional().nullable(),
    shuffleQuestions: z.boolean().optional(),
    showResultsToStudents: z.boolean().optional(),
    addToExamSchedule: z.boolean().optional(),
    showInstructionsBeforeStart: z.boolean().optional(),
    allowAttachments: z.boolean().optional(),
    preventSwitching: z.boolean().optional(),
    instructionDisplayTime: z.string().trim().max(40).optional().nullable(),
    examLanguage: z.string().trim().max(40).optional().nullable(),
    additionalGuidelines: z.string().trim().max(400).optional().nullable(),
    instructions: z.string().trim().max(1500).optional().nullable(),
    status: z.enum(["DRAFT", "PUBLISHED", "COMPLETED"]).default("PUBLISHED"),
    questions: z
      .array(
        z.object({
          id: z.string().trim().optional(),
          prompt: z.string().trim().min(2).max(600),
          questionType: z
            .enum(["MCQ", "SHORT", "LONG", "NUMERICAL", "TRUE_FALSE", "FILL_BLANK"])
            .default("MCQ"),
          marks: z.number().finite().positive().max(200),
          options: z.array(z.string().trim().max(240)).max(6).optional(),
          correctAnswer: z.string().trim().max(400).optional().nullable(),
        }),
      )
      .max(100)
      .default([]),
  }),
  z.object({
    action: z.literal("DELETE_MOCK_EXAM"),
    mockExamId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("SAVE_MOCK_EXAM_MARKS"),
    mockExamId: z.string().trim().min(1),
    entries: z
      .array(
        z.object({
          studentId: z.string().trim().min(1),
          marksObtained: z.number().finite().min(0).nullable(),
          isAbsent: z.boolean().default(false),
          remarks: z.string().trim().max(240).optional().nullable(),
        }),
      )
      .min(1)
      .max(300),
  }),
  z.object({
    action: z.literal("SAVE_QUESTION_PAPER"),
    id: z.string().trim().optional().nullable(),
    examId: z.string().trim().optional().nullable(),
    paperId: z.string().trim().optional().nullable(),
    title: z.string().trim().min(2).max(160),
    term: z.string().trim().min(1).max(64),
    academicYear: z.string().trim().min(4).max(32).default("2026 – 2027"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("ALL"),
    subjectName: z.string().trim().min(1).max(100),
    durationMinutes: z.number().int().min(15).max(360).default(180),
    maxMarks: z.number().finite().positive().max(1000),
    instructions: z.string().trim().max(1500).optional().nullable(),
    status: z.enum(["DRAFT", "FINALIZED"]).default("FINALIZED"),
    setType: z
      .enum(["Practice Set", "Mock Test", "Assignment", "Revision Set"])
      .optional()
      .nullable(),
    sections: z
      .array(
        z.object({
          id: z.string().trim().optional(),
          title: z.string().trim().min(1).max(120),
          instructions: z.string().trim().max(400).optional().nullable(),
          questions: z
            .array(
              z.object({
                id: z.string().trim().optional(),
                sourceQuestionBankId: z.string().trim().optional().nullable(),
                prompt: z.string().trim().min(2).max(800),
                questionType: z
                  .enum(["MCQ", "SHORT", "LONG", "NUMERICAL", "TRUE_FALSE", "FILL_BLANK"])
                  .default("SHORT"),
                marks: z.number().finite().positive().max(200),
                options: z.array(z.string().trim().max(240)).max(6).optional(),
                answerKey: z.string().trim().max(600).optional().nullable(),
              }),
            )
            .min(1)
            .max(100),
        }),
      )
      .min(1)
      .max(12),
  }),
  z.object({
    action: z.literal("DELETE_QUESTION_PAPER"),
    questionPaperId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("SAVE_QUESTION_BANK_ITEM"),
    id: z.string().trim().optional().nullable(),
    prompt: z.string().trim().min(2).max(800),
    questionType: z
      .enum(["MCQ", "SHORT", "LONG", "NUMERICAL", "TRUE_FALSE", "FILL_BLANK"])
      .default("MCQ"),
    difficulty: z.enum(["Easy", "Medium", "Hard"]).default("Easy"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().min(1).max(100),
    marks: z.number().finite().positive().max(200).default(5),
    options: z.array(z.string().trim().max(240)).max(6).optional(),
    singleCorrect: z.boolean().optional(),
    correctOptionIndices: z.array(z.number().int().min(0).max(5)).max(6).optional(),
    answerKey: z.string().trim().max(1000).optional().nullable(),
    explanation: z.string().trim().max(1000).optional().nullable(),
    imageDataUrl: z.string().trim().max(800_000).optional().nullable(),
    explanationImageDataUrl: z.string().trim().max(800_000).optional().nullable(),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
    category: z.enum(["mine", "shared", "archived"]).default("mine"),
    isFavorite: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("DELETE_QUESTION_BANK_ITEM"),
    questionId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("BULK_QUESTION_BANK_ACTION"),
    questionIds: z.array(z.string().trim().min(1)).min(1).max(100),
    operation: z.enum(["ARCHIVE", "RESTORE", "DELETE", "FAVORITE", "UNFAVORITE"]),
  }),
  z.object({
    action: z.literal("SAVE_EXAM_SCHEDULE"),
    examId: z.string().trim().optional().nullable(),
    paperId: z.string().trim().optional().nullable(),
    examName: z.string().trim().min(2).max(120),
    examType: z.enum(["Written", "Unit Test", "Practical", "Oral / Viva"]).default("Written"),
    academicYear: z.string().trim().min(4).max(32).default("2026 – 2027"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    instructions: z.string().trim().max(400).optional().nullable(),
    targetStatus: z.enum(["DRAFT", "PUBLISHED", "COMPLETED"]).default("PUBLISHED"),
    papers: z
      .array(
        z.object({
          id: z.string().trim().optional().nullable(),
          subjectName: z.string().trim().min(1).max(80),
          examDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
          startTime: z.string().trim().regex(/^\d{2}:\d{2}$/),
          endTime: z.string().trim().regex(/^\d{2}:\d{2}$/),
          roomName: z.string().trim().min(1).max(64),
          maxMarks: z.number().finite().positive().max(500),
          passingMarks: z.number().finite().positive().max(500),
        }),
      )
      .min(1)
      .max(25),
  }),
  z.object({
    action: z.literal("DELETE_EXAM_SCHEDULE"),
    examId: z.string().trim().min(1),
    paperId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("SAVE_LESSON_PLAN"),
    id: z.string().trim().optional().nullable(),
    academicYear: z.string().trim().min(4).max(32).default("2026-2027"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().min(1).max(100),
    chapter: z.string().trim().min(1).max(160),
    topicTitle: z.string().trim().min(2).max(220),
    plannedDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
    periodsCount: z.number().int().min(1).max(10).default(1),
    teachingMethod: z.string().trim().min(2).max(120).default("Interactive Lecture & Guided Practice"),
    objectives: z.array(z.string().trim().max(300)).max(20).default([]),
    resources: z.string().trim().max(500).optional().nullable(),
    timeline: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(120),
          durationMins: z.number().int().min(5).max(180),
        }),
      )
      .max(12)
      .default([]),
    status: z.enum(["DRAFT", "PENDING", "IN_PROGRESS", "COMPLETED"]).default("PENDING"),
    templateKey: z.string().trim().max(60).optional().nullable(),
  }),
  z.object({
    action: z.literal("UPDATE_LESSON_PLAN_STATUS"),
    planId: z.string().trim().min(1),
    status: z.enum(["DRAFT", "PENDING", "IN_PROGRESS", "COMPLETED"]),
  }),
  z.object({
    action: z.literal("DELETE_LESSON_PLAN"),
    planId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("SAVE_SYLLABUS_UNIT"),
    id: z.string().trim().optional().nullable(),
    academicYear: z.string().trim().min(4).max(32).default("2026-2027"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().min(1).max(100),
    subjectCode: z.string().trim().max(40).optional().nullable(),
    unitTitle: z.string().trim().min(2).max(180),
    targetDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional().nullable(),
    topics: z
      .array(
        z.object({
          id: z.string().trim().optional(),
          title: z.string().trim().min(1).max(180),
          periods: z.number().int().min(1).max(40).default(2),
          status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED"]).optional(),
        }),
      )
      .min(1)
      .max(40),
  }),
  z.object({
    action: z.literal("UPDATE_SYLLABUS_TOPIC_STATUS"),
    unitId: z.string().trim().min(1),
    topicId: z.string().trim().min(1),
    status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED"]),
  }),
  z.object({
    action: z.literal("UPDATE_SYLLABUS_UNIT_DATES"),
    updates: z
      .array(
        z.object({
          unitId: z.string().trim().min(1),
          targetDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").nullable(),
        }),
      )
      .min(1)
      .max(50),
  }),
  z.object({
    action: z.literal("DELETE_SYLLABUS_UNIT"),
    unitId: z.string().trim().min(1),
  }),
]);

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ portal: string }> },
) {
  try {
    const { portal } = await context.params;
    const normalized = portal.trim().toLowerCase();

    if (normalized === "entitlements") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
      });
      if ("response" in resolved) return resolved.response;
      const entitlements = await entitlementService.getEffectiveEntitlementsForSchool(
        resolved.ctx.schoolId,
      );
      return NextResponse.json({ success: true, entitlements });
    }

    if (normalized === "student") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalStudent",
        allowedPortals: ["student", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const studentId = url.searchParams.get("studentId");

      const data = await portalService.getStudentPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        studentId,
      );
      return NextResponse.json({ success: true, data });
    }

    if (normalized === "parent") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalParent",
        allowedPortals: ["parent", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const studentId = url.searchParams.get("studentId");

      const data = await portalService.getParentPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        studentId,
      );
      return NextResponse.json({ success: true, data });
    }

    if (normalized === "teacher") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalTeacher",
        allowedPortals: ["teacher", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const teacherId = url.searchParams.get("teacherId");

      const data = await portalService.getTeacherPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        teacherId,
      );
      return NextResponse.json({ success: true, data });
    }

    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: `Unknown portal '${portal}'.` } },
      { status: 404 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ portal: string }> },
) {
  try {
    const { portal } = await context.params;
    const normalized = portal.trim().toLowerCase();
    if (normalized !== "student" && normalized !== "parent" && normalized !== "teacher") {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: `Actions not supported for portal '${portal}'.` } },
        { status: 404 },
      );
    }

    const body = await req.json();
    const parsed = portalActionSchema.parse(body);

    const requiredModule =
      normalized === "student"
        ? "portalStudent"
        : normalized === "parent"
          ? "portalParent"
          : "portalTeacher";

    const isAdminOnlyAction =
      parsed.action === "UPDATE_HELPDESK_STATUS" ||
      parsed.action === "REVIEW_LEAVE_REQUEST" ||
      parsed.action === "UPDATE_LEAVE_POLICY";
    const isReviewerAction = parsed.action === "REVIEW_STUDENT_LEAVE_REQUEST";

    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: isReviewerAction ? undefined : requiredModule,
      allowedPortals: isAdminOnlyAction
        ? ["admin"]
        : isReviewerAction
          ? ["admin", "teacher"]
          : [normalized, "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const actor = {
      ...resolved.ctx,
      email: session?.user?.email ?? null,
      phone: session?.user?.phone ?? null,
    };

    if (parsed.action === "CREATE_HELPDESK_REQUEST") {
      const ticket = await portalService.createHelpdeskRequest(actor, {
        studentId: parsed.studentId,
        category: parsed.category,
        subject: parsed.subject,
        message: parsed.message,
      });
      return NextResponse.json({ success: true, ticket }, { status: 201 });
    }

    if (parsed.action === "UPDATE_HELPDESK_STATUS") {
      const ticket = await portalService.updateHelpdeskStatus(actor, {
        requestId: parsed.requestId,
        status: parsed.status,
        replyNote: parsed.replyNote,
      });
      return NextResponse.json({ success: true, ticket });
    }

    if (parsed.action === "MARK_CLASS_ATTENDANCE") {
      const result = await portalService.markTeacherClassAttendance(actor, {
        attendanceDate: parsed.attendanceDate,
        className: parsed.className,
        sectionName: parsed.sectionName,
        subjectName: parsed.subjectName,
        overrideHoliday: parsed.overrideHoliday,
        correctionReason: parsed.correctionReason,
        entries: parsed.entries,
      });
      return NextResponse.json({ success: true, result });
    }

    if (parsed.action === "SAVE_EXAM_MARKS") {
      const result = await portalService.saveTeacherExamMarks(actor, {
        examId: parsed.examId,
        paperId: parsed.paperId,
        reason: parsed.reason,
        entries: parsed.entries,
      });
      return NextResponse.json({ success: true, result });
    }

    if (parsed.action === "SUBMIT_LEAVE_REQUEST") {
      const leaveRequest = await portalService.submitTeacherLeaveRequest(actor, {
        teacherId: parsed.teacherId,
        academicYear: parsed.academicYear,
        leaveType: parsed.leaveType,
        durationMode: parsed.durationMode,
        halfDaySession: parsed.halfDaySession,
        fromDate: parsed.fromDate,
        toDate: parsed.toDate,
        reason: parsed.reason,
        contactNumber: parsed.contactNumber,
        alternateContact: parsed.alternateContact,
        saveAsDraft: parsed.saveAsDraft,
        attachments: parsed.attachments,
      });
      return NextResponse.json({ success: true, leaveRequest }, { status: 201 });
    }

    if (parsed.action === "UPDATE_LEAVE_REQUEST") {
      const leaveRequest = await portalService.updateTeacherLeaveRequest(actor, {
        requestId: parsed.requestId,
        leaveType: parsed.leaveType,
        durationMode: parsed.durationMode,
        halfDaySession: parsed.halfDaySession,
        fromDate: parsed.fromDate,
        toDate: parsed.toDate,
        reason: parsed.reason,
        contactNumber: parsed.contactNumber,
        alternateContact: parsed.alternateContact,
        saveAsDraft: parsed.saveAsDraft,
        attachments: parsed.attachments,
      });
      return NextResponse.json({ success: true, leaveRequest });
    }

    if (parsed.action === "WITHDRAW_LEAVE_REQUEST") {
      const leaveRequest = await portalService.withdrawTeacherLeaveRequest(actor, {
        requestId: parsed.requestId,
      });
      return NextResponse.json({ success: true, leaveRequest });
    }

    if (parsed.action === "REQUEST_LEAVE_CANCELLATION") {
      const leaveRequest = await portalService.requestTeacherLeaveCancellation(actor, {
        requestId: parsed.requestId,
        reason: parsed.reason,
      });
      return NextResponse.json({ success: true, leaveRequest });
    }

    if (parsed.action === "REVIEW_LEAVE_REQUEST") {
      const leaveRequest = await portalService.reviewTeacherLeaveRequest(actor, {
        requestId: parsed.requestId,
        status: parsed.status,
        reviewerNote: parsed.reviewerNote,
        substituteTeacherName: parsed.substituteTeacherName,
      });
      return NextResponse.json({ success: true, leaveRequest });
    }

    if (parsed.action === "UPDATE_LEAVE_POLICY") {
      const leavePolicy = await portalService.updateTeacherLeavePolicy(actor, {
        academicYear: parsed.academicYear,
        minNoticeHours: parsed.minNoticeHours,
        maxConsecutiveDays: parsed.maxConsecutiveDays,
        retrospectiveMedicalDays: parsed.retrospectiveMedicalDays,
        reportingAuthority: parsed.reportingAuthority,
        finalApprover: parsed.finalApprover,
        expectedTurnaround: parsed.expectedTurnaround,
        emergencyNote: parsed.emergencyNote,
        categories: parsed.categories,
      });
      return NextResponse.json({ success: true, leavePolicy });
    }

    if (parsed.action === "SUBMIT_STUDENT_LEAVE_REQUEST") {
      const leaveRequest = await portalService.submitStudentLeaveRequest(actor, {
        studentId: parsed.studentId,
        leaveType: parsed.leaveType,
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        reason: parsed.reason,
        attachmentName: parsed.attachmentName,
        attachmentMimeType: parsed.attachmentMimeType,
        attachmentSizeBytes: parsed.attachmentSizeBytes,
        attachmentDataUrl: parsed.attachmentDataUrl,
      });
      return NextResponse.json({ success: true, leaveRequest }, { status: 201 });
    }

    if (parsed.action === "CANCEL_STUDENT_LEAVE_REQUEST") {
      const leaveRequest = await portalService.cancelStudentLeaveRequest(actor, {
        requestId: parsed.requestId,
      });
      return NextResponse.json({ success: true, leaveRequest });
    }

    if (parsed.action === "REVIEW_STUDENT_LEAVE_REQUEST") {
      const leaveRequest = await portalService.reviewStudentLeaveRequest(actor, {
        requestId: parsed.requestId,
        status: parsed.status,
        reviewerNote: parsed.reviewerNote,
      });
      return NextResponse.json({ success: true, leaveRequest });
    }

    if (parsed.action === "ASSIGN_CLASS_HOMEWORK") {
      const homework = await portalService.assignTeacherClassHomework(actor, {
        className: parsed.className,
        sectionName: parsed.sectionName,
        subject: parsed.subject,
        title: parsed.title,
        assignedOn: parsed.assignedOn,
        dueDate: parsed.dueDate,
        remarks: parsed.remarks,
        instructions: parsed.instructions,
        submissionType: parsed.submissionType,
        targetMode: parsed.targetMode,
        targetStudentIds: parsed.targetStudentIds,
        attachments: parsed.attachments,
        draftId: parsed.draftId,
      });
      return NextResponse.json({ success: true, homework }, { status: 201 });
    }

    if (parsed.action === "SAVE_HOMEWORK_DRAFT") {
      const draft = await portalService.saveTeacherHomeworkDraft(actor, {
        id: parsed.id,
        className: parsed.className,
        sectionName: parsed.sectionName,
        subject: parsed.subject,
        title: parsed.title,
        instructions: parsed.instructions,
        assignedOn: parsed.assignedOn,
        dueDate: parsed.dueDate,
        submissionType: parsed.submissionType,
        targetMode: parsed.targetMode,
        targetStudentIds: parsed.targetStudentIds,
        attachments: parsed.attachments,
      });
      return NextResponse.json({ success: true, draft }, { status: parsed.id ? 200 : 201 });
    }

    if (parsed.action === "DELETE_HOMEWORK_DRAFT") {
      const result = await portalService.deleteTeacherHomeworkDraft(actor, {
        draftId: parsed.draftId,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.action === "SEND_HOMEWORK_REMINDER") {
      const result = await portalService.sendTeacherHomeworkReminder(actor, {
        homeworkId: parsed.homeworkId,
        studentId: parsed.studentId,
        homeworkTitle: parsed.homeworkTitle,
        message: parsed.message,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.action === "SAVE_HOMEWORK_SETTINGS") {
      const settings = await portalService.saveTeacherHomeworkSettings(actor, {
        creationPermission: parsed.creationPermission,
        editAssigned: parsed.editAssigned,
        cutoffTime: parsed.cutoffTime,
        autoLock: parsed.autoLock,
        allowedSubmissionTypes: parsed.allowedSubmissionTypes,
        allowedFileTypes: parsed.allowedFileTypes,
        maxFileSizeMb: parsed.maxFileSizeMb,
        maxFilesPerSubmission: parsed.maxFilesPerSubmission,
        assignNotify: parsed.assignNotify,
        submitNotify: parsed.submitNotify,
        reminderLead: parsed.reminderLead,
      });
      return NextResponse.json({ success: true, settings });
    }

    if (parsed.action === "UPDATE_HOMEWORK_SUBMISSION_STATUS") {
      const result = await portalService.updateTeacherHomeworkSubmissionStatus(actor, {
        homeworkIds: parsed.homeworkIds,
        status: parsed.status,
        remarks: parsed.remarks,
      });
      return NextResponse.json({ success: true, result });
    }

    if (parsed.action === "DELETE_CLASS_HOMEWORK") {
      const result = await portalService.deleteTeacherClassHomework(actor, {
        className: parsed.className,
        sectionName: parsed.sectionName,
        subject: parsed.subject,
        title: parsed.title,
        assignedOn: parsed.assignedOn,
        dueDate: parsed.dueDate,
      });
      return NextResponse.json({ success: true, result });
    }

    if (parsed.action === "ADD_STUDENT_REMARK") {
      const remark = await portalService.addTeacherStudentRemark(actor, {
        studentId: parsed.studentId,
        kind: parsed.kind,
        title: parsed.title,
        body: parsed.body,
      });
      return NextResponse.json({ success: true, remark }, { status: 201 });
    }

    if (parsed.action === "UPDATE_STUDENT_PERMITTED_FIELDS") {
      const student = await portalService.updateTeacherStudentPermittedFields(actor, {
        studentId: parsed.studentId,
        rollNumber: parsed.rollNumber,
        status: parsed.status,
      });
      return NextResponse.json({ success: true, student });
    }

    if (parsed.action === "LOG_DAILY_CLASS") {
      const dailyClassLog = await portalService.logTeacherDailyClass(actor, {
        sessionDate: parsed.sessionDate,
        periodNumber: parsed.periodNumber,
        className: parsed.className,
        sectionName: parsed.sectionName,
        subjectName: parsed.subjectName,
        topicTaught: parsed.topicTaught,
        summary: parsed.summary,
        homeworkNote: parsed.homeworkNote,
      });
      return NextResponse.json({ success: true, dailyClassLog }, { status: 201 });
    }

    if (parsed.action === "SAVE_MOCK_EXAM") {
      const mockExam = await portalService.saveTeacherMockExam(actor, {
        id: parsed.id,
        title: parsed.title,
        examType: parsed.examType,
        academicSession: parsed.academicSession,
        className: parsed.className,
        sectionName: parsed.sectionName,
        subjectName: parsed.subjectName,
        scheduledDate: parsed.scheduledDate,
        startTime: parsed.startTime,
        endTime: parsed.endTime,
        venue: parsed.venue,
        durationMinutes: parsed.durationMinutes,
        examMode: parsed.examMode,
        totalMarks: parsed.totalMarks,
        passingMarks: parsed.passingMarks,
        gradingSystem: parsed.gradingSystem,
        shuffleQuestions: parsed.shuffleQuestions,
        showResultsToStudents: parsed.showResultsToStudents,
        addToExamSchedule: parsed.addToExamSchedule,
        showInstructionsBeforeStart: parsed.showInstructionsBeforeStart,
        allowAttachments: parsed.allowAttachments,
        preventSwitching: parsed.preventSwitching,
        instructionDisplayTime: parsed.instructionDisplayTime,
        examLanguage: parsed.examLanguage,
        additionalGuidelines: parsed.additionalGuidelines,
        instructions: parsed.instructions,
        status: parsed.status,
        questions: parsed.questions,
      });
      return NextResponse.json(
        { success: true, mockExam },
        { status: parsed.id ? 200 : 201 },
      );
    }

    if (parsed.action === "DELETE_MOCK_EXAM") {
      const result = await portalService.deleteTeacherMockExam(actor, {
        mockExamId: parsed.mockExamId,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.action === "SAVE_MOCK_EXAM_MARKS") {
      const mockExam = await portalService.saveTeacherMockExamMarks(actor, {
        mockExamId: parsed.mockExamId,
        entries: parsed.entries,
      });
      return NextResponse.json({ success: true, mockExam });
    }

    if (parsed.action === "SAVE_QUESTION_PAPER") {
      const questionPaper = await portalService.saveTeacherQuestionPaper(actor, {
        id: parsed.id,
        examId: parsed.examId,
        paperId: parsed.paperId,
        title: parsed.title,
        term: parsed.term,
        academicYear: parsed.academicYear,
        className: parsed.className,
        sectionName: parsed.sectionName,
        subjectName: parsed.subjectName,
        durationMinutes: parsed.durationMinutes,
        maxMarks: parsed.maxMarks,
        instructions: parsed.instructions,
        status: parsed.status,
        setType: parsed.setType,
        sections: parsed.sections,
      });
      return NextResponse.json(
        { success: true, questionPaper },
        { status: parsed.id ? 200 : 201 },
      );
    }

    if (parsed.action === "DELETE_QUESTION_PAPER") {
      const result = await portalService.deleteTeacherQuestionPaper(actor, {
        questionPaperId: parsed.questionPaperId,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.action === "SAVE_QUESTION_BANK_ITEM") {
      const questionBankItem = await portalService.saveTeacherQuestionBankItem(actor, {
        id: parsed.id,
        prompt: parsed.prompt,
        questionType: parsed.questionType,
        difficulty: parsed.difficulty,
        className: parsed.className,
        sectionName: parsed.sectionName,
        subjectName: parsed.subjectName,
        marks: parsed.marks,
        options: parsed.options,
        singleCorrect: parsed.singleCorrect,
        correctOptionIndices: parsed.correctOptionIndices,
        answerKey: parsed.answerKey,
        explanation: parsed.explanation,
        imageDataUrl: parsed.imageDataUrl,
        explanationImageDataUrl: parsed.explanationImageDataUrl,
        tags: parsed.tags,
        category: parsed.category,
        isFavorite: parsed.isFavorite,
      });
      return NextResponse.json(
        { success: true, questionBankItem },
        { status: parsed.id ? 200 : 201 },
      );
    }

    if (parsed.action === "DELETE_QUESTION_BANK_ITEM") {
      const result = await portalService.deleteTeacherQuestionBankItem(actor, {
        questionId: parsed.questionId,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.action === "BULK_QUESTION_BANK_ACTION") {
      const result = await portalService.bulkTeacherQuestionBankAction(actor, {
        questionIds: parsed.questionIds,
        operation: parsed.operation,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.action === "SAVE_EXAM_SCHEDULE") {
      const result = await portalService.saveTeacherExamSchedule(actor, {
        examId: parsed.examId,
        paperId: parsed.paperId,
        examName: parsed.examName,
        examType: parsed.examType,
        academicYear: parsed.academicYear,
        className: parsed.className,
        sectionName: parsed.sectionName,
        instructions: parsed.instructions,
        targetStatus: parsed.targetStatus,
        papers: parsed.papers,
      });
      return NextResponse.json(
        { success: true, ...result },
        { status: parsed.paperId ? 200 : 201 },
      );
    }

    if (parsed.action === "DELETE_EXAM_SCHEDULE") {
      const result = await portalService.deleteTeacherExamSchedule(actor, {
        examId: parsed.examId,
        paperId: parsed.paperId,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.action === "SAVE_LESSON_PLAN") {
      const lessonPlan = await portalService.saveTeacherLessonPlan(actor, {
        id: parsed.id,
        academicYear: parsed.academicYear,
        className: parsed.className,
        sectionName: parsed.sectionName,
        subjectName: parsed.subjectName,
        chapter: parsed.chapter,
        topicTitle: parsed.topicTitle,
        plannedDate: parsed.plannedDate,
        periodsCount: parsed.periodsCount,
        teachingMethod: parsed.teachingMethod,
        objectives: parsed.objectives,
        resources: parsed.resources,
        timeline: parsed.timeline,
        status: parsed.status,
        templateKey: parsed.templateKey,
      });
      return NextResponse.json(
        { success: true, lessonPlan },
        { status: parsed.id ? 200 : 201 },
      );
    }

    if (parsed.action === "UPDATE_LESSON_PLAN_STATUS") {
      const lessonPlan = await portalService.updateTeacherLessonPlanStatus(actor, {
        planId: parsed.planId,
        status: parsed.status,
      });
      return NextResponse.json({ success: true, lessonPlan });
    }

    if (parsed.action === "DELETE_LESSON_PLAN") {
      const result = await portalService.deleteTeacherLessonPlan(actor, {
        planId: parsed.planId,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.action === "SAVE_SYLLABUS_UNIT") {
      const unit = await portalService.saveTeacherSyllabusUnit(actor, {
        id: parsed.id,
        academicYear: parsed.academicYear,
        className: parsed.className,
        sectionName: parsed.sectionName,
        subjectName: parsed.subjectName,
        subjectCode: parsed.subjectCode,
        unitTitle: parsed.unitTitle,
        targetDate: parsed.targetDate,
        topics: parsed.topics,
      });
      return NextResponse.json({ success: true, unit }, { status: parsed.id ? 200 : 201 });
    }

    if (parsed.action === "UPDATE_SYLLABUS_TOPIC_STATUS") {
      const unit = await portalService.updateTeacherSyllabusTopicStatus(actor, {
        unitId: parsed.unitId,
        topicId: parsed.topicId,
        status: parsed.status,
      });
      return NextResponse.json({ success: true, unit });
    }

    if (parsed.action === "UPDATE_SYLLABUS_UNIT_DATES") {
      const result = await portalService.updateTeacherSyllabusUnitDates(actor, {
        updates: parsed.updates,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (parsed.action === "DELETE_SYLLABUS_UNIT") {
      const result = await portalService.deleteTeacherSyllabusUnit(actor, {
        unitId: parsed.unitId,
      });
      return NextResponse.json({ success: true, ...result });
    }

    await portalService.markNotificationsRead(actor, parsed.notificationId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
