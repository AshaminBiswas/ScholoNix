import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { createRequire } from "module";
import {
  UPIPay,
  buildIntentLinks,
  buildUPIUri,
  generateUPIQR,
  rupeesToPaise,
  type CreatePaymentRequest,
  type Environment,
  type Provider,
  type UPIIntentLink,
} from "upipay";

export interface UpiPayCheckoutPayload {
  orderId: string;
  amountPaise: number;
  amountRupees: number;
  upiUri: string;
  qrImage: string;
  intentLinks: UPIIntentLink;
  pspProvider: Provider | "direct_upi";
  pspPaymentUrl?: string;
  vpa: string;
  merchantName: string;
}

function getConfiguredPspClient(): {
  client: UPIPay;
  provider: Provider;
} | null {
  const providerRaw = (process.env.UPIPAY_PROVIDER || "").trim().toLowerCase();
  const environmentRaw = (process.env.UPIPAY_ENV || "sandbox").trim().toLowerCase();
  const environment: Environment = environmentRaw === "production" ? "production" : "sandbox";

  if (providerRaw === "phonepe") {
    const merchantId = (process.env.UPIPAY_PHONEPE_MERCHANT_ID || "").trim();
    const saltKey = (process.env.UPIPAY_PHONEPE_SALT_KEY || "").trim();
    const saltIndex = (process.env.UPIPAY_PHONEPE_SALT_INDEX || "1").trim();
    if (!merchantId || !saltKey) return null;
    return {
      provider: "phonepe",
      client: new UPIPay({
        provider: "phonepe",
        environment,
        credentials: { merchantId, saltKey, saltIndex },
      }),
    };
  }

  if (providerRaw === "paytm") {
    const merchantId = (process.env.UPIPAY_PAYTM_MERCHANT_ID || "").trim();
    const merchantKey = (process.env.UPIPAY_PAYTM_MERCHANT_KEY || "").trim();
    const website = (process.env.UPIPAY_PAYTM_WEBSITE || "DEFAULT").trim();
    if (!merchantId || !merchantKey) return null;
    return {
      provider: "paytm",
      client: new UPIPay({
        provider: "paytm",
        environment,
        credentials: { merchantId, merchantKey, website },
      }),
    };
  }

  return null;
}

export function getUpiPayPublicConfig() {
  const vpa = (process.env.UPIPAY_MERCHANT_VPA || "scholonix@upi").trim();
  const merchantName = (process.env.UPIPAY_MERCHANT_NAME || "ScholoNix SaaS").trim();
  const psp = getConfiguredPspClient();
  return {
    vpa,
    merchantName,
    pspProvider: psp?.provider ?? ("direct_upi" as const),
    hasLivePspCredentials: Boolean(psp),
  };
}

export async function createUpiPayCheckout(params: {
  orderId: string;
  amountPaise: number;
  note: string;
  callbackUrl: string;
  redirectUrl: string;
  vpa?: string | null;
  merchantName?: string | null;
  customerPhone?: string;
  customerEmail?: string;
}): Promise<UpiPayCheckoutPayload> {
  const amountRupees = Math.max(1, Math.round(params.amountPaise) / 100);
  const publicCfg = getUpiPayPublicConfig();
  const vpa = (params.vpa || publicCfg.vpa).trim();
  const merchantName = (params.merchantName || publicCfg.merchantName).trim();

  const psp = getConfiguredPspClient();
  const cleanNote = params.note.replace(/\s+/g, " ").trim().slice(0, 50);

  let upiUri: string;
  let qrImage: string;

  if (psp) {
    const qr = await generateUPIQR({
      vpa,
      name: merchantName,
      amount: amountRupees,
      orderId: params.orderId,
      note: cleanNote,
      mode: "fixed",
    });
    upiUri =
      qr.upiUri ||
      buildUPIUri({
        vpa,
        name: merchantName,
        amount: amountRupees,
        orderId: params.orderId,
        note: cleanNote,
        mode: "fixed",
      });
    qrImage = qr.qrImage;
  } else {
    // For direct school / personal P2P UPI IDs without live PSP merchant credentials,
    // omit merchant-only `mode=04` and `tr=` parameters so UPI apps do not reject it
    // as an unverified commercial P2M intent.
    const directQuery = [
      `pa=${encodeURIComponent(vpa)}`,
      `pn=${encodeURIComponent(merchantName)}`,
      `am=${amountRupees.toFixed(2)}`,
      "cu=INR",
      ...(cleanNote ? [`tn=${encodeURIComponent(cleanNote)}`] : []),
    ].join("&");
    upiUri = `upi://pay?${directQuery}`;

    try {
      const req = createRequire(import.meta.url);
      const qrMod = req("qrcode") as {
        toDataURL: (text: string, opts: Record<string, unknown>) => Promise<string>;
      };
      qrImage = await qrMod.toDataURL(upiUri, {
        errorCorrectionLevel: "H",
        type: "image/png",
        width: 400,
        margin: 2,
        color: { dark: "#000000", light: "#FFFFFF" },
      });
    } catch {
      const fallbackQr = await generateUPIQR({
        vpa,
        name: merchantName,
        amount: amountRupees,
        orderId: params.orderId,
        note: cleanNote,
        mode: "open",
      });
      qrImage = fallbackQr.qrImage;
    }
  }

  const intentLinks = buildIntentLinks(upiUri);

  let pspPaymentUrl: string | undefined;
  if (psp) {
    try {
      const pspReq: CreatePaymentRequest = {
        orderId: params.orderId,
        amount: rupeesToPaise(amountRupees),
        callbackUrl: params.callbackUrl,
        redirectUrl: params.redirectUrl,
        customerPhone: params.customerPhone || "9999999999",
      };
      if (params.customerEmail) pspReq.customerEmail = params.customerEmail;
      const created = await psp.client.createPayment(pspReq);
      pspPaymentUrl = created.paymentUrl;
    } catch {
      // Fall back to direct NPCI UPI QR + intent links when PSP credentials are not active
    }
  }

  return {
    orderId: params.orderId,
    amountPaise: Math.round(params.amountPaise),
    amountRupees,
    upiUri,
    qrImage,
    intentLinks,
    pspProvider: psp?.provider ?? "direct_upi",
    pspPaymentUrl,
    vpa,
    merchantName,
  };
}

export async function checkUpiPayPspStatus(orderId: string): Promise<{
  checkedWithPsp: boolean;
  status: "CREATED" | "PENDING" | "SUCCESS" | "FAILED" | "UNCONFIGURED";
  providerTransactionId?: string;
  amountPaise?: number;
}> {
  const psp = getConfiguredPspClient();
  if (!psp) {
    return { checkedWithPsp: false, status: "UNCONFIGURED" };
  }
  const res = await psp.client.checkStatus(orderId);
  return {
    checkedWithPsp: true,
    status: res.status,
    providerTransactionId: res.transactionId,
    amountPaise: res.amount,
  };
}

export function verifyUpiPayWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  secret: string;
}): boolean {
  if (!params.signatureHeader || !params.secret) return false;
  const expected = createHmac("sha256", params.secret)
    .update(params.rawBody)
    .digest("hex");
  const a = Buffer.from(expected.toLowerCase(), "utf8");
  const b = Buffer.from(params.signatureHeader.trim().toLowerCase(), "utf8");
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}
