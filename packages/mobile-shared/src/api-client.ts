import type {
  MobileAppSurface,
  MobileEntitlementSnapshot,
  MobileSessionPayload,
  MobileSubscriptionLifecycle,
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

    request,
  };
}
