import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as uploadRegistrationDoc } from "@/app/api/auth/register-school/documents/route";
import { registerSchool } from "@/modules/schools/services/registration-service";
import { authRepository } from "@/server/auth/auth-repository";
import { otpService, setOtpGeneratorForTesting } from "@/server/auth/otp-service";

describe("School Registration Govt Registration No, U-DISE Code & Documents", () => {
  it("rejects disguised files with invalid magic bytes and persists valid PDF uploads onto the registered school", async () => {
    // 1. Spoofed PDF payload rejected cleanly
    const spoofedForm = new FormData();
    spoofedForm.append(
      "file",
      new File([Buffer.from("not-a-real-pdf-payload")], "fake.pdf", { type: "application/pdf" }),
    );
    spoofedForm.append("documentType", "GOVT_REGISTRATION_CERTIFICATE");

    const badRes = await uploadRegistrationDoc(
      new NextRequest("http://localhost:3000/api/auth/register-school/documents", {
        method: "POST",
        body: spoofedForm,
      }),
    );
    expect(badRes.status).toBe(400);

    // 2. Valid PDF uploaded prior to submission
    const pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n%%EOF");
    const validForm = new FormData();
    validForm.append(
      "file",
      new File([pdfBytes], "udise-certificate.pdf", { type: "application/pdf" }),
    );
    validForm.append("documentType", "UDISE_CERTIFICATE");
    validForm.append("documentLabel", "U-DISE Code Certificate");
    validForm.append("registrationSessionId", "sess_test_reg_docs_1");

    const uploadRes = await uploadRegistrationDoc(
      new NextRequest("http://localhost:3000/api/auth/register-school/documents", {
        method: "POST",
        body: validForm,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const uploadJson = await uploadRes.json();
    expect(uploadJson.success).toBe(true);
    expect(uploadJson.document.documentType).toBe("UDISE_CERTIFICATE");
    expect(uploadJson.document.storageKey).toContain("schools/registration-pending/");

    // 3. Complete school registration with govtRegistrationNo, udiseCode & document metadata
    const rand = randomBytes(4).toString("hex");
    const email = `reg.doc.${rand}@scholonix.example`;
    const phone = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
    const password = `School!${randomBytes(6).toString("hex")}9A`;
    const code = "654321";

    setOtpGeneratorForTesting(() => code);
    try {
      await otpService.requestOtp({ identifier: phone, channel: "SMS", purpose: "REGISTRATION" });
      const phoneVerify = await otpService.verifyOtp({
        identifier: phone,
        channel: "SMS",
        purpose: "REGISTRATION",
        code,
      });
      await otpService.requestOtp({ identifier: email, channel: "EMAIL", purpose: "REGISTRATION" });
      const emailVerify = await otpService.verifyOtp({
        identifier: email,
        channel: "EMAIL",
        purpose: "REGISTRATION",
        code,
      });

      const result = await registerSchool({
        institution: {
          name: `Synthetic Reg Academy ${rand}`,
          category: "Co-Educational School",
          affiliationBoard: "CBSE",
          govtRegistrationNo: `REG/MH/2026/${rand.toUpperCase()}`,
          udiseCode: "27250100109",
          contactPhone: phone,
          addressLine: "12 Knowledge Avenue",
          locality: "Baner",
          city: "Pune",
          state: "Maharashtra",
          pinCode: "411045",
          country: "India",
          registrationDocuments: [uploadJson.document],
        },
        administrator: {
          adminName: "Synthetic Principal",
          designation: "Principal",
          adminEmail: email,
          adminPhone: phone,
          password,
          confirmPassword: password,
        },
        mobileVerificationToken: phoneVerify.verificationToken,
        emailVerificationToken: emailVerify.verificationToken,
        plan: "professional",
        billingCycle: "monthly",
      });

      const savedSchool = await authRepository.findSchoolById(result.schoolId);
      expect(savedSchool?.govtRegistrationNo).toBe(`REG/MH/2026/${rand.toUpperCase()}`);
      expect(savedSchool?.udiseCode).toBe("27250100109");

      const docs = await authRepository.listSchoolRegistrationDocuments(result.schoolId);
      expect(docs).toHaveLength(1);
      expect(docs[0]!.documentType).toBe("UDISE_CERTIFICATE");
      expect(docs[0]!.fileName).toBe("udise-certificate.pdf");
    } finally {
      setOtpGeneratorForTesting(undefined);
    }
  });
});
