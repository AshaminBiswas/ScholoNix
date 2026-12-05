import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { billingLifecycleService } from "@/server/platform/billing-lifecycle-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "";
    if (!secret) {
      return NextResponse.json(
        { error: { code: "WEBHOOK_NOT_CONFIGURED", message: "Razorpay webhook secret is not configured." } },
        { status: 503 },
      );
    }

    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");
    const eventIdHeader = req.headers.get("x-razorpay-event-id");

    const result = await billingLifecycleService.processRazorpayWebhook({
      rawBody,
      signatureHeader: signature,
      secret,
      eventIdHeader,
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
