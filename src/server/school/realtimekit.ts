import {
  addRealtimeKitParticipant,
  createRealtimeKitMeeting,
  DEFAULT_REALTIMEKIT_HOST_PRESET,
  DEFAULT_REALTIMEKIT_PARTICIPANT_PRESET,
  resolveRealtimeKitConfig,
  type CommsActiveRoomCallDTO,
  type RealtimeKitCallSessionGrant,
} from "@scholonix/comms-contracts";
import {
  clearCachedActiveGroupCall,
  clearCachedRealtimeKitMeetingId,
  getCachedActiveGroupCall,
  getCachedRealtimeKitMeetingId,
  setCachedActiveGroupCall,
  setCachedRealtimeKitMeetingId,
} from "./comms-redis-cache";

export interface RealtimeKitNotConfigured {
  configured: false;
  provider: "REALTIMEKIT";
  message: string;
}

const ROOM_MEETING_TTL_SECONDS = 2 * 60 * 60;
const inMemoryRoomMeetings = new Map<string, { meetingId: string; expiresAtMs: number }>();
const inMemoryActiveGroupCalls = new Map<
  string,
  { call: CommsActiveRoomCallDTO; expiresAtMs: number }
>();

function memoryKey(schoolId: string, roomId: string): string {
  return `${schoolId}:${roomId}`;
}

async function resolveCachedRoomMeetingId(schoolId: string, roomId: string): Promise<string | null> {
  const key = memoryKey(schoolId, roomId);
  const mem = inMemoryRoomMeetings.get(key);
  if (mem && mem.expiresAtMs > Date.now()) {
    return mem.meetingId;
  }
  inMemoryRoomMeetings.delete(key);

  const remote = await getCachedRealtimeKitMeetingId(schoolId, roomId);
  if (remote) {
    inMemoryRoomMeetings.set(key, {
      meetingId: remote,
      expiresAtMs: Date.now() + ROOM_MEETING_TTL_SECONDS * 1000,
    });
    return remote;
  }
  return null;
}

async function cacheRoomMeetingId(schoolId: string, roomId: string, meetingId: string): Promise<void> {
  inMemoryRoomMeetings.set(memoryKey(schoolId, roomId), {
    meetingId,
    expiresAtMs: Date.now() + ROOM_MEETING_TTL_SECONDS * 1000,
  });
  await setCachedRealtimeKitMeetingId(schoolId, roomId, meetingId, ROOM_MEETING_TTL_SECONDS);
}

export async function clearRoomMeetingCache(schoolId: string, roomId: string): Promise<void> {
  inMemoryRoomMeetings.delete(memoryKey(schoolId, roomId));
  await clearCachedRealtimeKitMeetingId(schoolId, roomId);
}

export async function getActiveGroupRoomCall(
  schoolId: string,
  roomId: string,
): Promise<CommsActiveRoomCallDTO | null> {
  const key = memoryKey(schoolId, roomId);
  const mem = inMemoryActiveGroupCalls.get(key);
  if (mem && mem.expiresAtMs > Date.now()) {
    return mem.call;
  }
  inMemoryActiveGroupCalls.delete(key);

  const remote = await getCachedActiveGroupCall(schoolId, roomId);
  if (remote) {
    inMemoryActiveGroupCalls.set(key, {
      call: remote,
      expiresAtMs: Date.now() + ROOM_MEETING_TTL_SECONDS * 1000,
    });
    return remote;
  }
  return null;
}

export async function setActiveGroupRoomCall(
  schoolId: string,
  roomId: string,
  call: CommsActiveRoomCallDTO,
): Promise<void> {
  inMemoryActiveGroupCalls.set(memoryKey(schoolId, roomId), {
    call,
    expiresAtMs: Date.now() + ROOM_MEETING_TTL_SECONDS * 1000,
  });
  await setCachedActiveGroupCall(schoolId, roomId, call, ROOM_MEETING_TTL_SECONDS);
}

export async function clearActiveGroupRoomCall(schoolId: string, roomId: string): Promise<void> {
  inMemoryActiveGroupCalls.delete(memoryKey(schoolId, roomId));
  await clearCachedActiveGroupCall(schoolId, roomId);
}

export async function listActiveGroupRoomCallsForRooms(
  schoolId: string,
  roomIds: string[],
): Promise<Record<string, CommsActiveRoomCallDTO>> {
  const entries = await Promise.all(
    roomIds.map(async (rid) => {
      const active = await getActiveGroupRoomCall(schoolId, rid);
      return active ? ([rid, active] as const) : null;
    }),
  );
  const out: Record<string, CommsActiveRoomCallDTO> = {};
  for (const entry of entries) {
    if (entry) out[entry[0]] = entry[1];
  }
  return out;
}

export function resetRealtimeKitCacheForTests(): void {
  inMemoryRoomMeetings.clear();
  inMemoryActiveGroupCalls.clear();
}

export async function issueRealtimeKitRoomSession(params: {
  schoolId: string;
  roomId: string;
  roomType?: "CLASS" | "GROUP" | "DM";
  roomTitle?: string;
  callType: "AUDIO" | "VIDEO";
  userId: string;
  userName: string;
  role: string;
  meetingIdOverride?: string | null;
  forceNewMeeting?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<
  | (RealtimeKitCallSessionGrant & { isNewMeeting: boolean })
  | RealtimeKitNotConfigured
> {
  const config = resolveRealtimeKitConfig();
  if (!config) {
    return {
      configured: false,
      provider: "REALTIMEKIT",
      message:
        "Cloudflare RealtimeKit calling requires CF_ACCOUNT_ID, CF_REALTIME_APP_ID, and CF_API_TOKEN in your server environment.",
    };
  }

  const normalizedRole = String(params.role || "").toUpperCase();
  const isGroupOrClass = params.roomType === "GROUP" || params.roomType === "CLASS";
  // In Group / Class calls only TEACHER holds host privileges; all other members join as participants.
  const isHostRole = isGroupOrClass
    ? normalizedRole === "TEACHER"
    : normalizedRole === "TEACHER" ||
      normalizedRole === "ADMIN" ||
      normalizedRole === "PRINCIPAL" ||
      normalizedRole === "STAFF" ||
      normalizedRole === "PLATFORM_SUPER_ADMIN" ||
      normalizedRole === "COMPANY_ADMIN";
  const presetName = isHostRole
    ? config.hostPreset || DEFAULT_REALTIMEKIT_HOST_PRESET
    : config.participantPreset || DEFAULT_REALTIMEKIT_PARTICIPANT_PRESET;

  if (params.forceNewMeeting) {
    await clearRoomMeetingCache(params.schoolId, params.roomId);
  }

  let meetingId = params.forceNewMeeting
    ? null
    : params.meetingIdOverride?.trim() ||
      (await resolveCachedRoomMeetingId(params.schoolId, params.roomId));
  let isNewMeeting = false;

  if (meetingId) {
    try {
      const added = await addRealtimeKitParticipant({
        config,
        meetingId,
        userId: params.userId,
        name: params.userName,
        presetName,
        fetchImpl: params.fetchImpl,
      });
      await cacheRoomMeetingId(params.schoolId, params.roomId, meetingId);
      return {
        configured: true,
        provider: "REALTIMEKIT",
        meetingId,
        authToken: added.authToken,
        callType: params.callType,
        roomId: params.roomId,
        isNewMeeting: false,
      };
    } catch {
      await clearRoomMeetingCache(params.schoolId, params.roomId);
      meetingId = null;
    }
  }

  const created = await createRealtimeKitMeeting({
    config,
    title: params.roomTitle
      ? `ScholoNix · ${params.roomTitle}`.slice(0, 200)
      : `scholonix-${params.schoolId}-${params.roomId}`,
    keepAliveSeconds: 180,
    fetchImpl: params.fetchImpl,
  });
  meetingId = created.meetingId;
  isNewMeeting = true;
  await cacheRoomMeetingId(params.schoolId, params.roomId, meetingId);

  const added = await addRealtimeKitParticipant({
    config,
    meetingId,
    userId: params.userId,
    name: params.userName,
    presetName,
    fetchImpl: params.fetchImpl,
  });

  return {
    configured: true,
    provider: "REALTIMEKIT",
    meetingId,
    authToken: added.authToken,
    callType: params.callType,
    roomId: params.roomId,
    isNewMeeting,
  };
}
