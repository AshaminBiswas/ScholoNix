import { NextResponse } from "next/server";
import { z } from "zod";
import { sanitizedText } from "@/lib/validators/input-sanitizer";
import { checkRateLimit } from "@/server/integrations/redis";
import { platformRepository } from "@/server/platform/platform-repository";

const feedbackSchema = z.object({
  category: z.enum([
    "General Experience",
    "Feature Request",
    "Bug Report",
    "Design & Usability",
    "Administration & Billing",
  ], {
    errorMap: () => ({ message: "Please select a valid feedback category" }),
  }),
  rating: z.number().int().min(1, "Please choose a rating").max(5, "Rating cannot exceed 5"),
  sentiment: z.enum(["love", "happy", "neutral", "unhappy"]).optional(),
  module: sanitizedText(100, { min: 0 }).optional().or(z.literal("")),
  feedback: sanitizedText(2500, {
    min: 5,
    message: "Feedback message must be at least 5 characters",
    allowNewlines: true,
  }),
  role: sanitizedText(100, { min: 0 }).optional().or(z.literal("")),
  email: z.string().trim().email("Please provide a valid email address").optional().or(z.literal("")),
  schoolName: sanitizedText(150, { min: 0 }).optional().or(z.literal("")),
});

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "127.0.0.1";
    const rateCheck = await checkRateLimit(`public_feedback:${ip}`, 10, 300);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many feedback submissions. Please wait a few minutes and try again.",
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const result = feedbackSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          errors: result.error.flatten().fieldErrors,
          message: "Please review the feedback inputs.",
        },
        { status: 400 }
      );
    }

    const { category, rating, sentiment, module, feedback, role, email, schoolName } = result.data;
    const referenceId = `FDBK-${Date.now().toString().slice(-6)}`;

    await platformRepository.createSupportTicket({
      referenceCode: referenceId,
      source: "FEEDBACK_FORM",
      senderName: email || schoolName || "Anonymous Educator",
      senderEmail: email || null,
      schoolName: schoolName || null,
      role: role || null,
      category,
      subject: `${category} (${rating}/5★${module ? ` · ${module}` : ""})`,
      message: feedback,
      rating,
      sentiment: sentiment || null,
      module: module || null,
      priority: rating <= 2 ? "HIGH" : "LOW",
    });

    return NextResponse.json({
      success: true,
      message: "Thank you for sharing your feedback! Your insights help our team make ScholoNix even better for educators and parents.",
      referenceId,
      received: {
        category,
        rating,
        followUp: !!email,
      },
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Unable to submit feedback at this moment. Please try again.",
      },
      { status: 500 }
    );
  }
}
