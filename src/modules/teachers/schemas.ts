import { z } from "zod";

const CLEAN_TEXT = (max: number) => z.string().trim().min(1).max(max);
const OPT_TEXT = (max: number) => z.string().trim().max(max).optional().nullable();

export const teacherAllocationSchema = z.object({
  className: CLEAN_TEXT(60),
  sectionName: z.string().trim().min(1).max(20).default("A"),
  subjectName: OPT_TEXT(120),
  isClassTeacher: z.boolean().default(false),
  weeklyPeriods: z.number().int().min(1).max(45).default(5),
});

export const createTeacherSchema = z.object({
  employeeCode: OPT_TEXT(40),
  fullName: CLEAN_TEXT(200),
  phone: CLEAN_TEXT(30),
  email: z.string().trim().email().max(255).optional().or(z.literal("")).nullable(),
  gender: z.enum(["Male", "Female", "Other"]).optional().nullable(),
  department: z.string().trim().min(1).max(80).default("General"),
  designation: z.string().trim().min(1).max(100).default("Teacher"),
  qualification: OPT_TEXT(150),
  experienceYears: z.number().int().min(0).max(60).default(0),
  joiningDate: OPT_TEXT(25),
  subjects: z.array(CLEAN_TEXT(120)).max(20).default([]),
  allocations: z.array(teacherAllocationSchema).max(25).default([]),
  weeklyLoadPeriods: z.number().int().min(1).max(60).default(24),
  notes: OPT_TEXT(1000),
});

export const updateTeacherSchema = z.object({
  fullName: CLEAN_TEXT(200).optional(),
  phone: CLEAN_TEXT(30).optional(),
  email: z.string().trim().email().max(255).optional().or(z.literal("")).nullable(),
  gender: z.enum(["Male", "Female", "Other"]).optional().nullable(),
  department: z.string().trim().min(1).max(80).optional(),
  designation: z.string().trim().min(1).max(100).optional(),
  qualification: OPT_TEXT(150),
  experienceYears: z.number().int().min(0).max(60).optional(),
  joiningDate: OPT_TEXT(25),
  subjects: z.array(CLEAN_TEXT(120)).max(20).optional(),
  weeklyLoadPeriods: z.number().int().min(1).max(60).optional(),
  status: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE", "ARCHIVED"]).optional(),
  notes: OPT_TEXT(1000),
});

export const assignTeacherAllocationsSchema = z.object({
  allocations: z.array(teacherAllocationSchema).max(25),
  subjects: z.array(CLEAN_TEXT(120)).max(20).optional(),
});

export const teacherPortalActionSchema = z.object({
  action: z.enum(["INVITE", "ACTIVATE", "SUSPEND"]).default("INVITE"),
});

export type TeacherAllocationInput = z.infer<typeof teacherAllocationSchema>;
export type CreateTeacherInput = z.infer<typeof createTeacherSchema>;
export type UpdateTeacherInput = z.infer<typeof updateTeacherSchema>;
export type AssignTeacherAllocationsInput = z.infer<typeof assignTeacherAllocationsSchema>;
export type TeacherPortalActionInput = z.infer<typeof teacherPortalActionSchema>;
