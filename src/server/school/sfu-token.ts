import "server-only";
import { SignJWT } from "jose";

export interface LiveKitGroupCallGrant {
  configured: true;
  provider: "LIVEKIT";
  sfuUrl: string;
  sfuToken: string;
  roomName: string;
  canPublishAudio: boolean;
  canPublishVideo: boolean;
  expiresAt: string;
}

export interface LiveKitNotConfigured {
  configured: false;
  provider: "WEBRTC";
  message: string;
}

/**
 * Mints a standard LiveKit HS256 JWT AccessToken using `jose` (zero extra dependencies).
 * Works with free self-hosted LiveKit OSS or LiveKit Cloud free tier for 10–60 student class calls.
 * Strictly scopes room names by `schoolId` so tenants can never collide or eavesdrop.
 */
export async function mintLiveKitGroupCallToken(params: {
  schoolId: string;
  roomId: string;
  userId: string;
  userName: string;
  role: string;
  canPublishAudio: boolean;
  canPublishVideo: boolean;
  ttlSeconds?: number;
}): Promise<LiveKitGroupCallGrant | LiveKitNotConfigured> {
  const sfuUrl = process.env.LIVEKIT_URL?.trim() || "";
  const apiKey = process.env.LIVEKIT_API_KEY?.trim() || "";
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim() || "";

  if (!sfuUrl || !apiKey || !apiSecret) {
    return {
      configured: false,
      provider: "WEBRTC",
      message:
        "Group/class calls (10–60 participants) require LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET in your server environment (free LiveKit Cloud or self-hosted LiveKit OSS).",
    };
  }

  const ttl = Math.min(7200, Math.max(300, params.ttlSeconds ?? 3600));
  const nowSec = Math.floor(Date.now() / 1000);
  const roomName = `scholonix-${params.schoolId}-${params.roomId}`;

  const token = await new SignJWT({
    name: params.userName.slice(0, 120),
    metadata: JSON.stringify({
      schoolId: params.schoolId,
      role: params.role,
    }),
    video: {
      room: roomName,
      roomJoin: true,
      canPublish: params.canPublishAudio || params.canPublishVideo,
      canSubscribe: true,
      canPublishData: true,
      roomAdmin:
        params.role === "ADMIN" ||
        params.role === "PRINCIPAL" ||
        params.role === "TEACHER",
    },
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(apiKey)
    .setSubject(params.userId)
    .setNotBefore(nowSec - 10)
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + ttl)
    .sign(new TextEncoder().encode(apiSecret));

  return {
    configured: true,
    provider: "LIVEKIT",
    sfuUrl,
    sfuToken: token,
    roomName,
    canPublishAudio: params.canPublishAudio,
    canPublishVideo: params.canPublishVideo,
    expiresAt: new Date((nowSec + ttl) * 1000).toISOString(),
  };
}
