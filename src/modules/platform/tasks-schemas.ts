import { z } from "zod";
import {
  TASK_ACTION_VALUES,
  TASK_PRIORITY_VALUES,
  TASK_RECURRENCE_VALUES,
  TASK_TIMEFRAME_VALUES,
} from "./tasks-types";

export const tasksQuerySchema = z.object({
  timeframe: z.enum(TASK_TIMEFRAME_VALUES).optional().default("Weekly"),
  q: z.string().trim().max(120).optional().default(""),
  status: z.string().trim().max(32).optional().default("ALL"),
  priority: z.string().trim().max(24).optional().default("ALL"),
  department: z.string().trim().max(80).optional().default("ALL"),
  projectId: z.string().trim().max(120).optional().default("ALL"),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, "Enter a task title (min 2 characters).").max(180),
  description: z.string().trim().max(2000).optional().default(""),
  department: z.string().trim().min(2).max(80).optional().default("Operations"),
  projectId: z.string().trim().max(120).nullable().optional(),
  assigneeId: z.string().trim().min(1).max(120),
  assigneeName: z.string().trim().min(1).max(140),
  priority: z.enum(TASK_PRIORITY_VALUES).default("MEDIUM"),
  approvalRequired: z.boolean().default(true),
  recurrence: z.enum(TASK_RECURRENCE_VALUES).default("NONE"),
  estimatedHours: z.number().min(0.5).max(200).default(4),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format for due date."),
});

export const taskActionSchema = z.object({
  action: z.enum(TASK_ACTION_VALUES),
  reviewNote: z.string().trim().max(600).optional().default(""),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Enter a project name.").max(140),
  description: z.string().trim().max(1000).optional().default(""),
  department: z.string().trim().min(2).max(80).optional().default("Operations"),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export type TasksQueryInput = z.infer<typeof tasksQuerySchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type TaskActionInput = z.infer<typeof taskActionSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
