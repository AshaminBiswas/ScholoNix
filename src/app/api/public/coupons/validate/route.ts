import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RateLimitExceededError, toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis";
import { platformPlansService } from "@/server/platform/platform-plans-service";

export const dynamic = "force-dynamic";

const validateCouponBodySchema = z.object({
  code: z.string().trim().min(2).max(40),
  planCode: z.string().trim().min(1).max(60),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
});

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const rate = await checkRateLimit(`coupon-validate:${ip}`, 30, 300);
    if (!rate.allowed) {
      throw new RateLimitExceededError("Too many coupon checks. Try again shortly.");
    }

    const body = await req.json();
    const parsed = validateCouponBodySchema.parse(body);

    const validation = await platformPlansService.validatePublicCoupon(parsed);
    return NextResponse.json({ success: true, ...validation });
  } catch (error) {
    return toErrorResponse(error);
  }
}
