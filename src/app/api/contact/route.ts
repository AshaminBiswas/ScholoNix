import { NextResponse } from "next/server";
import { z } from "zod";
import { sanitizedText } from "@/lib/validators/input-sanitizer";
import { checkRateLimit } from "@/server/integrations/redis";
import { platformRepository } from "@/server/platform/platform-repository";

const contactSchema = z.object({
  name: sanitizedText(100, { min: 2, message: "Name must be at least 2 characters" }),
  email: z.string().trim().email("Please enter a valid email address"),
  phone: sanitizedText(30, { min: 0 }).optional().or(z.literal("")),
  schoolName: sanitizedText(150, { min: 0 }).optional().or(z.literal("")),
  role: sanitizedText(100, { min: 0 }).optional().or(z.literal("")),
  subject: sanitizedText(150, { min: 2, message: "Subject is required" }),
  message: sanitizedText(2000, {
    min: 10,
    message: "Message must be at least 10 characters",
    allowNewlines: true,
  }),
});

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "127.0.0.1";
    const rateCheck = await checkRateLimit(`public_contact:${ip}`, 10, 300);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many inquiries submitted. Please wait a few minutes and try again.",
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const result = contactSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          errors: result.error.flatten().fieldErrors,
          message: "Please correct the errors in the form.",
        },
        { status: 400 }
      );
    }

    const { name, email, phone, schoolName, role, subject, message } = result.data;
    const referenceId = `CNTC-${Date.now().toString().slice(-6)}`;

    await platformRepository.createSupportTicket({
      referenceCode: referenceId,
      source: "CONTACT_FORM",
      senderName: name,
      senderEmail: email,
      senderPhone: phone || null,
      schoolName: schoolName || null,
      role: role || null,
      category: "Sales & Contact Inquiry",
      subject,
      message,
      priority: "MEDIUM",
    });

    return NextResponse.json({
      success: true,
      message: `Thank you, ${name}! We have received your inquiry regarding "${subject}" for ${schoolName || "your school"}. Our dedicated team will respond to ${email} within 24 hours.`,
      referenceId,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "An unexpected error occurred while sending your message. Please try again.",
      },
      { status: 500 }
    );
  }
}
