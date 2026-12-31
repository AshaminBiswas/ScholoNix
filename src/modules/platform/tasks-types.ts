export const TASK_STATUS_VALUES = [
  "TO_DO",
  "IN_PROGRESS",
  "UNDER_REVIEW",
  "CHANGES_REQUESTED",
  "COMPLETED",
  "TRASHED",
] as const;

export type TaskStatus = (typeof TASK_STATUS_VALUES)[number];

export const TASK_PRIORITY_VALUES = ["URGENT", "HIGH", "MEDIUM", "LOW"] as const;
export type TaskPriority = (typeof TASK_PRIORITY_VALUES)[number];

export const TASK_RECURRENCE_VALUES = ["NONE", "DAILY", "WEEKLY", "MONTHLY"] as const;
export type TaskRecurrence = (typeof TASK_RECURRENCE_VALUES)[number];

export const TASK_TIMEFRAME_VALUES = ["Daily", "Weekly", "Monthly", "Quarterly"] as const;
export type TaskChartTimeframe = (typeof TASK_TIMEFRAME_VALUES)[number];

export const TASK_ACTION_VALUES = [
  "START_WORK",
  "SUBMIT_WORK",
  "APPROVE",
  "REQUEST_CHANGES",
  "TRASH",
  "RESTORE",
] as const;
export type TaskWorkflowAction = (typeof TASK_ACTION_VALUES)[number];

export const TASKS_SUBVIEWS = [
  { id: "overview", label: "Task Dashboard" },
  { id: "my-tasks", label: "My Tasks" },
  { id: "all-tasks", label: "All Tasks" },
  { id: "create", label: "Create Task" },
  { id: "assigned-by-me", label: "Assigned by Me" },
  { id: "team-tasks", label: "Team Tasks" },
  { id: "projects", label: "Projects" },
  { id: "board", label: "Kanban Board" },
  { id: "calendar", label: "Calendar" },
  { id: "recurring", label: "Recurring Tasks" },
  { id: "approvals", label: "Pending Approvals" },
  { id: "overdue", label: "Overdue Tasks" },
  { id: "workload", label: "Workload" },
  { id: "reports", label: "Task Reports" },
  { id: "trash", label: "Trash" },
] as const;

export type TasksSubView = (typeof TASKS_SUBVIEWS)[number]["id"];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TO_DO: "To Do",
  IN_PROGRESS: "In Progress",
  UNDER_REVIEW: "Under Review",
  CHANGES_REQUESTED: "Changes Requested",
  COMPLETED: "Completed",
  TRASHED: "Trashed",
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  URGENT: "Urgent",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

export interface TaskAssigneeOption {
  id: string;
  name: string;
  department: string;
  roleLabel: string;
}

export interface PlatformProjectRecord {
  id: string;
  code: string;
  name: string;
  description: string;
  department: string;
  ownerId: string;
  ownerName: string;
  status: "ACTIVE" | "COMPLETED" | "ARCHIVED";
  targetDate: string | null;
  createdAt: string;
  taskCount: number;
  completedCount: number;
}

export interface TaskActivityEvent {
  id: string;
  taskId: string;
  taskCode: string;
  actorId: string;
  actorName: string;
  action: string;
  summary: string;
  fromStatus: TaskStatus | null;
  toStatus: TaskStatus | null;
  note: string | null;
  createdAt: string;
}

export interface PlatformTaskRecord {
  id: string;
  code: string;
  title: string;
  description: string;
  department: string;
  projectId: string | null;
  projectName: string | null;
  assigneeId: string;
  assigneeName: string;
  createdById: string;
  createdByName: string;
  priority: TaskPriority;
  status: TaskStatus;
  approvalRequired: boolean;
  recurrence: TaskRecurrence;
  estimatedHours: number;
  dueDate: string; // YYYY-MM-DD
  submittedAt: string | null;
  completedAt: string | null;
  lastReviewNote: string | null;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskChartPoint {
  label: string;
  created: number;
  completed: number;
  overdue: number;
}

export interface TaskWorkloadRow {
  assigneeId: string;
  assigneeName: string;
  department: string;
  activeTasks: number;
  assignedHours: number;
  capacityHours: number;
  utilizationPct: number;
  loadLabel: "Overloaded" | "Balanced" | "Available";
}

export interface TaskDepartmentPerfRow {
  department: string;
  totalTasks: number;
  completedTasks: number;
  onTimeTasks: number;
  onTimeRatePct: number;
}

export interface TasksBadgeCounts {
  myTasks: number;
  allTasks: number;
  pendingApprovals: number;
  overdueTasks: number;
}

export interface TasksWorkspaceSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  timeframe: TaskChartTimeframe;
  badges: TasksBadgeCounts;
  kpis: {
    totalTasks: number;
    recurringCount: number;
    toDoCount: number;
    inProgressCount: number;
    changesRequestedCount: number;
    underReviewCount: number;
    completedCount: number;
    onTimeRatePct: number | null;
    overdueCount: number;
    escalatedOverdueCount: number;
  };
  chartSeries: TaskChartPoint[];
  statusDistribution: Array<{
    status: Exclude<TaskStatus, "TRASHED">;
    label: string;
    count: number;
    pct: number;
  }>;
  todaysTasks: PlatformTaskRecord[];
  upcomingDeadlines: PlatformTaskRecord[];
  pendingApprovals: PlatformTaskRecord[];
  workload: TaskWorkloadRow[];
  departmentPerformance: TaskDepartmentPerfRow[];
  recentActivity: TaskActivityEvent[];
  tasks: PlatformTaskRecord[];
  projects: PlatformProjectRecord[];
  assignees: TaskAssigneeOption[];
}
