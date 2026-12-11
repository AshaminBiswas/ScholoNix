import type {
  MobileAppSurface,
  MobileEntitlementSnapshot,
  MobileParentDashboardData,
  MobileSessionPayload,
  MobileStudentDashboardData,
  MobileStudyResourcesResponse,
  MobileSubscriptionLifecycle,
  MobileTeacherDashboardData,
  MobileTransportData,
} from "./types";

export class MobileApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "MobileApiError";
    this.status = status;
    this.code = code;
  }
}

export interface MobileApiClientOptions {
  baseUrl: string;
  getToken: () => Promise<string | null> | string | null;
  onUnauthorized?: () => void;
  fetchImpl?: typeof fetch;
}

export function createMobileApiClient(options: MobileApiClientOptions) {
  const fetcher = options.fetchImpl ?? fetch;
  const root = options.baseUrl.replace(/\/+$/, "");

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const token = await options.getToken();
    const headers = new Headers(init?.headers);
    if (!headers.has("Content-Type") && init?.body) {
      headers.set("Content-Type", "application/json");
    }
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const res = await fetcher(`${root}${path}`, { ...init, headers });
    const json = (await res.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string };
    };

    if (!res.ok) {
      if (res.status === 401 && options.onUnauthorized) {
        options.onUnauthorized();
      }
      throw new MobileApiError(
        res.status,
        json.error?.code || "API_ERROR",
        json.error?.message || `Request failed with status ${res.status}`,
      );
    }

    return json as T;
  }

  return {
    login(payload: {
      identifier: string;
      password: string;
      schoolSlug?: string;
      appSurface: MobileAppSurface;
    }): Promise<MobileSessionPayload> {
      return request<MobileSessionPayload>("/api/mobile/auth", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    loginWithOtp(payload: {
      identifier: string;
      verificationToken: string;
      channel: "EMAIL" | "SMS";
      schoolSlug?: string;
      appSurface: MobileAppSurface;
    }): Promise<MobileSessionPayload> {
      return request<MobileSessionPayload>("/api/mobile/auth", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    changePassword(payload: {
      currentPassword?: string;
      activateToken?: string;
      newPassword: string;
    }): Promise<{
      success: boolean;
      mustChangePassword: boolean;
      passwordStatus: string;
    }> {
      return request("/api/mobile/auth/change-password", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    sendOtp(payload: {
      identifier: string;
      channel: "EMAIL" | "SMS";
      purpose: "LOGIN" | "PASSWORD_RESET";
    }): Promise<{ success: boolean; message?: string }> {
      return request("/api/auth/otp", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    verifyOtp(payload: {
      identifier: string;
      channel: "EMAIL" | "SMS";
      purpose: "LOGIN" | "PASSWORD_RESET";
      code: string;
    }): Promise<{
      success: boolean;
      verified: boolean;
      data?: { verificationToken?: string };
    }> {
      return request("/api/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    resetPassword(payload: {
      recipient: string;
      channel: "phone" | "email";
      verificationToken: string;
      password: string;
      confirmPassword: string;
    }): Promise<{ success: boolean; message?: string }> {
      return request("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    logout(): Promise<{ success: boolean }> {
      return request<{ success: boolean }>("/api/mobile/auth", {
        method: "DELETE",
      });
    },

    getEntitlements(): Promise<{
      success: boolean;
      schoolId: string;
      schoolSlug: string;
      entitlements: MobileEntitlementSnapshot;
      lifecycle: MobileSubscriptionLifecycle;
    }> {
      return request("/api/school/entitlements");
    },

    getParentDashboard(
      studentId?: string,
      signal?: AbortSignal,
    ): Promise<{
      success: boolean;
      data: MobileParentDashboardData;
    }> {
      const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
      return request(`/api/mobile/parent${qs}`, { signal });
    },

    getTeacherDashboard(
      teacherId?: string,
      signal?: AbortSignal,
    ): Promise<{
      success: boolean;
      data: MobileTeacherDashboardData;
    }> {
      const qs = teacherId ? `?teacherId=${encodeURIComponent(teacherId)}` : "";
      return request(`/api/mobile/teacher${qs}`, { signal });
    },

    getStudentDashboard(
      studentId?: string,
      signal?: AbortSignal,
    ): Promise<{
      success: boolean;
      data: MobileStudentDashboardData;
    }> {
      const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
      return request(`/api/mobile/student${qs}`, { signal });
    },

    submitHomework(payload: {
      homeworkId: string;
      fileName?: string;
      fileSizeLabel?: string;
      remarks?: string;
    }): Promise<{
      success: boolean;
      submission: {
        homeworkId: string;
        status: string;
        fileName: string;
        fileSizeLabel: string;
        remarks: string;
        submittedAt: string;
      };
    }> {
      return request("/api/mobile/homework", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    getStudyResources(): Promise<MobileStudyResourcesResponse> {
      return request("/api/school/resources");
    },

    getLeaveHistory(): Promise<{
      success: boolean;
      items: Array<{
        id: string;
        fromDate: string;
        toDate: string;
        reason: string;
        status: string;
        createdAt: string;
      }>;
    }> {
      return request("/api/mobile/leave");
    },

    submitLeaveRequest(payload: {
      studentId?: string;
      fromDate: string;
      toDate: string;
      reason: string;
    }): Promise<{
      success: boolean;
      item: {
        id: string;
        fromDate: string;
        toDate: string;
        reason: string;
        status: string;
        createdAt: string;
      };
    }> {
      return request("/api/mobile/leave", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    payStudentFees(payload: {
      studentId?: string;
      feeLabels: string[];
      amount: number;
      paymentMethod: "UPI" | "CARD" | "NET_BANKING";
      idempotencyKey?: string;
    }): Promise<{
      success: boolean;
      receipt: {
        receiptNumber: string;
        transactionId: string;
        feeType: string;
        amount: number;
        paymentMode: string;
        paidAt: string;
        status: string;
      };
    }> {
      return request("/api/mobile/fees/pay", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    acknowledgeNotice(noticeId: string): Promise<{
      success: boolean;
      noticeId: string;
      acknowledgedAt: string;
    }> {
      return request("/api/mobile/notices/acknowledge", {
        method: "POST",
        body: JSON.stringify({ noticeId }),
      });
    },

    getStudentTransport(studentId?: string): Promise<{
      success: boolean;
      transport: MobileTransportData;
    }> {
      const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
      return request(`/api/mobile/transport${qs}`);
    },

    getSupportTickets(): Promise<{
      success: boolean;
      tickets: Array<{
        id: string;
        ticketCode: string;
        category: string;
        subject: string;
        description: string;
        priority: "LOW" | "MEDIUM" | "HIGH";
        status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
        createdAt: string;
        messages: Array<{
          id: string;
          senderName: string;
          body: string;
          createdAt: string;
        }>;
      }>;
    }> {
      return request("/api/mobile/support");
    },

    createSupportTicket(payload: {
      category: string;
      subject: string;
      description: string;
      priority?: "LOW" | "MEDIUM" | "HIGH";
    }): Promise<{
      success: boolean;
      ticket: {
        id: string;
        ticketCode: string;
        category: string;
        subject: string;
        description: string;
        priority: "LOW" | "MEDIUM" | "HIGH";
        status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
        createdAt: string;
        messages: Array<{
          id: string;
          senderName: string;
          body: string;
          createdAt: string;
        }>;
      };
    }> {
      return request("/api/mobile/support", {
        method: "POST",
        body: JSON.stringify({ action: "CREATE_TICKET", ...payload }),
      });
    },

    replySupportTicket(payload: { ticketCode: string; message: string }): Promise<{
      success: boolean;
      reply: {
        id: string;
        senderName: string;
        body: string;
        createdAt: string;
      };
    }> {
      return request("/api/mobile/support", {
        method: "POST",
        body: JSON.stringify({ action: "REPLY_TICKET", ...payload }),
      });
    },

    getMobileSettings(): Promise<{
      success: boolean;
      settings: {
        preferences: {
          locale: "en" | "hi" | "ar";
          themeMode: "light" | "dark" | "system";
          fontSize: "small" | "medium" | "large";
          wifiOnlyVideo: boolean;
          downloadOverMobileData: boolean;
        };
        notifications: {
          academicUpdates: boolean;
          feeAlerts: boolean;
          attendanceAlerts: boolean;
          noticesAlerts: boolean;
          transportAlerts: boolean;
          supportUpdates: boolean;
          pushChannel: boolean;
          emailChannel: boolean;
        };
        security: {
          twoFactorEnabled: boolean;
          emailVerified: boolean;
          phoneVerified: boolean;
          devices: Array<{
            id: string;
            name: string;
            platform: string;
            lastActiveAt: string;
            current: boolean;
          }>;
        };
        privacy: {
          profileVisibility: "school" | "class" | "private";
          analyticsOptIn: boolean;
          dataSharingConsent: boolean;
        };
        profileOverrides: {
          displayName?: string;
          phone?: string;
          email?: string;
        };
      };
    }> {
      return request("/api/mobile/preferences");
    },

    updateMobileSettings(payload: Record<string, unknown>): Promise<{
      success: boolean;
      message?: string;
      settings?: {
        preferences: {
          locale: "en" | "hi" | "ar";
          themeMode: "light" | "dark" | "system";
          fontSize: "small" | "medium" | "large";
          wifiOnlyVideo: boolean;
          downloadOverMobileData: boolean;
        };
        notifications: {
          academicUpdates: boolean;
          feeAlerts: boolean;
          attendanceAlerts: boolean;
          noticesAlerts: boolean;
          transportAlerts: boolean;
          supportUpdates: boolean;
          pushChannel: boolean;
          emailChannel: boolean;
        };
        security: {
          twoFactorEnabled: boolean;
          emailVerified: boolean;
          phoneVerified: boolean;
          devices: Array<{
            id: string;
            name: string;
            platform: string;
            lastActiveAt: string;
            current: boolean;
          }>;
        };
        privacy: {
          profileVisibility: "school" | "class" | "private";
          analyticsOptIn: boolean;
          dataSharingConsent: boolean;
        };
        profileOverrides: {
          displayName?: string;
          phone?: string;
          email?: string;
        };
      };
      exportBundle?: Record<string, unknown>;
    }> {
      return request("/api/mobile/preferences", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    getMe(): Promise<
      Omit<MobileSessionPayload, "token" | "expiresAt"> & { success: boolean }
    > {
      return request("/api/mobile/auth/me");
    },

    switchRole(role: "STUDENT" | "PARENT" | "TEACHER"): Promise<{
      success: boolean;
      activeRole: "STUDENT" | "PARENT" | "TEACHER";
      authorizedRoles: string[];
    }> {
      return request("/api/mobile/auth/switch-role", {
        method: "POST",
        body: JSON.stringify({ role }),
      });
    },

    updateStudentPhoto(payload: {
      studentId?: string;
      fileName: string;
      mimeType: string;
      contentBase64: string;
    }): Promise<{
      success: boolean;
      photoKey: string;
      photoUrl: string;
    }> {
      return request("/api/mobile/student/photo", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    getRouteGeometry(points: Array<{ lat: number; lng: number }>): Promise<{
      success: boolean;
      route: {
        coordinates: Array<[number, number]>;
        distanceMeters: number;
        durationSeconds: number;
        isTrafficAware: false;
        provider: "osrm" | "straight-line-fallback";
      };
    }> {
      const waypoints = points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";");
      return request(`/api/school/transport/route-geometry?waypoints=${encodeURIComponent(waypoints)}`);
    },

    getLiveTransportWorkspace(): Promise<{
      success: boolean;
      snapshot: {
        activeTrips: Array<{
          id: string;
          routeId: string;
          routeName: string;
          vehicleId: string;
          vehicleCode: string | null;
          driverName: string | null;
          tripMode: "PICKUP" | "DROP";
          status: "IN_PROGRESS" | "COMPLETED" | "SOS_ALERT";
          startedAt: string;
          endedAt: string | null;
          lastLat: number | null;
          lastLng: number | null;
          lastSpeedKmh: number | null;
          lastHeading: number | null;
          lastPingAt: string | null;
          sosReason: string | null;
        }>;
        recentTrips: Array<{
          id: string;
          routeId: string;
          routeName: string;
          vehicleId: string;
          vehicleCode: string | null;
          driverName: string | null;
          tripMode: "PICKUP" | "DROP";
          status: "IN_PROGRESS" | "COMPLETED" | "SOS_ALERT";
          startedAt: string;
          endedAt: string | null;
        }>;
        livePositions: Record<
          string,
          {
            tripId: string;
            schoolId: string;
            vehicleId: string;
            lat: number;
            lng: number;
            speedKmh: number | null;
            heading: number | null;
            recordedAt: string;
            status: "IN_PROGRESS" | "COMPLETED" | "SOS_ALERT";
          }
        >;
      };
    }> {
      return request("/api/school/transport/live");
    },

    mutateLiveBusTrip(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
      return request("/api/school/transport/live", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    request,
  };
}
