import { randomBytes } from "crypto";
import { describe, expect, it } from "vitest";
import {
  institutionDetailsSchema,
  administratorDetailsSchema,
} from "@/modules/schools/schemas/registration";

describe("School Registration Schemas", () => {
  it("validates compliant institution details matching Indian school standards", () => {
    const validData = {
      name: "Synthetic Test Academy",
      category: "Co-Educational School",
      affiliationBoard: "CBSE",
      govtRegistrationNo: "REG/EDU/2026/00123",
      udiseCode: "09100100101",
      contactPhone: "+91 98765 43210",
      website: "https://www.synthetic-test.example",
      addressLine: "Plot 1, Test Road",
      locality: "Sector 1",
      city: "Testpur",
      state: "Uttar Pradesh",
      pinCode: "201301",
      country: "India",
      registrationDocuments: [
        {
          documentType: "UDISE_CERTIFICATE",
          documentLabel: "U-DISE Code Certificate",
          fileName: "udise-cert.pdf",
          mimeType: "application/pdf",
          sizeBytes: 12048,
          storageKey: "schools/registration-pending/sess_demo123/udise.pdf",
          storageProvider: "memory",
        },
      ],
    };

    const parsed = institutionDetailsSchema.safeParse(validData);
    expect(parsed.success).toBe(true);
  });

  it("requires Government Registration No and valid 11-digit U-DISE Code and rejects unsafe document storage keys", () => {
    const missingGovtReg = institutionDetailsSchema.safeParse({
      name: "Synthetic Test Academy",
      category: "Co-Educational School",
      udiseCode: "09100100101",
      contactPhone: "+91 98765 43210",
      addressLine: "Plot 1, Test Road",
      city: "Testpur",
      state: "Uttar Pradesh",
      pinCode: "201301",
    });
    expect(missingGovtReg.success).toBe(false);

    const badUdise = institutionDetailsSchema.safeParse({
      name: "Synthetic Test Academy",
      category: "Co-Educational School",
      govtRegistrationNo: "REG/EDU/2026/00123",
      udiseCode: "12345",
      contactPhone: "+91 98765 43210",
      addressLine: "Plot 1, Test Road",
      city: "Testpur",
      state: "Uttar Pradesh",
      pinCode: "201301",
    });
    expect(badUdise.success).toBe(false);

    const badDocKey = institutionDetailsSchema.safeParse({
      name: "Synthetic Test Academy",
      category: "Co-Educational School",
      govtRegistrationNo: "REG/EDU/2026/00123",
      udiseCode: "09100100101",
      contactPhone: "+91 98765 43210",
      addressLine: "Plot 1, Test Road",
      city: "Testpur",
      state: "Uttar Pradesh",
      pinCode: "201301",
      registrationDocuments: [
        {
          documentType: "OTHER",
          documentLabel: "Other",
          fileName: "hack.pdf",
          mimeType: "application/pdf",
          sizeBytes: 1024,
          storageKey: "schools/other-tenant/secret.pdf",
          storageProvider: "memory",
        },
      ],
    });
    expect(badDocKey.success).toBe(false);
  });

  it("rejects invalid Indian PIN codes", () => {
    const invalidData = {
      name: "Synthetic Test Academy",
      category: "Co-Educational School",
      govtRegistrationNo: "REG/EDU/2026/00123",
      udiseCode: "09100100101",
      contactPhone: "+91 98765 43210",
      addressLine: "Plot 1, Test Road",
      city: "Testpur",
      state: "Uttar Pradesh",
      pinCode: "123", // Too short
    };

    const parsed = institutionDetailsSchema.safeParse(invalidData);
    expect(parsed.success).toBe(false);
  });

  it("validates administrator details and catches password mismatch", () => {
    const primaryPassphrase = `Pass!${randomBytes(8).toString("hex")}1`;
    const mismatchedPassphrase = `Diff!${randomBytes(8).toString("hex")}2`;
    const mismatchData = {
      adminName: "Synthetic School Admin",
      adminPhone: "+91 98765 43210",
      adminEmail: "admin@scholonix.example",
      password: primaryPassphrase,
      confirmPassword: mismatchedPassphrase,
    };

    const parsed = administratorDetailsSchema.safeParse(mismatchData);
    expect(parsed.success).toBe(false);
  });
});
