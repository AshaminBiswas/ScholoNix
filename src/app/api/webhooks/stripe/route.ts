import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { billingLifecycleService } from "@/server/platform/billing-lifecycle-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || "";
    if (!secret) {
      return NextResponse.json(
        { error: { code: "WEBHOOK_NOT_CONFIGURED", message: "Stripe webhook secret is not configured." } },
        { status: 503 },
      );
    }

    const rawBody = await req.text();
    const signature = req.headers.get("stripe-signature");

    const result = await billingLifecycleService.processStripeWebhook({
      rawBody,
      signatureHeader: signature,
      secret,
    });

    return NextResponse.json({
      success: true,
      duplicate: result.duplicate,
      processed: result.processed,
      eventId: result.event.providerEventId,
      processingStatus: result.event.processingStatus,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
