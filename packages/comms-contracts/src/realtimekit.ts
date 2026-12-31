export const REALTIMEKIT_API_BASE = "https://api.cloudflare.com/client/v4";
export const DEFAULT_REALTIMEKIT_HOST_PRESET = "group_call_host";
export const DEFAULT_REALTIMEKIT_PARTICIPANT_PRESET = "group_call_participant";

export interface CloudflareRealtimeKitConfig {
  accountId: string;
  appId: string;
  apiToken: string;
  hostPreset: string;
  participantPreset: string;
}

export interface RealtimeKitBindingMeeting {
  id: string;
  addParticipant(options: {
    custom_participant_id: string;
    preset_name: string;
    name?: string | null;
    picture?: string | null;
    token?: { not_before?: string; expires_on?: string };
  }): Promise<{ id: string; token: string }>;
}

export interface RealtimeKitBindingLike {
  createMeeting(options?: {
    title?: string | null;
    record_on_start?: boolean | null;
    persist_chat?: boolean;
    session_keep_alive_time_in_secs?: number;
  }): Promise<RealtimeKitBindingMeeting>;
}

export interface RealtimeKitSessionParticipant {
  userId: string;
  name: string;
  presetName?: string;
}

export interface RealtimeKitCallSessionResult {
  meetingId: string;
  hostAuthToken: string;
  participantTokens: Record<string, string>;
}

function readRuntimeEnv(envLike?: Record<string, string | undefined>): Record<string, string | undefined> {
  if (envLike) return envLike;
  const g = globalThis as { process?: { env?: Record<string, string | undefined> } };
  return g.process?.env ?? {};
}

function sanitizeEnvValue(raw: string | undefined): string {
  if (!raw) return "";
  return raw.replace(/["']/g, "").trim();
}

export function resolveRealtimeKitConfig(
  envLike?: Record<string, string | undefined>,
): CloudflareRealtimeKitConfig | null {
  const env = readRuntimeEnv(envLike);
  const accountId = sanitizeEnvValue(env.CF_ACCOUNT_ID || env.CLOUDFLARE_ACCOUNT_ID);
  const appId = sanitizeEnvValue(env.CF_REALTIME_APP_ID || env.CF_REALTIMEKIT_APP_ID);
  const apiToken = sanitizeEnvValue(env.CF_API_TOKEN || env.CF_REALTIME_API_TOKEN).replace(
    /^Bearer\s+/i,
    "",
  );
  if (!accountId || !appId || !apiToken) return null;

  return {
    accountId,
    appId,
    apiToken,
    hostPreset:
      sanitizeEnvValue(env.CF_REALTIME_PRESET_HOST) || DEFAULT_REALTIMEKIT_HOST_PRESET,
    participantPreset:
      sanitizeEnvValue(env.CF_REALTIME_PRESET_PARTICIPANT) ||
      DEFAULT_REALTIMEKIT_PARTICIPANT_PRESET,
  };
}

export function hasRealtimeKitConfigured(
  envLike?: Record<string, string | undefined>,
  binding?: RealtimeKitBindingLike | null,
): boolean {
  return Boolean(binding || resolveRealtimeKitConfig(envLike));
}

function clampKeepAliveSeconds(seconds?: number): number {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return 120;
  return Math.max(60, Math.min(600, Math.floor(seconds)));
}

function normalizeDisplayName(name: string, fallback = "Participant"): string {
  const cleaned = name.trim().slice(0, 120);
  return cleaned.length > 0 ? cleaned : fallback;
}

async function parseCloudflareJson<T>(res: Response, actionLabel: string): Promise<T> {
  const raw = await res.text().catch(() => "");
  type CfResponseEnvelope<R> = {
    success?: boolean;
    result?: R;
    data?: R;
    errors?: Array<{ code?: number; message?: string }>;
    message?: string;
  };
  let parsed: CfResponseEnvelope<T> | null = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw) as CfResponseEnvelope<T>;
    } catch {
      parsed = null;
    }
  }
  if (!res.ok || parsed?.success === false) {
    const apiErr =
      parsed?.errors
        ?.map((e: { message?: string }) => e.message)
        .filter(Boolean)
        .join("; ") ||
      parsed?.message ||
      raw.slice(0, 200) ||
      `HTTP ${res.status}`;
    throw new Error(`Cloudflare RealtimeKit ${actionLabel} failed (${res.status}): ${apiErr}`);
  }
  const payload = parsed?.result ?? parsed?.data;
  if (!payload) {
    throw new Error(`Cloudflare RealtimeKit ${actionLabel} returned empty payload.`);
  }
  return payload;
}

export async function createRealtimeKitMeeting(params: {
  config?: CloudflareRealtimeKitConfig | null;
  binding?: RealtimeKitBindingLike | null;
  title: string;
  keepAliveSeconds?: number;
  fetchImpl?: typeof fetch;
}): Promise<{ meetingId: string; bindingMeeting?: RealtimeKitBindingMeeting }> {
  const title = normalizeDisplayName(params.title, "ScholoNix Call").slice(0, 240);
  const keepAlive = clampKeepAliveSeconds(params.keepAliveSeconds);

  if (params.binding) {
    const meeting = await params.binding.createMeeting({
      title,
      record_on_start: false,
      persist_chat: false,
      session_keep_alive_time_in_secs: keepAlive,
    });
    if (!meeting?.id) {
      throw new Error("Cloudflare RealtimeKit binding returned meeting without id.");
    }
    return { meetingId: meeting.id, bindingMeeting: meeting };
  }

  const config = params.config;
  if (!config) {
    throw new Error(
      "Cloudflare RealtimeKit is not configured. Set CF_ACCOUNT_ID, CF_REALTIME_APP_ID, and CF_API_TOKEN.",
    );
  }
  const fetchFn = params.fetchImpl ?? fetch;
  const endpoint = `${REALTIMEKIT_API_BASE}/accounts/${encodeURIComponent(config.accountId)}/realtime/kit/${encodeURIComponent(config.appId)}/meetings`;
  const res = await fetchFn(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title,
      record_on_start: false,
      persist_chat: false,
      session_keep_alive_time_in_secs: keepAlive,
    }),
  });
  const result = await parseCloudflareJson<{ id?: string }>(res, "createMeeting");
  if (!result.id) {
    throw new Error("Cloudflare RealtimeKit createMeeting response missing meeting id.");
  }
  return { meetingId: result.id };
}

export async function addRealtimeKitParticipant(params: {
  config?: CloudflareRealtimeKitConfig | null;
  bindingMeeting?: RealtimeKitBindingMeeting | null;
  meetingId: string;
  userId: string;
  name: string;
  presetName?: string;
  ttlSeconds?: number;
  fetchImpl?: typeof fetch;
}): Promise<{ participantId: string; authToken: string }> {
  const ttl = Math.max(300, Math.min(86_400, Math.floor(params.ttlSeconds ?? 14_400)));
  const expiresOn = new Date(Date.now() + ttl * 1000).toISOString();
  const displayName = normalizeDisplayName(params.name);

  if (params.bindingMeeting) {
    const preset = params.presetName || DEFAULT_REALTIMEKIT_HOST_PRESET;
    const p = await params.bindingMeeting.addParticipant({
      custom_participant_id: params.userId,
      preset_name: preset,
      name: displayName,
      token: { expires_on: expiresOn },
    });
    if (!p?.token) {
      throw new Error("Cloudflare RealtimeKit binding addParticipant returned empty token.");
    }
    return { participantId: p.id, authToken: p.token };
  }

  const config = params.config;
  if (!config) {
    throw new Error(
      "Cloudflare RealtimeKit is not configured. Set CF_ACCOUNT_ID, CF_REALTIME_APP_ID, and CF_API_TOKEN.",
    );
  }
  const fetchFn = params.fetchImpl ?? fetch;
  const endpoint = `${REALTIMEKIT_API_BASE}/accounts/${encodeURIComponent(config.accountId)}/realtime/kit/${encodeURIComponent(config.appId)}/meetings/${encodeURIComponent(params.meetingId)}/participants`;

  const attempt = async (presetName: string) => {
    const res = await fetchFn(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: displayName,
        preset_name: presetName,
        custom_participant_id: params.userId,
        token: { expires_on: expiresOn },
      }),
    });
    return parseCloudflareJson<{ id?: string; token?: string }>(res, "addParticipant");
  };

  const primaryPreset = params.presetName || config.participantPreset;
  let result: { id?: string; token?: string };
  try {
    result = await attempt(primaryPreset);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (primaryPreset !== config.hostPreset && /preset|404|400/i.test(msg)) {
      result = await attempt(config.hostPreset);
    } else {
      throw err;
    }
  }

  if (!result.token) {
    throw new Error("Cloudflare RealtimeKit addParticipant response missing participant token.");
  }
  return {
    participantId: result.id ?? params.userId,
    authToken: result.token,
  };
}

export async function createRealtimeKitCallSession(params: {
  config?: CloudflareRealtimeKitConfig | null;
  binding?: RealtimeKitBindingLike | null;
  title: string;
  hostUser: RealtimeKitSessionParticipant;
  participants: RealtimeKitSessionParticipant[];
  keepAliveSeconds?: number;
  ttlSeconds?: number;
  fetchImpl?: typeof fetch;
}): Promise<RealtimeKitCallSessionResult> {
  const { meetingId, bindingMeeting } = await createRealtimeKitMeeting({
    config: params.config,
    binding: params.binding,
    title: params.title,
    keepAliveSeconds: params.keepAliveSeconds,
    fetchImpl: params.fetchImpl,
  });

  const hostPreset =
    params.hostUser.presetName || params.config?.hostPreset || DEFAULT_REALTIMEKIT_HOST_PRESET;
  const fallbackMemberPreset =
    params.config?.participantPreset || DEFAULT_REALTIMEKIT_PARTICIPANT_PRESET;

  const uniqueTargets = params.participants.filter((p) => p.userId !== params.hostUser.userId);
  const [hostAdded, ...targetAdded] = await Promise.all([
    addRealtimeKitParticipant({
      config: params.config,
      bindingMeeting,
      meetingId,
      userId: params.hostUser.userId,
      name: params.hostUser.name,
      presetName: hostPreset,
      ttlSeconds: params.ttlSeconds,
      fetchImpl: params.fetchImpl,
    }),
    ...uniqueTargets.map((target) =>
      addRealtimeKitParticipant({
        config: params.config,
        bindingMeeting,
        meetingId,
        userId: target.userId,
        name: target.name,
        presetName: target.presetName || fallbackMemberPreset,
        ttlSeconds: params.ttlSeconds,
        fetchImpl: params.fetchImpl,
      }).then((res) => ({ userId: target.userId, authToken: res.authToken })),
    ),
  ]);

  const participantTokens: Record<string, string> = {};
  for (const item of targetAdded) {
    participantTokens[item.userId] = item.authToken;
  }

  return {
    meetingId,
    hostAuthToken: hostAdded.authToken,
    participantTokens,
  };
}
