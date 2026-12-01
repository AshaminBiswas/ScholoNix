import { NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { platformPlansService } from "@/server/platform/platform-plans-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { plans, settings, activeCampaigns } =
      await platformPlansService.listPublicPlansAndSettings();
    return NextResponse.json(
      {
        success: true,
        plans,
        settings,
        activeCampaigns,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
