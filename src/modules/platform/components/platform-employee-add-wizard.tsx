"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Briefcase,
  Calendar,
  CalendarClock,
  Camera,
  Check,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  GraduationCap,
  Home,
  KeyRound,
  Landmark,
  Layers,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Pencil,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User,
  UserCog,
  Users,
} from "lucide-react";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import type {
  PlatformEmployeeExperienceItem,
  PlatformEmployeeProfileData,
  PlatformEmployeeQualificationItem,
  PlatformEmployeeRecord,
  PlatformEmployeeStatusValue,
  PlatformTab,
} from "@/modules/platform/types";

const CARD_SURFACE =
  "rounded-[18px] border border-[#F7F9FC] bg-white/95 p-4 shadow-[0_8px_24px_rgba(79,39,232,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_10px_28px_rgba(2,6,23,0.45)]";

const LABEL_CLS =
  "mb-1.5 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]";

const INPUT_CLS =
  "w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]";

const SELECT_CLS =
  "w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]";

const WIZARD_STEPS = [
  { id: 1, title: "Basic Details" },
  { id: 2, title: "Academic & Experience" },
  { id: 3, title: "Employment" },
  { id: 4, title: "Access & Permissions" },
  { id: 5, title: "Review & Create" },
] as const;

const DEPARTMENTS = [
  "Technology",
  "Design",
  "Finance",
  "HR",
  "Operations",
  "Sales",
  "Marketing",
  "Support",
  "Executive",
];

const DESIGNATIONS = [
  "Software Engineer",
  "Senior Software Engineer",
  "UI/UX Designer",
  "Accountant",
  "HR Executive",
  "Operations Manager",
  "Sales Executive",
  "Marketing Lead",
  "Support Specialist",
  "Product Manager",
  "Chief Operating Officer",
  "Other",
];

const STATES = [
  "Andhra Pradesh",
  "Assam",
  "Bihar",
  "Delhi",
  "Gujarat",
  "Haryana",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "West Bengal",
  "International / Other",
];

const WORK_LOCATIONS = [
  "Remote",
  "Bengaluru HQ",
  "Mumbai",
  "Delhi NCR",
  "Hyderabad",
  "Pune",
  "Kolkata",
  "Hybrid",
];

export const PERMISSION_MODULES = [
  { id: "dashboard", label: "Dashboard" },
  { id: "employees", label: "Employees" },
  { id: "documents", label: "Documents" },
  { id: "students", label: "Students" },
  { id: "leaves", label: "Leave & Holidays" },
  { id: "reports", label: "Reports" },
  { id: "academics", label: "Academics" },
  { id: "payroll", label: "Payroll" },
  { id: "communications", label: "Communications" },
  { id: "attendance", label: "Attendance" },
  { id: "fees_billing", label: "Fees & Billing" },
  { id: "settings", label: "Settings" },
  { id: "exams", label: "Exams & Results" },
  { id: "inventory", label: "Inventory" },
] as const;

export const ROLE_PRESET_MAP: Record<string, string[]> = {
  Administrator: PERMISSION_MODULES.map((m) => m.id),
  Teacher: ["dashboard", "students", "academics", "attendance", "exams", "leaves", "communications"],
  "Non-Teaching Staff": ["dashboard", "employees", "leaves", "documents", "inventory"],
  Accountant: ["dashboard", "payroll", "fees_billing", "reports", "documents"],
};

export const ROLE_PRESET_OPTIONS = [
  "Administrator",
  "Teacher",
  "Non-Teaching Staff",
  "Accountant",
  "Custom",
] as const;

export const USER_ROLES = [
  "Administrator",
  "Super Admin",
  "Operations",
  "Billing Manager",
  "Support Agent",
  "Teacher",
  "Non-Teaching Staff",
  "Accountant",
  "Custom",
];

export const WORK_SCHEDULES = [
  "Standard 5-Day (Mon–Fri)",
  "6-Day Operational (Mon–Sat)",
  "Flexible Hybrid",
  "Rotational Shift",
];

export const WORK_SHIFTS = [
  "Day Shift (09:00 AM – 06:00 PM)",
  "Morning Shift (08:00 AM – 05:00 PM)",
  "Afternoon Shift (01:00 PM – 10:00 PM)",
];

export const WEEKLY_OFF_OPTIONS = [
  "Saturday & Sunday",
  "Sunday Only",
  "Friday & Saturday",
  "Rotational Off",
];

export const TIME_ZONES = [
  "(UTC+05:30) India Standard Time (IST)",
  "(UTC+00:00) Coordinated Universal Time (UTC)",
  "(UTC+04:00) Gulf Standard Time (GST)",
  "(UTC-05:00) Eastern Time (EST)",
  "(UTC+08:00) Singapore Time (SGT)",
];

export function generateTemporaryPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const special = "!@#$%&*";
  const all = `${upper}${lower}${digits}${special}`;
  const buf = new Uint32Array(14);
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i += 1) {
      buf[i] = Math.floor(Math.random() * 100_000);
    }
  }
  const chars = [
    upper[buf[0]! % upper.length]!,
    lower[buf[1]! % lower.length]!,
    digits[buf[2]! % digits.length]!,
    special[buf[3]! % special.length]!,
  ];
  for (let i = 4; i < 14; i += 1) {
    chars.push(all[buf[i]! % all.length]!);
  }
  return chars.join("");
}

const QUALIFICATION_OPTIONS = [
  "Master of Computer Applications (MCA)",
  "Bachelor of Computer Applications (BCA)",
  "B.Tech / B.E.",
  "M.Tech / M.E.",
  "MBA / PGDM",
  "B.Sc.",
  "M.Sc.",
  "B.Com",
  "M.Com",
  "Ph.D.",
  "12th / Higher Secondary",
  "10th / Secondary",
  "Diploma",
  "Other",
];

const BOARD_COUNCIL_OPTIONS = [
  "AICTE",
  "UGC",
  "CBSE",
  "ICSE",
  "State Board",
  "Autonomous / University",
  "Other",
];

const PASSING_YEARS = Array.from({ length: 48 }, (_, idx) => String(new Date().getFullYear() + 1 - idx));

const BANK_NAMES = [
  "State Bank of India",
  "HDFC Bank",
  "ICICI Bank",
  "Axis Bank",
  "Kotak Mahindra Bank",
  "Punjab National Bank",
  "Bank of Baroda",
  "IndusInd Bank",
  "Yes Bank",
  "IDFC First Bank",
  "Other",
];

const JOB_GRADES = [
  "L1 - Junior",
  "L2 - Associate",
  "L3 - Mid-Level",
  "L4 - Senior",
  "L5 - Lead / Principal",
  "L6 - Manager",
  "L7 - Director / VP",
  "Executive",
];

const PAYROLL_GROUPS = [
  "Standard Monthly",
  "Engineering & Product",
  "Operations & Support",
  "Sales & Incentives",
  "Executive Payroll",
  "Contractual / Retainer",
];

interface QualificationRowState extends PlatformEmployeeQualificationItem {
  rowKey: string;
}

interface ExperienceRowState extends PlatformEmployeeExperienceItem {
  rowKey: string;
}

function makeQualificationRow(seed = 1): QualificationRowState {
  return {
    rowKey: `qual-${Date.now()}-${seed}`,
    qualification: "",
    institution: "",
    boardOrCouncil: "",
    passingYear: "",
    percentageOrCgpa: "",
  };
}

function makeExperienceRow(seed = 1): ExperienceRowState {
  return {
    rowKey: `exp-${Date.now()}-${seed}`,
    company: "",
    jobTitle: "",
    employmentType: "Full-time",
    fromDate: "",
    toDate: "",
    durationLabel: "",
  };
}

export function computeExperienceDurationLabel(fromMonth: string, toMonth: string): string {
  if (!fromMonth || !toMonth) return "—";
  const fromMatch = /^(\d{4})-(\d{2})$/.exec(fromMonth);
  const toMatch = /^(\d{4})-(\d{2})$/.exec(toMonth);
  if (!fromMatch || !toMatch) return "—";

  const fromTotal = Number(fromMatch[1]) * 12 + (Number(fromMatch[2]) - 1);
  const toTotal = Number(toMatch[1]) * 12 + (Number(toMatch[2]) - 1);
  const diffMonths = toTotal - fromTotal;
  if (diffMonths < 0) return "Invalid range";

  const years = Math.floor(diffMonths / 12);
  const months = diffMonths % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? "Year" : "Years"}`);
  if (months > 0 || years === 0) parts.push(`${months} ${months === 1 ? "Month" : "Months"}`);
  return parts.join(" ");
}

function formatShortReviewDate(raw?: string): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatWorkingHoursLabel(start: string, end: string): string {
  const m1 = /^(\d{2}):(\d{2})$/.exec(start);
  const m2 = /^(\d{2}):(\d{2})$/.exec(end);
  if (!m1 || !m2) return `${start} – ${end}`;
  const mins = Number(m2[1]) * 60 + Number(m2[2]) - (Number(m1[1]) * 60 + Number(m1[2]));
  if (mins <= 0) return `${start} – ${end}`;
  const hrs = Math.round((mins / 60) * 10) / 10;
  return `${start} – ${end} (${hrs} ${hrs === 1 ? "Hour" : "Hours"})`;
}

function getReviewInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EM";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

export function PlatformEmployeeAddWizard({
  existingEmployees,
  onNavigateTab,
  onCancel,
  onCreated,
  onViewEmployee,
  onToast,
}: {
  existingEmployees: PlatformEmployeeRecord[];
  onNavigateTab: (next: PlatformTab) => void;
  onCancel: () => void;
  onCreated: (created: PlatformEmployeeRecord) => Promise<void> | void;
  onViewEmployee?: (created: PlatformEmployeeRecord) => void;
  onToast: (type: "success" | "error", text: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [createdEmployee, setCreatedEmployee] = useState<PlatformEmployeeRecord | null>(null);

  // Step 1: Personal, Basic Employment, Contact, Address, Emergency Contact
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [maritalStatus, setMaritalStatus] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");

  const [department, setDepartment] = useState("");
  const [designation, setDesignation] = useState("");
  const [customDesignation, setCustomDesignation] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [joinedAt, setJoinedAt] = useState("");
  const [reportingToId, setReportingToId] = useState("");
  const [workLocation, setWorkLocation] = useState("");

  const [email, setEmail] = useState("");
  const [phoneCountryCode, setPhoneCountryCode] = useState("+91");
  const [phoneNumber, setPhoneNumber] = useState("");

  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pinCode, setPinCode] = useState("");

  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyRelationship, setEmergencyRelationship] = useState("");
  const [emergencyCountryCode, setEmergencyCountryCode] = useState("+91");
  const [emergencyPhone, setEmergencyPhone] = useState("");

  // Step 2: Academic & Experience
  const [qualifications, setQualifications] = useState<QualificationRowState[]>(() => [
    makeQualificationRow(1),
  ]);
  const [noWorkExperience, setNoWorkExperience] = useState(false);
  const [experiences, setExperiences] = useState<ExperienceRowState[]>(() => [
    makeExperienceRow(1),
  ]);
  const qualInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const expInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Step 3: Employment, Bank Account, Compensation & Probation/Contract
  const [employeeCode] = useState("");
  const [status] = useState<PlatformEmployeeStatusValue>("ACTIVE");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [accountType, setAccountType] = useState("");
  const [jobGrade, setJobGrade] = useState("");
  const [payrollGroup, setPayrollGroup] = useState("");
  const [salaryType, setSalaryType] = useState("");
  const [salaryAmount, setSalaryAmount] = useState("");
  const [currency, setCurrency] = useState("INR (₹)");
  const [payFrequency, setPayFrequency] = useState("Monthly");
  const [probationApplicable, setProbationApplicable] = useState(true);
  const [probationMonths, setProbationMonths] = useState("");
  const [probationEndDate, setProbationEndDate] = useState("");
  const [isContractEmployee, setIsContractEmployee] = useState(false);
  const [contractStartDate, setContractStartDate] = useState("");
  const [contractEndDate, setContractEndDate] = useState("");

  // Step 4: Access, Permissions, Notifications & Work Schedule
  const [grantSystemAccess, setGrantSystemAccess] = useState(true);
  const [portalRole, setPortalRole] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginUsername, setLoginUsername] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [sendCredentialsEmail, setSendCredentialsEmail] = useState(false);
  const [rolePreset, setRolePreset] = useState<string>("Custom");
  const [permissions, setPermissions] = useState<string[]>([
    "dashboard",
    "employees",
    "students",
    "leaves",
    "academics",
  ]);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [inAppNotifications, setInAppNotifications] = useState(true);
  const [smsNotifications, setSmsNotifications] = useState(false);
  const [workSchedule, setWorkSchedule] = useState("");
  const [workShift, setWorkShift] = useState("");
  const [weeklyOff, setWeeklyOff] = useState("");
  const [workingHoursStart, setWorkingHoursStart] = useState("08:00");
  const [workingHoursEnd, setWorkingHoursEnd] = useState("17:00");
  const [timeZone, setTimeZone] = useState("(UTC+05:30) India Standard Time (IST)");

  // Step 5: Review confirmation
  const [confirmed, setConfirmed] = useState(false);

  const resolvedDesignation = useMemo(() => {
    if (designation === "Other") {
      return customDesignation.trim();
    }
    return designation.trim();
  }, [designation, customDesignation]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const preflight = await inspectUploadFileClient(file, {
      allowedExtensions: ["jpg", "jpeg", "png", "webp"],
      maxBytes: 2 * 1024 * 1024,
    });
    if (!preflight.ok) {
      onToast("error", preflight.error);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string" && reader.result.length <= 390_000) {
        setAvatarUrl(reader.result);
      } else if (typeof reader.result === "string") {
        setAvatarUrl("");
        onToast("error", "Encoded image exceeds upload buffer; please choose a smaller JPG/PNG.");
      }
    };
    reader.readAsDataURL(file);
  };

  const validateStep1 = (): string | null => {
    if (fullName.trim().length < 2) return "Enter employee full name.";
    if (!dateOfBirth) return "Select date of birth.";
    if (!gender) return "Select gender.";
    if (!department) return "Select department.";
    if (!resolvedDesignation) return "Select or enter designation.";
    if (!employmentType) return "Select employment type.";
    if (!joinedAt) return "Select date of joining.";
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return "Enter a valid email address.";
    }
    const digits = phoneNumber.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) {
      return "Enter a valid phone number.";
    }
    if (addressLine.trim().length < 3) return "Enter full residential address.";
    if (!city.trim()) return "Enter city.";
    if (!stateName) return "Select state.";
    if (pinCode.trim().length < 4) return "Enter valid PIN / postal code.";
    if (!emergencyName.trim()) return "Enter emergency contact name.";
    if (!emergencyRelationship) return "Select emergency contact relationship.";
    const emDigits = emergencyPhone.replace(/\D/g, "");
    if (emDigits.length < 7 || emDigits.length > 15) {
      return "Enter a valid emergency contact number.";
    }
    return null;
  };

  const validateStep2 = (): string | null => {
    for (let i = 0; i < qualifications.length; i += 1) {
      const q = qualifications[i]!;
      const hasAny =
        Boolean(q.qualification.trim()) ||
        Boolean(q.institution.trim()) ||
        Boolean(q.boardOrCouncil?.trim()) ||
        Boolean(q.passingYear.trim()) ||
        Boolean(q.percentageOrCgpa.trim());
      if (!hasAny) continue;
      if (!q.qualification.trim()) return `Select qualification for row #${i + 1}.`;
      if (!q.institution.trim()) return `Enter institution/university for row #${i + 1}.`;
      if (!q.passingYear.trim()) return `Select year of passing for row #${i + 1}.`;
      if (!q.percentageOrCgpa.trim()) return `Enter percentage or CGPA for row #${i + 1}.`;
    }

    if (!noWorkExperience) {
      for (let i = 0; i < experiences.length; i += 1) {
        const exp = experiences[i]!;
        const hasAny =
          Boolean(exp.company.trim()) ||
          Boolean(exp.jobTitle.trim()) ||
          Boolean(exp.fromDate.trim()) ||
          Boolean(exp.toDate.trim());
        if (!hasAny) continue;
        if (!exp.company.trim()) return `Enter organization / company for experience row #${i + 1}.`;
        if (!exp.jobTitle.trim()) return `Enter job title / role for experience row #${i + 1}.`;
        if (!exp.fromDate || !exp.toDate) return `Select From and To dates for experience row #${i + 1}.`;
        if (computeExperienceDurationLabel(exp.fromDate, exp.toDate) === "Invalid range") {
          return `Experience row #${i + 1}: "To" month must be on or after "From" month.`;
        }
      }
    }

    return null;
  };

  const validateStep3 = (): string | null => {
    if (!department) return "Select department in Employment Information.";
    if (!resolvedDesignation) return "Select designation in Employment Information.";
    if (!employmentType) return "Select employment type in Employment Information.";
    if (!workLocation) return "Select work location in Employment Information.";
    if (!joinedAt) return "Select date of joining in Employment Information.";
    if (accountHolderName.trim().length < 2) return "Enter bank account holder name.";
    if (!bankName) return "Select bank name.";
    const cleanAcc = accountNumber.replace(/\s+/g, "");
    if (!/^\d{9,18}$/.test(cleanAcc)) {
      return "Enter a valid bank account number (9 to 18 digits).";
    }
    const cleanIfsc = ifscCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,15}$/.test(cleanIfsc)) {
      return "Enter a valid IFSC code.";
    }
    if (!accountType) return "Select bank account type.";
    if (probationApplicable && !probationMonths) {
      return "Select probation period duration.";
    }
    if (
      isContractEmployee &&
      contractStartDate &&
      contractEndDate &&
      contractEndDate < contractStartDate
    ) {
      return "Contract End Date must be on or after Contract Start Date.";
    }
    return null;
  };

  const validateStep4 = (): string | null => {
    if (grantSystemAccess) {
      if (!portalRole) return "Select User Role in System Access.";
      const targetLoginEmail = (loginEmail || email).trim();
      if (!targetLoginEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetLoginEmail)) {
        return "Enter a valid Login Email.";
      }
      if (temporaryPassword.trim().length < 8) {
        return "Generate or enter a Temporary Password (at least 8 characters).";
      }
    }
    if (!workSchedule) return "Select Work Schedule.";
    if (!weeklyOff) return "Select Weekly Off.";
    return null;
  };

  const handleNext = () => {
    if (step === 1) {
      const err = validateStep1();
      if (err) {
        onToast("error", err);
        return;
      }
      if (!loginEmail.trim() && email.trim()) {
        setLoginEmail(email.trim());
      }
    } else if (step === 2) {
      const err = validateStep2();
      if (err) {
        onToast("error", err);
        return;
      }
    } else if (step === 3) {
      const err = validateStep3();
      if (err) {
        onToast("error", err);
        return;
      }
    } else if (step === 4) {
      const err = validateStep4();
      if (err) {
        onToast("error", err);
        return;
      }
    }
    setStep((s) => Math.min(5, s + 1));
  };

  const filledQualifications = useMemo(
    () =>
      qualifications
        .filter((q) => q.qualification.trim() && q.institution.trim())
        .map((q) => ({
          qualification: q.qualification.trim(),
          institution: q.institution.trim(),
          boardOrCouncil: q.boardOrCouncil?.trim() || undefined,
          passingYear: q.passingYear.trim(),
          percentageOrCgpa: q.percentageOrCgpa.trim(),
        })),
    [qualifications],
  );

  const filledExperiences = useMemo(
    () =>
      noWorkExperience
        ? []
        : experiences
            .filter((e) => e.company.trim() && e.jobTitle.trim() && e.fromDate && e.toDate)
            .map((e) => ({
              company: e.company.trim(),
              jobTitle: e.jobTitle.trim(),
              employmentType: e.employmentType?.trim() || "Full-time",
              fromDate: e.fromDate,
              toDate: e.toDate,
              durationLabel: computeExperienceDurationLabel(e.fromDate, e.toDate),
            })),
    [experiences, noWorkExperience],
  );

  const togglePermission = (id: string) => {
    setRolePreset("Custom");
    setPermissions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const applyRolePreset = (preset: string) => {
    setRolePreset(preset);
    if (preset !== "Custom" && ROLE_PRESET_MAP[preset]) {
      setPermissions([...ROLE_PRESET_MAP[preset]!]);
    }
  };

  const toggleAllPermissions = () => {
    setRolePreset("Custom");
    if (permissions.length === PERMISSION_MODULES.length) {
      setPermissions([]);
    } else {
      setPermissions(PERMISSION_MODULES.map((m) => m.id));
    }
  };

  const resetWizard = () => {
    setCreatedEmployee(null);
    setStep(1);
    setAvatarUrl("");
    setFullName("");
    setDateOfBirth("");
    setGender("");
    setMaritalStatus("");
    setBloodGroup("");
    setDepartment("");
    setDesignation("");
    setCustomDesignation("");
    setEmploymentType("");
    setJoinedAt("");
    setReportingToId("");
    setWorkLocation("");
    setEmail("");
    setPhoneCountryCode("+91");
    setPhoneNumber("");
    setAddressLine("");
    setCity("");
    setStateName("");
    setPinCode("");
    setEmergencyName("");
    setEmergencyRelationship("");
    setEmergencyCountryCode("+91");
    setEmergencyPhone("");
    setQualifications([makeQualificationRow(1)]);
    setNoWorkExperience(false);
    setExperiences([makeExperienceRow(1)]);
    setAccountHolderName("");
    setBankName("");
    setAccountNumber("");
    setIfscCode("");
    setAccountType("");
    setJobGrade("");
    setPayrollGroup("");
    setSalaryType("");
    setSalaryAmount("");
    setCurrency("INR (₹)");
    setPayFrequency("Monthly");
    setProbationApplicable(true);
    setProbationMonths("");
    setProbationEndDate("");
    setIsContractEmployee(false);
    setContractStartDate("");
    setContractEndDate("");
    setGrantSystemAccess(true);
    setPortalRole("");
    setLoginEmail("");
    setLoginUsername("");
    setTemporaryPassword("");
    setSendCredentialsEmail(false);
    setRolePreset("Custom");
    setPermissions(["dashboard", "employees", "students", "leaves", "academics"]);
    setEmailNotifications(true);
    setInAppNotifications(true);
    setSmsNotifications(false);
    setWorkSchedule("");
    setWorkShift("");
    setWeeklyOff("");
    setWorkingHoursStart("08:00");
    setWorkingHoursEnd("17:00");
    setTimeZone("(UTC+05:30) India Standard Time (IST)");
    setConfirmed(false);
  };

  const handleCreateEmployee = async () => {
    if (!confirmed) {
      onToast("error", "Confirm that all employee information is accurate before creating.");
      return;
    }

    const formattedPhone = phoneNumber.trim()
      ? `${phoneCountryCode} ${phoneNumber.trim()}`
      : "";
    const formattedEmergencyPhone = emergencyPhone.trim()
      ? `${emergencyCountryCode} ${emergencyPhone.trim()}`
      : "";

    const profileData: PlatformEmployeeProfileData = {
      dateOfBirth,
      gender,
      maritalStatus: maritalStatus || undefined,
      bloodGroup: bloodGroup || undefined,
      employmentType,
      address: {
        line1: addressLine.trim(),
        city: city.trim(),
        state: stateName,
        pinCode: pinCode.trim(),
      },
      emergencyContact: {
        name: emergencyName.trim(),
        relationship: emergencyRelationship,
        phone: formattedEmergencyPhone,
      },
      qualifications: filledQualifications.length > 0 ? filledQualifications : undefined,
      experiences: filledExperiences.length > 0 ? filledExperiences : undefined,
      noWorkExperience,
      academic: {
        highestQualification: filledQualifications[0]?.qualification,
        institution: filledQualifications[0]?.institution,
        passingYear: filledQualifications[0]?.passingYear,
        gradeOrCgpa: filledQualifications[0]?.percentageOrCgpa,
        previousCompany: filledExperiences[0]?.company,
        previousRole: filledExperiences[0]?.jobTitle,
      },
      employment: {
        employeeCode: employeeCode.trim() || undefined,
        jobGrade: jobGrade || undefined,
        payrollGroup: payrollGroup || undefined,
        salaryType: salaryType || undefined,
        salaryAmount: salaryAmount.trim() || undefined,
        currency,
        payFrequency,
        probationApplicable,
        probationMonths: probationApplicable ? probationMonths || undefined : undefined,
        probationEndDate: probationApplicable && probationEndDate ? probationEndDate : undefined,
        isContractEmployee,
        contractStartDate: isContractEmployee && contractStartDate ? contractStartDate : undefined,
        contractEndDate: isContractEmployee && contractEndDate ? contractEndDate : undefined,
      },
      bankAccount: {
        accountHolderName: accountHolderName.trim(),
        bankName,
        accountNumberLast4: accountNumber.replace(/\D/g, "").slice(-4),
        ifscCode: ifscCode.trim().toUpperCase(),
        accountType,
      },
      access: {
        grantSystemAccess,
        portalRole: grantSystemAccess ? portalRole || "Custom" : "Directory Only",
        rolePreset,
        loginEmail: grantSystemAccess ? (loginEmail || email).trim().toLowerCase() : undefined,
        loginUsername: grantSystemAccess ? loginUsername.trim() || undefined : undefined,
        sendCredentialsEmail: grantSystemAccess ? sendCredentialsEmail : false,
        permissions,
      },
      notifications: {
        email: emailNotifications,
        inApp: inAppNotifications,
        sms: smsNotifications,
      },
      workSchedule: {
        schedule: workSchedule,
        shift: workShift || undefined,
        weeklyOff,
        workingHoursStart,
        workingHoursEnd,
        timeZone,
      },
    };

    setSubmitting(true);
    try {
      const res = await fetch("/api/platform/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeCode: employeeCode.trim() || undefined,
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: formattedPhone,
          department,
          designation: resolvedDesignation,
          status,
          workLocation: workLocation || undefined,
          joinedAt,
          reportingToId: reportingToId || null,
          avatarUrl: avatarUrl || null,
          profileData,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to create employee.");
      }
      onToast("success", `Created employee ${json.employee.fullName} (${json.employee.employeeCode}).`);
      setCreatedEmployee(json.employee as PlatformEmployeeRecord);
      await onCreated(json.employee as PlatformEmployeeRecord);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to create employee.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Breadcrumb & Page Heading */}
      <div>
        <nav
          aria-label="Breadcrumb"
          className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]"
        >
          <button
            type="button"
            onClick={() => onNavigateTab("overview")}
            className="inline-flex items-center gap-1 hover:text-[#7A38E5] dark:hover:text-[#D8C8FE] cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Home</span>
          </button>
          <span aria-hidden="true">&gt;</span>
          <button
            type="button"
            onClick={onCancel}
            className="hover:text-[#7A38E5] dark:hover:text-[#D8C8FE] cursor-pointer"
          >
            Employees
          </button>
          <span aria-hidden="true">&gt;</span>
          <span className="font-bold text-[#7A38E5] dark:text-[#D8C8FE]">Add Employee</span>
        </nav>
        <h2 className="text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
          Add New Employee
        </h2>
        <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
          Create a new employee profile and set their details.
        </p>
      </div>

      {/* 5-Step Progress Stepper */}
      <div className="rounded-[18px] border border-[#F7F9FC] bg-white/85 px-4 py-4 dark:border-[#1E293B] dark:bg-[#0F172A]/95">
        <ol className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {WIZARD_STEPS.map((item, idx) => {
            const isCompleted = Boolean(createdEmployee) || step > item.id;
            const isActive = !createdEmployee && step === item.id;
            const clickable = !createdEmployee && item.id < step;
            return (
              <li key={item.id} className="relative flex flex-col items-center text-center">
                {idx < WIZARD_STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={`hidden sm:block absolute left-1/2 top-4 h-0.5 w-full ${
                      Boolean(createdEmployee) || step > item.id
                        ? "bg-[#7A38E5]"
                        : "bg-[#E2E8F0] dark:bg-[#1E293B]"
                    }`}
                  />
                )}
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && setStep(item.id)}
                  className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold transition ${
                    isActive
                      ? "bg-[#7A38E5] text-white shadow-[0_4px_14px_rgba(122,56,229,0.35)]"
                      : isCompleted
                        ? `bg-[#7A38E5] text-white shadow-[0_4px_12px_rgba(122,56,229,0.25)] ${clickable ? "cursor-pointer" : ""}`
                        : "border border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : item.id}
                </button>
                <span
                  className={`mt-1.5 text-[11px] font-bold ${
                    isActive || Boolean(createdEmployee)
                      ? "text-[#0F172A] dark:text-[#F8FAFC]"
                      : "text-[#475569] dark:text-[#94A3B8]"
                  }`}
                >
                  {item.title}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {createdEmployee ? (
        <section
          aria-live="polite"
          className="rounded-[22px] border border-[#F7F9FC] bg-white px-4 py-4 sm:px-4 sm:py-4 text-center shadow-[0_14px_34px_rgba(17,22,74,0.06)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-[0_18px_42px_rgba(5,6,20,0.45)]"
        >
          {/* Celebratory Illustration */}
          <div className="relative mx-auto flex h-28 w-56 items-center justify-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 inset-y-3 rounded-full bg-gradient-to-r from-[#EDE9FE]/80 via-[#DCFCE7]/75 to-[#E0E7FF]/80 blur-xl dark:from-[#3B267D]/45 dark:via-[#065F46]/35 dark:to-[#1E3A8A]/45"
            />
            {/* Decorative confetti accents */}
            <svg
              aria-hidden="true"
              viewBox="0 0 220 110"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <rect x="44" y="18" width="11" height="4" rx="2" transform="rotate(-35 44 18)" className="fill-emerald-500/80 dark:fill-emerald-400/80" />
              <rect x="34" y="34" width="10" height="4" rx="2" transform="rotate(24 34 34)" className="fill-amber-400/90 dark:fill-amber-300/85" />
              <rect x="46" y="72" width="11" height="3.5" rx="1.75" transform="rotate(-18 46 72)" className="fill-blue-500/80 dark:fill-blue-400/80" />
              <circle cx="62" cy="18" r="2.6" className="fill-[#7A38E5]/70 dark:fill-[#29D8F5]/80" />
              <circle cx="158" cy="20" r="2.6" className="fill-amber-400/90 dark:fill-amber-300/85" />
              <rect x="166" y="30" width="11" height="4" rx="2" transform="rotate(-24 166 30)" className="fill-[#7A38E5]/80 dark:fill-[#C4B5FD]/80" />
              <rect x="171" y="64" width="10" height="4" rx="2" transform="rotate(20 171 64)" className="fill-rose-500/80 dark:fill-rose-400/80" />
              <circle cx="154" cy="76" r="2.4" className="fill-emerald-500/75 dark:fill-emerald-400/80" />
            </svg>
            <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15 dark:bg-emerald-400/20">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_12px_28px_rgba(16,185,129,0.35)]">
                <Check className="h-7 w-7 stroke-[3]" />
              </div>
            </div>
          </div>

          <h3 className="mt-2 text-2xl sm:text-[28px] font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Employee Created Successfully!
          </h3>
          <p className="mt-2 text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
            The employee profile has been created and is now active in the system.
          </p>

          {/* Employee Summary Pill */}
          <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl border border-[#E4E7F6] bg-[#F7F6FE] px-4 py-3 text-xs shadow-xs dark:border-[#2D325D] dark:bg-[#162036]">
            <span className="inline-flex items-center gap-2 text-[#475569] dark:text-[#94A3B8]">
              <User className="h-4 w-4 text-[#7A38E5] dark:text-[#D8C8FE]" />
              <span>Employee ID:</span>
              <strong className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {createdEmployee.employeeCode}
              </strong>
            </span>
            <span
              aria-hidden="true"
              className="hidden sm:inline-block h-4 w-px bg-[#D7DCF2] dark:bg-[#334155]"
            />
            <span className="inline-flex items-center gap-2 text-[#475569] dark:text-[#94A3B8]">
              <Mail className="h-4 w-4 text-[#7A38E5] dark:text-[#D8C8FE]" />
              <span>Login Email:</span>
              <strong className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {createdEmployee.profileData?.access?.loginEmail || createdEmployee.email}
              </strong>
            </span>
          </div>

          {/* 4 Summary Tiles */}
          <div className="mt-4 mx-auto grid max-w-4xl grid-cols-1 gap-3.5 text-left sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-3 rounded-2xl border border-[#F7F9FC] bg-[#F6F2FF]/90 p-3.5 dark:border-[#1E293B] dark:bg-[#181C3B]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAFE] text-[#7A38E5] dark:bg-[#2A2258] dark:text-[#D8C8FE]">
                <User className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Profile Created
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                  Employee details saved
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-[#F7F9FC] bg-[#F6F2FF]/90 p-3.5 dark:border-[#1E293B] dark:bg-[#181C3B]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAFE] text-[#7A38E5] dark:bg-[#2A2258] dark:text-[#D8C8FE]">
                <KeyRound className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Access Configured
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                  {createdEmployee.profileData?.access?.grantSystemAccess !== false
                    ? "Role and permissions assigned"
                    : "Directory profile configured"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-[#F7F9FC] bg-[#F6F2FF]/90 p-3.5 dark:border-[#1E293B] dark:bg-[#181C3B]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAFE] text-[#7A38E5] dark:bg-[#2A2258] dark:text-[#D8C8FE]">
                <Mail className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Notifications Enabled
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                  {createdEmployee.profileData?.access?.sendCredentialsEmail
                    ? "Login details sent to employee"
                    : "Notification preferences saved"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-[#F7F9FC] bg-[#F6F2FF]/90 p-3.5 dark:border-[#1E293B] dark:bg-[#181C3B]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAFE] text-[#7A38E5] dark:bg-[#2A2258] dark:text-[#D8C8FE]">
                <CalendarClock className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Work Schedule Set
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                  Working hours and shift configured
                </p>
              </div>
            </div>
          </div>

          {/* 3 Action Buttons */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={resetWizard}
              className="inline-flex items-center gap-2 rounded-[11px] border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-extrabold text-[#1E293B] shadow-xs hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#162036] dark:text-[#F8FAFC]"
            >
              <Plus className="h-4 w-4" />
              <span>Add Another Employee</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onViewEmployee ? onViewEmployee(createdEmployee) : onCancel()
              }
              className="inline-flex items-center gap-2 rounded-[11px] border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-extrabold text-[#1E293B] shadow-xs hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#162036] dark:text-[#F8FAFC]"
            >
              <Eye className="h-4 w-4" />
              <span>View Employee Details</span>
            </button>

            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-2 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_8px_22px_rgba(122,56,229,0.34)] hover:opacity-95 cursor-pointer"
            >
              <span>Go to Employees</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      ) : (
        <>

      {/* STEP 1: BASIC DETAILS */}
      {step === 1 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left Column */}
          <div className="xl:col-span-6 space-y-4">
            {/* Card 1: Personal Information */}
            <section className={CARD_SURFACE}>
              <div className="flex items-center gap-3 mb-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <User className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Personal Information
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Add the employee&apos;s personal and identification details.
                  </p>
                </div>
              </div>

              <div className="space-y-3.5">
                {/* Profile Photo Row */}
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F6F2FF] text-[#64748B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt="Employee preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Camera className="h-6 w-6" />
                    )}
                  </div>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png"
                      onChange={handlePhotoUpload}
                      className="hidden"
                      aria-label="Upload employee photo file"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-[10px] border border-[#E4D8FD] bg-[#F6F2FF] px-3.5 py-1.5 text-xs font-extrabold text-[#5B21B6] hover:bg-[#E4DBFE] cursor-pointer dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                    >
                      Upload Photo
                    </button>
                    <p className="mt-1 text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      JPG, PNG (Max 2 MB)
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="emp-full-name" className={LABEL_CLS}>
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="emp-full-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter full name"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="emp-dob" className={LABEL_CLS}>
                      Date of Birth <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="emp-dob"
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label htmlFor="emp-gender" className={LABEL_CLS}>
                      Gender <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="emp-gender"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className={SELECT_CLS}
                    >
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Non-binary">Non-binary</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="emp-marital" className={LABEL_CLS}>
                      Marital Status
                    </label>
                    <select
                      id="emp-marital"
                      value={maritalStatus}
                      onChange={(e) => setMaritalStatus(e.target.value)}
                      className={SELECT_CLS}
                    >
                      <option value="">Select marital status</option>
                      <option value="Single">Single</option>
                      <option value="Married">Married</option>
                      <option value="Divorced">Divorced</option>
                      <option value="Widowed">Widowed</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="emp-blood" className={LABEL_CLS}>
                      Blood Group
                    </label>
                    <select
                      id="emp-blood"
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      className={SELECT_CLS}
                    >
                      <option value="">Select blood group</option>
                      {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </section>

            {/* Card 2: Basic Employment Details */}
            <section className={CARD_SURFACE}>
              <div className="flex items-center gap-3 mb-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Briefcase className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Basic Employment Details
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Add initial employment and joining details.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="emp-dept" className={LABEL_CLS}>
                    Department <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="emp-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select department</option>
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="emp-desig" className={LABEL_CLS}>
                    Designation <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="emp-desig"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select designation</option>
                    {DESIGNATIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  {designation === "Other" && (
                    <input
                      type="text"
                      value={customDesignation}
                      onChange={(e) => setCustomDesignation(e.target.value)}
                      placeholder="Enter custom designation"
                      className={`${INPUT_CLS} mt-2`}
                    />
                  )}
                </div>

                <div>
                  <label htmlFor="emp-type" className={LABEL_CLS}>
                    Employment Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="emp-type"
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select employment type</option>
                    <option value="Full-Time">Full-Time</option>
                    <option value="Part-Time">Part-Time</option>
                    <option value="Contract">Contract</option>
                    <option value="Intern">Intern</option>
                    <option value="Consultant">Consultant</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="emp-joining" className={LABEL_CLS}>
                    Date of Joining <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="emp-joining"
                    type="date"
                    value={joinedAt}
                    onChange={(e) => setJoinedAt(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>

                <div>
                  <label htmlFor="emp-manager" className={LABEL_CLS}>
                    Reporting Manager
                  </label>
                  <select
                    id="emp-manager"
                    value={reportingToId}
                    onChange={(e) => setReportingToId(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select manager</option>
                    {existingEmployees.map((mgr) => (
                      <option key={mgr.id} value={mgr.id}>
                        {mgr.fullName} ({mgr.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="emp-location" className={LABEL_CLS}>
                    Work Location
                  </label>
                  <select
                    id="emp-location"
                    value={workLocation}
                    onChange={(e) => setWorkLocation(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select location</option>
                    {WORK_LOCATIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column */}
          <div className="xl:col-span-6 space-y-4">
            {/* Card 3: Contact Information */}
            <section className={CARD_SURFACE}>
              <div className="flex items-center gap-3 mb-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <PhoneCall className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Contact Information
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Add the employee&apos;s contact details.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="emp-email" className={LABEL_CLS}>
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <input
                      id="emp-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Enter email address"
                      className={`${INPUT_CLS} pl-10`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="emp-phone" className={LABEL_CLS}>
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      aria-label="Phone country code"
                      value={phoneCountryCode}
                      onChange={(e) => setPhoneCountryCode(e.target.value)}
                      className="w-20 shrink-0 rounded-[10px] border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    >
                      {["+91", "+1", "+44", "+65", "+971"].map((cc) => (
                        <option key={cc} value={cc}>
                          {cc}
                        </option>
                      ))}
                    </select>
                    <input
                      id="emp-phone"
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="Enter phone number"
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Card 4: Address Details */}
            <section className={CARD_SURFACE}>
              <div className="flex items-center gap-3 mb-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Address Details
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Provide the employee&apos;s current address.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="emp-address" className={LABEL_CLS}>
                    Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="emp-address"
                    type="text"
                    value={addressLine}
                    onChange={(e) => setAddressLine(e.target.value)}
                    placeholder="Enter full address"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="emp-city" className={LABEL_CLS}>
                      City <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="emp-city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Enter city"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label htmlFor="emp-state" className={LABEL_CLS}>
                      State <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="emp-state"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className={SELECT_CLS}
                    >
                      <option value="">Select state</option>
                      {STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="emp-pin" className={LABEL_CLS}>
                      PIN Code <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="emp-pin"
                      type="text"
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      placeholder="Enter PIN code"
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Card 5: Emergency Contact */}
            <section className={CARD_SURFACE}>
              <div className="flex items-center gap-3 mb-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Users className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Emergency Contact
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Add an emergency contact person&apos;s details.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="emp-em-name" className={LABEL_CLS}>
                    Contact Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="emp-em-name"
                    type="text"
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                    placeholder="Enter contact name"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="emp-em-rel" className={LABEL_CLS}>
                    Relationship <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="emp-em-rel"
                    value={emergencyRelationship}
                    onChange={(e) => setEmergencyRelationship(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select relationship</option>
                    {["Parent", "Spouse", "Sibling", "Guardian", "Friend", "Other"].map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="emp-em-phone" className={LABEL_CLS}>
                    Contact Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      aria-label="Emergency phone country code"
                      value={emergencyCountryCode}
                      onChange={(e) => setEmergencyCountryCode(e.target.value)}
                      className="w-16 shrink-0 rounded-[10px] border border-[#CBD5E1] bg-white px-1.5 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    >
                      {["+91", "+1", "+44", "+65", "+971"].map((cc) => (
                        <option key={cc} value={cc}>
                          {cc}
                        </option>
                      ))}
                    </select>
                    <input
                      id="emp-em-phone"
                      type="tel"
                      value={emergencyPhone}
                      onChange={(e) => setEmergencyPhone(e.target.value)}
                      placeholder="Enter phone number"
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* STEP 2: ACADEMIC & EXPERIENCE */}
      {step === 2 && (
        <div className="space-y-4">
          {/* Card 1: Academic Qualifications Table */}
          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-3 mb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <GraduationCap className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Academic Qualifications
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Add the employee&apos;s educational background, starting from highest qualification.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[14px] border border-[#F7F9FC] dark:border-[#1E293B]">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F6F2FF] text-[11px] font-extrabold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#E2E8F0]">
                  <tr>
                    <th className="w-10 px-3 py-2.5">#</th>
                    <th className="px-2.5 py-2.5">
                      Qualification <span className="text-rose-500">*</span>
                    </th>
                    <th className="px-2.5 py-2.5">
                      Institution / University <span className="text-rose-500">*</span>
                    </th>
                    <th className="px-2.5 py-2.5">Board / Council</th>
                    <th className="px-2.5 py-2.5">
                      Year of Passing <span className="text-rose-500">*</span>
                    </th>
                    <th className="px-2.5 py-2.5">
                      Percentage / CGPA <span className="text-rose-500">*</span>
                    </th>
                    <th className="w-20 px-3 py-2.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                  {qualifications.map((row, idx) => (
                    <tr key={row.rowKey}>
                      <td className="px-3 py-2.5 font-bold text-[#475569] dark:text-[#94A3B8]">
                        {idx + 1}
                      </td>
                      <td className="px-2.5 py-2.5 min-w-[230px]">
                        <select
                          aria-label={`Qualification row ${idx + 1}`}
                          value={row.qualification}
                          onChange={(e) =>
                            setQualifications((prev) =>
                              prev.map((r) =>
                                r.rowKey === row.rowKey ? { ...r, qualification: e.target.value } : r,
                              ),
                            )
                          }
                          className={SELECT_CLS}
                        >
                          <option value="">Select qualification</option>
                          {QUALIFICATION_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2.5 py-2.5 min-w-[180px]">
                        <input
                          ref={(el) => {
                            qualInputRefs.current[row.rowKey] = el;
                          }}
                          type="text"
                          aria-label={`Institution row ${idx + 1}`}
                          value={row.institution}
                          onChange={(e) =>
                            setQualifications((prev) =>
                              prev.map((r) =>
                                r.rowKey === row.rowKey ? { ...r, institution: e.target.value } : r,
                              ),
                            )
                          }
                          placeholder="e.g., IIT Delhi"
                          className={INPUT_CLS}
                        />
                      </td>
                      <td className="px-2.5 py-2.5 min-w-[130px]">
                        <select
                          aria-label={`Board or Council row ${idx + 1}`}
                          value={row.boardOrCouncil || ""}
                          onChange={(e) =>
                            setQualifications((prev) =>
                              prev.map((r) =>
                                r.rowKey === row.rowKey
                                  ? { ...r, boardOrCouncil: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className={SELECT_CLS}
                        >
                          <option value="">Select board</option>
                          {BOARD_COUNCIL_OPTIONS.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2.5 py-2.5 min-w-[135px]">
                        <div className="relative">
                          <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A38E5] dark:text-[#29D8F5]" />
                          <select
                            aria-label={`Year of Passing row ${idx + 1}`}
                            value={row.passingYear}
                            onChange={(e) =>
                              setQualifications((prev) =>
                                prev.map((r) =>
                                  r.rowKey === row.rowKey ? { ...r, passingYear: e.target.value } : r,
                                ),
                              )
                            }
                            className={`${SELECT_CLS} pl-9`}
                          >
                            <option value="">Select year</option>
                            {PASSING_YEARS.map((yr) => (
                              <option key={yr} value={yr}>
                                {yr}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 min-w-[125px]">
                        <input
                          type="text"
                          aria-label={`Percentage or CGPA row ${idx + 1}`}
                          value={row.percentageOrCgpa}
                          onChange={(e) =>
                            setQualifications((prev) =>
                              prev.map((r) =>
                                r.rowKey === row.rowKey
                                  ? { ...r, percentageOrCgpa: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder="e.g., 8.60"
                          className={INPUT_CLS}
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title={`Edit qualification #${idx + 1}`}
                            aria-label={`Edit qualification #${idx + 1}`}
                            onClick={() => qualInputRefs.current[row.rowKey]?.focus()}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#4666E5] hover:bg-[#F6F2FF] cursor-pointer dark:text-[#D8C8FE] dark:hover:bg-[#1D1538]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title={`Delete qualification #${idx + 1}`}
                            aria-label={`Delete qualification #${idx + 1}`}
                            disabled={qualifications.length <= 1}
                            onClick={() =>
                              setQualifications((prev) =>
                                prev.filter((r) => r.rowKey !== row.rowKey),
                              )
                            }
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-40 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3">
              <button
                type="button"
                onClick={() =>
                  setQualifications((prev) => [...prev, makeQualificationRow(prev.length + 1)])
                }
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E4D8FD] bg-[#F6F2FF] px-3.5 py-2 text-xs font-extrabold text-[#5B21B6] hover:bg-[#E1D7FE] cursor-pointer dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Qualification</span>
              </button>
            </div>
          </section>

          {/* Card 2: Work Experience Table */}
          <section className={CARD_SURFACE}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Briefcase className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Work Experience
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Add the employee&apos;s previous work experience details (optional).
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2.5 text-xs font-bold text-[#1E293B] cursor-pointer dark:text-[#E2E8F0]">
                <button
                  type="button"
                  role="switch"
                  aria-checked={noWorkExperience}
                  aria-label="I don't have any work experience"
                  onClick={() => setNoWorkExperience((v) => !v)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    noWorkExperience
                      ? "bg-[#7A38E5]"
                      : "bg-[#CBD5E1] dark:bg-[#334155]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      noWorkExperience ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
                <span>I don&apos;t have any work experience</span>
              </label>
            </div>

            {noWorkExperience ? (
              <div className="rounded-[12px] border border-dashed border-[#CBD5E1] bg-[#F6F2FF] px-4 py-4 text-center text-xs font-semibold text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                Marked as Fresher / No prior work experience. Toggle off above to add previous employers.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-[14px] border border-[#F7F9FC] dark:border-[#1E293B]">
                  <table className="w-full min-w-[900px] text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F6F2FF] text-[11px] font-extrabold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#E2E8F0]">
                      <tr>
                        <th className="w-10 px-3 py-2.5">#</th>
                        <th className="px-2.5 py-2.5">
                          Organization / Company <span className="text-rose-500">*</span>
                        </th>
                        <th className="px-2.5 py-2.5">
                          Job Title / Role <span className="text-rose-500">*</span>
                        </th>
                        <th className="px-2.5 py-2.5">Employment Type</th>
                        <th className="px-2.5 py-2.5">
                          From <span className="text-rose-500">*</span>
                        </th>
                        <th className="px-2.5 py-2.5">
                          To <span className="text-rose-500">*</span>
                        </th>
                        <th className="px-2.5 py-2.5">Duration</th>
                        <th className="w-20 px-3 py-2.5 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                      {experiences.map((row, idx) => {
                        const duration = computeExperienceDurationLabel(row.fromDate, row.toDate);
                        const isInvalidRange = duration === "Invalid range";
                        return (
                          <tr key={row.rowKey}>
                            <td className="px-3 py-2.5 font-bold text-[#475569] dark:text-[#94A3B8]">
                              {idx + 1}
                            </td>
                            <td className="px-2.5 py-2.5 min-w-[190px]">
                              <input
                                ref={(el) => {
                                  expInputRefs.current[row.rowKey] = el;
                                }}
                                type="text"
                                aria-label={`Company row ${idx + 1}`}
                                value={row.company}
                                onChange={(e) =>
                                  setExperiences((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, company: e.target.value } : r,
                                    ),
                                  )
                                }
                                placeholder="e.g., Company Name"
                                className={INPUT_CLS}
                              />
                            </td>
                            <td className="px-2.5 py-2.5 min-w-[165px]">
                              <input
                                type="text"
                                aria-label={`Job Title row ${idx + 1}`}
                                value={row.jobTitle}
                                onChange={(e) =>
                                  setExperiences((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, jobTitle: e.target.value } : r,
                                    ),
                                  )
                                }
                                placeholder="e.g., Software Developer"
                                className={INPUT_CLS}
                              />
                            </td>
                            <td className="px-2.5 py-2.5 min-w-[125px]">
                              <select
                                aria-label={`Experience employment type row ${idx + 1}`}
                                value={row.employmentType || "Full-time"}
                                onChange={(e) =>
                                  setExperiences((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, employmentType: e.target.value }
                                        : r,
                                    ),
                                  )
                                }
                                className={SELECT_CLS}
                              >
                                {["Full-time", "Part-time", "Internship", "Contract", "Freelance"].map(
                                  (t) => (
                                    <option key={t} value={t}>
                                      {t}
                                    </option>
                                  ),
                                )}
                              </select>
                            </td>
                            <td className="px-2.5 py-2.5 min-w-[135px]">
                              <input
                                type="month"
                                aria-label={`From month row ${idx + 1}`}
                                value={row.fromDate}
                                onChange={(e) =>
                                  setExperiences((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, fromDate: e.target.value } : r,
                                    ),
                                  )
                                }
                                className={INPUT_CLS}
                              />
                            </td>
                            <td className="px-2.5 py-2.5 min-w-[135px]">
                              <input
                                type="month"
                                aria-label={`To month row ${idx + 1}`}
                                value={row.toDate}
                                onChange={(e) =>
                                  setExperiences((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey ? { ...r, toDate: e.target.value } : r,
                                    ),
                                  )
                                }
                                className={INPUT_CLS}
                              />
                            </td>
                            <td className="px-2.5 py-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                  isInvalidRange
                                    ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                    : "bg-[#F6F2FF] text-[#5B21B6] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                                }`}
                              >
                                {duration}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title={`Edit experience #${idx + 1}`}
                                  aria-label={`Edit experience #${idx + 1}`}
                                  onClick={() => expInputRefs.current[row.rowKey]?.focus()}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#4666E5] hover:bg-[#F6F2FF] cursor-pointer dark:text-[#D8C8FE] dark:hover:bg-[#1D1538]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title={`Delete experience #${idx + 1}`}
                                  aria-label={`Delete experience #${idx + 1}`}
                                  disabled={experiences.length <= 1}
                                  onClick={() =>
                                    setExperiences((prev) =>
                                      prev.filter((r) => r.rowKey !== row.rowKey),
                                    )
                                  }
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-40 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExperiences((prev) => [...prev, makeExperienceRow(prev.length + 1)])
                    }
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E4D8FD] bg-[#F6F2FF] px-3.5 py-2 text-xs font-extrabold text-[#5B21B6] hover:bg-[#E1D7FE] cursor-pointer dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Experience</span>
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* STEP 3: EMPLOYMENT */}
      {step === 3 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Top-Left Card: Employment Information */}
          <section className={`${CARD_SURFACE} xl:col-span-6`}>
            <div className="flex items-center gap-3 mb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <ClipboardList className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Employment Information
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Add the employee&apos;s job and employment details.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="emp-s3-dept" className={LABEL_CLS}>
                  Department <span className="text-rose-500">*</span>
                </label>
                <select
                  id="emp-s3-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select department</option>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="emp-s3-desig" className={LABEL_CLS}>
                  Designation <span className="text-rose-500">*</span>
                </label>
                <select
                  id="emp-s3-desig"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select designation</option>
                  {DESIGNATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="emp-s3-type" className={LABEL_CLS}>
                  Employment Type <span className="text-rose-500">*</span>
                </label>
                <select
                  id="emp-s3-type"
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select employment type</option>
                  <option value="Full-Time">Full-Time</option>
                  <option value="Part-Time">Part-Time</option>
                  <option value="Contract">Contract</option>
                  <option value="Intern">Intern</option>
                  <option value="Consultant">Consultant</option>
                </select>
              </div>

              <div>
                <label htmlFor="emp-s3-loc" className={LABEL_CLS}>
                  Work Location <span className="text-rose-500">*</span>
                </label>
                <select
                  id="emp-s3-loc"
                  value={workLocation}
                  onChange={(e) => setWorkLocation(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select work location</option>
                  {WORK_LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="emp-s3-mgr" className={LABEL_CLS}>
                  Reporting Manager
                </label>
                <select
                  id="emp-s3-mgr"
                  value={reportingToId}
                  onChange={(e) => setReportingToId(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select reporting manager</option>
                  {existingEmployees.map((mgr) => (
                    <option key={mgr.id} value={mgr.id}>
                      {mgr.fullName} ({mgr.employeeCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="emp-s3-join" className={LABEL_CLS}>
                  Date of Joining <span className="text-rose-500">*</span>
                </label>
                <input
                  id="emp-s3-join"
                  type="date"
                  value={joinedAt}
                  onChange={(e) => setJoinedAt(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
            </div>
          </section>

          {/* Top-Right Card: Bank Account Details */}
          <section className={`${CARD_SURFACE} xl:col-span-6`}>
            <div className="flex items-center gap-3 mb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <Landmark className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Bank Account Details
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Add the employee&apos;s bank account details for salary and reimbursements.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="emp-bank-holder" className={LABEL_CLS}>
                  Account Holder Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="emp-bank-holder"
                  type="text"
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  placeholder="Enter account holder name"
                  className={INPUT_CLS}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="emp-bank-name" className={LABEL_CLS}>
                    Bank Name <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="emp-bank-name"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select bank</option>
                    {BANK_NAMES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="emp-bank-acc" className={LABEL_CLS}>
                    Account Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="emp-bank-acc"
                    type="text"
                    inputMode="numeric"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                    placeholder="Enter account number"
                    className={INPUT_CLS}
                  />
                </div>

                <div>
                  <label htmlFor="emp-bank-ifsc" className={LABEL_CLS}>
                    IFSC Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="emp-bank-ifsc"
                    type="text"
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                    placeholder="Enter IFSC code"
                    className={INPUT_CLS}
                  />
                </div>

                <div>
                  <label htmlFor="emp-bank-type" className={LABEL_CLS}>
                    Account Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="emp-bank-type"
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="">Select account type</option>
                    <option value="Savings">Savings</option>
                    <option value="Current">Current</option>
                    <option value="Salary">Salary</option>
                  </select>
                </div>
              </div>
            </div>
          </section>

          {/* Bottom-Left Card: Job & Compensation */}
          <section className={`${CARD_SURFACE} xl:col-span-6`}>
            <div className="flex items-center gap-3 mb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <Briefcase className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Job &amp; Compensation
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Add the employee&apos;s role, job grade and compensation details.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="emp-job-grade" className={LABEL_CLS}>
                  Job Grade / Level
                </label>
                <select
                  id="emp-job-grade"
                  value={jobGrade}
                  onChange={(e) => setJobGrade(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select job grade</option>
                  {JOB_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="emp-payroll-grp" className={LABEL_CLS}>
                  Payroll Group
                </label>
                <select
                  id="emp-payroll-grp"
                  value={payrollGroup}
                  onChange={(e) => setPayrollGroup(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select payroll group</option>
                  {PAYROLL_GROUPS.map((pg) => (
                    <option key={pg} value={pg}>
                      {pg}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="emp-salary-type" className={LABEL_CLS}>
                  Salary Type
                </label>
                <select
                  id="emp-salary-type"
                  value={salaryType}
                  onChange={(e) => setSalaryType(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select salary type</option>
                  <option value="CTC (Annual)">CTC (Annual)</option>
                  <option value="Gross Monthly">Gross Monthly</option>
                  <option value="Fixed Monthly">Fixed Monthly</option>
                  <option value="Hourly">Hourly</option>
                </select>
              </div>

              <div>
                <label htmlFor="emp-salary-amt" className={LABEL_CLS}>
                  Salary / CTC (₹)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    ₹
                  </span>
                  <input
                    id="emp-salary-amt"
                    type="text"
                    value={salaryAmount}
                    onChange={(e) => setSalaryAmount(e.target.value)}
                    placeholder="Enter amount"
                    className={`${INPUT_CLS} pl-10`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="emp-currency" className={LABEL_CLS}>
                  Currency
                </label>
                <select
                  id="emp-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className={SELECT_CLS}
                >
                  {["INR (₹)", "USD ($)", "GBP (£)", "EUR (€)"].map((cur) => (
                    <option key={cur} value={cur}>
                      {cur}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="emp-pay-freq" className={LABEL_CLS}>
                  Pay Frequency
                </label>
                <select
                  id="emp-pay-freq"
                  value={payFrequency}
                  onChange={(e) => setPayFrequency(e.target.value)}
                  className={SELECT_CLS}
                >
                  {["Monthly", "Bi-Weekly", "Weekly"].map((pf) => (
                    <option key={pf} value={pf}>
                      {pf}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Bottom-Right Card: Probation & Contract */}
          <section className={`${CARD_SURFACE} xl:col-span-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Calendar className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Probation &amp; Contract
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Add probation and contract information (if applicable).
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1E293B] cursor-pointer dark:text-[#E2E8F0]">
                <button
                  type="button"
                  role="switch"
                  aria-checked={probationApplicable}
                  aria-label="Is Probation Applicable?"
                  onClick={() => setProbationApplicable((v) => !v)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    probationApplicable ? "bg-[#7A38E5]" : "bg-[#CBD5E1] dark:bg-[#334155]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      probationApplicable ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
                <span>Is Probation Applicable?</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="emp-prob-period" className={LABEL_CLS}>
                  Probation Period {probationApplicable && <span className="text-rose-500">*</span>}
                </label>
                <select
                  id="emp-prob-period"
                  disabled={!probationApplicable}
                  value={probationMonths}
                  onChange={(e) => setProbationMonths(e.target.value)}
                  className={`${SELECT_CLS} disabled:opacity-50`}
                >
                  <option value="">Select duration</option>
                  {["1 Month", "3 Months", "6 Months", "12 Months"].map((dur) => (
                    <option key={dur} value={dur}>
                      {dur}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="emp-prob-end" className={LABEL_CLS}>
                  Probation End Date
                </label>
                <input
                  id="emp-prob-end"
                  type="date"
                  disabled={!probationApplicable}
                  value={probationEndDate}
                  onChange={(e) => setProbationEndDate(e.target.value)}
                  className={`${INPUT_CLS} disabled:opacity-50`}
                />
              </div>
            </div>

            <div className="pt-1 border-t border-[#F7F9FC] dark:border-[#1E293B] space-y-3">
              <label className="inline-flex items-center gap-2.5 text-xs font-bold text-[#1E293B] cursor-pointer dark:text-[#E2E8F0]">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isContractEmployee}
                  aria-label="Is this a Contract Employee?"
                  onClick={() => setIsContractEmployee((v) => !v)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    isContractEmployee ? "bg-[#7A38E5]" : "bg-[#CBD5E1] dark:bg-[#334155]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      isContractEmployee ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
                <span>Is this a Contract Employee?</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="emp-contract-start" className={LABEL_CLS}>
                    Contract Start Date
                  </label>
                  <input
                    id="emp-contract-start"
                    type="date"
                    disabled={!isContractEmployee}
                    value={contractStartDate}
                    onChange={(e) => setContractStartDate(e.target.value)}
                    className={`${INPUT_CLS} disabled:opacity-50`}
                  />
                </div>
                <div>
                  <label htmlFor="emp-contract-end" className={LABEL_CLS}>
                    Contract End Date
                  </label>
                  <input
                    id="emp-contract-end"
                    type="date"
                    disabled={!isContractEmployee}
                    value={contractEndDate}
                    onChange={(e) => setContractEndDate(e.target.value)}
                    className={`${INPUT_CLS} disabled:opacity-50`}
                  />
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* STEP 4: ACCESS & PERMISSIONS */}
      {step === 4 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Top-Left Card: System Access */}
          <section className={`${CARD_SURFACE} xl:col-span-5 space-y-3.5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <UserCog className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    System Access
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Configure the employee&apos;s platform access.
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1E293B] cursor-pointer dark:text-[#E2E8F0]">
                <button
                  type="button"
                  role="switch"
                  aria-checked={grantSystemAccess}
                  aria-label="Grant System Access"
                  onClick={() => setGrantSystemAccess((v) => !v)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    grantSystemAccess ? "bg-[#7A38E5]" : "bg-[#CBD5E1] dark:bg-[#334155]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      grantSystemAccess ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
                <span>Grant System Access</span>
              </label>
            </div>

            <div className={grantSystemAccess ? "space-y-3" : "space-y-3 opacity-55 pointer-events-none"}>
              <div>
                <label htmlFor="emp-s4-role" className={LABEL_CLS}>
                  User Role {grantSystemAccess && <span className="text-rose-500">*</span>}
                </label>
                <select
                  id="emp-s4-role"
                  disabled={!grantSystemAccess}
                  value={portalRole}
                  onChange={(e) => setPortalRole(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select user role</option>
                  {USER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="emp-s4-login-email" className={LABEL_CLS}>
                    Login Email {grantSystemAccess && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <input
                      id="emp-s4-login-email"
                      type="email"
                      disabled={!grantSystemAccess}
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="Enter login email"
                      className={`${INPUT_CLS} pl-10`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="emp-s4-username" className={LABEL_CLS}>
                    Login Username <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">(Optional)</span>
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <input
                      id="emp-s4-username"
                      type="text"
                      disabled={!grantSystemAccess}
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder="Enter username"
                      className={`${INPUT_CLS} pl-10`}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-7">
                  <label htmlFor="emp-s4-temp-pass" className={LABEL_CLS}>
                    Temporary Password {grantSystemAccess && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <input
                      id="emp-s4-temp-pass"
                      type="text"
                      disabled={!grantSystemAccess}
                      value={temporaryPassword}
                      onChange={(e) => setTemporaryPassword(e.target.value)}
                      placeholder="Generate a secure password"
                      className={`${INPUT_CLS} pl-10 pr-4 font-mono`}
                    />
                    <button
                      type="button"
                      disabled={!grantSystemAccess}
                      title="Generate secure temporary password"
                      aria-label="Generate secure temporary password"
                      onClick={() => setTemporaryPassword(generateTemporaryPassword())}
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-md text-[#7A38E5] hover:bg-[#F6F2FF] cursor-pointer dark:text-[#D8C8FE] dark:hover:bg-[#1D1538]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <label className="sm:col-span-5 flex items-center gap-2 pb-2 text-[11px] font-bold text-[#1E293B] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    disabled={!grantSystemAccess}
                    checked={sendCredentialsEmail}
                    onChange={(e) => setSendCredentialsEmail(e.target.checked)}
                    className="h-4 w-4 accent-[#7A38E5] shrink-0"
                  />
                  <span>Send login credentials to email</span>
                </label>
              </div>
            </div>
          </section>

          {/* Top-Right Card: Role & Permissions */}
          <section className={`${CARD_SURFACE} xl:col-span-7 space-y-3.5`}>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <Layers className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Role &amp; Permissions
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Assign access rights and module permissions.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-[#1E293B] mr-1 dark:text-[#E2E8F0]">
                Role Presets
              </span>
              {ROLE_PRESET_OPTIONS.map((preset) => {
                const active = rolePreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyRolePreset(preset)}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? "bg-gradient-to-r from-[#1FA2FF] to-[#4666E5] text-white shadow-xs"
                        : "border border-[#E2E8F0] bg-[#F6F2FF] text-[#1E293B] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Module Permissions
                </p>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#475569] cursor-pointer dark:text-[#94A3B8]">
                  <input
                    type="checkbox"
                    checked={permissions.length === PERMISSION_MODULES.length}
                    onChange={toggleAllPermissions}
                    className="h-3.5 w-3.5 accent-[#7A38E5]"
                  />
                  <span>Select All</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {PERMISSION_MODULES.map((mod) => {
                  const checked = permissions.includes(mod.id);
                  return (
                    <label
                      key={mod.id}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                        checked
                          ? "border-[#C4B5FD] bg-[#F6F2FF] text-[#0F172A] dark:border-[#5B3CC4] dark:bg-[#1D1538] dark:text-[#F8FAFC]"
                          : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#C4B5FD] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePermission(mod.id)}
                        className="h-3.5 w-3.5 accent-[#7A38E5] shrink-0"
                      />
                      <span className="truncate">{mod.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Bottom-Left Card: Notifications & Preferences */}
          <section className={`${CARD_SURFACE} xl:col-span-5 space-y-3`}>
            <div className="flex items-center gap-3 mb-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <Bell className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Notifications &amp; Preferences
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Set notification and system preferences for the employee.
                </p>
              </div>
            </div>

            {(
              [
                {
                  id: "email",
                  label: "Email Notifications",
                  desc: "Receive important updates and alerts via email.",
                  checked: emailNotifications,
                  toggle: () => setEmailNotifications((v) => !v),
                },
                {
                  id: "in-app",
                  label: "In-App Notifications",
                  desc: "Receive notifications within the platform.",
                  checked: inAppNotifications,
                  toggle: () => setInAppNotifications((v) => !v),
                },
                {
                  id: "sms",
                  label: "SMS Notifications",
                  desc: "Receive critical alerts via SMS (if configured).",
                  checked: smsNotifications,
                  toggle: () => setSmsNotifications((v) => !v),
                },
              ] as const
            ).map((pref) => (
              <div
                key={pref.id}
                className="flex items-center gap-3 rounded-xl border border-[#F7F9FC] bg-[#F6F2FF] px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <button
                  type="button"
                  role="switch"
                  aria-checked={pref.checked}
                  aria-label={pref.label}
                  onClick={pref.toggle}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    pref.checked ? "bg-[#7A38E5]" : "bg-[#CBD5E1] dark:bg-[#334155]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      pref.checked ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {pref.label}
                  </p>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">{pref.desc}</p>
                </div>
              </div>
            ))}
          </section>

          {/* Bottom-Right Card: Work Schedule */}
          <section className={`${CARD_SURFACE} xl:col-span-7 space-y-3.5`}>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <CalendarClock className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Work Schedule
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Assign work schedule and time settings.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="emp-s4-schedule" className={LABEL_CLS}>
                  Work Schedule <span className="text-rose-500">*</span>
                </label>
                <select
                  id="emp-s4-schedule"
                  value={workSchedule}
                  onChange={(e) => setWorkSchedule(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select work schedule</option>
                  {WORK_SCHEDULES.map((ws) => (
                    <option key={ws} value={ws}>
                      {ws}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="emp-s4-shift" className={LABEL_CLS}>
                  Work Shift <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">(Optional)</span>
                </label>
                <select
                  id="emp-s4-shift"
                  value={workShift}
                  onChange={(e) => setWorkShift(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select shift</option>
                  {WORK_SHIFTS.map((sh) => (
                    <option key={sh} value={sh}>
                      {sh}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="emp-s4-weeklyoff" className={LABEL_CLS}>
                  Weekly Off <span className="text-rose-500">*</span>
                </label>
                <select
                  id="emp-s4-weeklyoff"
                  value={weeklyOff}
                  onChange={(e) => setWeeklyOff(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Select weekly off</option>
                  {WEEKLY_OFF_OPTIONS.map((wo) => (
                    <option key={wo} value={wo}>
                      {wo}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <span className={LABEL_CLS}>Working Hours (Per Day)</span>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Clock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <input
                      type="time"
                      aria-label="Working hours start"
                      value={workingHoursStart}
                      onChange={(e) => setWorkingHoursStart(e.target.value)}
                      className={`${INPUT_CLS} pl-9`}
                    />
                  </div>
                  <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">to</span>
                  <div className="relative flex-1">
                    <Clock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <input
                      type="time"
                      aria-label="Working hours end"
                      value={workingHoursEnd}
                      onChange={(e) => setWorkingHoursEnd(e.target.value)}
                      className={`${INPUT_CLS} pl-9`}
                    />
                  </div>
                </div>
              </div>

              <div className="sm:col-span-6">
                <label htmlFor="emp-s4-tz" className={LABEL_CLS}>
                  Time Zone
                </label>
                <select
                  id="emp-s4-tz"
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  className={SELECT_CLS}
                >
                  {TIME_ZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* STEP 5: REVIEW & CREATE */}
      {step === 5 && (
        <section className={CARD_SURFACE}>
          <div className="flex items-center gap-3 mb-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Review Employee Details
              </h3>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                Please review all the information below before creating the employee profile.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Card 1: Basic Details */}
            <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF]/80 p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <User className="h-3.5 w-3.5" />
                  </span>
                  <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Basic Details
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-gradient-to-br from-[#1FA2FF] to-[#4666E5] text-lg font-black text-white dark:border-[#334155]">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{getReviewInitials(fullName)}</span>
                  )}
                </div>

                <dl className="grid grid-cols-[105px_1fr] gap-x-3 gap-y-1.5 text-xs flex-1">
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Full Name</dt>
                  <dd className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{fullName}</dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Date of Birth</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {formatShortReviewDate(dateOfBirth)}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Gender</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{gender}</dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Marital Status</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {maritalStatus || "—"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Blood Group</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {bloodGroup || "—"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Address</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {[addressLine, city, stateName].filter(Boolean).join(", ")}
                    {pinCode ? ` - ${pinCode}` : ""}
                  </dd>
                </dl>
              </div>
            </div>

            {/* Card 2: Academic & Experience */}
            <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF]/80 p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <GraduationCap className="h-3.5 w-3.5" />
                  </span>
                  <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Academic &amp; Experience
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="mb-1.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Academic Qualifications
                  </p>
                  {filledQualifications.length === 0 ? (
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      No qualifications added.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {filledQualifications.map((q, idx) => (
                        <li key={idx} className="leading-snug">
                          <p className="font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                            • {q.qualification}
                          </p>
                          <p className="pl-2.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            {q.institution} · {q.passingYear} · CGPA/Score: {q.percentageOrCgpa}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <p className="mb-1.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Work Experience
                  </p>
                  {noWorkExperience ? (
                    <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      Fresher / No prior work experience.
                    </p>
                  ) : filledExperiences.length === 0 ? (
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      No work experience added.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {filledExperiences.map((exp, idx) => (
                        <li key={idx} className="leading-snug">
                          <p className="font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                            • {exp.company}
                          </p>
                          <p className="pl-2.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            {exp.jobTitle} · {exp.fromDate} → {exp.toDate} ({exp.durationLabel})
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            {/* Card 3: Employment Details */}
            <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF]/80 p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <Briefcase className="h-3.5 w-3.5" />
                  </span>
                  <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Employment Details
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <dl className="grid grid-cols-[110px_1fr] gap-x-2 gap-y-1.5">
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Department</dt>
                  <dd className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{department}</dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Designation</dt>
                  <dd className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {resolvedDesignation}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Employment Type</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {employmentType}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Work Location</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {workLocation || "—"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Reporting Manager</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {reportingToId
                      ? existingEmployees.find((e) => e.id === reportingToId)?.fullName || "Assigned"
                      : "Top-level"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Date of Joining</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {formatShortReviewDate(joinedAt)}
                  </dd>
                </dl>

                <dl className="grid grid-cols-[115px_1fr] gap-x-2 gap-y-1.5 sm:border-l sm:border-[#E2E8F0] sm:pl-4 dark:sm:border-[#1E293B]">
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Job Grade</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {jobGrade || "—"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Payroll Group</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {payrollGroup || "—"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Salary / CTC</dt>
                  <dd className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {salaryAmount
                      ? `${currency.split(" ")[0]} ${salaryAmount}${salaryType ? ` (${salaryType})` : ""}`
                      : "—"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Pay Frequency</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {payFrequency}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Probation Period</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {probationApplicable ? probationMonths || "Applicable" : "None"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Contract Employee</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {isContractEmployee ? "Yes" : "No"}
                  </dd>
                </dl>
              </div>
            </div>

            {/* Card 4: Bank Account Details */}
            <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF]/80 p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <Landmark className="h-3.5 w-3.5" />
                  </span>
                  <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Bank Account Details
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              </div>

              <dl className="grid grid-cols-[135px_1fr] gap-x-3 gap-y-1.5 text-xs">
                <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Account Holder Name</dt>
                <dd className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {accountHolderName}
                </dd>
                <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Bank Name</dt>
                <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{bankName}</dd>
                <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Account Number</dt>
                <dd className="font-mono font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                  ••••{accountNumber.slice(-4)}
                </dd>
                <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">IFSC Code</dt>
                <dd className="font-mono font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                  {ifscCode}
                </dd>
                <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Account Type</dt>
                <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{accountType}</dd>
              </dl>
            </div>

            {/* Card 5: Access & Permissions */}
            <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF]/80 p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </span>
                  <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Access &amp; Permissions
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <dl className="grid grid-cols-[100px_1fr] gap-x-2 gap-y-1.5">
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">User Role</dt>
                  <dd className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {grantSystemAccess ? portalRole || "Custom" : "Directory Only"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Login Email</dt>
                  <dd className="font-semibold text-[#1E293B] break-all dark:text-[#E2E8F0]">
                    {grantSystemAccess ? loginEmail || email : "—"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Login Username</dt>
                  <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {grantSystemAccess ? loginUsername || "—" : "—"}
                  </dd>
                  <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">System Access</dt>
                  <dd>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        grantSystemAccess
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {grantSystemAccess ? "Granted" : "Not Granted"}
                    </span>
                  </dd>
                </dl>

                <div className="space-y-2 sm:border-l sm:border-[#E2E8F0] sm:pl-4 dark:sm:border-[#1E293B]">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#475569] dark:text-[#94A3B8]">Role Preset</span>
                    <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {rolePreset}
                    </span>
                  </div>
                  <div>
                    <p className="mb-1 font-bold text-[#475569] dark:text-[#94A3B8]">
                      Module Access
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {permissions.length === 0 ? (
                        <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">None</span>
                      ) : (
                        permissions.map((permId) => {
                          const label =
                            PERMISSION_MODULES.find((m) => m.id === permId)?.label || permId;
                          return (
                            <span
                              key={permId}
                              className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                            >
                              {label}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#475569] dark:text-[#94A3B8]">
                      Notifications
                    </span>
                    <span className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {[
                        emailNotifications ? "Email" : null,
                        inAppNotifications ? "In-App" : null,
                        smsNotifications ? "SMS" : null,
                      ]
                        .filter(Boolean)
                        .join(", ") || "None"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 6: Work Schedule */}
            <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF]/80 p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <CalendarClock className="h-3.5 w-3.5" />
                  </span>
                  <h4 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Work Schedule
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit</span>
                </button>
              </div>

              <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-1.5 text-xs">
                <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Work Schedule</dt>
                <dd className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{workSchedule}</dd>
                <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Work Shift</dt>
                <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                  {workShift || "Standard Shift"}
                </dd>
                <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Working Hours</dt>
                <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                  {formatWorkingHoursLabel(workingHoursStart, workingHoursEnd)}
                </dd>
                <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Weekly Off</dt>
                <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{weeklyOff}</dd>
                <dt className="font-bold text-[#475569] dark:text-[#94A3B8]">Time Zone</dt>
                <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{timeZone}</dd>
              </dl>
            </div>
          </div>
        </section>
      )}

      {/* Footer Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          {step === 5 ? (
            <label className="inline-flex items-center gap-2.5 text-xs font-bold text-[#1E293B] cursor-pointer dark:text-[#E2E8F0]">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="h-4 w-4 accent-[#7A38E5]"
              />
              <span>
                I confirm that the above information is correct and I want to create this employee profile.
              </span>
            </label>
          ) : (
            step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Previous: {WIZARD_STEPS[step - 2]!.title}</span>
              </button>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {step === 5 && (
            <button
              type="button"
              onClick={() => setStep(4)}
              className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Previous: Access &amp; Permissions</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="rounded-[11px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
          >
            Cancel
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(122,56,229,0.28)] hover:opacity-95 cursor-pointer"
            >
              <span>Next: {WIZARD_STEPS[step]!.title}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || !confirmed}
              onClick={() => void handleCreateEmployee()}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(122,56,229,0.28)] hover:opacity-95 disabled:opacity-55 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>{submitting ? "Creating Employee..." : "Create Employee"}</span>
            </button>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
