"use client";

import React, { useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  GraduationCap,
  IdCard,
  Info,
  Landmark,
  Layers,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Percent,
  Phone,
  Plus,
  Printer,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import {
  createTeacherSchema,
  teacherWizardAcademicStepSchema,
  teacherWizardAccessStepSchema,
  teacherWizardAssignmentStepSchema,
  teacherWizardBasicStepSchema,
} from "../schemas";
import type { TeacherClassAllocation, TeacherRecord } from "../types";

export interface AddTeacherWizardProps {
  schoolSlug: string;
  schoolName: string;
  departments: string[];
  availableSubjects: string[];
  availableClasses: string[];
  availableSections: string[];
  canAssign: boolean;
  canPortal: boolean;
  onCreated?: (teacher: TeacherRecord) => void;
}

type WizardStep = 1 | 2 | 3 | 4;
type TeacherAccountStatusChoice = "Active" | "Invited" | "Inactive";
type TeacherDocSlotKey =
  | "aadhaarCard"
  | "highestQualificationCert"
  | "otherQualificationCert"
  | "experienceCert"
  | "otherDocument";

interface UploadedDocMeta {
  name: string;
  size: number;
  type: string;
  file?: File;
}

interface WizardFormState {
  // Step 1 — Basic Information
  fullName: string;
  gender: "" | "Male" | "Female" | "Other";
  dateOfBirth: string;
  bloodGroup: string;
  maritalStatus: string;
  nationality: string;
  phone: string;
  email: string;
  alternatePhone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
  photoPreviewUrl: string | null;
  photoFileName: string | null;

  // Step 2 — Academic Details, Bank & Documents
  employeeCode: string;
  joiningDate: string;
  designation: string;
  employmentType: string;
  department: string;
  workLocation: string;
  qualification: string;
  specialization: string;
  institution: string;
  yearOfPassing: string;
  percentageOrCgpa: string;
  experienceYears: string;
  teachingExperienceYears: string;
  previousOrganization: string;
  bankAccountHolder: string;
  bankName: string;
  bankAccountNumber: string;
  ifscCode: string;
  accountType: string;
  weeklyLoadPeriods: string;
  notes: string;
  documents: Partial<Record<TeacherDocSlotKey, UploadedDocMeta>>;

  // Step 3 — Assignment
  teacherRole: string;
  isClassTeacher: boolean;
  homeroomClassSection: string;
  assignedClasses: string[];
  assignedSections: string[];
  subjects: string[];
  academicCoordinatorRole: string;
  hodDepartment: string;
  timetableGroup: string;
  assignmentRemarks: string;
  allocations: TeacherClassAllocation[];

  // Step 4 — Access & System Setup
  createSystemAccount: boolean;
  loginEmail: string;
  username: string;
  password: string;
  confirmPassword: string;
  systemRole: string;
  accessScope: string;
  modulePermissions: string[];
  accountStatus: TeacherAccountStatusChoice;
  accountExpiry: string;
  confirmed: boolean;
}

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set(["image/png", "image/jpeg"]);
const MAX_DOC_BYTES = 5 * 1024 * 1024;
const ALLOWED_DOC_TYPES = new Set(["application/pdf", "image/png", "image/jpeg"]);

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const MARITAL_STATUSES = ["Single", "Married", "Widowed", "Separated", "Prefer not to say"];
const NATIONALITIES = ["Indian", "American", "British", "Canadian", "Australian", "Other"];
const COUNTRIES = [
  "India",
  "United States",
  "United Kingdom",
  "Canada",
  "Australia",
  "Singapore",
  "United Arab Emirates",
  "Other",
];
const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Other",
];

const DESIGNATION_SUGGESTIONS = [
  "Assistant Teacher",
  "Teacher",
  "PRT",
  "TGT",
  "PGT",
  "Senior PGT",
  "Head of Department",
  "Lab Instructor",
  "Academic Coordinator",
];

const EMPLOYMENT_TYPES = ["Full Time", "Part Time", "Contract", "Visiting Faculty"];
const WORK_LOCATIONS = ["Main Campus", "Junior Wing", "Senior Wing", "Annex Campus"];
const QUALIFICATION_OPTIONS = [
  "M.Sc.",
  "B.Sc.",
  "M.A.",
  "B.A.",
  "M.Com.",
  "B.Com.",
  "M.Ed.",
  "B.Ed.",
  "Ph.D.",
  "Other",
];
const BANK_NAMES = [
  "State Bank of India",
  "HDFC Bank",
  "ICICI Bank",
  "Axis Bank",
  "Punjab National Bank",
  "Bank of Baroda",
  "Canara Bank",
  "Kotak Mahindra Bank",
  "Union Bank of India",
  "Other",
];
const ACCOUNT_TYPES = ["Savings", "Salary", "Current"];
const TEACHER_ROLES = [
  "Subject Teacher",
  "Class Teacher",
  "Assistant Teacher",
  "Lab Instructor",
  "Co-Teacher",
  "Visiting Faculty",
];
const COORDINATOR_ROLES = [
  "Primary Wing Coordinator",
  "Middle Wing Coordinator",
  "Senior Wing Coordinator",
  "Examination Coordinator",
  "Co-Curricular Coordinator",
];
const TIMETABLE_GROUPS = [
  "Regular Day Schedule",
  "Morning Shift",
  "Primary Homeroom Block",
  "Senior STEM & Lab Block",
];
const SYSTEM_ROLES = [
  "Teacher",
  "Class Teacher",
  "Head of Department",
  "Academic Coordinator",
];
const ACCESS_SCOPES = [
  "School Level",
  "Department Level",
  "Assigned Classes Only",
];
const MODULE_PERMISSION_OPTIONS = [
  "Academics",
  "Timetable",
  "Attendance",
  "Students",
  "Staff",
  "Exams & Results",
  "Communication",
  "Reports",
  "Library",
  "Transport",
];
const ACCOUNT_STATUS_OPTIONS: TeacherAccountStatusChoice[] = [
  "Active",
  "Invited",
  "Inactive",
];

const DOCUMENT_SLOTS: Array<{
  key: TeacherDocSlotKey;
  title: string;
  subtitle: string;
  required: boolean;
}> = [
  {
    key: "aadhaarCard",
    title: "Aadhaar Card",
    subtitle: "Front and back side (PDF, JPG, PNG)",
    required: true,
  },
  {
    key: "highestQualificationCert",
    title: "Highest Qualification Certificate",
    subtitle: "Degree / Provisional certificate (PDF, JPG, PNG)",
    required: true,
  },
  {
    key: "otherQualificationCert",
    title: "Other Qualification (Optional)",
    subtitle: "B.Ed., M.Ed., D.El.Ed., etc. (PDF, JPG, PNG)",
    required: false,
  },
  {
    key: "experienceCert",
    title: "Experience Certificate (Optional)",
    subtitle: "From previous organization(s) (PDF, JPG, PNG)",
    required: false,
  },
  {
    key: "otherDocument",
    title: "Other Document (Optional)",
    subtitle: "Any additional relevant document (PDF, JPG, PNG)",
    required: false,
  },
];

const STEPS: Array<{ id: WizardStep; title: string; subtitle: string }> = [
  { id: 1, title: "Basic Information", subtitle: "Personal & contact details" },
  {
    id: 2,
    title: "Academic Details & Documents",
    subtitle: "Qualification, experience, bank & documents",
  },
  { id: 3, title: "Assignment", subtitle: "Subjects, classes & role" },
  { id: 4, title: "Access & Review", subtitle: "Permissions & confirmation" },
];

const FIELD_LABEL =
  "block text-xs font-semibold text-[#1E2248] dark:text-[#E2E6FA] mb-1.5";
const FIELD_INPUT =
  "w-full rounded-xl border border-[#DCE1F2] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#8E93B4] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#2B3058] dark:bg-[#070C18] dark:text-[#F8FAFC] dark:placeholder:text-[#7078A2] dark:focus:border-[#1FA2FF] dark:focus:ring-[#1FA2FF]/25";
const FIELD_INPUT_ERR =
  "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20 dark:border-rose-500/70";
const SECTION_CARD =
  "rounded-[22px] border border-[#E2E6F5] bg-white p-5 sm:p-7 shadow-[0_10px_30px_rgba(15, 23, 42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-[0_12px_32px_rgba(2,4,16,0.45)]";

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 mb-4">
      <span
        className="h-4 w-1 rounded-full bg-[#7A38E5] dark:bg-[#1FA2FF]"
        aria-hidden="true"
      />
      <h2 className="text-sm font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
        {children}
      </h2>
    </div>
  );
}

function createInitialWizardState(defaultDept: string): WizardFormState {
  return {
    fullName: "",
    gender: "",
    dateOfBirth: "",
    bloodGroup: "",
    maritalStatus: "",
    nationality: "",
    phone: "",
    email: "",
    alternatePhone: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    pinCode: "",
    country: "India",
    photoPreviewUrl: null,
    photoFileName: null,

    employeeCode: "",
    joiningDate: "",
    designation: "Assistant Teacher",
    employmentType: "Full Time",
    department: defaultDept,
    workLocation: "Main Campus",
    qualification: "M.Sc.",
    specialization: "",
    institution: "",
    yearOfPassing: "",
    percentageOrCgpa: "",
    experienceYears: "0",
    teachingExperienceYears: "0",
    previousOrganization: "",
    bankAccountHolder: "",
    bankName: "State Bank of India",
    bankAccountNumber: "",
    ifscCode: "",
    accountType: "Savings",
    weeklyLoadPeriods: "24",
    notes: "",
    documents: {},

    teacherRole: "Subject Teacher",
    isClassTeacher: false,
    homeroomClassSection: "",
    assignedClasses: [],
    assignedSections: [],
    subjects: [],
    academicCoordinatorRole: "",
    hodDepartment: "",
    timetableGroup: "",
    assignmentRemarks: "",
    allocations: [],

    createSystemAccount: true,
    loginEmail: "",
    username: "",
    password: "",
    confirmPassword: "",
    systemRole: "Teacher",
    accessScope: "School Level",
    modulePermissions: ["Academics", "Timetable", "Attendance", "Students"],
    accountStatus: "Active",
    accountExpiry: "",
    confirmed: false,
  };
}

export function AddTeacherWizard({
  schoolSlug,
  schoolName,
  departments,
  availableSubjects,
  availableClasses,
  availableSections,
  canAssign,
  canPortal,
  onCreated,
}: AddTeacherWizardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRefs = useRef<Partial<Record<TeacherDocSlotKey, HTMLInputElement | null>>>({});
  const defaultDept = departments[0] ?? "Academic";

  const [step, setStep] = useState<WizardStep>(1);
  const [form, setForm] = useState<WizardFormState>(() =>
    createInitialWizardState(defaultDept),
  );
  const [createdTeacher, setCreatedTeacher] = useState<TeacherRecord | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [docErrors, setDocErrors] = useState<Partial<Record<TeacherDocSlotKey, string>>>({});
  const [customSubject, setCustomSubject] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [expandedReview, setExpandedReview] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const subjectChoices = useMemo(
    () => Array.from(new Set([...availableSubjects, ...form.subjects])).sort(),
    [availableSubjects, form.subjects],
  );

  const departmentChoices = useMemo(
    () =>
      Array.from(
        new Set([...departments, "General", "Mathematics", "Science", "Languages", "STEM"]),
      ),
    [departments],
  );

  const updateField = <K extends keyof WizardFormState>(key: K, value: WizardFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handlePhotoFile = (file: File | null | undefined) => {
    setPhotoError(null);
    if (!file) return;

    if (!ALLOWED_PHOTO_TYPES.has(file.type)) {
      setPhotoError("Please upload a PNG or JPG image file.");
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError("Profile photo must be 2 MB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((prev) => ({
          ...prev,
          photoPreviewUrl: reader.result as string,
          photoFileName: file.name,
        }));
      }
    };
    reader.readAsDataURL(file);
    void inspectUploadFileClient(file, {
      allowedExtensions: ["png", "jpg", "jpeg"],
      maxBytes: MAX_PHOTO_BYTES,
    }).then((check) => {
      if (!check.ok) {
        setPhotoError(check.error);
        setForm((prev) => ({ ...prev, photoPreviewUrl: null, photoFileName: null }));
      }
    });
  };

  const removePhoto = () => {
    setPhotoError(null);
    setForm((prev) => ({ ...prev, photoPreviewUrl: null, photoFileName: null }));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDocumentUpload = (slot: TeacherDocSlotKey, file: File | null | undefined) => {
    setDocErrors((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    if (!file) return;

    if (!ALLOWED_DOC_TYPES.has(file.type)) {
      setDocErrors((prev) => ({
        ...prev,
        [slot]: "Accepted formats: PDF, JPG, PNG only.",
      }));
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      setDocErrors((prev) => ({
        ...prev,
        [slot]: "File exceeds 5 MB maximum size.",
      }));
      return;
    }

    setForm((prev) => ({
      ...prev,
      documents: {
        ...prev.documents,
        [slot]: { name: file.name, size: file.size, type: file.type, file },
      },
    }));

    void inspectUploadFileClient(file, {
      allowedExtensions: ["pdf", "jpg", "jpeg", "png"],
      maxBytes: MAX_DOC_BYTES,
    }).then((check) => {
      if (!check.ok) {
        setDocErrors((prev) => ({ ...prev, [slot]: check.error }));
        setForm((prev) => {
          const nextDocs = { ...prev.documents };
          delete nextDocs[slot];
          return { ...prev, documents: nextDocs };
        });
      }
    });
  };

  const removeDocument = (slot: TeacherDocSlotKey) => {
    setDocErrors((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    setForm((prev) => {
      const nextDocs = { ...prev.documents };
      delete nextDocs[slot];
      return { ...prev, documents: nextDocs };
    });
    const input = docInputRefs.current[slot];
    if (input) input.value = "";
  };

  const validateStep1 = (): boolean => {
    const parsed = teacherWizardBasicStepSchema.safeParse({
      fullName: form.fullName,
      gender: form.gender || undefined,
      dateOfBirth: form.dateOfBirth,
      bloodGroup: form.bloodGroup,
      maritalStatus: form.maritalStatus,
      nationality: form.nationality,
      phone: form.phone,
      email: form.email,
      alternatePhone: form.alternatePhone,
      addressLine1: form.addressLine1,
      addressLine2: form.addressLine2,
      city: form.city,
      state: form.state,
      pinCode: form.pinCode,
      country: form.country,
    });

    if (parsed.success) {
      setErrors({});
      return true;
    }

    const nextErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !nextErrors[key]) {
        nextErrors[key] = issue.message;
      }
    }
    setErrors(nextErrors);
    return false;
  };

  const validateStep2 = (): boolean => {
    const parsed = teacherWizardAcademicStepSchema.safeParse({
      employeeCode: form.employeeCode,
      joiningDate: form.joiningDate,
      designation: form.designation,
      employmentType: form.employmentType,
      department: form.department,
      workLocation: form.workLocation,
      qualification: form.qualification,
      specialization: form.specialization,
      institution: form.institution,
      yearOfPassing: form.yearOfPassing,
      percentageOrCgpa: form.percentageOrCgpa,
      experienceYears: form.experienceYears,
      teachingExperienceYears: form.teachingExperienceYears,
      previousOrganization: form.previousOrganization,
      bankAccountHolder: form.bankAccountHolder || form.fullName,
      bankName: form.bankName,
      bankAccountNumber: form.bankAccountNumber,
      ifscCode: form.ifscCode,
      accountType: form.accountType,
      weeklyLoadPeriods: form.weeklyLoadPeriods,
      notes: form.notes,
    });

    const nextDocErrors: Partial<Record<TeacherDocSlotKey, string>> = {};
    if (!form.documents.aadhaarCard) {
      nextDocErrors.aadhaarCard = "Aadhaar Card document is required.";
    }
    if (!form.documents.highestQualificationCert) {
      nextDocErrors.highestQualificationCert = "Highest Qualification Certificate is required.";
    }

    if (parsed.success && Object.keys(nextDocErrors).length === 0) {
      setErrors({});
      setDocErrors({});
      return true;
    }

    const nextErrors: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
    }
    setErrors(nextErrors);
    setDocErrors(nextDocErrors);
    return false;
  };

  const buildAllocationsFromStep3 = (): TeacherClassAllocation[] => {
    const classes = form.assignedClasses;
    const sections = form.assignedSections;
    if (classes.length === 0 || sections.length === 0) return [];

    const totalPeriods = Math.max(1, Number.parseInt(form.weeklyLoadPeriods, 10) || 24);
    const primarySubject = form.subjects[0] ?? null;

    const pairs: Array<{ className: string; sectionName: string }> = [];
    for (const cls of classes) {
      for (const sec of sections) {
        if (pairs.length >= 25) break;
        pairs.push({ className: cls, sectionName: sec });
      }
      if (pairs.length >= 25) break;
    }

    if (form.isClassTeacher && form.homeroomClassSection.includes("::")) {
      const [hrClass, hrSec] = form.homeroomClassSection.split("::");
      if (
        hrClass &&
        hrSec &&
        !pairs.some((p) => p.className === hrClass && p.sectionName === hrSec) &&
        pairs.length < 25
      ) {
        pairs.unshift({ className: hrClass, sectionName: hrSec });
      }
    }

    const basePeriods = Math.max(1, Math.min(45, Math.floor(totalPeriods / pairs.length) || 1));
    let remainder = Math.max(0, totalPeriods - basePeriods * pairs.length);

    return pairs.map((pair, idx) => {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      const isHomeroom =
        form.isClassTeacher &&
        form.homeroomClassSection === `${pair.className}::${pair.sectionName}`;
      const subj =
        form.subjects.length > 0
          ? form.subjects[idx % form.subjects.length]!
          : primarySubject;

      return {
        className: pair.className,
        sectionName: pair.sectionName,
        subjectName: subj,
        isClassTeacher: isHomeroom,
        weeklyPeriods: Math.min(45, basePeriods + extra),
      };
    });
  };

  const validateStep3 = (): boolean => {
    const parsed = teacherWizardAssignmentStepSchema.safeParse({
      teacherRole: form.teacherRole,
      assignedClasses: form.assignedClasses,
      assignedSections: form.assignedSections,
      subjects: form.subjects,
      isClassTeacher: form.isClassTeacher,
      homeroomClassSection: form.homeroomClassSection,
      weeklyLoadPeriods: form.weeklyLoadPeriods,
      assignmentRemarks: form.assignmentRemarks,
    });

    if (parsed.success) {
      setErrors({});
      return true;
    }

    const nextErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !nextErrors[key]) {
        nextErrors[key] = issue.message;
      }
    }
    setErrors(nextErrors);
    return false;
  };

  const validateStep4 = (): boolean => {
    const parsed = teacherWizardAccessStepSchema.safeParse({
      createSystemAccount: form.createSystemAccount,
      loginEmail: form.loginEmail,
      username: form.username,
      password: form.password,
      confirmPassword: form.confirmPassword,
      systemRole: form.systemRole,
      accessScope: form.accessScope,
      modulePermissions: form.modulePermissions,
      accountStatus: form.accountStatus,
      accountExpiry: form.accountExpiry,
      confirmed: form.confirmed,
    });

    if (parsed.success) {
      setErrors({});
      return true;
    }

    const nextErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !nextErrors[key]) {
        nextErrors[key] = issue.message;
      }
    }
    setErrors(nextErrors);
    return false;
  };

  const prefillStep4Defaults = () => {
    setForm((prev) => {
      const nextEmail = prev.loginEmail.trim() || prev.email.trim();
      const suggestedUsername =
        prev.username.trim() ||
        (prev.email.includes("@")
          ? prev.email.split("@")[0]!.toLowerCase().replace(/[^a-z0-9._-]/g, "")
          : prev.fullName.trim().toLowerCase().replace(/\s+/g, "."));
      return {
        ...prev,
        loginEmail: nextEmail,
        username: suggestedUsername,
      };
    });
  };

  const handleNext = () => {
    setSubmitError(null);
    if (step === 1 && !validateStep1()) return;
    if (step === 1 && !form.bankAccountHolder.trim() && form.fullName.trim()) {
      setForm((prev) => ({ ...prev, bankAccountHolder: prev.fullName.trim() }));
    }
    if (step === 2 && !validateStep2()) return;
    if (step === 3 && !validateStep3()) return;
    if (step === 3) prefillStep4Defaults();
    setStep((prev) => (prev < 4 ? ((prev + 1) as WizardStep) : prev));
  };

  const handleBack = () => {
    setSubmitError(null);
    setErrors({});
    setStep((prev) => (prev > 1 ? ((prev - 1) as WizardStep) : prev));
  };

  const handleJumpStep = (target: WizardStep) => {
    if (target === step) return;
    if (target < step) {
      setErrors({});
      setStep(target);
      return;
    }
    if (step === 1 && !validateStep1()) return;
    if (target >= 3 && step <= 2 && !validateStep2()) return;
    if (target >= 4 && step <= 3 && !validateStep3()) return;
    if (target === 4) prefillStep4Defaults();
    setErrors({});
    setStep(target);
  };

  const toggleArrayChip = (
    key: "assignedClasses" | "assignedSections" | "subjects",
    value: string,
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setForm((prev) => {
      const list = prev[key];
      const next = list.includes(trimmed)
        ? list.filter((item) => item !== trimmed)
        : [...list, trimmed];
      return { ...prev, [key]: next };
    });
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const addArrayChip = (
    key: "assignedClasses" | "assignedSections" | "subjects",
    value: string,
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setForm((prev) => {
      if (prev[key].includes(trimmed)) return prev;
      return { ...prev, [key]: [...prev[key], trimmed] };
    });
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleAddCustomSubject = () => {
    const trimmed = customSubject.trim();
    if (!trimmed) return;
    addArrayChip("subjects", trimmed);
    setCustomSubject("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 4) {
      handleNext();
      return;
    }

    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }
    if (!validateStep3()) {
      setStep(3);
      return;
    }
    if (!validateStep4()) {
      return;
    }

    setSubmitError(null);
    setSubmitting(true);

    try {
      const payloadInput = {
        employeeCode: form.employeeCode.trim() || undefined,
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        gender: form.gender || null,
        department: form.department.trim() || "General",
        designation: form.designation.trim() || "Teacher",
        qualification: form.qualification.trim() || null,
        experienceYears: Number.parseInt(form.experienceYears, 10) || 0,
        joiningDate: form.joiningDate.trim() || null,
        subjects: form.subjects,
        allocations: canAssign ? buildAllocationsFromStep3() : [],
        weeklyLoadPeriods: Number.parseInt(form.weeklyLoadPeriods, 10) || 24,
        notes: form.notes.trim() || null,
        profileDetails: {
          dateOfBirth: form.dateOfBirth.trim() || null,
          bloodGroup: form.bloodGroup || null,
          maritalStatus: form.maritalStatus || null,
          nationality: form.nationality || null,
          alternatePhone: form.alternatePhone.trim() || null,
          addressLine1: form.addressLine1.trim() || null,
          addressLine2: form.addressLine2.trim() || null,
          city: form.city.trim() || null,
          state: form.state || null,
          pinCode: form.pinCode.trim() || null,
          country: form.country || null,
          employmentType: form.employmentType || null,
          workLocation: form.workLocation || null,
          specialization: form.specialization.trim() || null,
          institution: form.institution.trim() || null,
          yearOfPassing: form.yearOfPassing.trim() || null,
          percentageOrCgpa: form.percentageOrCgpa.trim() || null,
          teachingExperienceYears: Number.parseInt(form.teachingExperienceYears, 10) || 0,
          previousOrganization: form.previousOrganization.trim() || null,
          bankAccountHolder: (form.bankAccountHolder || form.fullName).trim() || null,
          bankName: form.bankName || null,
          bankAccountLast4: form.bankAccountNumber.trim().slice(-4) || null,
          ifscCode: form.ifscCode.trim().toUpperCase() || null,
          accountType: form.accountType || null,
          documentNames: Object.values(form.documents)
            .filter((d): d is UploadedDocMeta => Boolean(d))
            .map((d) => d.name),
          teacherRole: form.teacherRole || null,
          academicCoordinatorRole: form.academicCoordinatorRole || null,
          hodDepartment: form.hodDepartment || null,
          timetableGroup: form.timetableGroup || null,
          assignmentRemarks: form.assignmentRemarks.trim() || null,
          systemRole: form.systemRole || null,
          accessScope: form.accessScope || null,
          modulePermissions: form.modulePermissions,
          accountExpiry: form.accountExpiry.trim() || null,
        },
      };

      const parsed = createTeacherSchema.safeParse(payloadInput);
      if (!parsed.success) {
        setSubmitError(parsed.error.issues[0]?.message ?? "Please verify the form fields.");
        setSubmitting(false);
        return;
      }

      const res = await fetch("/api/school/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();

      if (!res.ok || !json?.teacher) {
        setSubmitError(json?.error?.message || json?.error || "Unable to create teacher profile.");
        setSubmitting(false);
        return;
      }

      let created = json.teacher as TeacherRecord;

      const resolvedPortalAction =
        canPortal && form.createSystemAccount && form.accountStatus !== "Inactive"
          ? form.accountStatus === "Active"
            ? "ACTIVATE"
            : "INVITE"
          : null;

      if (resolvedPortalAction) {
        const portalRes = await fetch(`/api/school/teachers/${created.id}/portal`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: resolvedPortalAction }),
        });
        if (portalRes.ok) {
          const portalJson = await portalRes.json();
          if (portalJson?.teacher) {
            created = { ...created, ...(portalJson.teacher as Partial<TeacherRecord>) };
          }
        }
      }

      const slotCategoryMap: Record<TeacherDocSlotKey, string> = {
        aadhaarCard: "ID_PROOF",
        highestQualificationCert: "QUALIFICATION_CERTIFICATE",
        otherQualificationCert: "QUALIFICATION_CERTIFICATE",
        experienceCert: "EXPERIENCE_LETTER",
        otherDocument: "OTHER",
      };
      for (const [slotKey, meta] of Object.entries(form.documents)) {
        if (!meta?.file) continue;
        const fd = new FormData();
        fd.set("title", meta.name);
        fd.set("category", slotCategoryMap[slotKey as TeacherDocSlotKey] ?? "OTHER");
        fd.set("file", meta.file);
        await fetch(`/api/school/teachers/${created.id}/documents`, {
          method: "POST",
          body: fd,
        }).catch(() => {});
      }

      setCreatedTeacher(created);
      onCreated?.(created);
    } catch {
      setSubmitError("Network error while creating teacher profile. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const togglePermissionModule = (modName: string) => {
    setForm((prev) => {
      const exists = prev.modulePermissions.includes(modName);
      return {
        ...prev,
        modulePermissions: exists
          ? prev.modulePermissions.filter((m) => m !== modName)
          : [...prev.modulePermissions, modName],
      };
    });
    setErrors((prev) => {
      if (!prev.modulePermissions) return prev;
      const next = { ...prev };
      delete next.modulePermissions;
      return next;
    });
  };

  const toggleReviewSection = (key: string) => {
    setExpandedReview((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderError = (field: string) =>
    errors[field] ? (
      <p id={`err-${field}`} role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
        {errors[field]}
      </p>
    ) : null;

  const handleResetWizard = () => {
    setCreatedTeacher(null);
    setForm(createInitialWizardState(defaultDept));
    setErrors({});
    setPhotoError(null);
    setDocErrors({});
    setSubmitError(null);
    setExpandedReview({});
    setStep(1);
  };

  if (createdTeacher) {
    const teacherAllocations = createdTeacher.allocations ?? [];
    const teacherSubjects = createdTeacher.subjects ?? [];
    const summaryClasses = Array.from(
      new Set([
        ...form.assignedClasses,
        ...teacherAllocations.map((a) => a.className),
      ]),
    );
    const summarySections = Array.from(
      new Set([
        ...form.assignedSections,
        ...teacherAllocations.map((a) => a.sectionName),
      ]),
    );
    const summarySubjects =
      teacherSubjects.length > 0 ? teacherSubjects : form.subjects;

    const statusBadge =
      createdTeacher.portalStatus === "INVITED" || form.accountStatus === "Invited"
        ? {
            label: "Invited",
            dot: "bg-amber-500",
            pill: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
          }
        : createdTeacher.status === "ACTIVE"
          ? {
              label: "Active",
              dot: "bg-emerald-500",
              pill: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
            }
          : {
              label: "Inactive",
              dot: "bg-slate-400",
              pill: "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
            };

    return (
      <div className="space-y-6">
        {/* Header Banner */}
        <div className="relative overflow-hidden rounded-[22px] border border-[#D8DDF4]/90 bg-gradient-to-r from-[#F5F2FF] via-[#EFF1FF] to-[#E2EBFF] p-5 sm:px-7 sm:py-6 shadow-[0_8px_28px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#161536] dark:via-[#181940] dark:to-[#12203E] dark:shadow-[0_10px_28px_rgba(2, 6, 23,0.45)]">
          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <nav
                aria-label="Breadcrumb"
                className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#5E6288] dark:text-[#94A3B8]"
              >
                <Link
                  href={buildSchoolRoute(schoolSlug, "academics")}
                  className="transition hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
                >
                  Academics
                </Link>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <Link
                  href={buildSchoolRoute(schoolSlug, "teachers")}
                  className="font-bold text-[#7A38E5] transition hover:underline dark:text-[#C4B5FD]"
                >
                  Teachers
                </Link>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  Add New Teacher
                </span>
              </nav>
              <h1 className="mt-1.5 text-2xl sm:text-[28px] font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Teacher Created Successfully
              </h1>
            </div>

            <svg
              viewBox="0 0 120 84"
              className="hidden md:block h-20 w-28 shrink-0 select-none opacity-90 dark:opacity-80"
              fill="none"
              aria-hidden="true"
            >
              <rect x="20" y="55" width="70" height="16" rx="5" fill="#F6F2FF" stroke="#29D8F5" strokeOpacity="0.35" />
              <rect x="26" y="42" width="66" height="15" rx="5" fill="#FFFFFF" stroke="#29D8F5" strokeOpacity="0.4" />
              <path d="M40 24V34C40 38.4 49 42 60 42C71 42 80 38.4 80 34V24H40Z" fill="#7A38E5" fillOpacity="0.4" />
              <path d="M60 8L102 22L60 36L18 22L60 8Z" fill="#1FA2FF" fillOpacity="0.55" stroke="#7A38E5" strokeOpacity="0.35" />
              <path d="M90 26V40" stroke="#7A38E5" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
              <circle cx="90" cy="42" r="3" fill="#7A38E5" fillOpacity="0.6" />
            </svg>
          </div>
        </div>

        {/* Centered Success Celebration & Summary Card */}
        <div
          role="status"
          className="relative overflow-hidden rounded-[24px] border border-[#E2E6F5] bg-gradient-to-b from-white via-[#F6F2FF] to-[#F3F0FF]/80 px-5 py-10 sm:px-10 sm:py-12 text-center shadow-[0_14px_40px_rgba(15, 23, 42,0.06)] dark:border-[#1E293B] dark:from-[#0F172A] dark:via-[#12152E] dark:to-[#18163A]"
        >
          {/* Confetti Checkmark Badge */}
          <div className="relative mx-auto mb-5 flex h-24 w-36 items-center justify-center">
            <svg
              viewBox="0 0 160 100"
              className="absolute inset-0 h-full w-full"
              fill="none"
              aria-hidden="true"
            >
              <path d="M28 34C32 28 40 27 45 31" stroke="#7A38E5" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M122 25C128 28 130 35 127 41" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M122 68C128 63 136 62 142 65" stroke="#7A38E5" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="34" cy="60" r="3" fill="#EC4899" />
              <circle cx="48" cy="18" r="2.5" fill="#F59E0B" />
              <circle cx="114" cy="16" r="2.5" fill="#EF4444" />
              <circle cx="136" cy="49" r="3" fill="#10B981" />
            </svg>
            <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-green-600 text-white shadow-[0_10px_28px_rgba(16,185,129,0.35)]">
              <Check className="h-8 w-8 stroke-[3]" aria-hidden="true" />
            </div>
          </div>

          <h2 className="text-2xl sm:text-[30px] font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Teacher Created Successfully!
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
            The teacher <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">&ldquo;{createdTeacher.fullName}&rdquo;</span>{" "}
            has been added to your school{" "}
            {form.createSystemAccount
              ? "and the system account has been created."
              : "directory."}
          </p>

          {/* Teacher Summary Card */}
          <div className="mx-auto mt-7 max-w-3xl rounded-2xl border border-[#E2E6F5] bg-white p-5 sm:p-6 text-left shadow-[0_10px_28px_rgba(15, 23, 42,0.06)] dark:border-[#2B3058] dark:bg-[#0F172A]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAEDF8] pb-4 dark:border-[#1E293B]">
              <div className="flex items-center gap-3.5">
                {form.photoPreviewUrl ? (
                  <Image
                    src={form.photoPreviewUrl}
                    alt={createdTeacher.fullName}
                    width={48}
                    height={48}
                    unoptimized
                    className="h-12 w-12 rounded-full border border-[#E4D8FD] object-cover dark:border-[#5D45B8]"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EEE8FF] text-[#7A38E5] dark:bg-[#231C4A] dark:text-[#C4B5FD]">
                    <User className="h-6 w-6" aria-hidden="true" />
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      {createdTeacher.fullName}
                    </p>
                    <span className="rounded-full bg-[#F3EEFF] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#7A38E5] dark:bg-[#231C4A] dark:text-[#C4B5FD]">
                      {createdTeacher.employeeCode}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                    {createdTeacher.designation} &middot; {createdTeacher.department}
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${statusBadge.pill}`}
              >
                <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} aria-hidden="true" />
                {statusBadge.label}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#231C4A] dark:text-[#C4B5FD]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                    Assigned Classes
                  </p>
                  <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {summaryClasses.join(", ") || "None"}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#231C4A] dark:text-[#C4B5FD]">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                    Sections
                  </p>
                  <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {summarySections.join(", ") || "None"}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#231C4A] dark:text-[#C4B5FD]">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                    Subjects
                  </p>
                  <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {summarySubjects.join(", ") || "None"}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#231C4A] dark:text-[#C4B5FD]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                    Workload
                  </p>
                  <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {createdTeacher.weeklyLoadPeriods} Periods / Week
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons Row */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleResetWizard}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-5 py-2.5 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(122, 56, 229,0.28)] transition hover:from-[#572EE6] hover:to-[#6D4DF0] dark:from-[#7A38E5] dark:to-[#1FA2FF]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Another Teacher
            </button>

            <Link
              href={buildSchoolRoute(schoolSlug, `teachers/${createdTeacher.id}`)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DCE1F2] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] shadow-xs transition hover:bg-[#FAF9FE] dark:border-[#2B3058] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#162036]"
            >
              <User className="h-3.5 w-3.5 text-[#5E6288] dark:text-[#94A3B8]" aria-hidden="true" />
              View Teacher Profile
            </Link>

            <Link
              href={buildSchoolRoute(schoolSlug, "teachers/assignments")}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DCE1F2] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] shadow-xs transition hover:bg-[#FAF9FE] dark:border-[#2B3058] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#162036]"
            >
              <Calendar className="h-3.5 w-3.5 text-[#5E6288] dark:text-[#94A3B8]" aria-hidden="true" />
              Assign Timetable
            </Link>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DCE1F2] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] shadow-xs transition hover:bg-[#FAF9FE] dark:border-[#2B3058] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:bg-[#162036]"
            >
              <Printer className="h-3.5 w-3.5 text-[#5E6288] dark:text-[#94A3B8]" aria-hidden="true" />
              Print Summary
            </button>
          </div>

          {/* Back to Teachers / Staff Directory */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-5">
            <Link
              href={buildSchoolRoute(schoolSlug, "teachers")}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7A38E5] transition hover:underline dark:text-[#C4B5FD]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Teachers List
            </Link>
            <Link
              href={buildSchoolRoute(schoolSlug, "staff")}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#475569] transition hover:text-[#7A38E5] hover:underline dark:text-[#94A3B8] dark:hover:text-[#C4B5FD]"
            >
              View in Staff Directory &rarr;
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Hero Banner matching ScholoNix Academics / Teachers shell */}
      <div className="relative overflow-hidden rounded-[22px] border border-[#D8DDF4]/90 bg-gradient-to-r from-[#F5F2FF] via-[#EFF1FF] to-[#E2EBFF] p-5 sm:px-7 sm:py-6 shadow-[0_8px_28px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#161536] dark:via-[#181940] dark:to-[#12203E] dark:shadow-[0_10px_28px_rgba(2, 6, 23,0.45)]">
        <div
          className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[#C7B8FF]/30 blur-3xl dark:bg-[#7A38E5]/20"
          aria-hidden="true"
        />
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#5E6288] dark:text-[#94A3B8]"
            >
              <Link
                href={buildSchoolRoute(schoolSlug, "academics")}
                className="transition hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
              >
                Academics
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <Link
                href={buildSchoolRoute(schoolSlug, "teachers")}
                className="font-bold text-[#7A38E5] transition hover:underline dark:text-[#C4B5FD]"
              >
                Teachers
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Add New Teacher
              </span>
            </nav>

            <h1 className="mt-1.5 text-2xl sm:text-[28px] font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              Add New Teacher
            </h1>
            <p className="mt-1 text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
              Create a new teacher profile and assign academic details, subjects, and classes for{" "}
              <span className="font-semibold text-[#0F172A] dark:text-[#E2E6FA]">{schoolName}</span>.
            </p>
          </div>

          {/* Decorative Graduation Cap & Stacked Books SVG */}
          <svg
            viewBox="0 0 120 84"
            className="hidden md:block h-20 w-28 shrink-0 select-none opacity-90 dark:opacity-80"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="tchCapGrad" x1="18" y1="8" x2="104" y2="48" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#1FA2FF" stopOpacity="0.72" />
                <stop offset="100%" stopColor="#7A38E5" stopOpacity="0.38" />
              </linearGradient>
              <linearGradient id="tchBookTop" x1="20" y1="42" x2="96" y2="62" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#E4D8FD" stopOpacity="0.88" />
              </linearGradient>
              <linearGradient id="tchBookBot" x1="16" y1="56" x2="94" y2="78" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F6F2FF" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0.72" />
              </linearGradient>
            </defs>
            <rect x="20" y="55" width="70" height="16" rx="5" fill="url(#tchBookBot)" stroke="#29D8F5" strokeOpacity="0.35" />
            <line x1="28" y1="63" x2="78" y2="63" stroke="#7A38E5" strokeOpacity="0.28" strokeWidth="2" strokeLinecap="round" />
            <rect x="26" y="42" width="66" height="15" rx="5" fill="url(#tchBookTop)" stroke="#29D8F5" strokeOpacity="0.4" />
            <line x1="34" y1="49" x2="80" y2="49" stroke="#7A38E5" strokeOpacity="0.28" strokeWidth="2" strokeLinecap="round" />
            <path d="M40 24V34C40 38.4 49 42 60 42C71 42 80 38.4 80 34V24H40Z" fill="#7A38E5" fillOpacity="0.4" />
            <path d="M60 8L102 22L60 36L18 22L60 8Z" fill="url(#tchCapGrad)" stroke="#7A38E5" strokeOpacity="0.35" />
            <path d="M90 26V40" stroke="#7A38E5" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
            <circle cx="90" cy="42" r="3" fill="#7A38E5" fillOpacity="0.6" />
          </svg>
        </div>
      </div>

      {/* 4-Step Progress Stepper */}
      <nav aria-label="Teacher creation steps" className="rounded-2xl border border-[#E2E6F5] bg-white/95 p-2.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((item) => {
            const isActive = step === item.id;
            const isCompleted = step > item.id;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleJumpStep(item.id)}
                  aria-current={isActive ? "step" : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                    isActive
                      ? "border-[#E4D8FD] bg-[#F6F2FF] shadow-[0_2px_10px_rgba(122, 56, 229,0.08)] dark:border-[#5D45B8] dark:bg-[#1D1538]"
                      : isCompleted
                        ? "border-emerald-200/80 bg-emerald-50/50 hover:bg-emerald-50 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/15"
                        : "border-transparent bg-transparent hover:border-[#E2E6F5] hover:bg-[#FAF9FE] dark:hover:border-[#1E293B] dark:hover:bg-[#162036]"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold transition ${
                      isActive
                        ? "bg-[#7A38E5] text-white shadow-xs dark:bg-[#7A38E5]"
                        : isCompleted
                          ? "bg-emerald-600 text-white dark:bg-emerald-500"
                          : "border border-[#D5DAE9] bg-[#F6F7FC] text-[#5E6288] dark:border-[#343A65] dark:bg-[#070C18] dark:text-[#94A3B8]"
                    }`}
                  >
                    {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : item.id}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={`block truncate text-xs font-extrabold ${
                        isActive
                          ? "text-[#7A38E5] dark:text-[#C4B5FD]"
                          : isCompleted
                            ? "text-emerald-800 dark:text-emerald-300"
                            : "text-[#0F172A] dark:text-[#E2E6FA]"
                      }`}
                    >
                      {item.title}
                    </span>
                    <span className="block truncate text-[11px] font-medium text-[#6B7094] dark:text-[#64748B]">
                      {item.subtitle}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Main Step Card */}
      <form onSubmit={handleSubmit} noValidate className={SECTION_CARD}>
        {submitError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
          >
            <X className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        {/* STEP 1: BASIC INFORMATION */}
        {step === 1 && (
          <div className="space-y-7">
            <div className="flex items-start gap-3.5 border-b border-[#EAEDF8] pb-5 dark:border-[#1E293B]">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <User className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-lg font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Basic Information
                </h2>
                <p className="text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                  Enter the teacher&apos;s personal and contact details.
                </p>
              </div>
            </div>

            {/* Personal Details + Profile Photo */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <SectionHeading>Personal Details</SectionHeading>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="teacher-full-name" className={FIELD_LABEL}>
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="teacher-full-name"
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => updateField("fullName", e.target.value)}
                      placeholder="Enter full name"
                      aria-invalid={Boolean(errors.fullName)}
                      aria-describedby={errors.fullName ? "err-fullName" : undefined}
                      className={`${FIELD_INPUT} ${errors.fullName ? FIELD_INPUT_ERR : ""}`}
                    />
                    {renderError("fullName")}
                  </div>

                  <div>
                    <label htmlFor="teacher-gender" className={FIELD_LABEL}>
                      Gender <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="teacher-gender"
                      required
                      value={form.gender}
                      onChange={(e) =>
                        updateField("gender", e.target.value as WizardFormState["gender"])
                      }
                      aria-invalid={Boolean(errors.gender)}
                      aria-describedby={errors.gender ? "err-gender" : undefined}
                      className={`${FIELD_INPUT} ${errors.gender ? FIELD_INPUT_ERR : ""}`}
                    >
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                    {renderError("gender")}
                  </div>

                  <div>
                    <label htmlFor="teacher-dob" className={FIELD_LABEL}>
                      Date of Birth <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="teacher-dob"
                      type="date"
                      required
                      value={form.dateOfBirth}
                      onChange={(e) => updateField("dateOfBirth", e.target.value)}
                      aria-invalid={Boolean(errors.dateOfBirth)}
                      aria-describedby={errors.dateOfBirth ? "err-dateOfBirth" : undefined}
                      className={`${FIELD_INPUT} ${errors.dateOfBirth ? FIELD_INPUT_ERR : ""}`}
                    />
                    {renderError("dateOfBirth")}
                  </div>

                  <div>
                    <label htmlFor="teacher-blood-group" className={FIELD_LABEL}>
                      Blood Group
                    </label>
                    <select
                      id="teacher-blood-group"
                      value={form.bloodGroup}
                      onChange={(e) => updateField("bloodGroup", e.target.value)}
                      className={FIELD_INPUT}
                    >
                      <option value="">Select blood group</option>
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="teacher-marital-status" className={FIELD_LABEL}>
                      Marital Status
                    </label>
                    <select
                      id="teacher-marital-status"
                      value={form.maritalStatus}
                      onChange={(e) => updateField("maritalStatus", e.target.value)}
                      className={FIELD_INPUT}
                    >
                      <option value="">Select status</option>
                      {MARITAL_STATUSES.map((ms) => (
                        <option key={ms} value={ms}>
                          {ms}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="teacher-nationality" className={FIELD_LABEL}>
                      Nationality
                    </label>
                    <select
                      id="teacher-nationality"
                      value={form.nationality}
                      onChange={(e) => updateField("nationality", e.target.value)}
                      className={FIELD_INPUT}
                    >
                      <option value="">Select nationality</option>
                      {NATIONALITIES.map((nat) => (
                        <option key={nat} value={nat}>
                          {nat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Right Column: Profile Photo Dropzone */}
              <div className="lg:col-span-4 flex flex-col">
                <SectionHeading>Profile Photo</SectionHeading>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handlePhotoFile(e.dataTransfer.files?.[0]);
                  }}
                  className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D6DCF0] bg-[#FAF9FE] p-6 text-center transition hover:border-[#7A38E5]/60 dark:border-[#2F3562] dark:bg-[#070C18] dark:hover:border-[#1FA2FF]/70"
                >
                  <input
                    ref={fileInputRef}
                    id="teacher-photo-input"
                    type="file"
                    accept="image/png,image/jpeg"
                    className="sr-only"
                    aria-label="Upload teacher profile photo"
                    onChange={(e) => handlePhotoFile(e.target.files?.[0])}
                  />

                  {form.photoPreviewUrl ? (
                    <div className="flex flex-col items-center gap-3">
                      <Image
                        src={form.photoPreviewUrl}
                        alt={form.fullName ? `${form.fullName} preview` : "Teacher photo preview"}
                        width={96}
                        height={96}
                        unoptimized
                        className="h-24 w-24 rounded-2xl border border-[#E4D8FD] object-cover shadow-sm dark:border-[#5D45B8]"
                      />
                      <p className="max-w-[200px] truncate text-xs font-semibold text-[#0F172A] dark:text-[#E2E6FA]">
                        {form.photoFileName}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="rounded-lg border border-[#E4D8FD] bg-white px-3 py-1.5 text-xs font-bold text-[#7A38E5] transition hover:bg-[#F6F2FF] dark:border-[#4B3B99] dark:bg-[#181C3A] dark:text-[#C4B5FD]"
                        >
                          Change
                        </button>
                        <button
                          type="button"
                          onClick={removePhoto}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEE8FF] text-[#7A38E5] dark:bg-[#231C4A] dark:text-[#C4B5FD]">
                        <Camera className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        Upload Photo
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#6B7094] dark:text-[#64748B]">
                        PNG, JPG up to 2 MB
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="mt-4 rounded-xl border border-[#C7B8FF] bg-white px-4 py-2 text-xs font-bold text-[#7A38E5] shadow-xs transition hover:bg-[#F5F2FF] dark:border-[#5D45B8] dark:bg-[#181C3A] dark:text-[#C4B5FD] dark:hover:bg-[#231D4E]"
                      >
                        Choose File
                      </button>
                    </>
                  )}
                </div>
                {photoError && (
                  <p role="alert" className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                    {photoError}
                  </p>
                )}
              </div>
            </div>

            {/* Contact Information */}
            <div className="border-t border-[#EAEDF8] pt-6 dark:border-[#1E293B]">
              <SectionHeading>Contact Information</SectionHeading>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label htmlFor="teacher-mobile" className={FIELD_LABEL}>
                    Mobile Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone
                      className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                      aria-hidden="true"
                    />
                    <input
                      id="teacher-mobile"
                      type="tel"
                      required
                      value={form.phone}
                      onChange={(e) => updateField("phone", e.target.value)}
                      placeholder="Enter mobile number"
                      aria-invalid={Boolean(errors.phone)}
                      aria-describedby={errors.phone ? "err-phone" : undefined}
                      className={`${FIELD_INPUT} pl-10 ${errors.phone ? FIELD_INPUT_ERR : ""}`}
                    />
                  </div>
                  {renderError("phone")}
                </div>

                <div>
                  <label htmlFor="teacher-email" className={FIELD_LABEL}>
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                      aria-hidden="true"
                    />
                    <input
                      id="teacher-email"
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => updateField("email", e.target.value)}
                      placeholder="Enter email address"
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={errors.email ? "err-email" : undefined}
                      className={`${FIELD_INPUT} pl-10 ${errors.email ? FIELD_INPUT_ERR : ""}`}
                    />
                  </div>
                  {renderError("email")}
                </div>

                <div>
                  <label htmlFor="teacher-alt-phone" className={FIELD_LABEL}>
                    Alternate Number
                  </label>
                  <div className="relative">
                    <Phone
                      className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                      aria-hidden="true"
                    />
                    <input
                      id="teacher-alt-phone"
                      type="tel"
                      value={form.alternatePhone}
                      onChange={(e) => updateField("alternatePhone", e.target.value)}
                      placeholder="Enter alternate number"
                      className={`${FIELD_INPUT} pl-10`}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Address */}
            <div className="border-t border-[#EAEDF8] pt-6 dark:border-[#1E293B]">
              <SectionHeading>Address</SectionHeading>
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="teacher-address-1" className={FIELD_LABEL}>
                      Address Line 1 <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="teacher-address-1"
                      type="text"
                      required
                      value={form.addressLine1}
                      onChange={(e) => updateField("addressLine1", e.target.value)}
                      placeholder="Enter address line 1"
                      aria-invalid={Boolean(errors.addressLine1)}
                      aria-describedby={errors.addressLine1 ? "err-addressLine1" : undefined}
                      className={`${FIELD_INPUT} ${errors.addressLine1 ? FIELD_INPUT_ERR : ""}`}
                    />
                    {renderError("addressLine1")}
                  </div>

                  <div>
                    <label htmlFor="teacher-address-2" className={FIELD_LABEL}>
                      Address Line 2
                    </label>
                    <input
                      id="teacher-address-2"
                      type="text"
                      value={form.addressLine2}
                      onChange={(e) => updateField("addressLine2", e.target.value)}
                      placeholder="Enter address line 2"
                      className={FIELD_INPUT}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label htmlFor="teacher-city" className={FIELD_LABEL}>
                      City <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="teacher-city"
                      type="text"
                      required
                      value={form.city}
                      onChange={(e) => updateField("city", e.target.value)}
                      placeholder="Enter city"
                      aria-invalid={Boolean(errors.city)}
                      aria-describedby={errors.city ? "err-city" : undefined}
                      className={`${FIELD_INPUT} ${errors.city ? FIELD_INPUT_ERR : ""}`}
                    />
                    {renderError("city")}
                  </div>

                  <div>
                    <label htmlFor="teacher-state" className={FIELD_LABEL}>
                      State <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="teacher-state"
                      required
                      value={form.state}
                      onChange={(e) => updateField("state", e.target.value)}
                      aria-invalid={Boolean(errors.state)}
                      aria-describedby={errors.state ? "err-state" : undefined}
                      className={`${FIELD_INPUT} ${errors.state ? FIELD_INPUT_ERR : ""}`}
                    >
                      <option value="">Select state</option>
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {renderError("state")}
                  </div>

                  <div>
                    <label htmlFor="teacher-pin" className={FIELD_LABEL}>
                      PIN Code <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="teacher-pin"
                      type="text"
                      required
                      value={form.pinCode}
                      onChange={(e) => updateField("pinCode", e.target.value)}
                      placeholder="Enter PIN code"
                      aria-invalid={Boolean(errors.pinCode)}
                      aria-describedby={errors.pinCode ? "err-pinCode" : undefined}
                      className={`${FIELD_INPUT} ${errors.pinCode ? FIELD_INPUT_ERR : ""}`}
                    />
                    {renderError("pinCode")}
                  </div>

                  <div>
                    <label htmlFor="teacher-country" className={FIELD_LABEL}>
                      Country <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="teacher-country"
                      required
                      value={form.country}
                      onChange={(e) => updateField("country", e.target.value)}
                      aria-invalid={Boolean(errors.country)}
                      aria-describedby={errors.country ? "err-country" : undefined}
                      className={`${FIELD_INPUT} ${errors.country ? FIELD_INPUT_ERR : ""}`}
                    >
                      {COUNTRIES.map((country) => (
                        <option key={country} value={country}>
                          {country}
                        </option>
                      ))}
                    </select>
                    {renderError("country")}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: ACADEMIC DETAILS & DOCUMENTS */}
        {step === 2 && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
            {/* Left 8 Columns: Academic Details, Experience, Bank Account, Remarks */}
            <div className="xl:col-span-8 space-y-6">
              <div className="flex items-start gap-3.5 rounded-2xl border border-[#EAE4FF] bg-[#F6F2FF] p-4 dark:border-[#4C2C96] dark:bg-[#1E1943]">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#7A38E5] shadow-xs dark:bg-[#2A225C] dark:text-[#C4B5FD]">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    Academic Details
                  </h2>
                  <p className="text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                    Enter the teacher&apos;s employment, qualification, bank and document information.
                  </p>
                </div>
              </div>

              {/* Employment Information */}
              <div>
                <SectionHeading>Employment Information</SectionHeading>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="teacher-emp-code" className={FIELD_LABEL}>
                      Employee ID <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <IdCard
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                        aria-hidden="true"
                      />
                      <input
                        id="teacher-emp-code"
                        type="text"
                        required
                        value={form.employeeCode}
                        onChange={(e) => updateField("employeeCode", e.target.value)}
                        placeholder="EMP-0001"
                        aria-invalid={Boolean(errors.employeeCode)}
                        aria-describedby={errors.employeeCode ? "err-employeeCode" : undefined}
                        className={`${FIELD_INPUT} pl-10 ${errors.employeeCode ? FIELD_INPUT_ERR : ""}`}
                      />
                    </div>
                    {renderError("employeeCode")}
                  </div>

                  <div>
                    <label htmlFor="teacher-joining-date" className={FIELD_LABEL}>
                      Date of Joining <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Calendar
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                        aria-hidden="true"
                      />
                      <input
                        id="teacher-joining-date"
                        type="date"
                        required
                        value={form.joiningDate}
                        onChange={(e) => updateField("joiningDate", e.target.value)}
                        aria-invalid={Boolean(errors.joiningDate)}
                        aria-describedby={errors.joiningDate ? "err-joiningDate" : undefined}
                        className={`${FIELD_INPUT} pl-10 ${errors.joiningDate ? FIELD_INPUT_ERR : ""}`}
                      />
                    </div>
                    {renderError("joiningDate")}
                  </div>

                  <div>
                    <label htmlFor="teacher-designation" className={FIELD_LABEL}>
                      Designation <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="teacher-designation"
                      required
                      value={form.designation}
                      onChange={(e) => updateField("designation", e.target.value)}
                      aria-invalid={Boolean(errors.designation)}
                      aria-describedby={errors.designation ? "err-designation" : undefined}
                      className={`${FIELD_INPUT} ${errors.designation ? FIELD_INPUT_ERR : ""}`}
                    >
                      {Array.from(new Set([...DESIGNATION_SUGGESTIONS, form.designation])).map(
                        (item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ),
                      )}
                    </select>
                    {renderError("designation")}
                  </div>

                  <div>
                    <label htmlFor="teacher-employment-type" className={FIELD_LABEL}>
                      Employment Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="teacher-employment-type"
                      required
                      value={form.employmentType}
                      onChange={(e) => updateField("employmentType", e.target.value)}
                      aria-invalid={Boolean(errors.employmentType)}
                      aria-describedby={errors.employmentType ? "err-employmentType" : undefined}
                      className={`${FIELD_INPUT} ${errors.employmentType ? FIELD_INPUT_ERR : ""}`}
                    >
                      {EMPLOYMENT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                    {renderError("employmentType")}
                  </div>

                  <div>
                    <label htmlFor="teacher-department" className={FIELD_LABEL}>
                      Department <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="teacher-department"
                      required
                      value={form.department}
                      onChange={(e) => updateField("department", e.target.value)}
                      aria-invalid={Boolean(errors.department)}
                      aria-describedby={errors.department ? "err-department" : undefined}
                      className={`${FIELD_INPUT} ${errors.department ? FIELD_INPUT_ERR : ""}`}
                    >
                      {Array.from(new Set(["Academic", ...departmentChoices])).map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                    {renderError("department")}
                  </div>

                  <div>
                    <label htmlFor="teacher-work-location" className={FIELD_LABEL}>
                      Work Location
                    </label>
                    <select
                      id="teacher-work-location"
                      value={form.workLocation}
                      onChange={(e) => updateField("workLocation", e.target.value)}
                      className={FIELD_INPUT}
                    >
                      {WORK_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Highest Qualification Details */}
              <div className="border-t border-[#EAEDF8] pt-6 dark:border-[#1E293B]">
                <SectionHeading>Highest Qualification Details</SectionHeading>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="teacher-qualification" className={FIELD_LABEL}>
                      Highest Qualification <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="teacher-qualification"
                      required
                      value={form.qualification}
                      onChange={(e) => updateField("qualification", e.target.value)}
                      aria-invalid={Boolean(errors.qualification)}
                      aria-describedby={errors.qualification ? "err-qualification" : undefined}
                      className={`${FIELD_INPUT} ${errors.qualification ? FIELD_INPUT_ERR : ""}`}
                    >
                      {QUALIFICATION_OPTIONS.map((q) => (
                        <option key={q} value={q}>
                          {q}
                        </option>
                      ))}
                    </select>
                    {renderError("qualification")}
                  </div>

                  <div>
                    <label htmlFor="teacher-specialization" className={FIELD_LABEL}>
                      Specialization / Subject <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="teacher-specialization"
                      type="text"
                      required
                      list="teacher-specialization-options"
                      value={form.specialization}
                      onChange={(e) => updateField("specialization", e.target.value)}
                      placeholder="e.g. Mathematics"
                      aria-invalid={Boolean(errors.specialization)}
                      aria-describedby={errors.specialization ? "err-specialization" : undefined}
                      className={`${FIELD_INPUT} ${errors.specialization ? FIELD_INPUT_ERR : ""}`}
                    />
                    <datalist id="teacher-specialization-options">
                      {subjectChoices.map((subj) => (
                        <option key={subj} value={subj} />
                      ))}
                    </datalist>
                    {renderError("specialization")}
                  </div>

                  <div>
                    <label htmlFor="teacher-institution" className={FIELD_LABEL}>
                      Institution / University <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Building2
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                        aria-hidden="true"
                      />
                      <input
                        id="teacher-institution"
                        type="text"
                        required
                        value={form.institution}
                        onChange={(e) => updateField("institution", e.target.value)}
                        placeholder="e.g. Jadavpur University"
                        aria-invalid={Boolean(errors.institution)}
                        aria-describedby={errors.institution ? "err-institution" : undefined}
                        className={`${FIELD_INPUT} pl-10 ${errors.institution ? FIELD_INPUT_ERR : ""}`}
                      />
                    </div>
                    {renderError("institution")}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="teacher-passing-year" className={FIELD_LABEL}>
                        Year of Passing <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Calendar
                          className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                          aria-hidden="true"
                        />
                        <input
                          id="teacher-passing-year"
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          required
                          value={form.yearOfPassing}
                          onChange={(e) => updateField("yearOfPassing", e.target.value)}
                          placeholder="2018"
                          aria-invalid={Boolean(errors.yearOfPassing)}
                          aria-describedby={errors.yearOfPassing ? "err-yearOfPassing" : undefined}
                          className={`${FIELD_INPUT} pl-9 ${errors.yearOfPassing ? FIELD_INPUT_ERR : ""}`}
                        />
                      </div>
                      {renderError("yearOfPassing")}
                    </div>

                    <div>
                      <label htmlFor="teacher-percentage" className={FIELD_LABEL}>
                        Percentage / CGPA
                      </label>
                      <div className="relative">
                        <Percent
                          className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                          aria-hidden="true"
                        />
                        <input
                          id="teacher-percentage"
                          type="text"
                          value={form.percentageOrCgpa}
                          onChange={(e) => updateField("percentageOrCgpa", e.target.value)}
                          placeholder="78.50"
                          className={`${FIELD_INPUT} pl-9`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Experience Details */}
              <div className="border-t border-[#EAEDF8] pt-6 dark:border-[#1E293B]">
                <SectionHeading>Experience Details</SectionHeading>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="teacher-experience" className={FIELD_LABEL}>
                      Total Experience (Years) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="teacher-experience"
                      type="number"
                      min={0}
                      max={60}
                      required
                      value={form.experienceYears}
                      onChange={(e) => updateField("experienceYears", e.target.value)}
                      aria-invalid={Boolean(errors.experienceYears)}
                      aria-describedby={errors.experienceYears ? "err-experienceYears" : undefined}
                      className={`${FIELD_INPUT} ${errors.experienceYears ? FIELD_INPUT_ERR : ""}`}
                    />
                    {renderError("experienceYears")}
                  </div>

                  <div>
                    <label htmlFor="teacher-teaching-exp" className={FIELD_LABEL}>
                      Teaching Experience (Years)
                    </label>
                    <input
                      id="teacher-teaching-exp"
                      type="number"
                      min={0}
                      max={60}
                      value={form.teachingExperienceYears}
                      onChange={(e) => updateField("teachingExperienceYears", e.target.value)}
                      className={FIELD_INPUT}
                    />
                  </div>

                  <div>
                    <label htmlFor="teacher-prev-org" className={FIELD_LABEL}>
                      Previous Organization (Optional)
                    </label>
                    <div className="relative">
                      <Briefcase
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                        aria-hidden="true"
                      />
                      <input
                        id="teacher-prev-org"
                        type="text"
                        value={form.previousOrganization}
                        onChange={(e) => updateField("previousOrganization", e.target.value)}
                        placeholder="Enter organization name"
                        className={`${FIELD_INPUT} pl-10`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Bank Account Details */}
              <div className="rounded-2xl border border-[#EAE4FF] bg-[#FBF9FF] p-4 sm:p-5 space-y-4 dark:border-[#342B68] dark:bg-[#171538]">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EDE6FF] text-[#7A38E5] dark:bg-[#29205A] dark:text-[#C4B5FD]">
                    <Landmark className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Bank Account Details
                    </h3>
                    <p className="text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                      Enter the teacher&apos;s bank account details for salary and other payments.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="teacher-bank-holder" className={FIELD_LABEL}>
                      Account Holder Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                        aria-hidden="true"
                      />
                      <input
                        id="teacher-bank-holder"
                        type="text"
                        required
                        value={form.bankAccountHolder}
                        onChange={(e) => updateField("bankAccountHolder", e.target.value)}
                        placeholder="Enter account holder name"
                        aria-invalid={Boolean(errors.bankAccountHolder)}
                        aria-describedby={
                          errors.bankAccountHolder ? "err-bankAccountHolder" : undefined
                        }
                        className={`${FIELD_INPUT} pl-10 ${errors.bankAccountHolder ? FIELD_INPUT_ERR : ""}`}
                      />
                    </div>
                    {renderError("bankAccountHolder")}
                  </div>

                  <div>
                    <label htmlFor="teacher-bank-name" className={FIELD_LABEL}>
                      Bank Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Landmark
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                        aria-hidden="true"
                      />
                      <select
                        id="teacher-bank-name"
                        required
                        value={form.bankName}
                        onChange={(e) => updateField("bankName", e.target.value)}
                        aria-invalid={Boolean(errors.bankName)}
                        aria-describedby={errors.bankName ? "err-bankName" : undefined}
                        className={`${FIELD_INPUT} pl-10 ${errors.bankName ? FIELD_INPUT_ERR : ""}`}
                      >
                        {BANK_NAMES.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    {renderError("bankName")}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="teacher-bank-account" className={FIELD_LABEL}>
                      Account Number <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <CreditCard
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                        aria-hidden="true"
                      />
                      <input
                        id="teacher-bank-account"
                        type="text"
                        inputMode="numeric"
                        required
                        value={form.bankAccountNumber}
                        onChange={(e) => updateField("bankAccountNumber", e.target.value)}
                        placeholder="123456789012"
                        aria-invalid={Boolean(errors.bankAccountNumber)}
                        aria-describedby={
                          errors.bankAccountNumber ? "err-bankAccountNumber" : undefined
                        }
                        className={`${FIELD_INPUT} pl-10 ${errors.bankAccountNumber ? FIELD_INPUT_ERR : ""}`}
                      />
                    </div>
                    {renderError("bankAccountNumber")}
                  </div>

                  <div>
                    <label htmlFor="teacher-ifsc" className={FIELD_LABEL}>
                      IFSC Code <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="teacher-ifsc"
                      type="text"
                      required
                      maxLength={11}
                      value={form.ifscCode}
                      onChange={(e) => updateField("ifscCode", e.target.value.toUpperCase())}
                      placeholder="SBIN0001234"
                      aria-invalid={Boolean(errors.ifscCode)}
                      aria-describedby={errors.ifscCode ? "err-ifscCode" : undefined}
                      className={`${FIELD_INPUT} uppercase ${errors.ifscCode ? FIELD_INPUT_ERR : ""}`}
                    />
                    {renderError("ifscCode")}
                  </div>

                  <div>
                    <label htmlFor="teacher-account-type" className={FIELD_LABEL}>
                      Account Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="teacher-account-type"
                      required
                      value={form.accountType}
                      onChange={(e) => updateField("accountType", e.target.value)}
                      className={FIELD_INPUT}
                    >
                      {ACCOUNT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Additional Information */}
              <div className="border-t border-[#EAEDF8] pt-6 dark:border-[#1E293B]">
                <SectionHeading>Additional Information</SectionHeading>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <div className="sm:col-span-3">
                    <label htmlFor="teacher-notes" className={FIELD_LABEL}>
                      Remarks (Optional)
                    </label>
                    <input
                      id="teacher-notes"
                      type="text"
                      maxLength={500}
                      value={form.notes}
                      onChange={(e) => updateField("notes", e.target.value)}
                      placeholder="Enter any additional remarks..."
                      aria-invalid={Boolean(errors.notes)}
                      aria-describedby={errors.notes ? "err-notes" : undefined}
                      className={`${FIELD_INPUT} ${errors.notes ? FIELD_INPUT_ERR : ""}`}
                    />
                    <div className="mt-1 flex items-center justify-between">
                      <div>{renderError("notes")}</div>
                      <span className="text-[11px] font-medium text-[#6B7094] dark:text-[#64748B]">
                        {form.notes.length} / 500
                      </span>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="teacher-weekly-load" className={FIELD_LABEL}>
                      Weekly Load (Periods)
                    </label>
                    <input
                      id="teacher-weekly-load"
                      type="number"
                      min={1}
                      max={60}
                      value={form.weeklyLoadPeriods}
                      onChange={(e) => updateField("weeklyLoadPeriods", e.target.value)}
                      aria-invalid={Boolean(errors.weeklyLoadPeriods)}
                      aria-describedby={
                        errors.weeklyLoadPeriods ? "err-weeklyLoadPeriods" : undefined
                      }
                      className={`${FIELD_INPUT} ${errors.weeklyLoadPeriods ? FIELD_INPUT_ERR : ""}`}
                    />
                    {renderError("weeklyLoadPeriods")}
                  </div>
                </div>
              </div>
            </div>

            {/* Right 4 Columns: Documents Upload & Guidelines */}
            <aside className="xl:col-span-4 space-y-4">
              <div className="rounded-2xl border border-[#E2E6F5] bg-[#FAF9FE] p-4 sm:p-5 space-y-4 dark:border-[#2B3058] dark:bg-[#070C18]">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE6FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Documents Upload
                    </h3>
                    <p className="text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                      Upload and verify the required documents.
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {DOCUMENT_SLOTS.map((slot) => {
                    const uploaded = form.documents[slot.key];
                    const errMsg = docErrors[slot.key];
                    return (
                      <div
                        key={slot.key}
                        className={`rounded-xl border bg-white p-3.5 transition dark:bg-[#0F172A] ${
                          errMsg
                            ? "border-rose-400 dark:border-rose-500/70"
                            : uploaded
                              ? "border-emerald-300 dark:border-emerald-500/40"
                              : "border-[#E2E6F5] dark:border-[#1E293B]"
                        }`}
                      >
                        <input
                          ref={(el) => {
                            docInputRefs.current[slot.key] = el;
                          }}
                          id={`doc-${slot.key}`}
                          type="file"
                          accept=".pdf,image/png,image/jpeg"
                          className="sr-only"
                          aria-label={`Upload ${slot.title}`}
                          onChange={(e) =>
                            handleDocumentUpload(slot.key, e.target.files?.[0])
                          }
                        />

                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div
                              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                uploaded
                                  ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
                                  : "bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#231C4A] dark:text-[#C4B5FD]"
                              }`}
                            >
                              {uploaded ? (
                                <FileCheck2 className="h-4.5 w-4.5" aria-hidden="true" />
                              ) : (
                                <Award className="h-4.5 w-4.5" aria-hidden="true" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                {slot.title}
                                {slot.required && <span className="ml-0.5 text-rose-500">*</span>}
                              </p>
                              <p className="text-[11px] font-medium text-[#6B7094] dark:text-[#64748B]">
                                {slot.subtitle}
                              </p>
                              <p className="text-[11px] font-medium text-[#8E93B4] dark:text-[#7881AA]">
                                Max size: 5 MB
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0">
                            {uploaded ? (
                              <button
                                type="button"
                                onClick={() => removeDocument(slot.key)}
                                aria-label={`Remove ${slot.title}`}
                                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                Remove
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => docInputRefs.current[slot.key]?.click()}
                                className="inline-flex flex-col items-center justify-center rounded-xl border border-[#C7B8FF] bg-[#FAF9FE] px-3 py-1.5 text-[11px] font-bold text-[#7A38E5] transition hover:bg-[#F3EEFF] dark:border-[#5D45B8] dark:bg-[#1C1842] dark:text-[#C4B5FD] dark:hover:bg-[#282159]"
                              >
                                <Upload className="mb-0.5 h-3.5 w-3.5" aria-hidden="true" />
                                Upload
                              </button>
                            )}
                          </div>
                        </div>

                        {uploaded && (
                          <p className="mt-2 truncate rounded-lg bg-emerald-50/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                            Attached: {uploaded.name} ({Math.max(1, Math.round(uploaded.size / 1024))} KB)
                          </p>
                        )}
                        {errMsg && (
                          <p role="alert" className="mt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                            {errMsg}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Document Guidelines */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5 dark:border-emerald-500/30 dark:bg-emerald-950/30">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white dark:bg-emerald-500">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <h4 className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                    Document Guidelines
                  </h4>
                </div>
                <ul className="space-y-1 pl-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                  <li>&bull; Accepted formats: PDF, JPG, PNG</li>
                  <li>&bull; Maximum file size: 5 MB per file</li>
                  <li>&bull; Aadhaar Card and Highest Qualification Certificate are mandatory.</li>
                  <li>&bull; Ensure documents are clear and valid.</li>
                </ul>
              </div>
            </aside>
          </div>
        )}

        {/* STEP 3: ASSIGNMENT */}
        {step === 3 && (
          <div className="space-y-6">
            {/* Step 3 Full-Width Lavender Banner Header */}
            <div className="flex items-start gap-3.5 rounded-2xl border border-[#EAE4FF] bg-[#F6F2FF] p-4 dark:border-[#4C2C96] dark:bg-[#1E1943]">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#7A38E5] shadow-xs dark:bg-[#2A225C] dark:text-[#C4B5FD]">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Assignment
                </h2>
                <p className="text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                  Assign classes, sections, subjects and academic role for the teacher.
                </p>
              </div>
            </div>

            {!canAssign && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                Your role lacks class-assignment permissions (`teachers:assign`), so class mappings selected here will be saved as profile notes until assigned by an administrator.
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
              {/* Left 8 Columns */}
              <div className="xl:col-span-8 space-y-6">
                {/* Teaching Assignment */}
                <div>
                  <SectionHeading>Teaching Assignment</SectionHeading>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="teacher-role-select" className={FIELD_LABEL}>
                        Teacher Role <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <User
                          className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                          aria-hidden="true"
                        />
                        <select
                          id="teacher-role-select"
                          required
                          value={form.teacherRole}
                          onChange={(e) => updateField("teacherRole", e.target.value)}
                          aria-invalid={Boolean(errors.teacherRole)}
                          aria-describedby={errors.teacherRole ? "err-teacherRole" : undefined}
                          className={`${FIELD_INPUT} pl-10 ${errors.teacherRole ? FIELD_INPUT_ERR : ""}`}
                        >
                          {TEACHER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                      {renderError("teacherRole")}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="teacher-homeroom-select" className="text-xs font-semibold text-[#1E2248] dark:text-[#E2E6FA]">
                          Class Teacher (if any)
                        </label>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={form.isClassTeacher}
                          aria-label="Toggle Class Teacher assignment"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              isClassTeacher: !prev.isClassTeacher,
                              homeroomClassSection: (() => {
                                if (prev.isClassTeacher || prev.homeroomClassSection) {
                                  return prev.homeroomClassSection;
                                }
                                const cls = prev.assignedClasses[0] ?? availableClasses[0];
                                const sec = prev.assignedSections[0] ?? availableSections[0];
                                return cls && sec ? `${cls}::${sec}` : "";
                              })(),
                            }))
                          }
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/30 ${
                            form.isClassTeacher
                              ? "bg-[#7A38E5] dark:bg-[#7A38E5]"
                              : "bg-[#CBD2EB] dark:bg-[#2F3562]"
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              form.isClassTeacher ? "translate-x-4.5" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                      <div className="relative">
                        <Users
                          className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                          aria-hidden="true"
                        />
                        <select
                          id="teacher-homeroom-select"
                          disabled={!form.isClassTeacher}
                          value={form.homeroomClassSection}
                          onChange={(e) => updateField("homeroomClassSection", e.target.value)}
                          aria-invalid={Boolean(errors.homeroomClassSection)}
                          aria-describedby={
                            errors.homeroomClassSection ? "err-homeroomClassSection" : undefined
                          }
                          className={`${FIELD_INPUT} pl-10 disabled:cursor-not-allowed disabled:opacity-55 ${
                            errors.homeroomClassSection ? FIELD_INPUT_ERR : ""
                          }`}
                        >
                          <option value="">Class &amp; Section</option>
                          {availableClasses.flatMap((cls) =>
                            availableSections.map((sec) => (
                              <option key={`${cls}::${sec}`} value={`${cls}::${sec}`}>
                                {cls} - Section {sec}
                              </option>
                            )),
                          )}
                        </select>
                      </div>
                      {renderError("homeroomClassSection")}
                    </div>

                    {/* Assign Classes Multi-Select */}
                    <div>
                      <label htmlFor="teacher-assign-classes" className={FIELD_LABEL}>
                        Assign Classes <span className="text-rose-500">*</span>
                      </label>
                      <div
                        className={`rounded-xl border bg-white p-2 dark:bg-[#070C18] ${
                          errors.assignedClasses
                            ? "border-rose-400 dark:border-rose-500/70"
                            : "border-[#DCE1F2] dark:border-[#2B3058]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <BookOpen
                            className="ml-1 mr-0.5 h-4 w-4 shrink-0 text-[#7C82A6] dark:text-[#7881AA]"
                            aria-hidden="true"
                          />
                          {form.assignedClasses.map((cls) => (
                            <span
                              key={cls}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#F6F2FF] px-2 py-1 text-xs font-bold text-[#4E2BC9] dark:bg-[#2A225C] dark:text-[#E4D8FD]"
                            >
                              {cls}
                              <button
                                type="button"
                                onClick={() => toggleArrayChip("assignedClasses", cls)}
                                aria-label={`Remove class ${cls}`}
                                className="rounded hover:bg-[#E4D8FD] p-0.5 dark:hover:bg-[#3B307D]"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </span>
                          ))}
                          <select
                            id="teacher-assign-classes"
                            value=""
                            onChange={(e) => {
                              if (e.target.value) addArrayChip("assignedClasses", e.target.value);
                            }}
                            aria-label="Assign Classes"
                            className="min-w-[120px] flex-1 bg-transparent py-1 px-1.5 text-xs font-medium text-[#0F172A] focus:outline-none dark:bg-[#070C18] dark:text-[#F8FAFC]"
                          >
                            <option value="">
                              {form.assignedClasses.length === 0 ? "Select classes..." : "+ Add class"}
                            </option>
                            {availableClasses
                              .filter((c) => !form.assignedClasses.includes(c))
                              .map((cls) => (
                                <option key={cls} value={cls}>
                                  {cls}
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                      {renderError("assignedClasses")}
                    </div>

                    {/* Assign Sections Multi-Select */}
                    <div>
                      <label htmlFor="teacher-assign-sections" className={FIELD_LABEL}>
                        Assign Sections <span className="text-rose-500">*</span>
                      </label>
                      <div
                        className={`rounded-xl border bg-white p-2 dark:bg-[#070C18] ${
                          errors.assignedSections
                            ? "border-rose-400 dark:border-rose-500/70"
                            : "border-[#DCE1F2] dark:border-[#2B3058]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Users
                            className="ml-1 mr-0.5 h-4 w-4 shrink-0 text-[#7C82A6] dark:text-[#7881AA]"
                            aria-hidden="true"
                          />
                          {form.assignedSections.map((sec) => (
                            <span
                              key={sec}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#F6F2FF] px-2 py-1 text-xs font-bold text-[#4E2BC9] dark:bg-[#2A225C] dark:text-[#E4D8FD]"
                            >
                              {sec}
                              <button
                                type="button"
                                onClick={() => toggleArrayChip("assignedSections", sec)}
                                aria-label={`Remove section ${sec}`}
                                className="rounded hover:bg-[#E4D8FD] p-0.5 dark:hover:bg-[#3B307D]"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </span>
                          ))}
                          <select
                            id="teacher-assign-sections"
                            value=""
                            onChange={(e) => {
                              if (e.target.value) addArrayChip("assignedSections", e.target.value);
                            }}
                            aria-label="Assign Sections"
                            className="min-w-[110px] flex-1 bg-transparent py-1 px-1.5 text-xs font-medium text-[#0F172A] focus:outline-none dark:bg-[#070C18] dark:text-[#F8FAFC]"
                          >
                            <option value="">
                              {form.assignedSections.length === 0 ? "Select sections..." : "+ Add section"}
                            </option>
                            {availableSections
                              .filter((s) => !form.assignedSections.includes(s))
                              .map((sec) => (
                                <option key={sec} value={sec}>
                                  {sec}
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                      {renderError("assignedSections")}
                    </div>

                    {/* Assign Subjects Full-Width Multi-Select */}
                    <div className="sm:col-span-2">
                      <label htmlFor="teacher-assign-subjects" className={FIELD_LABEL}>
                        Assign Subjects <span className="text-rose-500">*</span>
                      </label>
                      <div
                        className={`rounded-xl border bg-white p-2 dark:bg-[#070C18] ${
                          errors.subjects
                            ? "border-rose-400 dark:border-rose-500/70"
                            : "border-[#DCE1F2] dark:border-[#2B3058]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <BookOpen
                            className="ml-1 mr-0.5 h-4 w-4 shrink-0 text-[#7C82A6] dark:text-[#7881AA]"
                            aria-hidden="true"
                          />
                          {form.subjects.map((subj) => (
                            <span
                              key={subj}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#F6F2FF] px-2.5 py-1 text-xs font-bold text-[#4E2BC9] dark:bg-[#2A225C] dark:text-[#E4D8FD]"
                            >
                              {subj}
                              <button
                                type="button"
                                onClick={() => toggleArrayChip("subjects", subj)}
                                aria-label={`Remove subject ${subj}`}
                                className="rounded hover:bg-[#E4D8FD] p-0.5 dark:hover:bg-[#3B307D]"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </span>
                          ))}
                          <select
                            id="teacher-assign-subjects"
                            value=""
                            onChange={(e) => {
                              if (e.target.value) addArrayChip("subjects", e.target.value);
                            }}
                            aria-label="Assign Subjects"
                            className="min-w-[140px] flex-1 bg-transparent py-1 px-1.5 text-xs font-medium text-[#0F172A] focus:outline-none dark:bg-[#070C18] dark:text-[#F8FAFC]"
                          >
                            <option value="">
                              {form.subjects.length === 0 ? "Select subjects..." : "+ Add subject"}
                            </option>
                            {subjectChoices
                              .filter((s) => !form.subjects.includes(s))
                              .map((subj) => (
                                <option key={subj} value={subj}>
                                  {subj}
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                      {renderError("subjects")}

                      {/* Optional Custom Subject Adder */}
                      <div className="mt-2.5 flex max-w-md gap-2">
                        <input
                          type="text"
                          value={customSubject}
                          onChange={(e) => setCustomSubject(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddCustomSubject();
                            }
                          }}
                          aria-label="Add custom subject"
                          placeholder="Add custom subject name..."
                          className={`${FIELD_INPUT} py-1.5 text-xs`}
                        />
                        <button
                          type="button"
                          onClick={handleAddCustomSubject}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#C7B8FF] bg-[#F5F2FF] px-3 py-1.5 text-xs font-bold text-[#7A38E5] transition hover:bg-[#EAE3FF] dark:border-[#4B3B99] dark:bg-[#231C4A] dark:text-[#C4B5FD] dark:hover:bg-[#2E255D]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Additional Assignment */}
                <div className="border-t border-[#EAEDF8] pt-6 dark:border-[#1E293B]">
                  <SectionHeading>Additional Assignment</SectionHeading>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="teacher-coordinator-role" className={FIELD_LABEL}>
                        Academic Coordinator <span className="text-[#6B7094] font-normal">(Optional)</span>
                      </label>
                      <div className="relative">
                        <Landmark
                          className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                          aria-hidden="true"
                        />
                        <select
                          id="teacher-coordinator-role"
                          value={form.academicCoordinatorRole}
                          onChange={(e) =>
                            updateField("academicCoordinatorRole", e.target.value)
                          }
                          className={`${FIELD_INPUT} pl-10`}
                        >
                          <option value="">Select coordinator role</option>
                          {COORDINATOR_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="teacher-hod-dept" className={FIELD_LABEL}>
                        Head of Department <span className="text-[#6B7094] font-normal">(Optional)</span>
                      </label>
                      <div className="relative">
                        <GraduationCap
                          className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                          aria-hidden="true"
                        />
                        <select
                          id="teacher-hod-dept"
                          value={form.hodDepartment}
                          onChange={(e) => updateField("hodDepartment", e.target.value)}
                          className={`${FIELD_INPUT} pl-10`}
                        >
                          <option value="">Select department</option>
                          {departmentChoices.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Teaching Workload */}
                <div className="border-t border-[#EAEDF8] pt-6 dark:border-[#1E293B]">
                  <SectionHeading>Teaching Workload</SectionHeading>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="teacher-periods-per-week" className={FIELD_LABEL}>
                        Periods per Week <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Calendar
                          className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                          aria-hidden="true"
                        />
                        <input
                          id="teacher-periods-per-week"
                          type="number"
                          min={1}
                          max={60}
                          required
                          value={form.weeklyLoadPeriods}
                          onChange={(e) => updateField("weeklyLoadPeriods", e.target.value)}
                          aria-invalid={Boolean(errors.weeklyLoadPeriods)}
                          aria-describedby={
                            errors.weeklyLoadPeriods ? "err-weeklyLoadPeriods" : undefined
                          }
                          className={`${FIELD_INPUT} pl-10 ${errors.weeklyLoadPeriods ? FIELD_INPUT_ERR : ""}`}
                        />
                      </div>
                      {renderError("weeklyLoadPeriods")}
                    </div>

                    <div>
                      <label htmlFor="teacher-timetable-group" className={FIELD_LABEL}>
                        Timetable Group <span className="text-[#6B7094] font-normal">(Optional)</span>
                      </label>
                      <div className="relative">
                        <Calendar
                          className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                          aria-hidden="true"
                        />
                        <select
                          id="teacher-timetable-group"
                          value={form.timetableGroup}
                          onChange={(e) => updateField("timetableGroup", e.target.value)}
                          className={`${FIELD_INPUT} pl-10`}
                        >
                          <option value="">Select timetable group</option>
                          {TIMETABLE_GROUPS.map((grp) => (
                            <option key={grp} value={grp}>
                              {grp}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4">
                    <label htmlFor="teacher-assignment-remarks" className={FIELD_LABEL}>
                      Assignment Remarks <span className="text-[#6B7094] font-normal">(Optional)</span>
                    </label>
                    <textarea
                      id="teacher-assignment-remarks"
                      rows={3}
                      maxLength={500}
                      value={form.assignmentRemarks}
                      onChange={(e) => updateField("assignmentRemarks", e.target.value)}
                      placeholder="Enter any additional assignment details..."
                      className={FIELD_INPUT}
                    />
                    <div className="mt-1 flex justify-end">
                      <span className="text-[11px] font-medium text-[#6B7094] dark:text-[#64748B]">
                        {form.assignmentRemarks.length} / 500
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 4 Columns: Assignment Summary & Guidelines */}
              <aside className="xl:col-span-4 space-y-4">
                <div className="rounded-2xl border border-[#E2E6F5] bg-[#FAF9FE] p-4 sm:p-5 space-y-3.5 dark:border-[#2B3058] dark:bg-[#070C18]">
                  <div className="flex items-center gap-2.5">
                    <BarChart3 className="h-4.5 w-4.5 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                    <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Assignment Summary
                    </h3>
                  </div>

                  <dl className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E6E9F6] bg-white px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                      <dt className="flex items-center gap-2 text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                        <User className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                        Teacher Role
                      </dt>
                      <dd className="text-right text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {form.teacherRole}
                      </dd>
                    </div>

                    <div className="flex items-start justify-between gap-3 rounded-xl border border-[#E6E9F6] bg-white px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                      <dt className="flex items-center gap-2 text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                        <BookOpen className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                        Classes
                      </dt>
                      <dd className="text-right text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {form.assignedClasses.length > 0
                          ? form.assignedClasses.join(", ")
                          : "None selected"}
                      </dd>
                    </div>

                    <div className="flex items-start justify-between gap-3 rounded-xl border border-[#E6E9F6] bg-white px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                      <dt className="flex items-center gap-2 text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                        <Users className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                        Sections
                      </dt>
                      <dd className="text-right text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {form.assignedSections.length > 0
                          ? form.assignedSections.join(", ")
                          : "None selected"}
                      </dd>
                    </div>

                    <div className="flex items-start justify-between gap-3 rounded-xl border border-[#E6E9F6] bg-white px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                      <dt className="flex items-center gap-2 text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                        <Layers className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                        Subjects
                      </dt>
                      <dd className="text-right text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {form.subjects.length > 0 ? form.subjects.join(", ") : "None selected"}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E6E9F6] bg-white px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                      <dt className="flex items-center gap-2 text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                        <Calendar className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                        Workload
                      </dt>
                      <dd className="text-right text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {form.weeklyLoadPeriods || 24} Periods / Week
                      </dd>
                    </div>

                    {form.isClassTeacher && form.homeroomClassSection && (
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] px-3 py-2 dark:border-[#5D45B8] dark:bg-[#1D1538]">
                        <dt className="text-[11px] font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                          Class Teacher
                        </dt>
                        <dd className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {form.homeroomClassSection.replace("::", " - ")}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                {/* Guidelines */}
                <div className="rounded-2xl border border-[#D8DDF4] bg-[#FAF9FE] p-4 sm:p-5 space-y-2.5 dark:border-[#2B3058] dark:bg-[#070C18]">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#2A225C] dark:text-[#C4B5FD]">
                      <Info className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Guidelines
                    </h4>
                  </div>
                  <ul className="space-y-1.5 pl-1 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                    <li>&bull; Assign at least one class, section and subject.</li>
                    <li>&bull; You can assign multiple classes, sections and subjects.</li>
                    <li>
                      &bull; Enable Class Teacher if the teacher will be responsible for a specific
                      class and section.
                    </li>
                    <li>&bull; Teaching workload helps in timetable and period planning.</li>
                  </ul>
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* STEP 4: ACCESS & REVIEW */}
        {step === 4 && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
            {/* Left 7 Columns: Access & System Setup */}
            <div className="xl:col-span-7 space-y-6">
              <div className="flex items-start gap-3.5 rounded-2xl border border-[#EAE4FF] bg-[#F6F2FF] p-4 dark:border-[#4C2C96] dark:bg-[#1E1943]">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#7A38E5] shadow-xs dark:bg-[#2A225C] dark:text-[#C4B5FD]">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    Access &amp; System Setup
                  </h2>
                  <p className="text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                    Create system access, assign roles and permissions, and review all details.
                  </p>
                </div>
              </div>

              {/* System Access */}
              <div>
                <SectionHeading>System Access</SectionHeading>
                <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#EAE4FF] bg-[#FAF9FE] p-3.5 dark:border-[#2B3058] dark:bg-[#070C18]">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.createSystemAccount}
                      aria-label="Create System Account"
                      disabled={!canPortal}
                      onClick={() =>
                        updateField("createSystemAccount", !form.createSystemAccount)
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/30 disabled:cursor-not-allowed disabled:opacity-50 ${
                        form.createSystemAccount
                          ? "bg-[#7A38E5] dark:bg-[#7A38E5]"
                          : "bg-[#CBD2EB] dark:bg-[#2F3562]"
                      }`}
                    >
                      <span
                        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white transition-transform ${
                          form.createSystemAccount ? "translate-x-5.5" : "translate-x-1"
                        }`}
                      />
                    </button>
                    <div>
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        Create System Account
                      </p>
                      <p className="text-[11px] font-medium text-[#5E6288] dark:text-[#94A3B8]">
                        {canPortal
                          ? "Provide login access to this teacher."
                          : "Portal provisioning requires teachers:portal permission."}
                      </p>
                    </div>
                  </div>
                </div>

                {form.createSystemAccount && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="teacher-login-email" className={FIELD_LABEL}>
                          Login Email <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                            aria-hidden="true"
                          />
                          <input
                            id="teacher-login-email"
                            type="email"
                            required
                            value={form.loginEmail}
                            onChange={(e) => updateField("loginEmail", e.target.value)}
                            placeholder="teacher@school.com"
                            aria-invalid={Boolean(errors.loginEmail)}
                            aria-describedby={errors.loginEmail ? "err-loginEmail" : undefined}
                            className={`${FIELD_INPUT} pl-10 ${errors.loginEmail ? FIELD_INPUT_ERR : ""}`}
                          />
                        </div>
                        {renderError("loginEmail")}
                      </div>

                      <div>
                        <label htmlFor="teacher-username" className={FIELD_LABEL}>
                          Username <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <User
                            className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                            aria-hidden="true"
                          />
                          <input
                            id="teacher-username"
                            type="text"
                            required
                            value={form.username}
                            onChange={(e) => updateField("username", e.target.value)}
                            placeholder="e.g. ashamin.biswas"
                            aria-invalid={Boolean(errors.username)}
                            aria-describedby={errors.username ? "err-username" : undefined}
                            className={`${FIELD_INPUT} pl-10 ${errors.username ? FIELD_INPUT_ERR : ""}`}
                          />
                        </div>
                        {renderError("username")}
                      </div>

                      <div>
                        <label htmlFor="teacher-set-password" className={FIELD_LABEL}>
                          Set Password <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <Lock
                            className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                            aria-hidden="true"
                          />
                          <input
                            id="teacher-set-password"
                            type={showPassword ? "text" : "password"}
                            required
                            value={form.password}
                            onChange={(e) => updateField("password", e.target.value)}
                            placeholder="Create a strong password"
                            aria-invalid={Boolean(errors.password)}
                            aria-describedby={errors.password ? "err-password" : undefined}
                            className={`${FIELD_INPUT} pl-10 pr-10 ${errors.password ? FIELD_INPUT_ERR : ""}`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            className="absolute right-3 top-2.5 rounded p-0.5 text-[#7C82A6] hover:text-[#0F172A] dark:text-[#7881AA] dark:hover:text-[#F8FAFC]"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {renderError("password")}
                      </div>

                      <div>
                        <label htmlFor="teacher-confirm-password" className={FIELD_LABEL}>
                          Confirm Password <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <Lock
                            className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                            aria-hidden="true"
                          />
                          <input
                            id="teacher-confirm-password"
                            type={showConfirmPassword ? "text" : "password"}
                            required
                            value={form.confirmPassword}
                            onChange={(e) => updateField("confirmPassword", e.target.value)}
                            placeholder="Confirm password"
                            aria-invalid={Boolean(errors.confirmPassword)}
                            aria-describedby={
                              errors.confirmPassword ? "err-confirmPassword" : undefined
                            }
                            className={`${FIELD_INPUT} pl-10 pr-10 ${
                              errors.confirmPassword ? FIELD_INPUT_ERR : ""
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                            aria-label={
                              showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                            }
                            className="absolute right-3 top-2.5 rounded p-0.5 text-[#7C82A6] hover:text-[#0F172A] dark:text-[#7881AA] dark:hover:text-[#F8FAFC]"
                          >
                            {showConfirmPassword ? (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {renderError("confirmPassword")}
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] px-3.5 py-2.5 text-xs font-medium text-[#475569] dark:border-[#4C2C96] dark:bg-[#1A163A] dark:text-[#B4BCE0]">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                      <span>
                        Password must be at least 8 characters with a combination of letters, numbers and a special character.
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Role & Permissions */}
              <div className="border-t border-[#EAEDF8] pt-6 dark:border-[#1E293B]">
                <SectionHeading>Role &amp; Permissions</SectionHeading>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="teacher-system-role" className={FIELD_LABEL}>
                      System Role <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Users
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                        aria-hidden="true"
                      />
                      <select
                        id="teacher-system-role"
                        required
                        value={form.systemRole}
                        onChange={(e) => updateField("systemRole", e.target.value)}
                        aria-invalid={Boolean(errors.systemRole)}
                        aria-describedby={errors.systemRole ? "err-systemRole" : undefined}
                        className={`${FIELD_INPUT} pl-10 ${errors.systemRole ? FIELD_INPUT_ERR : ""}`}
                      >
                        {SYSTEM_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </div>
                    {renderError("systemRole")}
                  </div>

                  <div>
                    <label htmlFor="teacher-access-scope" className={FIELD_LABEL}>
                      Access Scope <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Layers
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                        aria-hidden="true"
                      />
                      <select
                        id="teacher-access-scope"
                        required
                        value={form.accessScope}
                        onChange={(e) => updateField("accessScope", e.target.value)}
                        aria-invalid={Boolean(errors.accessScope)}
                        aria-describedby={errors.accessScope ? "err-accessScope" : undefined}
                        className={`${FIELD_INPUT} pl-10 ${errors.accessScope ? FIELD_INPUT_ERR : ""}`}
                      >
                        {ACCESS_SCOPES.map((scope) => (
                          <option key={scope} value={scope}>
                            {scope}
                          </option>
                        ))}
                      </select>
                    </div>
                    {renderError("accessScope")}
                  </div>
                </div>

                <div className="mt-4">
                  <p className={FIELD_LABEL}>
                    Permissions <span className="text-rose-500">*</span>
                  </p>
                  <p className="mb-2.5 text-[11px] font-medium text-[#5E6288] dark:text-[#94A3B8]">
                    Select the modules the teacher can access. You can modify this later from Access &amp; Permissions.
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
                    {MODULE_PERMISSION_OPTIONS.map((mod) => {
                      const checked = form.modulePermissions.includes(mod);
                      return (
                        <label
                          key={mod}
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                            checked
                              ? "border-[#C7B8FF] bg-[#F6F2FF] text-[#35208A] dark:border-[#5D45B8] dark:bg-[#231C4A] dark:text-[#E2D9FF]"
                              : "border-[#DCE1F2] bg-[#FAF9FE] text-[#475569] hover:border-[#C7B8FF] dark:border-[#2B3058] dark:bg-[#070C18] dark:text-[#94A3B8]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePermissionModule(mod)}
                            className="h-3.5 w-3.5 rounded border-[#CBD2EB] text-[#7A38E5] focus:ring-[#7A38E5]"
                          />
                          <span className="truncate">{mod}</span>
                        </label>
                      );
                    })}
                  </div>
                  {renderError("modulePermissions")}
                </div>
              </div>

              {/* Account Status */}
              <div className="border-t border-[#EAEDF8] pt-6 dark:border-[#1E293B]">
                <SectionHeading>Account Status</SectionHeading>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="teacher-account-status" className={FIELD_LABEL}>
                      Status <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute left-3.5 top-3.5 h-2.5 w-2.5 rounded-full ${
                          form.accountStatus === "Active"
                            ? "bg-emerald-500"
                            : form.accountStatus === "Invited"
                              ? "bg-amber-500"
                              : "bg-slate-400"
                        }`}
                      />
                      <select
                        id="teacher-account-status"
                        value={form.accountStatus}
                        onChange={(e) =>
                          updateField(
                            "accountStatus",
                            e.target.value as TeacherAccountStatusChoice,
                          )
                        }
                        className={`${FIELD_INPUT} pl-8 font-bold`}
                      >
                        {ACCOUNT_STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="teacher-account-expiry" className={FIELD_LABEL}>
                      Account Expiry <span className="text-[#6B7094] font-normal">(Optional)</span>
                    </label>
                    <div className="relative">
                      <Calendar
                        className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#7C82A6] dark:text-[#7881AA]"
                        aria-hidden="true"
                      />
                      <input
                        id="teacher-account-expiry"
                        type="date"
                        value={form.accountExpiry}
                        onChange={(e) => updateField("accountExpiry", e.target.value)}
                        className={`${FIELD_INPUT} pl-10`}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 5 Columns: Review Details + Confirmation */}
            <aside className="xl:col-span-5 space-y-4">
              <div className="rounded-2xl border border-[#E2E6F5] bg-[#FAF9FE] p-4 sm:p-5 space-y-3.5 dark:border-[#2B3058] dark:bg-[#070C18]">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE6FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Review Details
                    </h3>
                    <p className="text-xs font-medium text-[#5E6288] dark:text-[#94A3B8]">
                      Verify all the information before creating the teacher account.
                    </p>
                  </div>
                </div>

                {/* 7 Collapsible Summary Items */}
                <div className="space-y-2.5">
                  {[
                    {
                      key: "basic",
                      title: "Basic Information",
                      subtitle: `${form.fullName || "—"} · ${form.gender || "—"} · ${form.dateOfBirth || "—"}`,
                      icon: <User className="h-4 w-4" aria-hidden="true" />,
                      stepTarget: 1 as WizardStep,
                      actionLabel: "Edit",
                      details: (
                        <div className="space-y-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          <p>Mobile: {form.phone} &middot; Email: {form.email}</p>
                          <p className="flex items-center gap-1">
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {[form.addressLine1, form.city, form.state, form.pinCode, form.country]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        </div>
                      ),
                    },
                    {
                      key: "employment",
                      title: "Employment Information",
                      subtitle: `${form.employeeCode || "Auto"} · ${form.designation} · ${form.employmentType}`,
                      icon: <Briefcase className="h-4 w-4" aria-hidden="true" />,
                      stepTarget: 2 as WizardStep,
                      actionLabel: "Edit",
                      details: (
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          Dept: {form.department} &middot; Location: {form.workLocation} &middot; Joined:{" "}
                          {form.joiningDate || "—"}
                        </p>
                      ),
                    },
                    {
                      key: "academic",
                      title: "Academic Information",
                      subtitle: `${form.qualification}${form.specialization ? ` (${form.specialization})` : ""} · ${form.institution || "—"} · ${form.yearOfPassing || "—"}`,
                      icon: <GraduationCap className="h-4 w-4" aria-hidden="true" />,
                      stepTarget: 2 as WizardStep,
                      actionLabel: "Edit",
                      details: (
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          Score / CGPA: {form.percentageOrCgpa || "N/A"} &middot; Weekly Load:{" "}
                          {form.weeklyLoadPeriods} periods
                        </p>
                      ),
                    },
                    {
                      key: "experience",
                      title: "Experience",
                      subtitle: `Total: ${form.experienceYears} Years · Teaching: ${form.teachingExperienceYears} Years`,
                      icon: <BarChart3 className="h-4 w-4" aria-hidden="true" />,
                      stepTarget: 2 as WizardStep,
                      actionLabel: "Edit",
                      details: (
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          Previous Org: {form.previousOrganization || "None specified"}
                        </p>
                      ),
                    },
                    {
                      key: "bank",
                      title: "Bank Account Details",
                      subtitle: `${form.bankName} · A/C: ****${form.bankAccountNumber.slice(-4)} · IFSC: ${form.ifscCode}`,
                      icon: <Landmark className="h-4 w-4" aria-hidden="true" />,
                      stepTarget: 2 as WizardStep,
                      actionLabel: "Edit",
                      details: (
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          Holder: {form.bankAccountHolder || form.fullName} &middot; Type: {form.accountType}
                        </p>
                      ),
                    },
                    {
                      key: "assignment",
                      title: "Assignment",
                      subtitle: `Classes: ${form.assignedClasses.join(", ") || "—"} · Sections: ${form.assignedSections.join(", ") || "—"} · Subjects: ${form.subjects.join(", ") || "—"}`,
                      icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
                      stepTarget: 3 as WizardStep,
                      actionLabel: "Edit",
                      details: (
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          Role: {form.teacherRole}
                          {form.isClassTeacher && form.homeroomClassSection
                            ? ` · Class Teacher (${form.homeroomClassSection.replace("::", " - ")})`
                            : ""}
                        </p>
                      ),
                    },
                    {
                      key: "documents",
                      title: "Documents",
                      subtitle: `${Object.keys(form.documents).filter((k) => k === "aadhaarCard" || k === "highestQualificationCert").length} Required, ${Object.keys(form.documents).filter((k) => k !== "aadhaarCard" && k !== "highestQualificationCert").length} Optional (Uploaded)`,
                      icon: <FileText className="h-4 w-4" aria-hidden="true" />,
                      stepTarget: 2 as WizardStep,
                      actionLabel: "View",
                      details: (
                        <ul className="space-y-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          {Object.entries(form.documents).map(([slotKey, doc]) =>
                            doc ? (
                              <li key={slotKey}>
                                &bull; {doc.name} ({Math.max(1, Math.round(doc.size / 1024))} KB)
                              </li>
                            ) : null,
                          )}
                        </ul>
                      ),
                    },
                  ].map((item) => {
                    const isExpanded = Boolean(expandedReview[item.key]);
                    return (
                      <div
                        key={item.key}
                        className="rounded-xl border border-[#E2E6F5] bg-white p-3 dark:border-[#1E293B] dark:bg-[#0F172A]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#231C4A] dark:text-[#C4B5FD]">
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                {item.title}
                              </p>
                              <p className="truncate text-[11px] font-medium text-[#5E6288] dark:text-[#94A3B8]">
                                {item.subtitle}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleJumpStep(item.stepTarget)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[#7A38E5] transition hover:bg-[#F3EEFF] dark:text-[#C4B5FD] dark:hover:bg-[#231C4A]"
                            >
                              {item.actionLabel === "Edit" ? (
                                <Edit3 className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Eye className="h-3 w-3" aria-hidden="true" />
                              )}
                              {item.actionLabel}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleReviewSection(item.key)}
                              aria-label={`Toggle ${item.title} details`}
                              aria-expanded={isExpanded}
                              className="rounded-lg p-1 text-[#6B7094] hover:bg-[#F3EEFF] dark:text-[#94A3B8] dark:hover:bg-[#231C4A]"
                            >
                              <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform ${
                                  isExpanded ? "rotate-180" : ""
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="mt-2.5 border-t border-[#EAEDF8] pt-2 dark:border-[#1E293B]">
                            {item.details}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Confirmation Checkbox Box */}
              <div
                className={`rounded-2xl border p-4 transition ${
                  errors.confirmed
                    ? "border-rose-400 bg-rose-50/70 dark:border-rose-500/70 dark:bg-rose-950/30"
                    : "border-emerald-200 bg-emerald-50/80 dark:border-emerald-500/30 dark:bg-emerald-950/30"
                }`}
              >
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    id="teacher-confirm-checkbox"
                    type="checkbox"
                    checked={form.confirmed}
                    onChange={(e) => updateField("confirmed", e.target.checked)}
                    aria-invalid={Boolean(errors.confirmed)}
                    aria-describedby={errors.confirmed ? "err-confirmed" : undefined}
                    className="mt-0.5 h-4.5 w-4.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    <span className="block text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                      I confirm that the above information is correct.
                    </span>
                    <span className="mt-0.5 block text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                      The teacher account will be created with the selected role and permissions.
                    </span>
                  </span>
                </label>
                {renderError("confirmed")}
              </div>
            </aside>
          </div>
        )}

        {/* Footer Action Bar */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAEDF8] pt-5 dark:border-[#1E293B]">
          <div>
            {step > 1 && (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-4 py-2.5 text-xs font-bold text-[#35395E] transition hover:bg-[#FAF9FE] dark:border-[#2B3058] dark:bg-[#070C18] dark:text-[#CBEBFA] dark:hover:bg-[#162036]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={buildSchoolRoute(schoolSlug, "teachers")}
              className="inline-flex items-center justify-center rounded-xl border border-[#DCE1F2] bg-white px-5 py-2.5 text-xs font-bold text-[#35395E] shadow-xs transition hover:bg-[#FAF9FE] dark:border-[#2B3058] dark:bg-[#070C18] dark:text-[#CBEBFA] dark:hover:bg-[#162036]"
            >
              Cancel
            </Link>

            {step < 4 ? (
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-5 py-2.5 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(122, 56, 229,0.28)] transition hover:from-[#572EE6] hover:to-[#6D4DF0] dark:from-[#7A38E5] dark:to-[#1FA2FF]"
              >
                Save &amp; Continue
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-6 py-2.5 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(122, 56, 229,0.28)] transition hover:from-[#572EE6] hover:to-[#6D4DF0] disabled:opacity-60 dark:from-[#7A38E5] dark:to-[#1FA2FF]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Creating Teacher...
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Create Teacher
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
