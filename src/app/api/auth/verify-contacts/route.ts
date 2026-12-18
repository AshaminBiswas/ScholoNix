import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RateLimitExceededError, toErrorResponse } from "@/lib/errors";
import { contactVerificationService } from "@/server/auth/contact-verification-service";
import { sessionService } from "@/server/auth/session-service";
import { checkRateLimit } from "@/server/integrations/redis";

export const dynamic = "force-dynamic";

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("SEND_OTP"),
    channel: z.enum(["EMAIL", "SMS"]),
    targetValue: z.string().trim().max(255).optional().nullable(),
  }),
  z.object({
    action: z.literal("VERIFY_OTP"),
    channel: z.enum(["EMAIL", "SMS"]),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Please enter the 6-digit verification code."),
    targetValue: z.string().trim().max(255).optional().nullable(),
  }),
]);

export async function GET(req: NextRequest) {
  try {
    const session = await sessionService.getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
        { status: 401 },
      );
    }

    const state = await contactVerificationService.resolveStateForUser(session.user);
    return NextResponse.json({ success: true, data: state });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await sessionService.getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
        { status: 401 },
      );
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const userAgent = req.headers.get("user-agent") || undefined;

    const body = await req.json();
    const parsed = postSchema.parse(body);

    if (parsed.action === "SEND_OTP") {
      const rl = await checkRateLimit(`verify_contacts_send:${session.user.id}`, 12, 300);
      if (!rl.allowed) {
        throw new RateLimitExceededError(
          `Too many verification code requests. Please wait ${rl.resetInSeconds}s and try again.`,
        );
      }

      const data = await contactVerificationService.sendVerificationOtp({
        user: session.user,
        channel: parsed.channel,
        targetValue: parsed.targetValue,
        ipAddress: ip,
        userAgent,
      });
      return NextResponse.json({ success: true, data });
    }

    const rl = await checkRateLimit(`verify_contacts_check:${session.user.id}`, 20, 300);
    if (!rl.allowed) {
      throw new RateLimitExceededError(
        "Too many verification attempts. Please wait a few minutes before trying again.",
      );
    }

    const verified = await contactVerificationService.verifyContactOtp({
      user: session.user,
      channel: parsed.channel,
      code: parsed.code,
      targetValue: parsed.targetValue,
      ipAddress: ip,
      userAgent,
    });
    return NextResponse.json({ success: true, data: verified.state });
  } catch (error) {
    return toErrorResponse(error);
  }
}
