import { describe, expect, it } from "vitest";
import {
  formatMinorCurrency,
  formatTenantDate,
  getTextDirection,
  isRtlLocale,
  tGlobal,
} from "@/lib/i18n";

describe("Global i18n, RTL & Multi-Currency Helpers", () => {
  it("detects RTL for Arabic and LTR for English/Hindi", () => {
    expect(isRtlLocale("ar")).toBe(true);
    expect(getTextDirection("ar-SA")).toBe("rtl");
    expect(isRtlLocale("en")).toBe(false);
    expect(getTextDirection("hi-IN")).toBe("ltr");
  });

  it("resolves localized messages with English fallback", () => {
    expect(tGlobal("en", "auth.signIn")).toBe("Sign In");
    expect(tGlobal("hi", "auth.signIn")).toBe("साइन इन करें");
    expect(tGlobal("ar", "auth.signIn")).toBe("تسجيل الدخول");
    expect(tGlobal("fr", "auth.signIn")).toBe("Sign In");
  });

  it("formats minor-unit integer amounts across global currencies without float drift", () => {
    expect(formatMinorCurrency(150000, "INR", "en-IN")).toContain("1,500");
    expect(formatMinorCurrency(2599, "USD", "en-US")).toBe("$25.99");
    expect(formatMinorCurrency(5000, "JPY", "ja-JP")).toContain("5,000");
  });

  it("formats tenant dates respecting IANA time zones", () => {
    const out = formatTenantDate("2026-12-05T10:00:00.000Z", {
      locale: "en-US",
      timeZone: "America/New_York",
    });
    expect(out).toContain("2026");
  });
});
