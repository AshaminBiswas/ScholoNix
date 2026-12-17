import { ValidationError } from "@/lib/errors";
import type {
  FeePaymentPspProvider,
  FeePaymentReceiverType,
  FeePaymentSettlementMode,
  SchoolPaymentReceiverConfig,
} from "./types";

export const UPI_VPA_REGEX = /^[a-z0-9._-]{2,120}@[a-z0-9]{2,64}$/;
export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const UTR_REFERENCE_REGEX = /^[A-Z0-9]{10,24}$/;

export const COMMON_UPI_HANDLES = [
  "@ybl",
  "@okaxis",
  "@okicici",
  "@okhdfcbank",
  "@oksbi",
  "@paytm",
  "@ibl",
  "@axl",
  "@upi",
] as const;

const PLACEHOLDER_VPAS = new Set(["school@upi", "test@upi", "demo@upi", "example@upi"]);

export function normalizeIndianMobile(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return INDIAN_MOBILE_REGEX.test(digits) ? digits : null;
}

export function normalizeUpiHandle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (!clean) return null;
  const withAt = clean.startsWith("@") ? clean : `@${clean}`;
  return /^@[a-z0-9]{2,31}$/.test(withAt) ? withAt : null;
}

export function normalizeUpiVpa(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase().replace(/\s+/g, "");
  return UPI_VPA_REGEX.test(clean) ? clean : null;
}

export function isPlaceholderUpiId(vpa: string | null | undefined): boolean {
  if (!vpa) return false;
  return PLACEHOLDER_VPAS.has(vpa.trim().toLowerCase());
}

export function normalizeAndValidateUtr(raw: string | null | undefined): string {
  const clean = (raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!UTR_REFERENCE_REGEX.test(clean)) {
    throw new ValidationError(
      "Please enter a valid 10–24 character UPI UTR / transaction reference number.",
    );
  }
  return clean;
}

export function maskReceiverPhone(raw: string | null | undefined): string | null {
  const normalized = normalizeIndianMobile(raw);
  if (!normalized) return null;
  return `******${normalized.slice(-4)}`;
}

export function resolveValidatedPaymentReceiverConfig(params: {
  receiverType?: FeePaymentReceiverType;
  upiId?: string | null;
  merchantPhone?: string | null;
  upiHandle?: string | null;
  payeeName?: string | null;
  settlementMode?: FeePaymentSettlementMode;
  pspProvider?: FeePaymentPspProvider;
  isUpiActive: boolean;
  schoolName: string;
}): SchoolPaymentReceiverConfig {
  const receiverType: FeePaymentReceiverType = params.receiverType ?? "UPI_ID";
  const settlementMode: FeePaymentSettlementMode = params.settlementMode ?? "DIRECT_UPI_UTR";
  const pspProvider: FeePaymentPspProvider = params.pspProvider ?? "DIRECT_UPI";
  const payeeName = (params.payeeName ?? "").trim() || params.schoolName;

  if (payeeName.length < 2) {
    throw new ValidationError("Payee display name must be at least 2 characters.");
  }

  let effectiveUpiId: string | null = null;
  let normalizedPhone: string | null = null;
  let normalizedHandle: string | null = null;

  if (receiverType === "MOBILE_UPI") {
    if (params.merchantPhone && params.merchantPhone.trim().length > 0) {
      normalizedPhone = normalizeIndianMobile(params.merchantPhone);
      if (!normalizedPhone) {
        throw new ValidationError(
          "Invalid mobile number. Enter a valid 10-digit Indian mobile number (starting with 6-9).",
        );
      }
      normalizedHandle = normalizeUpiHandle(params.upiHandle || "@ybl");
      if (!normalizedHandle) {
        throw new ValidationError("Invalid UPI handle (example: @ybl, @okaxis, @paytm, @upi).");
      }
      effectiveUpiId = `${normalizedPhone}${normalizedHandle}`;
    } else if (params.isUpiActive) {
      throw new ValidationError(
        "A valid 10-digit school mobile number and UPI handle are required to enable phone-number UPI collection.",
      );
    }
  } else {
    if (params.upiId && params.upiId.trim().length > 0) {
      effectiveUpiId = normalizeUpiVpa(params.upiId);
      if (!effectiveUpiId) {
        throw new ValidationError(
          "Invalid UPI ID format. Use a valid VPA like schoolname@okaxis or finance@sbi.",
        );
      }
    }
    if (params.merchantPhone && params.merchantPhone.trim().length > 0) {
      normalizedPhone = normalizeIndianMobile(params.merchantPhone);
      if (!normalizedPhone) {
        throw new ValidationError(
          "Invalid merchant phone number. Use a valid 10-digit mobile number.",
        );
      }
    }
  }

  if (params.isUpiActive) {
    if (!effectiveUpiId) {
      throw new ValidationError(
        "Configure a valid school UPI ID or Mobile Number + UPI Handle before enabling student UPI payments.",
      );
    }
    if (isPlaceholderUpiId(effectiveUpiId)) {
      throw new ValidationError(
        `Placeholder UPI ID "${effectiveUpiId}" cannot be activated for live student fee collection. Enter the school's real UPI ID.`,
      );
    }
  }

  return {
    receiverType,
    upiId: effectiveUpiId,
    merchantPhone: normalizedPhone,
    upiHandle: normalizedHandle,
    payeeName,
    settlementMode,
    pspProvider,
    isUpiActive: params.isUpiActive,
  };
}
