import { z } from "zod";

export const updateTeacherProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(120),
  dob: z.string().trim().min(4, "Date of birth is required.").max(40),
  gender: z.enum(["Female", "Male", "Other"]),
  bloodGroup: z.enum(["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"]),
  maritalStatus: z.enum(["Married", "Single", "Prefer not to say"]),
  currentAddress: z.string().trim().min(4, "Current address is required.").max(300),
  phone: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, "").length >= 10, {
      message: "Enter a valid 10+ digit mobile number.",
    }),
  email: z.string().trim().email("Enter a valid email address.").max(120),
  emergencyContact: z.string().trim().min(5, "Emergency contact is required.").max(140),
  permanentAddress: z.string().trim().max(300).optional().default(""),
  otpCode: z.string().trim().max(12).optional(),
});

export type UpdateTeacherProfileInput = z.infer<typeof updateTeacherProfileSchema>;
