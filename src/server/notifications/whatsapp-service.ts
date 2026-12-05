import "server-only";
import { AppError, ValidationError } from "@/lib/errors";
import { maskPhone, normalizePhone } from "@/server/security/crypto";
import { logAuditEvent } from "@/server/security/audit-logger";

export type WhatsAppProviderName = "meta" | "twilio" | "simulated";

export interface SendWhatsAppMessageParams {
  schoolId: string;
  actorId?: string;
  toPhone: string;
  templateName?: string;
  templateLanguage?: string;
  bodyText: string;
  templateParams?: string[];
}

export interface WhatsAppSendResult {
  success: boolean;
  provider: WhatsAppProviderName;
  messageId: string;
  simulated: boolean;
}

export function resolveWhatsAppProvider(): WhatsAppProviderName {
  if (process.env.NODE_ENV === "test") {
    return "simulated";
  }

  const explicit = (process.env.WHATSAPP_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "meta") return "meta";
  if (explicit === "twilio") return "twilio";
  if (explicit === "simulated" || explicit === "console") return "simulated";

  if (
    process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() &&
    process.env.WHATSAPP_ACCESS_TOKEN?.trim()
  ) {
    return "meta";
  }
  if (
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
    process.env.TWILIO_AUTH_TOKEN?.trim() &&
    process.env.TWILIO_WHATSAPP_FROM?.trim()
  ) {
    return "twilio";
  }

  return "simulated";
}

/**
 * Pluggable WhatsApp notification service for fee reminders, attendance alerts,
 * bus SOS/arrival updates, and parent communications.
 */
export async function sendWhatsAppNotification(
  params: SendWhatsAppMessageParams,
): Promise<WhatsAppSendResult> {
  const normalizedPhone = normalizePhone(params.toPhone);
  const digits = normalizedPhone.replace(/\D/g, "");
  if (digits.length < 10) {
    throw new ValidationError(
      `Invalid WhatsApp recipient phone number (${maskPhone(normalizedPhone)}).`,
    );
  }

  const provider = resolveWhatsAppProvider();

  if (provider === "meta") {
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
    if (!phoneNumberId || !accessToken) {
      throw new AppError(
        "WhatsApp Business Cloud API credentials are not configured.",
        502,
        "WHATSAPP_CONFIG_MISSING",
      );
    }

    const payload = params.templateName
      ? {
          messaging_product: "whatsapp",
          to: digits,
          type: "template",
          template: {
            name: params.templateName,
            language: { code: params.templateLanguage || "en" },
            ...(params.templateParams && params.templateParams.length > 0
              ? {
                  components: [
                    {
                      type: "body",
                      parameters: params.templateParams.map((text) => ({
                        type: "text",
                        text,
                      })),
                    },
                  ],
                }
              : {}),
          },
        }
      : {
          messaging_product: "whatsapp",
          to: digits,
          type: "text",
          text: { body: params.bodyText },
        };

    const res = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );

    const json = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new AppError(
        `Meta WhatsApp send failed (${res.status}): ${json.error?.message || "Unknown error"}`,
        502,
        "WHATSAPP_SEND_FAILED",
      );
    }

    const messageId = json.messages?.[0]?.id || `wamid_${Date.now()}`;
    await logWhatsAppAudit(params, "meta", messageId);
    return { success: true, provider: "meta", messageId, simulated: false };
  }

  if (provider === "twilio") {
    const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
    const token = process.env.TWILIO_AUTH_TOKEN?.trim();
    const fromNumber = process.env.TWILIO_WHATSAPP_FROM?.trim();
    if (!sid || !token || !fromNumber) {
      throw new AppError(
        "Twilio WhatsApp credentials are not configured.",
        502,
        "WHATSAPP_CONFIG_MISSING",
      );
    }

    const form = new URLSearchParams({
      From: fromNumber.startsWith("whatsapp:") ? fromNumber : `whatsapp:${fromNumber}`,
      To: `whatsapp:+${digits}`,
      Body: params.bodyText,
    });

    const authHeader = Buffer.from(`${sid}:${token}`).toString("base64");
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      },
    );

    const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) {
      throw new AppError(
        `Twilio WhatsApp send failed (${res.status}): ${json.message || "Unknown error"}`,
        502,
        "WHATSAPP_SEND_FAILED",
      );
    }

    const messageId = json.sid || `tw_wa_${Date.now()}`;
    await logWhatsAppAudit(params, "twilio", messageId);
    return { success: true, provider: "twilio", messageId, simulated: false };
  }

  const messageId = `sim_wa_${Date.now()}`;
  await logWhatsAppAudit(params, "simulated", messageId);
  return { success: true, provider: "simulated", messageId, simulated: true };
}

async function logWhatsAppAudit(
  params: SendWhatsAppMessageParams,
  provider: WhatsAppProviderName,
  messageId: string,
) {
  if (!params.actorId) return;
  await logAuditEvent({
    schoolId: params.schoolId,
    actorId: params.actorId,
    action: "WHATSAPP_NOTIFICATION_SENT",
    entityType: "Notification",
    entityId: messageId,
    details: {
      provider,
      recipientMasked: maskPhone(params.toPhone),
      templateName: params.templateName ?? null,
    },
  });
}
