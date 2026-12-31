import type { LiveBusMutationInput, MobileLoginInput } from "./schemas";
import type {
  AuthorizedCampusRole,
  LiveBusWorkspaceSnapshot,
  MobileAuthResponse,
  MobileCommunicationsWorkspace,
  MobileContactVerificationState,
  MobileDeleteExamMarkInput,
  MobileExamGradingScale,
  MobileExamSettingsResponse,
  MobileExamsWorkspace,
  MobileFeeOrderMutationResponse,
  MobileFeePayResponse,
  MobileImportExamMarksInput,
  MobileImportExamMarksResponse,
  MobileLeaveRequestItem,
  MobileMeResponse,
  MobileSaveExamMarksInput,
  MobileSchoolNoticeItem,
  MobileSettingsState,
  MobileSupportTicketItem,
  MobileTransportResponse,
  MobileUpdateExamSettingsInput,
  MobileUpdateGradingScaleInput,
  ParentPortalPayload,
  StudentLeaveApplicationItem,
  StudentPortalPayload,
  StudyResourceAttachmentItem,
  StudyResourcesWorkspaceResponse,
  CalendarEventCategoryFilter,
  CalendarEventItemDTO,
  CalendarEventStatusFilter,
  CalendarEventViewTab,
  CalendarEventsWorkspaceDTO,
  DutyRangeMode,
  DutyRosterWorkspaceDTO,
  StaffDirectoryCategoryFilter,
  StaffDirectorySort,
  StaffDirectoryWorkspaceDTO,
  AppSettingsLocaleCode,
  AppSettingsNotificationsDTO,
  AppSettingsTextSize,
  AppSettingsThemeMode,
  AppSettingsTwoFactorMethod,
  AppSettingsWorkspaceDTO,
  TeacherProfileDTO,
  UpdateTeacherProfilePayload,
  DocumentsPortalAccessFilter,
  DocumentsPortalTab,
  DocumentsPortalTypeFilter,
  DocumentsPortalWorkspaceDTO,
  HelpSupportChatMessageDTO,
  HelpSupportFaqDTO,
  HelpSupportTicketDTO,
  HelpSupportWorkspaceDTO,
  HelpTicketPriority,
  HelpTicketStatus,
  LibraryPortalFineCategoryFilter,
  LibraryPortalFineSort,
  LibraryPortalFineTab,
  LibraryPortalLoanSort,
  LibraryPortalLoanTab,
  LibraryPortalRequestFilter,
  LibraryPortalSort,
  LibraryPortalViewMode,
  LibraryPortalWorkspaceDTO,
  TeacherHomeworkAttachmentItem,
  TeacherLeaveAttachmentItem,
  TeacherLeaveDurationOption,
  TeacherLeaveHistoryRecordDTO,
  TeacherLeaveSessionFilter,
  TeacherLeaveWorkspaceDTO,
  TeacherPortalPayload,
  TeacherStudentsReportSummary,
  TransportWorkspaceSnapshot,
} from "./types";

export class MobileApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(params: { status: number; code: string; message: string; details?: unknown }) {
    super(params.message);
    this.name = "MobileApiError";
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
  }
}

export interface MobileClientOptions {
  baseUrl: string;
  getToken?: () => string | null | Promise<string | null>;
  onUnauthorized?: () => void | Promise<void>;
  onOnlineConfirmed?: () => void;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export const PRODUCTION_SAAS_API_URL = "https://www.scholonix.com";

const CLEARTEXT_LOOPBACK_REGEX =
  /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|10\.0\.2\.2)(?::\d+)?(?:\/|$)/i;

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

export function isCleartextLocalhostUrl(url: string): boolean {
  return CLEARTEXT_LOOPBACK_REGEX.test(normalizeBaseUrl(url));
}

/**
 * Returns true if a URL carries a time-limited signature (such as ImageKit `ik-t`)
 * whose expiry timestamp has already passed. Helps cached offline views skip doomed
 * image fetches that would otherwise emit 403 Forbidden errors.
 */
export function isExpiredSignedMediaUrl(
  rawUrl: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  const clean = rawUrl?.trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean, "https://www.scholonix.com");
    const ikExp = parsed.searchParams.get("ik-t");
    if (ikExp) {
      const expSec = Number.parseInt(ikExp, 10);
      if (Number.isFinite(expSec) && expSec <= Math.floor(nowMs / 1000) + 15) {
        return true;
      }
    }
    const expiresParam = parsed.searchParams.get("Expires");
    if (expiresParam) {
      const expSec = Number.parseInt(expiresParam, 10);
      if (Number.isFinite(expSec) && expSec <= Math.floor(nowMs / 1000) + 15) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

export function resolveValidMediaUrl(
  rawUrl: string | null | undefined,
  nowMs = Date.now(),
): string | null {
  const clean = rawUrl?.trim();
  if (!clean) return null;
  if (isExpiredSignedMediaUrl(clean, nowMs)) return null;
  return clean;
}

function readRuntimeEnv(key: string): string | undefined {
  if (typeof globalThis === "undefined") return undefined;
  const runtimeProcess = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return runtimeProcess?.env?.[key];
}

export function isNonDevRuntime(): boolean {
  if (typeof globalThis !== "undefined" && "__DEV__" in globalThis) {
    const devFlag = (globalThis as { __DEV__?: unknown }).__DEV__;
    if (typeof devFlag === "boolean") {
      return !devFlag;
    }
  }
  return readRuntimeEnv("NODE_ENV") === "production";
}

/**
 * Resolves the default SaaS API base URL across dev and compiled APK builds.
 * Never falls back to cleartext http://localhost in non-dev/production bundles
 * because Android network security policy blocks cleartext HTTP traffic.
 */
export function resolveDefaultMobileApiUrl(options?: {
  envUrl?: string;
  isProduction?: boolean;
}): string {
  const prod = options?.isProduction ?? isNonDevRuntime();
  const envCandidate = normalizeBaseUrl(
    options?.envUrl ?? readRuntimeEnv("EXPO_PUBLIC_API_URL") ?? "",
  );
  if (envCandidate) {
    if (prod && isCleartextLocalhostUrl(envCandidate)) {
      return PRODUCTION_SAAS_API_URL;
    }
    return envCandidate;
  }
  return prod ? PRODUCTION_SAAS_API_URL : "http://localhost:3000";
}

/**
 * Resolves a persisted SecureStore base URL on app startup and flags stale
 * cleartext loopback URLs (such as http://localhost:3000) for cleanup in production.
 */
export function resolveHydratedMobileApiUrl(
  storedUrl: string | null | undefined,
  defaultUrl: string,
  options?: { isProduction?: boolean },
): { url: string; clearedStale: boolean } {
  const prod = options?.isProduction ?? isNonDevRuntime();
  const cleaned = normalizeBaseUrl(storedUrl ?? "");
  if (!cleaned) {
    return { url: defaultUrl, clearedStale: false };
  }
  if (prod && isCleartextLocalhostUrl(cleaned)) {
    return { url: defaultUrl, clearedStale: true };
  }
  return { url: cleaned, clearedStale: false };
}

function parseApiErrorPayload(status: number, body: unknown): MobileApiError {
  if (body && typeof body === "object") {
    const rec = body as Record<string, unknown>;
    const errObj = rec.error;
    if (errObj && typeof errObj === "object") {
      const nested = errObj as Record<string, unknown>;
      return new MobileApiError({
        status,
        code: typeof nested.code === "string" ? nested.code : `HTTP_${status}`,
        message:
          typeof nested.message === "string"
            ? nested.message
            : `Request failed with status ${status}`,
        details: nested.details ?? nested,
      });
    }
    if (typeof errObj === "string" && errObj.trim()) {
      return new MobileApiError({
        status,
        code: `HTTP_${status}`,
        message: errObj.trim(),
      });
    }
    if (typeof rec.message === "string" && rec.message.trim()) {
      return new MobileApiError({
        status,
        code: `HTTP_${status}`,
        message: rec.message.trim(),
      });
    }
  }
  return new MobileApiError({
    status,
    code: `HTTP_${status}`,
    message: `Request failed with status ${status}`,
  });
}

export class ScholoNixMobileClient {
  private readonly baseUrl: string;
  private readonly getToken?: () => string | null | Promise<string | null>;
  private readonly onUnauthorized?: () => void | Promise<void>;
  private readonly onOnlineConfirmed?: () => void;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: MobileClientOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.getToken = options.getToken;
    this.onUnauthorized = options.onUnauthorized;
    this.onOnlineConfirmed = options.onOnlineConfirmed;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    const rawFetch =
      options.fetchImpl ??
      ((input: RequestInfo | URL, init?: RequestInit) =>
        globalThis.fetch(input, init));
    this.fetchImpl = (input, init) => rawFetch(input, init);
  }

  async getAuthHeaders(): Promise<Record<string, string>> {
    const token = this.getToken ? await this.getToken() : null;
    if (!token) return {};
    return { Authorization: `Bearer ${token}` };
  }

  private async request<TResponse>(
    path: string,
    init: {
      method?: "GET" | "POST" | "DELETE" | "PATCH";
      body?: unknown;
      skipAuth?: boolean;
      skipOnUnauthorized?: boolean;
    } = {},
  ): Promise<TResponse> {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };

    if (!init.skipAuth) {
      const authHeaders = await this.getAuthHeaders();
      Object.assign(headers, authHeaders);
    }

    let encodedBody: string | undefined;
    if (init.body !== undefined) {
      headers["Content-Type"] = "application/json";
      encodedBody = JSON.stringify(init.body);
    }

    const fetchFn = this.fetchImpl;
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer =
      controller && this.timeoutMs > 0
        ? setTimeout(() => controller.abort(), this.timeoutMs)
        : null;

    let res: Response;
    try {
      res = await fetchFn(`${this.baseUrl}${path}`, {
        method: init.method ?? "GET",
        headers,
        body: encodedBody,
        ...(controller ? { signal: controller.signal } : {}),
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new MobileApiError({
          status: 408,
          code: "REQUEST_TIMEOUT",
          message: "Request timed out. Please check your connection and try again.",
        });
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }

    this.onOnlineConfirmed?.();

    const text = await res.text();
    let json: unknown = null;
    if (text.trim()) {
      try {
        json = JSON.parse(text) as unknown;
      } catch {
        json = { message: text };
      }
    }

    if (!res.ok) {
      if (
        res.status === 401 &&
        !init.skipAuth &&
        !init.skipOnUnauthorized &&
        this.onUnauthorized
      ) {
        await this.onUnauthorized();
      }
      throw parseApiErrorPayload(res.status, json);
    }

    return json as TResponse;
  }

  // ---- Authentication & Session Lifecycle ----

  login(input: MobileLoginInput): Promise<MobileAuthResponse> {
    return this.request<MobileAuthResponse>("/api/mobile/auth", {
      method: "POST",
      body: input,
      skipAuth: true,
    });
  }

  requestOtp(input: {
    identifier: string;
    channel?: "EMAIL" | "SMS";
    purpose?: "LOGIN" | "PASSWORD_RESET";
  }): Promise<{
    success: true;
    message: string;
    data: {
      channel: "EMAIL" | "SMS";
      destinationMasked: string;
      cooldownSeconds: number;
      expiresInMinutes: number;
    };
  }> {
    return this.request("/api/auth/otp", {
      method: "POST",
      body: {
        identifier: input.identifier,
        channel: input.channel,
        purpose: input.purpose ?? "LOGIN",
      },
      skipAuth: true,
    });
  }

  verifyOtp(input: {
    identifier: string;
    code: string;
    channel?: "EMAIL" | "SMS";
    purpose?: "LOGIN" | "PASSWORD_RESET";
  }): Promise<{
    success: true;
    verified: true;
    data: {
      verified: true;
      verificationToken: string;
      channel: "EMAIL" | "SMS";
    };
  }> {
    return this.request("/api/auth/otp/verify", {
      method: "POST",
      body: {
        identifier: input.identifier,
        code: input.code,
        channel: input.channel,
        purpose: input.purpose ?? "LOGIN",
      },
      skipAuth: true,
    });
  }

  resetPassword(input: {
    recipient: string;
    channel: "email" | "phone";
    verificationToken?: string;
    otp?: string;
    password: string;
    confirmPassword: string;
  }): Promise<{
    success: true;
    message: string;
  }> {
    return this.request("/api/auth/reset-password", {
      method: "POST",
      body: input,
      skipAuth: true,
    });
  }

  async logout(): Promise<{ success: boolean }> {
    try {
      return await this.request<{ success: boolean }>("/api/mobile/auth", {
        method: "DELETE",
      });
    } catch (err) {
      if (err instanceof MobileApiError && err.status === 404) {
        return this.request<{ success: boolean }>("/api/mobile/auth/logout", {
          method: "POST",
        });
      }
      throw err;
    }
  }

  me(options?: { skipOnUnauthorized?: boolean }): Promise<MobileMeResponse> {
    return this.request<MobileMeResponse>("/api/mobile/auth/me", {
      skipOnUnauthorized: options?.skipOnUnauthorized,
    });
  }

  getContactVerification(): Promise<{ success: true; data: MobileContactVerificationState }> {
    return this.request<{ success: true; data: MobileContactVerificationState }>(
      "/api/auth/verify-contacts",
    );
  }

  sendContactVerificationOtp(input: {
    channel: "EMAIL" | "SMS";
    targetValue?: string | null;
  }): Promise<{
    success: true;
    data: {
      channel: "EMAIL" | "SMS";
      identifier: string;
      destinationMasked: string;
      cooldownSeconds: number;
      expiresInMinutes: number;
    };
  }> {
    return this.request("/api/auth/verify-contacts", {
      method: "POST",
      body: {
        action: "SEND_OTP",
        channel: input.channel,
        targetValue: input.targetValue ?? null,
      },
    });
  }

  verifyContactOtp(input: {
    channel: "EMAIL" | "SMS";
    code: string;
    targetValue?: string | null;
  }): Promise<{ success: true; data: MobileContactVerificationState }> {
    return this.request("/api/auth/verify-contacts", {
      method: "POST",
      body: {
        action: "VERIFY_OTP",
        channel: input.channel,
        code: input.code,
        targetValue: input.targetValue ?? null,
      },
    });
  }

  switchRole(role: AuthorizedCampusRole): Promise<{
    success: true;
    activeRole: AuthorizedCampusRole;
    authorizedRoles: AuthorizedCampusRole[];
  }> {
    return this.request("/api/mobile/auth/switch-role", {
      method: "POST",
      body: { role },
    });
  }

  changePassword(input: {
    currentPassword?: string;
    activateToken?: string;
    newPassword: string;
  }): Promise<{
    success: true;
    mustChangePassword: boolean;
    passwordStatus: string;
  }> {
    return this.request("/api/mobile/auth/change-password", {
      method: "POST",
      body: input,
    });
  }

  // ---- Role-Scoped Campus Portal Data ----

  async getParentPortal(studentId?: string): Promise<ParentPortalPayload> {
    const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
    const res = await this.request<{ success: true; data: ParentPortalPayload }>(
      `/api/mobile/parent${qs}`,
    );
    return res.data;
  }

  async getStudentPortal(studentId?: string): Promise<StudentPortalPayload> {
    const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
    const res = await this.request<{ success: true; data: StudentPortalPayload }>(
      `/api/mobile/student${qs}`,
    );
    return res.data;
  }

  async getTeacherPortal(teacherId?: string): Promise<TeacherPortalPayload> {
    const qs = teacherId ? `?teacherId=${encodeURIComponent(teacherId)}` : "";
    const res = await this.request<{ success: true; data: TeacherPortalPayload }>(
      `/api/mobile/teacher${qs}`,
    );
    return res.data;
  }

  postPortalAction(
    portal: "student" | "parent" | "teacher",
    body: Record<string, unknown>,
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request(`/api/school/portals/${portal}`, {
      method: "POST",
      body,
    });
  }

  async getExamSubmissions(params?: {
    examId?: string;
    examSource?: "mock" | "paper";
    search?: string;
    status?: "all" | "SUBMITTED" | "PENDING" | "NOT_ATTEMPTED";
    sectionName?: string;
    dateFilter?: string;
    page?: number;
    pageSize?: number;
  }): Promise<import("./types").ExamSubmissionsWorkspaceResponse> {
    const query = new URLSearchParams();
    if (params?.examId) query.set("examId", params.examId);
    if (params?.examSource) query.set("examSource", params.examSource);
    if (params?.search) query.set("search", params.search);
    if (params?.status) query.set("status", params.status);
    if (params?.sectionName) query.set("sectionName", params.sectionName);
    if (params?.dateFilter) query.set("dateFilter", params.dateFilter);
    if (params?.page) query.set("page", String(params.page));
    if (params?.pageSize) query.set("pageSize", String(params.pageSize));
    const qs = query.toString();
    const res = await this.request<{
      success: true;
      data: import("./types").ExamSubmissionsWorkspaceResponse;
    }>(`/api/school/exam-submissions${qs ? `?${qs}` : ""}`);
    return res.data;
  }

  mutateExamSubmission(
    body: Record<string, unknown>,
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/exam-submissions", {
      method: "POST",
      body,
    });
  }

  async downloadExamSubmissionReport(params: {
    examId?: string;
    examSource?: "mock" | "paper";
    format: "pdf" | "excel" | "student" | "class" | "answers";
  }): Promise<{
    success: true;
    format: string;
    filename: string;
    mimeType: string;
    content: string;
    htmlPreview?: string;
  }> {
    const query = new URLSearchParams();
    if (params.examId) query.set("examId", params.examId);
    if (params.examSource) query.set("examSource", params.examSource);
    query.set("format", params.format);
    query.set("mode", "json");
    return this.request(`/api/school/exam-submissions/export?${query.toString()}`);
  }

  async getExamEvaluation(params?: {
    examId?: string;
    examSource?: "mock" | "paper";
    search?: string;
    status?: "all" | "EVALUATED" | "PENDING" | "NOT_ATTEMPTED";
    result?: "all" | "PASSED" | "FAILED";
    className?: string;
    sectionName?: string;
    sortBy?: "roll" | "name" | "status" | "marks";
    page?: number;
    pageSize?: number;
  }): Promise<import("./types").EvaluationWorkspaceResponse> {
    const query = new URLSearchParams();
    if (params?.examId) query.set("examId", params.examId);
    if (params?.examSource) query.set("examSource", params.examSource);
    if (params?.search) query.set("search", params.search);
    if (params?.status) query.set("status", params.status);
    if (params?.result) query.set("result", params.result);
    if (params?.className) query.set("className", params.className);
    if (params?.sectionName) query.set("sectionName", params.sectionName);
    if (params?.sortBy) query.set("sortBy", params.sortBy);
    if (params?.page) query.set("page", String(params.page));
    if (params?.pageSize) query.set("pageSize", String(params.pageSize));
    const qs = query.toString();
    const res = await this.request<{
      success: true;
      data: import("./types").EvaluationWorkspaceResponse;
    }>(`/api/school/exam-evaluation${qs ? `?${qs}` : ""}`);
    return res.data;
  }

  mutateExamEvaluation(
    body: Record<string, unknown>,
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/exam-evaluation", {
      method: "POST",
      body,
    });
  }

  async downloadExamEvaluationReport(params: {
    examId?: string;
    examSource?: "mock" | "paper";
    format: "pdf" | "excel" | "summary" | "pending";
  }): Promise<{
    success: true;
    format: string;
    filename: string;
    mimeType: string;
    content: string;
    htmlPreview?: string;
  }> {
    const query = new URLSearchParams();
    if (params.examId) query.set("examId", params.examId);
    if (params.examSource) query.set("examSource", params.examSource);
    query.set("format", params.format);
    query.set("mode", "json");
    return this.request(`/api/school/exam-evaluation/export?${query.toString()}`);
  }

  submitHomework(input: {
    homeworkId: string;
    fileName?: string;
    fileSizeLabel?: string;
    remarks?: string;
  }): Promise<{
    success: true;
    submission: {
      homeworkId: string;
      status: string;
      fileName: string;
      fileSizeLabel: string;
      remarks: string;
      submittedAt: string;
    };
  }> {
    return this.request("/api/mobile/homework", {
      method: "POST",
      body: input,
    });
  }

  initiateFeePayment(input: {
    studentId?: string;
    feeLabels: string[];
    assignmentIds?: string[];
    categories?: string[];
    amount?: number;
    amountPaise?: number;
    paymentMethod: "UPI" | "CARD" | "NET_BANKING";
    idempotencyKey?: string;
    referenceNo?: string;
  }): Promise<MobileFeePayResponse> {
    return this.request("/api/mobile/fees/pay", {
      method: "POST",
      body: input,
    });
  }

  confirmFeeOrderUtr(orderId: string, utr: string): Promise<MobileFeeOrderMutationResponse> {
    return this.request(`/api/mobile/fees/orders/${encodeURIComponent(orderId)}/confirm-utr`, {
      method: "POST",
      body: { utr },
    });
  }

  cancelFeeOrder(orderId: string, reason?: string): Promise<MobileFeeOrderMutationResponse> {
    return this.request(`/api/mobile/fees/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: "POST",
      body: reason ? { reason } : {},
    });
  }

  getFeeOrderStatus(orderId: string): Promise<MobileFeeOrderMutationResponse> {
    return this.request(`/api/mobile/fees/orders/${encodeURIComponent(orderId)}`);
  }

  // ---- Transport & Live Bus Operations ----

  getCampusTransport(studentId?: string): Promise<MobileTransportResponse> {
    const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
    return this.request<MobileTransportResponse>(`/api/mobile/transport${qs}`);
  }

  async getTransportWorkspace(): Promise<TransportWorkspaceSnapshot> {
    const res = await this.request<{ success: true; workspace: TransportWorkspaceSnapshot }>(
      "/api/school/transport",
    );
    return res.workspace;
  }

  async getLiveBusSnapshot(historyTripId?: string): Promise<LiveBusWorkspaceSnapshot> {
    const qs = historyTripId ? `?historyTripId=${encodeURIComponent(historyTripId)}` : "";
    const res = await this.request<{ success: true; snapshot: LiveBusWorkspaceSnapshot }>(
      `/api/school/transport/live${qs}`,
    );
    return res.snapshot;
  }

  mutateLiveBus(input: LiveBusMutationInput): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/transport/live", {
      method: "POST",
      body: input,
    });
  }

  postTrackingLocation(input: {
    tripId: string;
    busId: string;
    latitude: number;
    longitude: number;
    speed?: number | null;
    heading?: number | null;
    accuracy?: number | null;
    timestamp: string;
    isOfflineSync?: boolean;
  }): Promise<{ success: true; deduplicated?: boolean } & Record<string, unknown>> {
    return this.request("/api/transport/tracking/location", {
      method: "POST",
      body: input,
    });
  }

  registerTransportPushToken(pushToken: string): Promise<{ success: true }> {
    return this.request("/api/mobile/transport", {
      method: "POST",
      body: { action: "REGISTER_PUSH_TOKEN", pushToken },
    });
  }

  fetchOsrmRouteGeometry(points: Array<{ lat: number; lng: number }>): Promise<{
    success: true;
    route: {
      coordinates: Array<[number, number]>;
      distanceMeters: number;
      durationSeconds: number;
      isTrafficAware: boolean;
      provider: string;
    };
  }> {
    const waypoints = points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(";");
    return this.request(`/api/school/transport/route-geometry?waypoints=${encodeURIComponent(waypoints)}`);
  }

  buildLiveStreamUrl(tripId: string): string {
    return `${this.baseUrl}/api/school/transport/live/stream?tripId=${encodeURIComponent(tripId)}`;
  }

  // ---- Leave, Events, Notices, Support, Preferences ----

  getLeaveRequests(studentId?: string): Promise<{
    success: true;
    requests: MobileLeaveRequestItem[];
    applications?: StudentLeaveApplicationItem[];
  }> {
    const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
    return this.request(`/api/mobile/leave${qs}`);
  }

  createLeaveRequest(input: {
    studentId?: string | null;
    leaveType?: string;
    fromDate: string;
    toDate: string;
    reason: string;
    attachmentName?: string | null;
    attachmentMimeType?: string | null;
    attachmentSizeBytes?: number | null;
    attachmentDataUrl?: string | null;
  }): Promise<{
    success: true;
    request: MobileLeaveRequestItem;
    application?: StudentLeaveApplicationItem;
  }> {
    return this.request("/api/mobile/leave", {
      method: "POST",
      body: input,
    });
  }

  cancelStudentLeaveRequest(
    portal: "parent" | "student",
    requestId: string,
  ): Promise<{ success: true; leaveRequest: StudentLeaveApplicationItem }> {
    return this.request<{ success: true; leaveRequest: StudentLeaveApplicationItem }>(
      `/api/school/portals/${portal}`,
      {
        method: "POST",
        body: {
          action: "CANCEL_STUDENT_LEAVE_REQUEST",
          requestId,
        },
      },
    );
  }

  getEvents(academicYear?: string): Promise<{
    success: true;
    portal: string;
    snapshot: Record<string, unknown>;
  }> {
    const qs = academicYear ? `?academicYear=${encodeURIComponent(academicYear)}` : "";
    return this.request(`/api/mobile/events${qs}`);
  }

  getStudyResourcesWorkspace(): Promise<StudyResourcesWorkspaceResponse> {
    return this.request("/api/school/resources");
  }

  postStudyResourceAction(
    body:
      | {
          action: "CREATE_RESOURCE";
          title: string;
          topic?: string | null;
          description?: string | null;
          resourceType: "PDF" | "NOTES" | "WORKSHEET" | "PRESENTATION" | "VIDEO" | "ARCHIVE";
          academicYear?: string | null;
          className: string;
          sectionName: string;
          subjectName: string;
          folderName?: string | null;
          noteContent?: string | null;
          externalUrl?: string | null;
          storageKey?: string | null;
          storageProvider?: "imagekit" | "r2" | "local" | "memory" | null;
          fileId?: string | null;
          fileName?: string | null;
          fileExtension?: string | null;
          mimeType?: string | null;
          fileSizeBytes?: number | null;
          pageCount?: number | null;
          attachments?: StudyResourceAttachmentItem[];
          visibility?: "PUBLISHED" | "DRAFT" | "SCHEDULED";
          shareMode?: "SPECIFIC_CLASS" | "MULTIPLE_CLASSES" | "SELECTED_STUDENTS" | "SHARED_WITH_ME";
          targetClasses?: Array<{ className: string; sectionName: string }>;
          targetStudentIds?: string[];
          sharedWithTeacherIds?: string[];
          availableFrom?: string | null;
          expiresAt?: string | null;
          allowDownload?: boolean;
          allowView?: boolean;
        }
      | {
          action: "UPDATE_RESOURCE";
          resourceId: string;
          title: string;
          topic?: string | null;
          description?: string | null;
          resourceType: "PDF" | "NOTES" | "WORKSHEET" | "PRESENTATION" | "VIDEO" | "ARCHIVE";
          academicYear?: string | null;
          className: string;
          sectionName: string;
          subjectName: string;
          folderName?: string | null;
          noteContent?: string | null;
          externalUrl?: string | null;
          storageKey?: string | null;
          storageProvider?: "imagekit" | "r2" | "local" | "memory" | null;
          fileId?: string | null;
          fileName?: string | null;
          fileExtension?: string | null;
          mimeType?: string | null;
          fileSizeBytes?: number | null;
          pageCount?: number | null;
          attachments?: StudyResourceAttachmentItem[];
          visibility?: "PUBLISHED" | "DRAFT" | "SCHEDULED";
          shareMode?: "SPECIFIC_CLASS" | "MULTIPLE_CLASSES" | "SELECTED_STUDENTS" | "SHARED_WITH_ME";
          targetClasses?: Array<{ className: string; sectionName: string }>;
          targetStudentIds?: string[];
          sharedWithTeacherIds?: string[];
          availableFrom?: string | null;
          expiresAt?: string | null;
          allowDownload?: boolean;
          allowView?: boolean;
        }
      | { action: "ARCHIVE_RESOURCE"; resourceId: string }
      | { action: "DELETE_RESOURCE"; resourceId: string },
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/resources", {
      method: "POST",
      body,
    });
  }

  async uploadStudyMaterialFiles(
    formData: FormData,
  ): Promise<{
    success: true;
    uploaded: {
      storageKey: string;
      fileId?: string | null;
      storageUrl?: string | null;
      fileName: string;
      fileExtension: string;
      mimeType: string;
      fileSizeBytes: number;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
    };
    uploadedFiles: Array<{
      storageKey: string;
      fileId?: string | null;
      storageUrl?: string | null;
      fileName: string;
      fileExtension: string;
      mimeType: string;
      fileSizeBytes: number;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
    }>;
    storageProvider: "imagekit" | "r2" | "local" | "memory";
  }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(this.timeoutMs, 120_000));
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/api/school/resources/upload`, {
        method: "POST",
        headers,
        body: formData,
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new MobileApiError({
          status: 408,
          code: "TIMEOUT",
          message: "Upload timed out. Check your connection and try again.",
        });
      }
      throw new MobileApiError({
        status: 0,
        code: "NETWORK_ERROR",
        message: "Unable to upload study material while offline.",
      });
    } finally {
      clearTimeout(timer);
    }

    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (response.status === 401) {
      await this.onUnauthorized?.();
    }
    if (!response.ok) {
      throw parseApiErrorPayload(response.status, payload);
    }
    this.onOnlineConfirmed?.();
    return payload as Awaited<ReturnType<ScholoNixMobileClient["uploadStudyMaterialFiles"]>>;
  }

  getResourceSignedUrl(
    resourceId: string,
    opts?: { attachmentId?: string; disposition?: "inline" | "attachment" },
  ): Promise<{
    success: true;
    url: string;
    provider: string;
    expiresInSeconds: number | null;
    fileName: string | null;
    mimeType: string | null;
    signed: boolean;
  }> {
    const params = new URLSearchParams({ mode: "signed" });
    if (opts?.disposition) params.set("disposition", opts.disposition);
    if (opts?.attachmentId) params.set("attachmentId", opts.attachmentId);
    return this.request(
      `/api/school/resources/${encodeURIComponent(resourceId)}/download?${params.toString()}`,
    );
  }

  resolveResourceDownloadUrl(downloadUrlOrId: string): string {
    if (
      downloadUrlOrId.startsWith("http://") ||
      downloadUrlOrId.startsWith("https://")
    ) {
      return downloadUrlOrId;
    }
    if (downloadUrlOrId.startsWith("/")) {
      return `${this.baseUrl}${downloadUrlOrId}`;
    }
    return `${this.baseUrl}/api/school/resources/${encodeURIComponent(downloadUrlOrId)}/download`;
  }

  resolveHomeworkAttachmentDownloadUrl(storageKey: string): string {
    return `${this.baseUrl}/api/mobile/homework/attachments?key=${encodeURIComponent(storageKey)}`;
  }

  async uploadHomeworkAttachment(
    formData: FormData,
  ): Promise<{ success: true; uploaded: TeacherHomeworkAttachmentItem }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/api/mobile/homework/attachments`, {
        method: "POST",
        headers,
        body: formData,
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new MobileApiError({
          status: 408,
          code: "TIMEOUT",
          message: "Upload timed out. Please check your connection and try again.",
        });
      }
      throw new MobileApiError({
        status: 0,
        code: "NETWORK_ERROR",
        message: "Unable to upload homework file while offline.",
      });
    } finally {
      clearTimeout(timer);
    }

    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (response.status === 401) {
      await this.onUnauthorized?.();
    }
    if (!response.ok) {
      throw parseApiErrorPayload(response.status, payload);
    }
    this.onOnlineConfirmed?.();
    return payload as { success: true; uploaded: TeacherHomeworkAttachmentItem };
  }

  acknowledgeNotice(noticeId: string): Promise<{
    success: true;
    noticeId: string;
    acknowledgedAt: string;
  }> {
    return this.request("/api/mobile/notices/acknowledge", {
      method: "POST",
      body: { noticeId },
    });
  }

  async getCommunicationsWorkspace(params?: {
    includeArchived?: boolean;
    studentId?: string;
  }): Promise<MobileCommunicationsWorkspace> {
    const query = new URLSearchParams();
    if (params?.includeArchived) query.set("includeArchived", "1");
    if (params?.studentId) query.set("studentId", params.studentId);
    const qs = query.toString();
    const res = await this.request<{
      success: true;
      workspace: MobileCommunicationsWorkspace;
    }>(`/api/school/communications${qs ? `?${qs}` : ""}`);
    return res.workspace;
  }

  postNoticeAction(
    body:
      | { action: "MARK_NOTICE_READ"; noticeId: string }
      | { action: "ACKNOWLEDGE_NOTICE"; noticeId: string; note?: string | null }
      | { action: "TOGGLE_NOTICE_IMPORTANT"; noticeId: string; important: boolean }
      | { action: "TOGGLE_NOTICE_ARCHIVE"; noticeId: string; archived: boolean },
  ): Promise<{ success: true; notice?: MobileSchoolNoticeItem }> {
    return this.request("/api/school/communications", {
      method: "POST",
      body,
    });
  }

  getPreferences(): Promise<{ success: true; settings: MobileSettingsState }> {
    return this.request("/api/mobile/preferences");
  }

  updatePreferences(
    body: { action: string } & Record<string, unknown>,
  ): Promise<{ success: true; settings?: MobileSettingsState } & Record<string, unknown>> {
    return this.request("/api/mobile/preferences", {
      method: "POST",
      body,
    });
  }

  getSupportTickets(): Promise<{ success: true; tickets: MobileSupportTicketItem[] }> {
    return this.request("/api/mobile/support");
  }

  postSupportAction(
    body:
      | {
          action: "CREATE_TICKET";
          category: string;
          subject: string;
          description: string;
          priority: "LOW" | "MEDIUM" | "HIGH";
        }
      | {
          action: "REPLY_TICKET";
          ticketCode: string;
          message: string;
        },
  ): Promise<{ success: true; ticket?: MobileSupportTicketItem; reply?: Record<string, unknown> }> {
    return this.request("/api/mobile/support", {
      method: "POST",
      body,
    });
  }

  async getExamsWorkspace(studentId?: string): Promise<MobileExamsWorkspace> {
    const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
    const res = await this.request<{ success: true; workspace: MobileExamsWorkspace }>(
      `/api/school/exams${qs}`,
    );
    return res.workspace;
  }

  saveExamMarks(
    input: MobileSaveExamMarksInput,
  ): Promise<{ success: true; examId?: string; savedMarksCount?: number }> {
    return this.request("/api/school/exams/marks", {
      method: "POST",
      body: { action: "SAVE_SUBJECT_MARKS", ...input },
    });
  }

  deleteExamMark(
    input: MobileDeleteExamMarkInput,
  ): Promise<{ success: true; examId?: string; deleted?: boolean }> {
    return this.request("/api/school/exams/marks", {
      method: "DELETE",
      body: input,
    });
  }

  importExamMarks(
    input: MobileImportExamMarksInput,
  ): Promise<MobileImportExamMarksResponse> {
    return this.request("/api/school/exams/marks/import", {
      method: "POST",
      body: input,
    });
  }

  publishExam(examId: string): Promise<{ success: true; examId?: string; publishedCount?: number }> {
    return this.request(`/api/school/exams/${encodeURIComponent(examId)}/publish`, {
      method: "POST",
      body: { action: "PUBLISH_EXAM" },
    });
  }

  reopenExam(
    examId: string,
    reason: string,
  ): Promise<{ success: true; examId?: string }> {
    return this.request(`/api/school/exams/${encodeURIComponent(examId)}/publish`, {
      method: "POST",
      body: { action: "REOPEN_EXAM", reason },
    });
  }

  getReportCardPdfUrl(params: {
    studentId: string;
    examId?: string | null;
    disposition?: "attachment" | "inline";
  }): string {
    const query = new URLSearchParams({ studentId: params.studentId });
    if (params.examId) query.set("examId", params.examId);
    if (params.disposition) query.set("disposition", params.disposition);
    return `${this.baseUrl}/api/school/exams/report-card/pdf?${query.toString()}`;
  }

  getReportCardPdfMeta(params: {
    studentId?: string;
    examId?: string | null;
    term?: string | null;
    disposition?: "attachment" | "inline";
    preview?: "draft";
  }): Promise<{
    success: true;
    examId: string;
    studentId: string;
    themeId: string;
    provider: string;
    cacheStatus: "HIT" | "MISS";
    filename: string;
    pageCount: number;
    signedUrl: string | null;
    downloadUrl: string;
  }> {
    const query = new URLSearchParams({ format: "json" });
    if (params.studentId) query.set("studentId", params.studentId);
    if (params.examId) query.set("examId", params.examId);
    if (params.term) query.set("term", params.term);
    if (params.disposition) query.set("disposition", params.disposition);
    if (params.preview) query.set("preview", params.preview);
    return this.request(`/api/school/exams/report-card/pdf?${query.toString()}`);
  }

  getBulkClassReportCardsMeta(params: {
    examId: string;
    className: string;
    sectionName?: string;
    preview?: "draft";
    disposition?: "attachment" | "inline";
  }): Promise<{
    success: true;
    examId: string;
    className: string;
    sectionName: string;
    studentCount: number;
    pageCount: number;
    filename: string;
    provider: string;
    cacheStatus: "HIT" | "MISS";
    signedUrl: string | null;
    downloadUrl: string;
  }> {
    const query = new URLSearchParams({
      examId: params.examId,
      className: params.className,
      sectionName: params.sectionName || "ALL",
      format: "json",
      disposition: params.disposition || "attachment",
    });
    if (params.preview) query.set("preview", params.preview);
    return this.request(`/api/school/exams/report-card/bulk?${query.toString()}`);
  }

  getExamSettings(): Promise<MobileExamSettingsResponse> {
    return this.request<MobileExamSettingsResponse>("/api/school/exams/settings");
  }

  updateExamSettings(
    input: MobileUpdateExamSettingsInput,
  ): Promise<{ success: true }> {
    return this.request<{ success: true }>("/api/school/exams/settings", {
      method: "PATCH",
      body: { action: "UPDATE_EXAM_SETTINGS", ...input },
    });
  }

  async getGradingScale(): Promise<MobileExamGradingScale> {
    const res = await this.request<{ success: true; gradingScale: MobileExamGradingScale }>(
      "/api/school/exams/grading-scale",
    );
    return res.gradingScale;
  }

  updateGradingScale(
    input: MobileUpdateGradingScaleInput,
  ): Promise<{ success: true }> {
    return this.request<{ success: true }>("/api/school/exams/grading-scale", {
      method: "PATCH",
      body: { action: "UPDATE_GRADING_SCALE", ...input },
    });
  }

  async getTeacherStudentsReportSummary(params?: {
    className?: string;
    sectionName?: string;
    date?: string;
    examId?: string;
    academicYear?: string;
  }): Promise<TeacherStudentsReportSummary> {
    const query = new URLSearchParams();
    if (params?.className) query.set("className", params.className);
    if (params?.sectionName) query.set("sectionName", params.sectionName);
    if (params?.date) query.set("date", params.date);
    if (params?.examId) query.set("examId", params.examId);
    if (params?.academicYear) query.set("academicYear", params.academicYear);
    const qs = query.toString();
    return this.request<TeacherStudentsReportSummary>(
      `/api/school/students/reports${qs ? `?${qs}` : ""}`,
    );
  }

  getTeacherStudentsReportUrl(params: {
    type: "list" | "attendance" | "performance" | "subjects";
    format: "csv" | "xls" | "pdf";
    className?: string;
    sectionName?: string;
    date?: string;
    examId?: string;
    academicYear?: string;
  }): string {
    const query = new URLSearchParams();
    query.set("type", params.type);
    query.set("format", params.format);
    if (params.className) query.set("className", params.className);
    if (params.sectionName) query.set("sectionName", params.sectionName);
    if (params.date) query.set("date", params.date);
    if (params.examId) query.set("examId", params.examId);
    if (params.academicYear) query.set("academicYear", params.academicYear);
    return `${this.baseUrl}/api/school/students/reports?${query.toString()}`;
  }

  async downloadTeacherStudentsReport(params: {
    type: "list" | "attendance" | "performance" | "subjects";
    format: "csv" | "xls" | "pdf";
    className?: string;
    sectionName?: string;
    date?: string;
    examId?: string;
    academicYear?: string;
  }): Promise<{ blob: Blob; filename: string; contentType: string }> {
    const url = this.getTeacherStudentsReportUrl(params);
    const headers: Record<string, string> = {
      ...(await this.getAuthHeaders()),
    };
    const response = await this.fetchImpl(url, { method: "GET", headers });
    if (!response.ok) {
      let msg = `Report export failed (HTTP ${response.status})`;
      try {
        const err = (await response.json()) as { error?: string; message?: string };
        msg = err.error || err.message || msg;
      } catch {
        // non-JSON response
      }
      throw new MobileApiError({
        status: response.status,
        code: "REPORT_EXPORT_FAILED",
        message: msg,
      });
    }
    const disposition = response.headers.get("content-disposition") || "";
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const ext = params.format === "pdf" ? "pdf" : "csv";
    const filename = match?.[1] || `student-${params.type}-report.${ext}`;
    const contentType = response.headers.get("content-type") || (params.format === "pdf" ? "application/pdf" : "text/csv; charset=utf-8");
    const blob = await response.blob();
    return { blob, filename, contentType };
  }

  // ---- Separate Scalable Question Bank API (ImageKit / R2 Ready) ----

  getQuestionBank(params?: {
    view?: "overview" | "questions" | "sets" | "shared" | "categories" | "practice";
    academicYear?: string;
    className?: string;
    sectionName?: string;
    subjectName?: string;
    topic?: string;
    categoryId?: string;
    questionType?: string;
    difficulty?: string;
    sourceScope?: "ALL" | "DEPARTMENT" | "SCHOOL_BANK";
    favoritesOnly?: boolean;
    search?: string;
    page?: number;
    pageSize?: number;
    studentId?: string;
  }): Promise<import("./types").QuestionBankWorkspaceResponse> {
    const query = new URLSearchParams();
    if (params?.view) query.set("view", params.view);
    if (params?.academicYear) query.set("academicYear", params.academicYear);
    if (params?.className) query.set("className", params.className);
    if (params?.sectionName) query.set("sectionName", params.sectionName);
    if (params?.subjectName) query.set("subjectName", params.subjectName);
    if (params?.topic) query.set("topic", params.topic);
    if (params?.categoryId) query.set("categoryId", params.categoryId);
    if (params?.questionType) query.set("questionType", params.questionType);
    if (params?.difficulty) query.set("difficulty", params.difficulty);
    if (params?.sourceScope) query.set("sourceScope", params.sourceScope);
    if (params?.favoritesOnly) query.set("favoritesOnly", "true");
    if (params?.search) query.set("search", params.search);
    if (params?.page) query.set("page", String(params.page));
    if (params?.pageSize) query.set("pageSize", String(params.pageSize));
    if (params?.studentId) query.set("studentId", params.studentId);
    const qs = query.toString();
    return this.request<import("./types").QuestionBankWorkspaceResponse>(
      `/api/school/question-bank${qs ? `?${qs}` : ""}`,
    );
  }

  mutateQuestionBank(
    body: { action: string } & Record<string, unknown>,
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/question-bank", {
      method: "POST",
      body,
    });
  }

  async uploadQuestionBankAsset(formData: FormData): Promise<{
    success: true;
    asset: {
      storageKey: string;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
      fileId: string | null;
      assetUrl: string;
      directUrl: string | null;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
    };
  }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const response = await this.fetchImpl(`${this.baseUrl}/api/school/question-bank/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.status === 401) {
      await this.onUnauthorized?.();
    }
    if (!response.ok) {
      throw parseApiErrorPayload(response.status, payload);
    }
    this.onOnlineConfirmed?.();
    return payload as Awaited<ReturnType<ScholoNixMobileClient["uploadQuestionBankAsset"]>>;
  }

  // ---- Separate Grade & Result API (ImageKit / R2 Report Snapshots) ----

  getGradeResults(params?: {
    academicYear?: string;
    className?: string;
    sectionName?: string;
    examId?: string;
    subjectName?: string;
    paperId?: string;
    search?: string;
    studentId?: string;
  }): Promise<import("./types").GradeResultsWorkspaceResponse> {
    const query = new URLSearchParams();
    if (params?.academicYear) query.set("academicYear", params.academicYear);
    if (params?.className) query.set("className", params.className);
    if (params?.sectionName) query.set("sectionName", params.sectionName);
    if (params?.examId) query.set("examId", params.examId);
    if (params?.subjectName) query.set("subjectName", params.subjectName);
    if (params?.paperId) query.set("paperId", params.paperId);
    if (params?.search) query.set("search", params.search);
    if (params?.studentId) query.set("studentId", params.studentId);
    const qs = query.toString();
    return this.request<import("./types").GradeResultsWorkspaceResponse>(
      `/api/school/grade-results${qs ? `?${qs}` : ""}`,
    );
  }

  mutateGradeResults(
    body: { action: string } & Record<string, unknown>,
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/grade-results", {
      method: "POST",
      body,
    });
  }

  resolveGradeResultsExportUrl(downloadUrl: string): string {
    if (downloadUrl.startsWith("http://") || downloadUrl.startsWith("https://")) {
      return downloadUrl;
    }
    return `${this.baseUrl}${downloadUrl.startsWith("/") ? "" : "/"}${downloadUrl}`;
  }

  // ---- Separate Assessments API (ImageKit / R2 Attachments) ----

  getAssessments(params?: {
    academicYear?: string;
    className?: string;
    sectionName?: string;
    subjectName?: string;
    type?: "ALL" | "UNIT_TEST" | "ASSIGNMENT" | "QUIZ" | "WORKSHEET";
    submissionStatus?: "ALL" | "SUBMITTED" | "LATE" | "PENDING";
    assessmentId?: string;
    search?: string;
    studentId?: string;
  }): Promise<import("./types").AssessmentsWorkspaceResponse> {
    const query = new URLSearchParams();
    if (params?.academicYear) query.set("academicYear", params.academicYear);
    if (params?.className) query.set("className", params.className);
    if (params?.sectionName) query.set("sectionName", params.sectionName);
    if (params?.subjectName) query.set("subjectName", params.subjectName);
    if (params?.type) query.set("type", params.type);
    if (params?.submissionStatus) query.set("submissionStatus", params.submissionStatus);
    if (params?.assessmentId) query.set("assessmentId", params.assessmentId);
    if (params?.search) query.set("search", params.search);
    if (params?.studentId) query.set("studentId", params.studentId);
    const qs = query.toString();
    return this.request<import("./types").AssessmentsWorkspaceResponse>(
      `/api/school/assessments${qs ? `?${qs}` : ""}`,
    );
  }

  mutateAssessments(
    body: { action: string } & Record<string, unknown>,
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/assessments", {
      method: "POST",
      body,
    });
  }

  async uploadAssessmentAsset(formData: FormData): Promise<{
    success: true;
    asset: {
      storageKey: string;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
      fileId: string | null;
      assetUrl: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
    };
  }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const response = await this.fetchImpl(`${this.baseUrl}/api/school/assessments/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.status === 401) {
      await this.onUnauthorized?.();
    }
    if (!response.ok) {
      throw parseApiErrorPayload(response.status, payload);
    }
    this.onOnlineConfirmed?.();
    return payload as Awaited<ReturnType<ScholoNixMobileClient["uploadAssessmentAsset"]>>;
  }

  resolveAssessmentAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // ---- Separate Performance Analytics API (ImageKit / R2 Report Exports) ----

  getPerformance(params?: {
    academicYear?: string;
    className?: string;
    sectionName?: string;
    subjectName?: string;
    band?: "all" | "above75" | "mid" | "below60";
    sort?: "rank" | "lowest";
    search?: string;
    trendRange?: "5" | "4" | "term";
    studentId?: string;
  }): Promise<import("./types").PerformanceWorkspaceResponse> {
    const query = new URLSearchParams();
    if (params?.academicYear) query.set("academicYear", params.academicYear);
    if (params?.className) query.set("className", params.className);
    if (params?.sectionName) query.set("sectionName", params.sectionName);
    if (params?.subjectName) query.set("subjectName", params.subjectName);
    if (params?.band) query.set("band", params.band);
    if (params?.sort) query.set("sort", params.sort);
    if (params?.search) query.set("search", params.search);
    if (params?.trendRange) query.set("trendRange", params.trendRange);
    if (params?.studentId) query.set("studentId", params.studentId);
    const qs = query.toString();
    return this.request<import("./types").PerformanceWorkspaceResponse>(
      `/api/school/performance${qs ? `?${qs}` : ""}`,
    );
  }

  exportPerformanceReport(body: {
    reportType: "CLASS_SUMMARY" | "STUDENT_PROGRESS" | "AT_RISK";
    format: "PDF" | "CSV";
    academicYear?: string;
    className?: string;
    sectionName?: string;
    subjectName?: string;
  }): Promise<{
    success: true;
    artifact: import("./types").PerformanceReportArtifactDTO;
    storageProvider: string;
  }> {
    return this.request("/api/school/performance", {
      method: "POST",
      body: { action: "EXPORT_REPORT", ...body },
    });
  }

  resolvePerformanceExportUrl(downloadUrl: string): string {
    if (downloadUrl.startsWith("http://") || downloadUrl.startsWith("https://")) {
      return downloadUrl;
    }
    return `${this.baseUrl}${downloadUrl.startsWith("/") ? "" : "/"}${downloadUrl}`;
  }

  // ---- Separate Unified Reports Hub API (ImageKit / R2 Ready) ----

  getReportsHub(params?: {
    academicYear?: string;
    className?: string;
    sectionName?: string;
    subjectName?: string;
    period?: string;
    search?: string;
    studentId?: string;
  }): Promise<import("./types").ReportsHubWorkspaceResponse> {
    const query = new URLSearchParams();
    if (params?.academicYear) query.set("academicYear", params.academicYear);
    if (params?.className) query.set("className", params.className);
    if (params?.sectionName) query.set("sectionName", params.sectionName);
    if (params?.subjectName) query.set("subjectName", params.subjectName);
    if (params?.period) query.set("period", params.period);
    if (params?.search) query.set("search", params.search);
    if (params?.studentId) query.set("studentId", params.studentId);
    const qs = query.toString();
    return this.request<import("./types").ReportsHubWorkspaceResponse>(
      `/api/school/reports-hub${qs ? `?${qs}` : ""}`,
    );
  }

  generateReportsHubReport(body: {
    category: import("./types").ReportsHubCategory;
    title?: string;
    format: "PDF" | "CSV";
    academicYear?: string;
    className?: string;
    sectionName?: string;
    subjectName?: string;
    dateRangeLabel?: string;
  }): Promise<{
    success: true;
    artifact: import("./types").ReportHubArtifactDTO;
    storageProvider: string;
  }> {
    return this.request("/api/school/reports-hub", {
      method: "POST",
      body: { action: "GENERATE_REPORT", ...body },
    });
  }

  deleteReportsHubReport(artifactId: string): Promise<{ success: true; deleted: boolean }> {
    return this.request(`/api/school/reports-hub?artifactId=${encodeURIComponent(artifactId)}`, {
      method: "DELETE",
    });
  }

  resolveReportsHubExportUrl(downloadUrl: string): string {
    if (downloadUrl.startsWith("http://") || downloadUrl.startsWith("https://")) {
      return downloadUrl;
    }
    return `${this.baseUrl}${downloadUrl.startsWith("/") ? "" : "/"}${downloadUrl}`;
  }

  // ---- Separate Student Notes API (ImageKit / R2 Ready) ----

  getStudentNotes(params?: {
    academicYear?: string;
    className?: string;
    sectionName?: string;
    subjectName?: string;
    format?: "ALL" | "PDF" | "DOC" | "PPT" | "TXT";
    status?: "ALL" | "DRAFT" | "PUBLISHED" | "ASSIGNED";
    search?: string;
    studentId?: string;
  }): Promise<import("./types").StudentNotesWorkspaceResponse> {
    const query = new URLSearchParams();
    if (params?.academicYear) query.set("academicYear", params.academicYear);
    if (params?.className) query.set("className", params.className);
    if (params?.sectionName) query.set("sectionName", params.sectionName);
    if (params?.subjectName) query.set("subjectName", params.subjectName);
    if (params?.format) query.set("format", params.format);
    if (params?.status) query.set("status", params.status);
    if (params?.search) query.set("search", params.search);
    if (params?.studentId) query.set("studentId", params.studentId);
    const qs = query.toString();
    return this.request<import("./types").StudentNotesWorkspaceResponse>(
      `/api/school/student-notes${qs ? `?${qs}` : ""}`,
    );
  }

  mutateStudentNotes(
    body: { action: string } & Record<string, unknown>,
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/student-notes", {
      method: "POST",
      body,
    });
  }

  async uploadStudentNoteFile(formData: FormData): Promise<{
    success: true;
    asset: {
      storageKey: string;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
      fileId: string | null;
      fileUrl: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      extension: string;
    };
  }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const response = await this.fetchImpl(`${this.baseUrl}/api/school/student-notes/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.status === 401) {
      await this.onUnauthorized?.();
    }
    if (!response.ok) {
      throw parseApiErrorPayload(response.status, payload);
    }
    this.onOnlineConfirmed?.();
    return payload as Awaited<ReturnType<ScholoNixMobileClient["uploadStudentNoteFile"]>>;
  }

  resolveStudentNoteAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // ---- Separate Unified Communication Hub API (ImageKit / R2 Ready) ----

  getCommunicationHub(params?: {
    studentId?: string;
  }): Promise<import("./types").CommHubWorkspaceResponse> {
    const qs = params?.studentId
      ? `?studentId=${encodeURIComponent(params.studentId)}`
      : "";
    return this.request<import("./types").CommHubWorkspaceResponse>(
      `/api/school/communication-hub${qs}`,
    );
  }

  getCommunicationRoomDetail(
    roomId: string,
  ): Promise<import("./types").CommHubRoomDetailResponse> {
    return this.request<import("./types").CommHubRoomDetailResponse>(
      `/api/school/communication-hub/rooms/${encodeURIComponent(roomId)}`,
    );
  }

  mutateCommunicationHub(
    body: { action: string } & Record<string, unknown>,
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/communication-hub", {
      method: "POST",
      body,
    });
  }

  async uploadCommunicationAttachment(formData: FormData): Promise<{
    success: true;
    attachment: import("./types").CommHubAttachmentDTO;
  }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const response = await this.fetchImpl(`${this.baseUrl}/api/school/communication-hub/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.status === 401) {
      await this.onUnauthorized?.();
    }
    if (!response.ok) {
      throw parseApiErrorPayload(response.status, payload);
    }
    this.onOnlineConfirmed?.();
    return payload as Awaited<ReturnType<ScholoNixMobileClient["uploadCommunicationAttachment"]>>;
  }

  resolveCommHubAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // ---- Separate Notice Board API (Reuses Notices + ImageKit / R2 Ready) ----

  getNoticeBoard(params?: {
    tab?: "all" | "important" | "myclass" | "archived";
    academicYear?: string;
    className?: string;
    sectionName?: string;
    category?: string;
    status?: string;
    priority?: string;
    search?: string;
    studentId?: string;
  }): Promise<import("./types").NoticeBoardWorkspaceResponse> {
    const query = new URLSearchParams();
    if (params?.tab) query.set("tab", params.tab);
    if (params?.academicYear) query.set("academicYear", params.academicYear);
    if (params?.className) query.set("className", params.className);
    if (params?.sectionName) query.set("sectionName", params.sectionName);
    if (params?.category) query.set("category", params.category);
    if (params?.status) query.set("status", params.status);
    if (params?.priority) query.set("priority", params.priority);
    if (params?.search) query.set("search", params.search);
    if (params?.studentId) query.set("studentId", params.studentId);
    const qs = query.toString();
    return this.request<import("./types").NoticeBoardWorkspaceResponse>(
      `/api/school/notice-board${qs ? `?${qs}` : ""}`,
    );
  }

  mutateNoticeBoard(
    body: { action: string } & Record<string, unknown>,
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/notice-board", {
      method: "POST",
      body,
    });
  }

  async uploadNoticeBoardAsset(formData: FormData): Promise<{
    success: true;
    asset: {
      storageKey: string;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
      fileId: string | null;
      fileUrl: string;
      previewUrl: string;
      downloadUrl: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      sizeKb: number;
    };
  }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const response = await this.fetchImpl(`${this.baseUrl}/api/school/notice-board/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.status === 401) {
      await this.onUnauthorized?.();
    }
    if (!response.ok) {
      throw parseApiErrorPayload(response.status, payload);
    }
    this.onOnlineConfirmed?.();
    return payload as Awaited<ReturnType<ScholoNixMobileClient["uploadNoticeBoardAsset"]>>;
  }

  resolveNoticeBoardAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // ---- Separate Paginated Circulars API (ImageKit / R2 Ready) ----

  getCirculars(params?: {
    tab?: "all" | "active" | "expiring" | "archived";
    academicYear?: string;
    department?: string;
    status?: string;
    priority?: string;
    search?: string;
    page?: number;
    pageSize?: number;
    studentId?: string;
  }): Promise<import("./types").CircularsWorkspaceResponse> {
    const query = new URLSearchParams();
    if (params?.tab) query.set("tab", params.tab);
    if (params?.academicYear) query.set("academicYear", params.academicYear);
    if (params?.department) query.set("department", params.department);
    if (params?.status) query.set("status", params.status);
    if (params?.priority) query.set("priority", params.priority);
    if (params?.search) query.set("search", params.search);
    if (params?.page) query.set("page", String(params.page));
    if (params?.pageSize) query.set("pageSize", String(params.pageSize));
    if (params?.studentId) query.set("studentId", params.studentId);
    const qs = query.toString();
    return this.request<import("./types").CircularsWorkspaceResponse>(
      `/api/school/circulars${qs ? `?${qs}` : ""}`,
    );
  }

  mutateCirculars(
    body: { action: string } & Record<string, unknown>,
  ): Promise<{ success: true } & Record<string, unknown>> {
    return this.request("/api/school/circulars", {
      method: "POST",
      body,
    });
  }

  async uploadCircularAsset(formData: FormData): Promise<{
    success: true;
    asset: {
      storageKey: string;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
      fileId: string | null;
      fileUrl: string;
      previewUrl: string;
      downloadUrl: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      sizeKb: number;
    };
  }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const response = await this.fetchImpl(`${this.baseUrl}/api/school/circulars/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.status === 401) {
      await this.onUnauthorized?.();
    }
    if (!response.ok) {
      throw parseApiErrorPayload(response.status, payload);
    }
    this.onOnlineConfirmed?.();
    return payload as Awaited<ReturnType<ScholoNixMobileClient["uploadCircularAsset"]>>;
  }

  resolveCircularAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // Dedicated Teacher Leave API (strictly Teacher & Principal/Admin)
  async getTeacherLeaveWorkspace(params?: {
    leaveType?: string;
    status?: string;
    session?: TeacherLeaveSessionFilter;
    search?: string;
    page?: number;
    pageSize?: number;
    scope?: "mine" | "approvals";
  }): Promise<TeacherLeaveWorkspaceDTO> {
    const qs = new URLSearchParams();
    if (params?.leaveType) qs.set("leaveType", params.leaveType);
    if (params?.status) qs.set("status", params.status);
    if (params?.session) qs.set("session", params.session);
    if (params?.search) qs.set("search", params.search);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
    if (params?.scope) qs.set("scope", params.scope);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<TeacherLeaveWorkspaceDTO>(`/api/school/teacher-leave${suffix}`);
  }

  async submitTeacherLeaveRequest(payload: {
    requestId?: string | null;
    leaveType: string;
    durationOption?: TeacherLeaveDurationOption;
    durationMode?: "FULL" | "HALF";
    halfDaySession?: "FIRST_HALF" | "SECOND_HALF" | null;
    fromDate: string;
    toDate: string;
    reason: string;
    academicYear?: string | null;
    contactNumber?: string | null;
    alternateContact?: string | null;
    saveAsDraft?: boolean;
    attachments?: TeacherLeaveAttachmentItem[];
  }): Promise<{ success: true; leaveRequest: TeacherLeaveHistoryRecordDTO }> {
    return this.request<{ success: true; leaveRequest: TeacherLeaveHistoryRecordDTO }>(
      "/api/school/teacher-leave",
      {
        method: "POST",
        body: payload,
      },
    );
  }

  async mutateTeacherLeaveRequest(
    payload:
      | { action: "WITHDRAW"; requestId: string }
      | { action: "REQUEST_CANCELLATION"; requestId: string; reason: string }
      | {
          action: "REVIEW";
          requestId: string;
          status: "APPROVED" | "REJECTED" | "CANCELLED";
          reviewerNote?: string | null;
          substituteTeacherName?: string | null;
        },
  ): Promise<{ success: true; leaveRequest: TeacherLeaveHistoryRecordDTO }> {
    return this.request<{ success: true; leaveRequest: TeacherLeaveHistoryRecordDTO }>(
      "/api/school/teacher-leave",
      {
        method: "PATCH",
        body: payload,
      },
    );
  }

  async uploadTeacherLeaveAttachment(formData: FormData): Promise<{
    success: true;
    asset: {
      id: string;
      storageKey: string;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
      fileId: string | null;
      fileUrl: string;
      previewUrl: string;
      downloadUrl: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      extension: string;
    };
  }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const response = await this.fetchImpl(`${this.baseUrl}/api/school/teacher-leave/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.status === 401) {
      await this.onUnauthorized?.();
    }
    if (!response.ok) {
      throw parseApiErrorPayload(response.status, payload);
    }
    this.onOnlineConfirmed?.();
    return payload as Awaited<ReturnType<ScholoNixMobileClient["uploadTeacherLeaveAttachment"]>>;
  }

  resolveTeacherLeaveAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // Dedicated Calendar & Events API (Teacher/Admin RW, Student/Parent/Driver Read-Only)
  async getCalendarEventsWorkspace(params?: {
    academicYear?: string;
    search?: string;
    status?: CalendarEventStatusFilter;
    category?: CalendarEventCategoryFilter;
    tab?: CalendarEventViewTab;
    page?: number;
    pageSize?: number;
  }): Promise<CalendarEventsWorkspaceDTO> {
    const qs = new URLSearchParams();
    if (params?.academicYear) qs.set("academicYear", params.academicYear);
    if (params?.search) qs.set("search", params.search);
    if (params?.status) qs.set("status", params.status);
    if (params?.category) qs.set("category", params.category);
    if (params?.tab) qs.set("tab", params.tab);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<CalendarEventsWorkspaceDTO>(`/api/school/calendar-events${suffix}`);
  }

  async upsertCalendarEvent(payload: {
    id?: string | null;
    academicYear?: string;
    title: string;
    description?: string;
    categoryName: string;
    eventType?: "SCHOOL_EVENT" | "ACTIVITY" | "COMPETITION" | "WORKSHOP" | "CELEBRATION";
    status?: "PLANNED" | "UPCOMING" | "ONGOING" | "COMPLETED" | "CANCELLED";
    startDate: string;
    endDate: string;
    startTime?: string | null;
    endTime?: string | null;
    isAllDay?: boolean;
    venueName?: string;
    organizerName?: string;
    classScope?: string;
    attachments?: Array<{
      id: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      storageKey: string;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
    }>;
  }): Promise<{ success: true; event: CalendarEventItemDTO }> {
    return this.request<{ success: true; event: CalendarEventItemDTO }>(
      "/api/school/calendar-events",
      {
        method: payload.id ? "PATCH" : "POST",
        body: payload,
      },
    );
  }

  async uploadCalendarEventAttachment(formData: FormData): Promise<{
    success: true;
    asset: {
      id: string;
      storageKey: string;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
      fileId: string | null;
      fileUrl: string;
      previewUrl: string;
      downloadUrl: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      sizeKb: number;
      extension: string;
    };
  }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const response = await this.fetchImpl(`${this.baseUrl}/api/school/calendar-events/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.status === 401) {
      await this.onUnauthorized?.();
    }
    if (!response.ok) {
      throw parseApiErrorPayload(response.status, payload);
    }
    this.onOnlineConfirmed?.();
    return payload as Awaited<ReturnType<ScholoNixMobileClient["uploadCalendarEventAttachment"]>>;
  }

  resolveCalendarEventAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // Dedicated Duty Roster API (Teacher Read-Only, Admin/Principal RW)
  async getDutyRosterWorkspace(params?: {
    category?: string;
    teacher?: string;
    status?: string;
    range?: DutyRangeMode;
    weekDate?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    pageSize?: number;
  }): Promise<DutyRosterWorkspaceDTO> {
    const qs = new URLSearchParams();
    if (params?.category) qs.set("category", params.category);
    if (params?.teacher) qs.set("teacher", params.teacher);
    if (params?.status) qs.set("status", params.status);
    if (params?.range) qs.set("range", params.range);
    if (params?.weekDate) qs.set("weekDate", params.weekDate);
    if (params?.startDate) qs.set("startDate", params.startDate);
    if (params?.endDate) qs.set("endDate", params.endDate);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<DutyRosterWorkspaceDTO>(`/api/school/duty-roster${suffix}`);
  }

  resolveDutyRosterAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // Dedicated Staff Directory API (Teacher Read-Only, Admin/Principal Manage)
  async getStaffDirectoryWorkspace(params?: {
    search?: string;
    category?: StaffDirectoryCategoryFilter;
    department?: string;
    designation?: string;
    empStatus?: "all" | "Active" | "On Leave" | "Inactive";
    empType?: "all" | "Full Time" | "Part Time" | "Contract" | "Temporary";
    gender?: "all" | "Male" | "Female" | "Other";
    sort?: StaffDirectorySort;
    page?: number;
    pageSize?: number;
  }): Promise<StaffDirectoryWorkspaceDTO> {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.category) qs.set("category", params.category);
    if (params?.department) qs.set("department", params.department);
    if (params?.designation) qs.set("designation", params.designation);
    if (params?.empStatus) qs.set("empStatus", params.empStatus);
    if (params?.empType) qs.set("empType", params.empType);
    if (params?.gender) qs.set("gender", params.gender);
    if (params?.sort) qs.set("sort", params.sort);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<StaffDirectoryWorkspaceDTO>(`/api/school/staff-directory${suffix}`);
  }

  resolveStaffDirectoryAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // Dedicated Library Portal API (Teacher/Student/Parent Read-Only, Admin/Librarian Manage)
  async getLibraryPortalWorkspace(params?: {
    view?: LibraryPortalViewMode;
    search?: string;
    category?: string;
    availability?: "all" | "available" | "issued";
    language?: string;
    bookType?: string;
    year?: string;
    sort?: LibraryPortalSort;
    loanTab?: LibraryPortalLoanTab;
    loanSearch?: string;
    loanSort?: LibraryPortalLoanSort;
    requestStatus?: LibraryPortalRequestFilter;
    fineTab?: LibraryPortalFineTab;
    fineCategory?: LibraryPortalFineCategoryFilter;
    fineSort?: LibraryPortalFineSort;
    fineSearch?: string;
    page?: number;
    pageSize?: number;
    studentId?: string;
  }): Promise<LibraryPortalWorkspaceDTO> {
    const qs = new URLSearchParams();
    if (params?.view) qs.set("view", params.view);
    if (params?.search) qs.set("search", params.search);
    if (params?.category) qs.set("category", params.category);
    if (params?.availability) qs.set("availability", params.availability);
    if (params?.language) qs.set("language", params.language);
    if (params?.bookType) qs.set("bookType", params.bookType);
    if (params?.year) qs.set("year", params.year);
    if (params?.sort) qs.set("sort", params.sort);
    if (params?.loanTab) qs.set("loanTab", params.loanTab);
    if (params?.loanSearch) qs.set("loanSearch", params.loanSearch);
    if (params?.loanSort) qs.set("loanSort", params.loanSort);
    if (params?.requestStatus) qs.set("requestStatus", params.requestStatus);
    if (params?.fineTab) qs.set("fineTab", params.fineTab);
    if (params?.fineCategory) qs.set("fineCategory", params.fineCategory);
    if (params?.fineSort) qs.set("fineSort", params.fineSort);
    if (params?.fineSearch) qs.set("fineSearch", params.fineSearch);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
    if (params?.studentId) qs.set("studentId", params.studentId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<LibraryPortalWorkspaceDTO>(`/api/school/library-portal${suffix}`);
  }

  resolveLibraryAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // Dedicated Documents Portal API (Teacher/Student/Parent Read-Only, Admin/Principal Manage)
  async getDocumentsPortalWorkspace(params?: {
    tab?: DocumentsPortalTab;
    search?: string;
    folderId?: string;
    fileType?: DocumentsPortalTypeFilter;
    access?: DocumentsPortalAccessFilter;
    page?: number;
    pageSize?: number;
  }): Promise<DocumentsPortalWorkspaceDTO> {
    const qs = new URLSearchParams();
    if (params?.tab) qs.set("tab", params.tab);
    if (params?.search) qs.set("search", params.search);
    if (params?.folderId) qs.set("folderId", params.folderId);
    if (params?.fileType) qs.set("fileType", params.fileType);
    if (params?.access) qs.set("access", params.access);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<DocumentsPortalWorkspaceDTO>(`/api/school/documents-portal${suffix}`);
  }

  resolveDocumentsPortalAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // Dedicated Help & Support Hub API (Teacher/Student/Parent/Admin)
  async getHelpSupportWorkspace(params?: {
    search?: string;
    status?: "All" | HelpTicketStatus;
    sort?: "newest" | "oldest" | "priority";
  }): Promise<HelpSupportWorkspaceDTO> {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.status) qs.set("status", params.status);
    if (params?.sort) qs.set("sort", params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<HelpSupportWorkspaceDTO>(`/api/school/help-support${suffix}`);
  }

  mutateHelpSupport(
    body:
      | {
          action: "CREATE_TICKET";
          category: string;
          priority: HelpTicketPriority;
          module: string;
          subject: string;
          description: string;
        }
      | { action: "REPLY_TICKET"; ticketId: string; message: string }
      | { action: "UPDATE_TICKET_STATUS"; ticketId: string; status: HelpTicketStatus }
      | { action: "VOTE_FAQ"; faqId: string; direction: "up" | "down" }
      | { action: "TOGGLE_BOOKMARK"; guideId: string }
      | { action: "SEND_CHAT_MESSAGE"; text: string },
  ): Promise<{
    success: true;
    ticket?: HelpSupportTicketDTO;
    faq?: HelpSupportFaqDTO;
    guideId?: string;
    bookmarked?: boolean;
    chatMessages?: HelpSupportChatMessageDTO[];
  }> {
    return this.request("/api/school/help-support", {
      method: "POST",
      body,
    });
  }

  resolveHelpSupportAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }

  // Dedicated App Settings API (Self-Scoped across all portals)
  async getAppSettingsWorkspace(): Promise<AppSettingsWorkspaceDTO> {
    return this.request<AppSettingsWorkspaceDTO>("/api/school/app-settings");
  }

  mutateAppSettings(
    body:
      | {
          action: "UPDATE_PREFERENCES";
          theme?: AppSettingsThemeMode;
          language?: AppSettingsLocaleCode;
          textSize?: AppSettingsTextSize;
          autoDownload?: boolean;
        }
      | ({ action: "UPDATE_NOTIFICATIONS" } & Partial<AppSettingsNotificationsDTO>)
      | { action: "UPDATE_2FA"; enabled: boolean; method?: AppSettingsTwoFactorMethod }
      | { action: "REVOKE_DEVICE"; deviceId: string }
      | { action: "CHANGE_PASSWORD"; currentPassword: string; newPassword: string }
      | { action: "CLEAR_CACHE" }
      | { action: "SUBMIT_RATING"; rating: number; feedback?: string },
  ): Promise<{ success: true; message?: string } & Partial<AppSettingsWorkspaceDTO>> {
    return this.request("/api/school/app-settings", {
      method: "POST",
      body,
    });
  }

  // Dedicated Edit Teacher Profile API (Personal/contact editable; employment read-only)
  async getTeacherProfileWorkspace(): Promise<TeacherProfileDTO> {
    return this.request<TeacherProfileDTO>("/api/school/teacher-profile");
  }

  async updateTeacherProfile(
    payload: UpdateTeacherProfilePayload,
  ): Promise<TeacherProfileDTO> {
    return this.request<TeacherProfileDTO>("/api/school/teacher-profile", {
      method: "PATCH",
      body: payload,
    });
  }

  async uploadTeacherProfilePhoto(formData: FormData): Promise<{
    success: true;
    asset: {
      storageKey: string;
      storageProvider: "imagekit" | "r2" | "local" | "memory";
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      previewUrl: string;
    };
  }> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(await this.getAuthHeaders()),
    };
    const response = await this.fetchImpl(`${this.baseUrl}/api/school/teacher-profile/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (!response.ok) {
      const errObj =
        payload && typeof payload === "object" && "error" in payload
          ? (payload as { error?: { code?: string; message?: string } }).error
          : undefined;
      throw new MobileApiError({
        status: response.status,
        code: errObj?.code ?? "UPLOAD_FAILED",
        message: errObj?.message ?? `Photo upload failed (${response.status}).`,
        details: payload,
      });
    }
    return payload as {
      success: true;
      asset: {
        storageKey: string;
        storageProvider: "imagekit" | "r2" | "local" | "memory";
        fileName: string;
        mimeType: string;
        fileSizeBytes: number;
        previewUrl: string;
      };
    };
  }

  resolveTeacherProfileAssetUrl(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    return `${this.baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  }
}
