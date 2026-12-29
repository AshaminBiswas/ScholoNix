import type { CommsCallType, CommsConversationType, CommsRole, TenantCommsSettingsDTO } from "./types";

export interface CommsCallPermissionResult {
  audio: boolean;
  video: boolean;
  isGroupOrClass: boolean;
  canStartInRoom: boolean;
  restrictionReason: string | null;
}

/**
 * Canonical authorization matrix for ScholoNix P2P (DM) and P2C (Group / Class) calling:
 * - P2P (`DM`): both peers can initiate audio/video subject to tenant policy & driver safety rules.
 * - P2C (`GROUP` / `CLASS`): strictly `TEACHER` only can initiate calls; all other roles
 *   (`ADMIN`, `PRINCIPAL`, `STAFF`, `STUDENT`, `PARENT`, `DRIVER`, platform admins) can only
 *   join an active call started by a teacher.
 */
export function evaluateCommsCallPermission(params: {
  actorRole: CommsRole | string;
  roomType: CommsConversationType;
  subtype?: string | null;
  isLocked: boolean;
  settings: Pick<
    TenantCommsSettingsDTO,
    | "audioCallsEnabled"
    | "videoCallsEnabled"
    | "groupCallsEnabled"
    | "studentCallingPolicy"
    | "parentDriverChatMode"
  >;
}): CommsCallPermissionResult {
  const { actorRole, roomType, subtype, isLocked, settings } = params;
  const isGroupOrClass = roomType === "GROUP" || roomType === "CLASS";
  const normalizedRole = String(actorRole || "").toUpperCase();

  if (isLocked) {
    return {
      audio: false,
      video: false,
      isGroupOrClass,
      canStartInRoom: false,
      restrictionReason: "Calls are disabled while this conversation is locked.",
    };
  }

  if (isGroupOrClass) {
    if (!settings.groupCallsEnabled) {
      return {
        audio: false,
        video: false,
        isGroupOrClass: true,
        canStartInRoom: false,
        restrictionReason: "Group/class calls are disabled by your school policy.",
      };
    }

    if (normalizedRole !== "TEACHER") {
      return {
        audio: false,
        video: false,
        isGroupOrClass: true,
        canStartInRoom: false,
        restrictionReason: "Only teachers can initiate calls in group or class conversations.",
      };
    }

    const audio = Boolean(settings.audioCallsEnabled);
    const video = Boolean(settings.videoCallsEnabled) && subtype !== "TRIP_CHAT";
    return {
      audio,
      video,
      isGroupOrClass: true,
      canStartInRoom: audio || video,
      restrictionReason: null,
    };
  }

  // P2P (DM) call permissions
  if (normalizedRole === "DRIVER" || subtype === "TRIP_CHAT") {
    const tripAllowed =
      subtype === "TRIP_CHAT" ? settings.parentDriverChatMode !== "DISABLED" : true;
    const audio = Boolean(settings.audioCallsEnabled) && tripAllowed;
    return {
      audio,
      video: false,
      isGroupOrClass: false,
      canStartInRoom: audio,
      restrictionReason: null,
    };
  }

  if (normalizedRole === "STUDENT") {
    if (settings.studentCallingPolicy === "DISABLED") {
      return {
        audio: false,
        video: false,
        isGroupOrClass: false,
        canStartInRoom: false,
        restrictionReason: "Student calling is disabled by your school policy.",
      };
    }
    const audio = Boolean(settings.audioCallsEnabled);
    const video = Boolean(settings.videoCallsEnabled);
    return {
      audio,
      video,
      isGroupOrClass: false,
      canStartInRoom: audio || video,
      restrictionReason: null,
    };
  }

  const audio = Boolean(settings.audioCallsEnabled);
  const video = Boolean(settings.videoCallsEnabled);
  return {
    audio,
    video,
    isGroupOrClass: false,
    canStartInRoom: audio || video,
    restrictionReason: null,
  };
}

export function validateSocketCallInitiation(params: {
  actorRole: CommsRole | string;
  roomType: string;
  subtype: string | null;
  scope?: string | null;
  isLocked: boolean;
  callType: CommsCallType;
}): { ok: true } | { ok: false; code: string; error: string } {
  const normalizedRole = String(params.actorRole || "").toUpperCase();
  const normalizedRoomType = String(params.roomType || "").toUpperCase();
  const normalizedScope = String(params.scope || "").toUpperCase();

  if (params.isLocked) {
    return {
      ok: false,
      code: "ROOM_LOCKED",
      error: "Calls are disabled while room is locked.",
    };
  }

  if (
    (normalizedRole === "DRIVER" || params.subtype === "TRIP_CHAT") &&
    params.callType === "VIDEO"
  ) {
    return {
      ok: false,
      code: "DRIVER_VIDEO_DISABLED",
      error: "Video calling is disabled for driver safety. Use audio call instead.",
    };
  }

  const isGroupOrClass =
    normalizedRoomType === "GROUP" ||
    normalizedRoomType === "CLASS" ||
    normalizedScope === "GROUP" ||
    normalizedScope === "CLASS";

  if (isGroupOrClass && normalizedRole !== "TEACHER") {
    return {
      ok: false,
      code: "TEACHER_ONLY_GROUP_CALL",
      error: "Only teachers can initiate calls in group or class conversations.",
    };
  }

  return { ok: true };
}
