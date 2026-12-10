"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import {
  GraduationCap,
  CheckCircle2,
  Users,
  Zap,
  Flag,
  Crown,
  ShieldCheck,
  Globe,
  Upload,
  X,
  ArrowLeft,
  Check,
  Loader2,
  Building2,
  User,
  Briefcase,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Info,
  Smartphone,
  Pencil,
  Clock,
  Send,
  FileText,
  Sparkles,
  Rocket,
  Shield,
  Monitor,
  ArrowRight,
  MessageSquare,
  Copy,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { SchoolIllustration } from "./school-illustration";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import { CountryCodeSelect, COUNTRIES } from "@/components/ui/country-code-select";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import {
  SCHOOL_CLASS_LEVELS,
  type RegistrationDocumentType,
  type SchoolClassLevel,
  type SchoolRegistrationDocumentInput,
} from "@/modules/schools/schemas/registration";
import type {
  PlatformCampaignRecord,
  PlatformPlanRecord,
  PlatformPlanSettingsRecord,
} from "@/modules/platform/types";

const REG_DOC_TYPE_OPTIONS: Array<{ value: RegistrationDocumentType; label: string }> = [
  { value: "GOVT_REGISTRATION_CERTIFICATE", label: "Government Registration Certificate" },
  { value: "UDISE_CERTIFICATE", label: "U-DISE Code Certificate" },
  { value: "AFFILIATION_CERTIFICATE", label: "Board Affiliation Certificate" },
  { value: "TRUST_SOCIETY_DEED", label: "Trust / Society Registration Deed" },
  { value: "OTHER", label: "Other Supporting Document" },
];

const INDIAN_STATES = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

const SCHOOL_CATEGORIES = [
  "Co-Educational School",
  "Boys School",
  "Girls School",
  "Play School / Kindergarten",
  "Primary School (Class I-V)",
  "Secondary School (Class I-X)",
  "Higher Secondary (K-12 / Junior College)",
];

const AFFILIATION_BOARDS = [
  "CBSE",
  "ICSE / ISC",
  "State Board",
  "IB (International Baccalaureate)",
  "Cambridge / IGCSE",
  "Other / Autonomous",
];

const DESIGNATION_ROLES = [
  "Principal",
  "Vice Principal",
  "Director / Chairman",
  "Headmaster / Headmistress",
  "Administrator / Registrar",
  "Trustee / Board Member",
  "Other Staff / IT Coordinator",
];

const NEXT_STEPS = [
  {
    step: 1,
    title: "Institution Details",
    desc: "Provide your school's basic information.",
  },
  {
    step: 2,
    title: "Administrator Details",
    desc: "Add the main administrator's details and set up account access.",
  },
  {
    step: 3,
    title: "Verify & Confirm",
    desc: "Verify your mobile number with OTP (and email, if provided).",
  },
  {
    step: 4,
    title: "Select Plan",
    desc: "Choose the plan that best fits your school's size and needs.",
  },
  {
    step: 5,
    title: "Review & Create",
    desc: "Review your information and create your school account.",
  },
];

interface RegistrationPlanCard {
  id: string;
  name: string;
  tagline: string;
  monthlyPaise: number;
  yearlyPaise: number;
  isCustomPricing: boolean;
  customPriceLabel: string | null;
  iconBg: string;
  popular: boolean;
  features: string[];
}

const PLAN_ICON_PALETTES = [
  "bg-[#EAF7FE] dark:bg-[#12233E] text-[#0891B2] dark:text-[#38D6DC]",
  "bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD]",
  "bg-[#EFF6FF] dark:bg-[#172554] text-[#2563EB] dark:text-[#60A5FA]",
  "bg-[#F0F2FF] dark:bg-[#1F234A] text-[#4F46E5] dark:text-[#A5B4FC]",
];

const FALLBACK_PLANS: RegistrationPlanCard[] = [
  {
    id: "essential",
    name: "Essential",
    tagline: "Core ERP foundation for growing schools.",
    monthlyPaise: 199900,
    yearlyPaise: 1918800,
    isCustomPricing: false,
    customPriceLabel: null,
    iconBg: PLAN_ICON_PALETTES[0]!,
    popular: false,
    features: [
      "Up to 500 students & 50 staff",
      "School Admin & Teacher Portal",
      "Attendance & Academic Tree",
      "Admissions & Fee Ledgers",
      "Reports & CSV Exports",
    ],
  },
  {
    id: "professional",
    name: "Professional",
    tagline: "Complete school management with Student & Parent Portals.",
    monthlyPaise: 399900,
    yearlyPaise: 3838800,
    isCustomPricing: false,
    customPriceLabel: null,
    iconBg: PLAN_ICON_PALETTES[1]!,
    popular: true,
    features: [
      "Up to 2,500 students & 3 branches",
      "All Essential features",
      "Student & Parent Portals Included",
      "Exams & Grading Report Cards",
      "Broadcast Notices & SMS Alerts",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    tagline: "For large institutions & multi-campus groups.",
    monthlyPaise: 799900,
    yearlyPaise: 7678800,
    isCustomPricing: false,
    customPriceLabel: null,
    iconBg: PLAN_ICON_PALETTES[3]!,
    popular: false,
    features: [
      "Up to 25,000 students & 25 campuses",
      "All Professional features",
      "Multi-Branch Governance",
      "REST API & CRM Integrations",
      "Dedicated Account Manager",
    ],
  },
  {
    id: "custom",
    name: "Custom",
    tagline: "Bespoke Feature Engine limits & custom institutional SLA.",
    monthlyPaise: 0,
    yearlyPaise: 0,
    isCustomPricing: true,
    customPriceLabel: "Custom Quote",
    iconBg: PLAN_ICON_PALETTES[2]!,
    popular: false,
    features: [
      "Custom Student & Staff Limits",
      "Per-Module Feature Overrides",
      "All 4 Tenant Portals Enabled",
      "Custom Onboarding & SLA",
    ],
  },
];

function formatRegisterRupees(paise: number, symbol = "₹"): string {
  return `${symbol}${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

function mapPlatformPlanToCard(plan: PlatformPlanRecord, index: number): RegistrationPlanCard {
  return {
    id: plan.code,
    name: plan.name,
    tagline: plan.tagline,
    monthlyPaise: plan.monthlyPaise,
    yearlyPaise: plan.yearlyPaise,
    isCustomPricing: plan.isCustomPricing,
    customPriceLabel: plan.customPriceLabel,
    iconBg: PLAN_ICON_PALETTES[index % PLAN_ICON_PALETTES.length]!,
    popular: plan.isMostPopular,
    features: plan.features,
  };
}

export function RegisterSchoolPage() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [livePlans, setLivePlans] = useState<RegistrationPlanCard[]>(FALLBACK_PLANS);
  const [planSettings, setPlanSettings] = useState<{
    defaultTrialDays: number;
    yearlyDiscountPercent: number;
    currencySymbol: string;
  }>({
    defaultTrialDays: 14,
    yearlyDiscountPercent: 20,
    currencySymbol: "₹",
  });
  const [selectedPlan, setSelectedPlan] = useState<string>("professional");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [isPlanSkipped, setIsPlanSkipped] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [activeCampaigns, setActiveCampaigns] = useState<PlatformCampaignRecord[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    couponCode: string;
    title: string;
    baseAmountPaise: number;
    discountPaise: number;
    finalAmountPaise: number;
    planCode: string;
    billingCycle: "monthly" | "yearly";
  } | null>(null);

  const goToStep = (step: 1 | 2 | 3 | 4 | 5, options?: { replace?: boolean }) => {
    setCurrentStep(step);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("step", step.toString());
      if (options?.replace) {
        window.history.replaceState({ step }, "", url.toString());
      } else {
        window.history.pushState({ step }, "", url.toString());
      }
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  };

  const handleSkipPlan = () => {
    setIsPlanSkipped(true);
    goToStep(5);
  };

  // Always scroll to top of page whenever step changes
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, [currentStep]);

  // Load live plans & global plan settings from Company Admin catalog
  useEffect(() => {
    let cancelled = false;
    fetch("/api/public/plans", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            plans?: PlatformPlanRecord[];
            settings?: PlatformPlanSettingsRecord;
            activeCampaigns?: PlatformCampaignRecord[];
          } | null,
        ) => {
          if (cancelled || !data) return;
          if (data.settings) {
            setPlanSettings({
              defaultTrialDays: data.settings.defaultTrialDays,
              yearlyDiscountPercent: data.settings.yearlyDiscountPercent,
              currencySymbol: data.settings.currencySymbol || "₹",
            });
          }
          if (Array.isArray(data.activeCampaigns)) {
            setActiveCampaigns(data.activeCampaigns);
          }
          if (Array.isArray(data.plans) && data.plans.length > 0) {
            const mapped = data.plans.map(mapPlatformPlanToCard);
            setLivePlans(mapped);
            setSelectedPlan((prev) => {
              const normalizedPrev = prev === "starter" ? "essential" : prev;
              if (mapped.some((p) => p.id === normalizedPrev)) return normalizedPrev;
              const popular = mapped.find((p) => p.popular);
              return popular ? popular.id : mapped[0]!.id;
            });
          }
        },
      )
      .catch(() => {
        // Keep instant fallback catalog if offline
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Clear stale coupon calculation when selected plan or billing cycle changes
  useEffect(() => {
    if (
      appliedCoupon &&
      (appliedCoupon.planCode !== selectedPlan || appliedCoupon.billingCycle !== billingCycle)
    ) {
      setAppliedCoupon(null);
      setCouponError("Plan or billing cycle changed — re-apply your coupon if applicable.");
    }
  }, [selectedPlan, billingCycle, appliedCoupon]);

  const handleApplyCoupon = async (overrideCode?: string) => {
    const cleanCode = (overrideCode ?? couponInput).trim().toUpperCase();
    if (!cleanCode) {
      setCouponError("Enter a coupon code to apply.");
      return;
    }
    if (overrideCode) {
      setCouponInput(cleanCode);
    }

    setIsValidatingCoupon(true);
    setCouponError(null);
    try {
      const res = await fetch("/api/public/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: cleanCode,
          planCode: selectedPlan,
          billingCycle: billingCycle === "yearly" ? "YEARLY" : "MONTHLY",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppliedCoupon(null);
        setCouponError(data?.error?.message || "Invalid or inapplicable coupon code.");
        return;
      }

      setCouponInput(data.couponCode);
      setAppliedCoupon({
        couponCode: data.couponCode,
        title: data.title,
        baseAmountPaise: data.baseAmountPaise,
        discountPaise: data.discountPaise,
        finalAmountPaise: data.finalAmountPaise,
        planCode: selectedPlan,
        billingCycle,
      });
    } catch {
      setCouponError("Unable to validate coupon right now. Please try again.");
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  // Country code states
  const [schoolCountryCode, setSchoolCountryCode] = useState<string>("+91");
  const [adminCountryCode, setAdminCountryCode] = useState<string>("+91");

  // Step 1: Institution Details
  const [institution, setInstitution] = useState({
    name: "",
    category: "Co-Educational School",
    affiliationBoard: "CBSE",
    starterClass: "Nursery" as SchoolClassLevel,
    highestClass: "Class XII" as SchoolClassLevel,
    govtRegistrationNo: "",
    udiseCode: "",
    contactPhone: "",
    website: "",
    addressLine: "",
    locality: "",
    city: "",
    state: "",
    pinCode: "",
    country: "India",
    logoUrl: "",
    registrationDocuments: [] as SchoolRegistrationDocumentInput[],
  });
  const [selectedDocType, setSelectedDocType] = useState<RegistrationDocumentType>(
    "GOVT_REGISTRATION_CERTIFICATE",
  );
  const [isUploadingRegDoc, setIsUploadingRegDoc] = useState(false);

  // Step 2: Administrator Details
  const [admin, setAdmin] = useState({
    adminName: "",
    designation: "Principal",
    adminPhone: "",
    adminEmail: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Sync step from URL parameter if present
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const stepParam = params.get("step");

      const planParam = params.get("plan");
      if (planParam && planParam.trim()) {
        setSelectedPlan(planParam.trim().toLowerCase());
      }
      const billingParam = params.get("billing");
      if (billingParam === "monthly" || billingParam === "yearly") {
        setBillingCycle(billingParam);
      }
      const couponParam = params.get("coupon");
      if (couponParam && couponParam.trim()) {
        setCouponInput(couponParam.trim().toUpperCase());
      }

      if (stepParam === "2") {
        setCurrentStep(2);
      } else if (stepParam === "3") {
        setCurrentStep(3);
      } else if (stepParam === "4" || stepParam === "plan" || stepParam === "pricing") {
        setCurrentStep(4);
      } else if (stepParam === "5" || stepParam === "review") {
        setCurrentStep(5);
      } else {
        if (!stepParam) {
          const url = new URL(window.location.href);
          url.searchParams.set("step", "1");
          window.history.replaceState({ step: 1 }, "", url.toString());
        }
        setCurrentStep(1);
      }

      const onPopState = () => {
        const currentParams = new URLSearchParams(window.location.search);
        const currentStepParam = currentParams.get("step");
        if (currentStepParam === "2") setCurrentStep(2);
        else if (currentStepParam === "3") setCurrentStep(3);
        else if (currentStepParam === "4" || currentStepParam === "plan" || currentStepParam === "pricing") setCurrentStep(4);
        else if (currentStepParam === "5" || currentStepParam === "review") setCurrentStep(5);
        else setCurrentStep(1);

        window.scrollTo(0, 0);
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      };

      window.addEventListener("popstate", onPopState);
      return () => window.removeEventListener("popstate", onPopState);
    }
  }, []);

  // Step 3: Dual OTP Verification State (Mobile + Email)
  // Mobile OTP
  const [mobileOtp, setMobileOtp] = useState<string[]>(["", "", "", "", "", ""]);
  const [isSendingMobileOtp, setIsSendingMobileOtp] = useState(false);
  const [isVerifyingMobileOtp, setIsVerifyingMobileOtp] = useState(false);
  const [mobileOtpSent, setMobileOtpSent] = useState(false);
  const [mobileVerified, setMobileVerified] = useState(false);
  const [mobileVerificationToken, setMobileVerificationToken] = useState<string | null>(null);
  const [mobileResendTimer, setMobileResendTimer] = useState(0);
  const [mobileOtpError, setMobileOtpError] = useState<string | null>(null);
  const [mobileOtpSuccess, setMobileOtpSuccess] = useState<string | null>(null);

  // Email OTP
  const [emailOtp, setEmailOtp] = useState<string[]>(["", "", "", "", "", ""]);
  const [isSendingEmailOtp, setIsSendingEmailOtp] = useState(false);
  const [isVerifyingEmailOtp, setIsVerifyingEmailOtp] = useState(false);
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailVerificationToken, setEmailVerificationToken] = useState<string | null>(null);
  const [emailResendTimer, setEmailResendTimer] = useState(0);
  const [emailOtpError, setEmailOtpError] = useState<string | null>(null);
  const [emailOtpSuccess, setEmailOtpSuccess] = useState<string | null>(null);

  // Verified tracking to detect edits after verification
  const [verifiedPhoneNumber, setVerifiedPhoneNumber] = useState<string | null>(null);
  const [verifiedEmailAddress, setVerifiedEmailAddress] = useState<string | null>(null);
  const [registrationSessionId, setRegistrationSessionId] = useState<string>("");
  const [draftHydrated, setDraftHydrated] = useState(false);

  // Synchronous submission locks to prevent double clicks / concurrent verify race conditions
  const verifyingMobileRef = useRef(false);
  const verifyingEmailRef = useRef(false);
  const sendingMobileRef = useRef(false);
  const sendingEmailRef = useRef(false);

  // In-step quick change states for Step 3
  const [isChangingPhoneInStep3, setIsChangingPhoneInStep3] = useState(false);
  const [inlineNewPhone, setInlineNewPhone] = useState("");
  const [isChangingEmailInStep3, setIsChangingEmailInStep3] = useState(false);
  const [inlineNewEmail, setInlineNewEmail] = useState("");

  const createRegistrationSessionId = () => {
    if (typeof window !== "undefined" && window.crypto?.randomUUID) {
      return window.crypto.randomUUID();
    }
    return `reg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  };

  // Restore draft and verification state from localStorage on initial load
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem("school_registration_draft");
      if (saved) {
        const draft = JSON.parse(saved);
        if (draft.institution) {
          setInstitution((prev) => ({
            ...prev,
            ...draft.institution,
            govtRegistrationNo: draft.institution.govtRegistrationNo || "",
            udiseCode: draft.institution.udiseCode || "",
            registrationDocuments: Array.isArray(draft.institution.registrationDocuments)
              ? draft.institution.registrationDocuments
              : [],
          }));
        }
        if (draft.admin) setAdmin(draft.admin);
        if (draft.selectedPlan) setSelectedPlan(draft.selectedPlan);
        if (draft.billingCycle) setBillingCycle(draft.billingCycle);
        if (draft.mobileVerificationToken) setMobileVerificationToken(draft.mobileVerificationToken);
        if (draft.emailVerificationToken) setEmailVerificationToken(draft.emailVerificationToken);
        if (draft.verifiedPhoneNumber) setVerifiedPhoneNumber(draft.verifiedPhoneNumber);
        if (draft.verifiedEmailAddress) setVerifiedEmailAddress(draft.verifiedEmailAddress);
        if (draft.mobileVerified) setMobileVerified(true);
        if (draft.emailVerified) setEmailVerified(true);
        setRegistrationSessionId(draft.registrationSessionId || createRegistrationSessionId());
      } else {
        setRegistrationSessionId(createRegistrationSessionId());
      }
    } catch {
      setRegistrationSessionId(createRegistrationSessionId());
    } finally {
      setDraftHydrated(true);
    }
  }, []);

  // Persist draft and tokens to localStorage whenever registration data changes
  useEffect(() => {
    if (typeof window === "undefined" || !draftHydrated) return;
    try {
      localStorage.setItem(
        "school_registration_draft",
        JSON.stringify({
          registrationSessionId,
          institution,
          admin,
          selectedPlan,
          billingCycle,
          mobileVerified,
          emailVerified,
          mobileVerificationToken,
          emailVerificationToken,
          verifiedPhoneNumber,
          verifiedEmailAddress,
        }),
      );
    } catch {}
  }, [
    draftHydrated,
    registrationSessionId,
    institution,
    admin,
    selectedPlan,
    billingCycle,
    mobileVerified,
    emailVerified,
    mobileVerificationToken,
    emailVerificationToken,
    verifiedPhoneNumber,
    verifiedEmailAddress,
  ]);

  // Synchronize live verification status from the backend (single source of truth)
  const syncVerificationWithBackend = async (
    targetPhone?: string,
    targetEmail?: string,
    overridePhoneToken?: string | null,
    overrideEmailToken?: string | null,
  ) => {
    const phone = (targetPhone ?? admin.adminPhone).trim();
    const email = (targetEmail ?? admin.adminEmail).trim().toLowerCase();
    if (!phone && !email) return null;

    try {
      const params = new URLSearchParams();
      if (phone) params.set("phone", phone);
      if (email) params.set("email", email);
      const pToken = overridePhoneToken !== undefined ? overridePhoneToken : mobileVerificationToken;
      const eToken = overrideEmailToken !== undefined ? overrideEmailToken : emailVerificationToken;
      if (pToken) params.set("phoneToken", pToken);
      if (eToken) params.set("emailToken", eToken);
      if (registrationSessionId) params.set("registrationSessionId", registrationSessionId);

      const res = await fetch(`/api/auth/otp/status?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          if (phone) {
            setMobileVerified(Boolean(json.data.isMobileVerified));
            if (json.data.isMobileVerified) {
              setVerifiedPhoneNumber(phone);
              if (json.data.mobileVerificationToken) {
                setMobileVerificationToken(json.data.mobileVerificationToken);
              }
            } else {
              setVerifiedPhoneNumber(null);
              setMobileVerificationToken(null);
            }
          }
          if (email) {
            setEmailVerified(Boolean(json.data.isEmailVerified));
            if (json.data.isEmailVerified) {
              setVerifiedEmailAddress(email);
              if (json.data.emailVerificationToken) {
                setEmailVerificationToken(json.data.emailVerificationToken);
              }
            } else {
              setVerifiedEmailAddress(null);
              setEmailVerificationToken(null);
            }
          }
          return json.data;
        }
      }
    } catch (e) {
      console.warn("[RegisterSchool] Verification sync error:", e);
    }
    return null;
  };

  // Re-verify with backend once draft is hydrated and upon entering Step 3 or Step 5
  useEffect(() => {
    if (draftHydrated && (currentStep === 3 || currentStep === 5)) {
      syncVerificationWithBackend();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, draftHydrated]);

  // Resend Countdown Timers
  useEffect(() => {
    if (currentStep === 3 && (mobileResendTimer > 0 || emailResendTimer > 0)) {
      const timer = setInterval(() => {
        setMobileResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
        setEmailResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [currentStep, mobileResendTimer, emailResendTimer]);

  // Step 4: Submission & Result
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [receiveUpdates, setReceiveUpdates] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveDraftMessage, setSaveDraftMessage] = useState<string | null>(null);
  const [registrationSuccess, setRegistrationSuccess] = useState<{
    schoolId: string;
    uniqueId: string;
    schoolName: string;
    slug: string;
    adminName: string;
    adminEmail?: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<"uniqueId" | "loginUrl" | null>(null);

  // Step 1 validation
  const validateStep1 = () => {
    if (!institution.name.trim()) return "Please enter School / Institution Name";
    if (!institution.govtRegistrationNo.trim() || institution.govtRegistrationNo.trim().length < 3) {
      return "Please enter a valid Government Registration No (minimum 3 characters)";
    }
    if (
      !institution.udiseCode.trim() ||
      !/^\d{11}$/.test(institution.udiseCode.replace(/\s+/g, "").trim())
    ) {
      return "Please enter a valid 11-digit U-DISE Code (e.g. 09100100101)";
    }
    if (!institution.contactPhone.trim()) return "Please enter School Contact Phone";
    if (!institution.addressLine.trim()) return "Please enter Address Line";
    if (!institution.city.trim()) return "Please enter City";
    if (!institution.state.trim()) return "Please select State";
    if (!institution.pinCode.trim() || institution.pinCode.length < 6)
      return "Please enter a valid 6-digit PIN Code";
    return null;
  };

  // Step 2 validation
  const validateStep2 = () => {
    if (!admin.adminName.trim()) return "Please enter Administrator Full Name";
    if (!admin.adminPhone.trim()) return "Please enter Administrator Mobile Number";
    if (!admin.adminEmail.trim() || !admin.adminEmail.includes("@"))
      return "Please enter a valid Administrator Email Address";
    if (!admin.password) return "Please enter a Password";
    if (admin.password.length < 8) return "Password must be at least 8 characters long";
    if (!/[A-Z]/.test(admin.password)) return "Password must contain at least one uppercase letter";
    if (!/[0-9]/.test(admin.password)) return "Password must contain at least one number";
    if (admin.password !== admin.confirmPassword) return "Passwords do not match";
    return null;
  };

  const handleStep1Next = () => {
    const err = validateStep1();
    if (err) {
      setErrorMessage(err);
      return;
    }
    setErrorMessage(null);
    goToStep(2);
  };

  // Reset verification states when fields are altered
  const resetEmailVerification = () => {
    setEmailVerified(false);
    setVerifiedEmailAddress(null);
    setEmailVerificationToken(null);
    setEmailOtpSent(false);
    setEmailOtp(["", "", "", "", "", ""]);
    setEmailOtpSuccess(null);
    setEmailOtpError(null);
    setEmailResendTimer(0);
  };

  const resetMobileVerification = () => {
    setMobileVerified(false);
    setVerifiedPhoneNumber(null);
    setMobileVerificationToken(null);
    setMobileOtpSent(false);
    setMobileOtp(["", "", "", "", "", ""]);
    setMobileOtpSuccess(null);
    setMobileOtpError(null);
    setMobileResendTimer(0);
  };

  // Field change helpers that enforce re-verification on edits
  const handleEmailChange = (newEmail: string) => {
    const trimmed = newEmail.trim().toLowerCase();
    const oldEmail = admin.adminEmail.trim().toLowerCase();
    setAdmin((prev) => ({ ...prev, adminEmail: newEmail }));
    if (trimmed !== oldEmail) {
      resetEmailVerification();
    }
  };

  const handlePhoneChange = (newPhone: string) => {
    const trimmed = newPhone.trim();
    const oldPhone = admin.adminPhone.trim();
    setAdmin((prev) => ({ ...prev, adminPhone: newPhone }));
    if (trimmed !== oldPhone) {
      resetMobileVerification();
    }
  };

  // Mobile OTP Handlers
  const handleSendMobileOtp = async (overridePhone?: string) => {
    if (sendingMobileRef.current) return;
    const targetPhone = (overridePhone || admin.adminPhone).trim();
    if (!targetPhone) {
      setMobileOtpError("Please enter mobile number in Step 2");
      return;
    }
    sendingMobileRef.current = true;
    setIsSendingMobileOtp(true);
    setMobileOtpError(null);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: targetPhone,
          purpose: "REGISTRATION",
          registrationSessionId: registrationSessionId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to send mobile OTP");
      }
      setMobileOtpSent(true);
      setMobileResendTimer(data.data?.cooldownSeconds || 60);
      setMobileOtpSuccess(data.message || "OTP sent to your mobile");
      setTimeout(() => setMobileOtpSuccess(null), 6000);
    } catch (err: unknown) {
      setMobileOtpError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      sendingMobileRef.current = false;
      setIsSendingMobileOtp(false);
    }
  };

  const handleVerifyMobileOtp = async () => {
    if (verifyingMobileRef.current) return;
    const code = mobileOtp.map((d) => d.replace(/\D/g, "")).join("");
    if (code.length !== 6) {
      setMobileOtpError("Please enter all 6 digits of the mobile OTP");
      return;
    }
    const targetPhone = admin.adminPhone.trim();
    verifyingMobileRef.current = true;
    setIsVerifyingMobileOtp(true);
    setMobileOtpError(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: targetPhone,
          channel: "SMS",
          type: "mobile",
          purpose: "REGISTRATION",
          code,
          registrationSessionId: registrationSessionId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || "Invalid verification code");
      }
      const token = data.data?.verificationToken || null;
      setMobileVerified(true);
      setVerifiedPhoneNumber(targetPhone);
      setMobileVerificationToken(token);
      setMobileOtpSuccess(data.message || "Mobile number verified successfully!");
    } catch (err: unknown) {
      setMobileOtpError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      verifyingMobileRef.current = false;
      setIsVerifyingMobileOtp(false);
    }
  };

  // Email OTP Handlers
  const handleSendEmailOtp = async (overrideEmail?: string) => {
    if (sendingEmailRef.current) return;
    const targetEmail = (overrideEmail || admin.adminEmail).trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes("@")) {
      setEmailOtpError("Please enter a valid email address");
      return;
    }
    sendingEmailRef.current = true;
    setIsSendingEmailOtp(true);
    setEmailOtpError(null);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: targetEmail,
          purpose: "REGISTRATION",
          recipientName: admin.adminName,
          registrationSessionId: registrationSessionId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to send email OTP");
      }
      setEmailOtpSent(true);
      setEmailResendTimer(data.data?.cooldownSeconds || 60);
      setEmailOtpSuccess(data.message || `OTP sent to ${targetEmail}`);
      setTimeout(() => setEmailOtpSuccess(null), 6000);
    } catch (err: unknown) {
      setEmailOtpError(err instanceof Error ? err.message : "Failed to send email OTP");
    } finally {
      sendingEmailRef.current = false;
      setIsSendingEmailOtp(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (verifyingEmailRef.current) return;
    const code = emailOtp.map((d) => d.replace(/\D/g, "")).join("");
    if (code.length !== 6) {
      setEmailOtpError("Please enter all 6 digits of the email OTP");
      return;
    }
    const targetEmail = admin.adminEmail.trim().toLowerCase();
    verifyingEmailRef.current = true;
    setIsVerifyingEmailOtp(true);
    setEmailOtpError(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: targetEmail,
          channel: "EMAIL",
          type: "email",
          purpose: "REGISTRATION",
          code,
          registrationSessionId: registrationSessionId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || "Invalid verification code");
      }
      const token = data.data?.verificationToken || null;
      setEmailVerified(true);
      setVerifiedEmailAddress(targetEmail);
      setEmailVerificationToken(token);
      setEmailOtpSuccess(data.message || "Email address verified successfully!");
    } catch (err: unknown) {
      setEmailOtpError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      verifyingEmailRef.current = false;
      setIsVerifyingEmailOtp(false);
    }
  };

  // Step 3 Quick-Change Handlers: Updates address and immediately requires verification for new destination
  const handleApplyNewEmailInStep3 = async () => {
    const trimmed = inlineNewEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) {
      setEmailOtpError("Please enter a valid email address");
      return;
    }
    if (trimmed === admin.adminEmail.trim().toLowerCase() && emailVerified) {
      setIsChangingEmailInStep3(false);
      return;
    }
    setAdmin((prev) => ({ ...prev, adminEmail: trimmed }));
    resetEmailVerification();
    setIsChangingEmailInStep3(false);
    await handleSendEmailOtp(trimmed);
  };

  const handleApplyNewPhoneInStep3 = async () => {
    const trimmed = inlineNewPhone.trim();
    if (!trimmed || trimmed.length < 7) {
      setMobileOtpError("Please enter a valid mobile number");
      return;
    }
    if (trimmed === admin.adminPhone.trim() && mobileVerified) {
      setIsChangingPhoneInStep3(false);
      return;
    }
    setAdmin((prev) => ({ ...prev, adminPhone: trimmed }));
    resetMobileVerification();
    setIsChangingPhoneInStep3(false);
    await handleSendMobileOtp(trimmed);
  };

  const handleStep2Next = async () => {
    const err = validateStep2();
    if (err) {
      setErrorMessage(err);
      return;
    }
    setErrorMessage(null);
    goToStep(3);

    // Sync with backend verification state
    const backendStatus = await syncVerificationWithBackend();
    const phoneAlreadyVerified = backendStatus?.isMobileVerified ?? mobileVerified;
    const emailAlreadyVerified = backendStatus?.isEmailVerified ?? emailVerified;

    // Automatically trigger OTP delivery ONLY if not already verified
    if (!phoneAlreadyVerified && !mobileOtpSent) {
      handleSendMobileOtp();
    }
    if (!emailAlreadyVerified && !emailOtpSent) {
      handleSendEmailOtp();
    }
  };

  const handleStep3Next = async () => {
    // Check against backend before progressing
    const backendStatus = await syncVerificationWithBackend();
    const phoneOk = backendStatus?.isMobileVerified ?? mobileVerified;
    const emailOk = backendStatus?.isEmailVerified ?? emailVerified;

    if (!phoneOk || !emailOk) {
      const unverified: string[] = [];
      if (!phoneOk) unverified.push("Mobile number");
      if (!emailOk) unverified.push("Email address");
      setErrorMessage(`Please verify both: ${unverified.join(" and ")} before continuing.`);
      return;
    }
    if (verifiedPhoneNumber && admin.adminPhone.trim() !== verifiedPhoneNumber) {
      setErrorMessage("Mobile number was changed after verification. Please verify your new number.");
      return;
    }
    if (verifiedEmailAddress && admin.adminEmail.trim().toLowerCase() !== verifiedEmailAddress) {
      setErrorMessage("Email address was changed after verification. Please verify your new email.");
      return;
    }
    setErrorMessage(null);
    goToStep(4);
  };

  const handleFinalSubmit = async () => {
    if (!agreeTerms) {
      setErrorMessage("Please agree to the Terms of Service to proceed");
      return;
    }

    // Single source of truth: Verify against backend
    const backendStatus = await syncVerificationWithBackend();
    const phoneOk = backendStatus?.isMobileVerified ?? mobileVerified;
    const emailOk = backendStatus?.isEmailVerified ?? emailVerified;

    if (!phoneOk || !emailOk) {
      const unverified: string[] = [];
      if (!phoneOk) unverified.push("Mobile number");
      if (!emailOk) unverified.push("Email address");
      setErrorMessage(
        `Please complete verification for: ${unverified.join(" and ")}. Both are required to activate your account.`,
      );
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const payload = {
        institution: {
          ...institution,
          contactPhone: institution.contactPhone.replace(/\s+/g, ""),
        },
        administrator: {
          ...admin,
          adminPhone: admin.adminPhone.replace(/\s+/g, ""),
        },
        plan: selectedPlan,
        billingCycle,
        couponCode: !isPlanSkipped && appliedCoupon ? appliedCoupon.couponCode : undefined,
        registrationSessionId: registrationSessionId || undefined,
        mobileVerificationToken:
          backendStatus?.mobileVerificationToken || mobileVerificationToken || undefined,
        emailVerificationToken:
          backendStatus?.emailVerificationToken || emailVerificationToken || undefined,
      };

      const res = await fetch("/api/auth/register-school", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || "Failed to register school.");
      }

      // Clear draft upon successful registration
      try {
        localStorage.removeItem("school_registration_draft");
      } catch {}

      setRegistrationSuccess({
        schoolId: data.data.schoolId,
        uniqueId: data.data.uniqueId || "",
        schoolName: data.data.schoolName,
        slug: data.data.slug,
        adminName: data.data.adminName,
        adminEmail: data.data.adminEmail,
      });
      if (data.data?.slug) {
        router.prefetch(`/${data.data.slug}` as Route);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(
        "school_registration_draft",
        JSON.stringify({
          institution,
          admin,
          selectedPlan,
          billingCycle,
          mobileVerified,
          emailVerified,
          mobileVerificationToken,
          emailVerificationToken,
          verifiedPhoneNumber,
          verifiedEmailAddress,
        }),
      );
      setSaveDraftMessage("Progress saved to your browser!");
      setTimeout(() => setSaveDraftMessage(null), 4000);
    } catch {
      setSaveDraftMessage("Unable to save draft locally.");
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const preflight = await inspectUploadFileClient(file, {
      allowedExtensions: ["png", "jpg", "jpeg", "webp"],
      maxBytes: 2 * 1024 * 1024,
    });
    if (!preflight.ok) {
      setErrorMessage(preflight.error);
      return;
    }
    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      setInstitution((prev) => ({
        ...prev,
        logoUrl: (uploadEvent.target?.result as string) || "",
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleRegistrationDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (institution.registrationDocuments.length >= 6) {
      setErrorMessage("Maximum 6 supporting documents can be attached during registration.");
      return;
    }
    const preflight = await inspectUploadFileClient(file, {
      allowedExtensions: ["pdf", "jpg", "jpeg", "png", "webp"],
      maxBytes: 5 * 1024 * 1024,
    });
    if (!preflight.ok) {
      setErrorMessage(preflight.error);
      return;
    }

    setErrorMessage(null);
    setIsUploadingRegDoc(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("documentType", selectedDocType);
      const matchedLabel =
        REG_DOC_TYPE_OPTIONS.find((opt) => opt.value === selectedDocType)?.label ||
        "Supporting Registration Document";
      formData.append("documentLabel", matchedLabel);
      if (registrationSessionId) {
        formData.append("registrationSessionId", registrationSessionId);
      }

      const res = await fetch("/api/auth/register-school/documents", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.document) {
        throw new Error(json?.error?.message || "Failed to upload registration document.");
      }

      setInstitution((prev) => ({
        ...prev,
        registrationDocuments: [
          ...prev.registrationDocuments,
          json.document as SchoolRegistrationDocumentInput,
        ],
      }));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to upload registration document.",
      );
    } finally {
      setIsUploadingRegDoc(false);
    }
  };

  const handleRemoveRegDoc = (storageKey: string) => {
    setInstitution((prev) => ({
      ...prev,
      registrationDocuments: prev.registrationDocuments.filter(
        (doc) => doc.storageKey !== storageKey,
      ),
    }));
  };

  return (
    <div className="relative min-h-screen text-[#1E293B] dark:text-[#F8FAFC]">
      {/* Luminous Atmospheric Aurora & Wave Background */}
      <AtmosphericBackground />

      {/* 1. TOP NAVBAR */}
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] dark:border-[#334155] bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-4 lg:px-4">
          {/* Logo */}
          <BrandLogo className="h-8 sm:h-9" />

          {/* Navigation Links */}
          <nav className="hidden items-center gap-4 text-sm font-semibold text-[#475569] dark:text-[#CBD5E1] md:flex">
            <Link href="/#features" className="transition-colors hover:text-[#7A38E5] dark:hover:text-[#C4B5FD]">
              Features
            </Link>
            <Link href="/#pricing" className="transition-colors hover:text-[#7A38E5] dark:hover:text-[#C4B5FD]">
              Pricing
            </Link>
            <Link href="/#for-schools" className="transition-colors hover:text-[#7A38E5] dark:hover:text-[#C4B5FD]">
              For Schools
            </Link>
            <Link href="/#contact" className="transition-colors hover:text-[#7A38E5] dark:hover:text-[#C4B5FD]">
              Support
            </Link>
          </nav>

          {/* Theme Toggle & Sign In CTA */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <ThemeToggle />
            <span className="hidden text-xs font-medium text-[#475569] dark:text-[#CBD5E1] sm:inline">
              Already have an account?
            </span>
            <Link href="/login">
              <Button
                variant="secondary"
                size="sm"
                className="rounded-[12px] text-xs font-bold"
              >
                Sign In
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* 2. MAIN LAYOUT GRID */}
      <main className="mx-auto max-w-7xl px-4 py-4 sm:px-4 lg:px-4">
        <div
          className={
            currentStep >= 4
              ? "mx-auto max-w-5xl"
              : "grid grid-cols-1 items-start gap-4 lg:grid-cols-12"
          }
        >
          {/* LEFT COLUMN: HERO (Only on Steps 1, 2, 3) */}
          {currentStep < 4 && (
            <div className="space-y-4 lg:col-span-3 lg:sticky lg:top-24 lg:self-start">
              <div>
                <h1 className="text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-4xl">
                  Register Your School
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1] font-medium">
                  Create your school&apos;s own independent workspace on our School
                  Management Platform.
                </p>
              </div>

              {/* Value Propositions on Desktop */}
              <div className="hidden lg:block space-y-4 pt-1">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD] ring-1 ring-[#E4D8FD] dark:ring-[#4C2C96] shadow-xs">
                    <CheckCircle2 className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Your own secure school workspace
                    </h3>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                      Manage students, staff, academics, fees and more
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD] ring-1 ring-[#E4D8FD] dark:ring-[#4C2C96] shadow-xs">
                    <Users className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Multi-user access for your team
                    </h3>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                      Admin, teachers and other staff with role-based access
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD] ring-1 ring-[#E4D8FD] dark:ring-[#4C2C96] shadow-xs">
                    <Zap className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Quick and easy setup
                    </h3>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                      Get started in minutes and configure your school in the onboarding
                      wizard
                    </p>
                  </div>
                </div>
              </div>

              {/* Visual Vector School Illustration */}
              <div className="hidden lg:block pt-2">
                <SchoolIllustration />
              </div>
            </div>
          )}

          {/* CENTER COLUMN: MAIN REGISTRATION FORM */}
          <div
            className={`space-y-4 ${
              currentStep >= 4 ? "w-full" : "lg:col-span-6"
            }`}
          >
            <div className="rounded-[20px] border border-[#D0D6F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 shadow-[0_12px_32px_rgba(15, 23, 42,0.09)] sm:p-4">
              {/* Stepper Header */}
              <div className="mb-4 sm:mb-4">
                <div
                  role="navigation"
                  aria-label="Registration progress"
                  className="relative grid grid-cols-5 items-start gap-1 sm:gap-2"
                >
                  {/* Connecting Track aligned to the exact center of the step circles */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-[10%] right-[10%] top-3.5 sm:top-4 z-0 h-0.5 -translate-y-1/2 rounded-full bg-[#E2E8F0] dark:bg-[#334155]"
                  >
                    <div
                      className="h-full rounded-full bg-[#7A38E5] transition-all duration-300"
                      style={{
                        width: `${((currentStep - 1) / 4) * 100}%`,
                      }}
                    />
                  </div>

                  {/* Step 1 */}
                  <div className="relative z-10 flex min-w-0 flex-col items-center px-0.5">
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      aria-label="Step 1: Institution Details"
                      aria-current={currentStep === 1 ? "step" : undefined}
                      className={`flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full text-[11px] sm:text-xs font-bold transition-all ${
                        currentStep === 1
                          ? "bg-[#7A38E5] text-white ring-4 ring-[#F6F2FF] dark:ring-[#7A38E5]/35"
                          : currentStep > 1
                            ? "bg-[#7A38E5] text-white ring-2 ring-white dark:ring-[#0F172A]"
                            : "bg-[#ECEEF7] dark:bg-[#232748] text-[#475569] dark:text-[#CBD5E1] ring-2 ring-white dark:ring-[#0F172A]"
                      }`}
                    >
                      {currentStep > 1 ? <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : "1"}
                    </button>
                    <span className="mt-1.5 w-full text-center text-[10px] sm:text-[11px] leading-tight font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      <span className="sm:hidden">School</span>
                      <span className="hidden sm:inline">Institution Details</span>
                    </span>
                  </div>

                  {/* Step 2 */}
                  <div className="relative z-10 flex min-w-0 flex-col items-center px-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!validateStep1()) goToStep(2);
                      }}
                      aria-label="Step 2: Administrator"
                      aria-current={currentStep === 2 ? "step" : undefined}
                      className={`flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full text-[11px] sm:text-xs font-bold transition-all ${
                        currentStep === 2
                          ? "bg-[#7A38E5] text-white ring-4 ring-[#F6F2FF] dark:ring-[#7A38E5]/35"
                          : currentStep > 2
                            ? "bg-[#7A38E5] text-white ring-2 ring-white dark:ring-[#0F172A]"
                            : "bg-[#ECEEF7] dark:bg-[#232748] text-[#475569] dark:text-[#CBD5E1] ring-2 ring-white dark:ring-[#0F172A]"
                      }`}
                    >
                      {currentStep > 2 ? <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : "2"}
                    </button>
                    <span
                      className={`mt-1.5 w-full text-center text-[10px] sm:text-[11px] leading-tight ${
                        currentStep >= 2
                          ? "font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                          : "font-semibold text-[#475569] dark:text-[#CBD5E1]"
                      }`}
                    >
                      <span className="sm:hidden">Admin</span>
                      <span className="hidden sm:inline">Administrator</span>
                    </span>
                  </div>

                  {/* Step 3 */}
                  <div className="relative z-10 flex min-w-0 flex-col items-center px-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!validateStep1() && !validateStep2()) goToStep(3);
                      }}
                      aria-label="Step 3: Verify & Confirm"
                      aria-current={currentStep === 3 ? "step" : undefined}
                      className={`flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full text-[11px] sm:text-xs font-bold transition-all ${
                        currentStep === 3
                          ? "bg-[#7A38E5] text-white ring-4 ring-[#F6F2FF] dark:ring-[#7A38E5]/35"
                          : currentStep > 3
                            ? "bg-[#7A38E5] text-white ring-2 ring-white dark:ring-[#0F172A]"
                            : "bg-[#ECEEF7] dark:bg-[#232748] text-[#475569] dark:text-[#CBD5E1] ring-2 ring-white dark:ring-[#0F172A]"
                      }`}
                    >
                      {currentStep > 3 ? <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : "3"}
                    </button>
                    <span
                      className={`mt-1.5 w-full text-center text-[10px] sm:text-[11px] leading-tight ${
                        currentStep >= 3
                          ? "font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                          : "font-semibold text-[#475569] dark:text-[#CBD5E1]"
                      }`}
                    >
                      <span className="sm:hidden">Verify</span>
                      <span className="hidden sm:inline">Verify & Confirm</span>
                    </span>
                  </div>

                  {/* Step 4: Select Plan */}
                  <div className="relative z-10 flex min-w-0 flex-col items-center px-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!validateStep1() && !validateStep2()) goToStep(4);
                      }}
                      aria-label="Step 4: Select Plan"
                      aria-current={currentStep === 4 ? "step" : undefined}
                      className={`flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full text-[11px] sm:text-xs font-bold transition-all ${
                        currentStep === 4
                          ? "bg-[#7A38E5] text-white ring-4 ring-[#F6F2FF] dark:ring-[#7A38E5]/35"
                          : currentStep > 4
                            ? "bg-[#7A38E5] text-white ring-2 ring-white dark:ring-[#0F172A]"
                            : "bg-[#ECEEF7] dark:bg-[#232748] text-[#475569] dark:text-[#CBD5E1] ring-2 ring-white dark:ring-[#0F172A]"
                      }`}
                    >
                      {currentStep > 4 ? <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : "4"}
                    </button>
                    <span
                      className={`mt-1.5 w-full text-center text-[10px] sm:text-[11px] leading-tight ${
                        currentStep >= 4
                          ? "font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                          : "font-semibold text-[#475569] dark:text-[#CBD5E1]"
                      }`}
                    >
                      <span className="sm:hidden">Plan</span>
                      <span className="hidden sm:inline">Select Plan</span>
                    </span>
                  </div>

                  {/* Step 5: Review & Create */}
                  <div className="relative z-10 flex min-w-0 flex-col items-center px-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!validateStep1() && !validateStep2()) goToStep(5);
                      }}
                      aria-label="Step 5: Review & Create"
                      aria-current={currentStep === 5 ? "step" : undefined}
                      className={`flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full text-[11px] sm:text-xs font-bold transition-all ${
                        currentStep === 5
                          ? "bg-[#7A38E5] text-white ring-4 ring-[#F6F2FF] dark:ring-[#7A38E5]/35"
                          : "bg-[#ECEEF7] dark:bg-[#232748] text-[#475569] dark:text-[#CBD5E1] ring-2 ring-white dark:ring-[#0F172A]"
                      }`}
                    >
                      5
                    </button>
                    <span
                      className={`mt-1.5 w-full text-center text-[10px] sm:text-[11px] leading-tight ${
                        currentStep === 5
                          ? "font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                          : "font-semibold text-[#475569] dark:text-[#CBD5E1]"
                      }`}
                    >
                      <span className="sm:hidden">Review</span>
                      <span className="hidden sm:inline">Review & Create</span>
                    </span>
                  </div>
                </div>

                {/* Compact Mobile Current-Step Pill */}
                <div className="mt-3 flex justify-center sm:hidden">
                  <span className="inline-flex items-center rounded-full border border-[#DDD4FC] dark:border-[#4C2C96] bg-[#F6F2FF] dark:bg-[#221B44] px-3 py-0.5 text-[11px] font-bold text-[#5A32E6] dark:text-[#C4B5FD]">
                    Step {currentStep} of 5 &middot;{" "}
                    {currentStep === 1
                      ? "Institution Details"
                      : currentStep === 2
                        ? "Administrator"
                        : currentStep === 3
                          ? "Verify & Confirm"
                          : currentStep === 4
                            ? "Select Plan"
                            : "Review & Create"}
                  </span>
                </div>
              </div>

              {/* Error Alert */}
              {errorMessage && (
                <div className="mb-4 rounded-xl border border-red-200 dark:border-rose-800/70 bg-red-50 dark:bg-red-950/45 p-3.5 text-xs font-medium text-red-700 dark:text-rose-300">
                  {errorMessage}
                </div>
              )}

              {/* Draft Alert */}
              {saveDraftMessage && (
                <div className="mb-4 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 p-3.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {saveDraftMessage}
                </div>
              )}

              {/* STEP FORM CONTENTS */}
                  {/* STEP 1: INSTITUTION DETAILS (Screenshot View) */}
                  {currentStep === 1 && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleStep1Next();
                      }}
                      className="space-y-4"
                    >
                      <div>
                        <h2 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                          Institution Details
                        </h2>
                        <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                          Tell us about your school or institution.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {/* School Name */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            School / Institution Name{" "}
                            <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Input
                            placeholder="e.g. Sunrise International School"
                            value={institution.name}
                            onChange={(e) =>
                              setInstitution({ ...institution, name: e.target.value })
                            }
                          />
                        </div>

                        {/* School Category */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            School Type / Category{" "}
                            <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Select
                            value={institution.category}
                            onChange={(e) =>
                              setInstitution({ ...institution, category: e.target.value })
                            }
                            options={SCHOOL_CATEGORIES.map((c) => ({
                              label: c,
                              value: c,
                            }))}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {/* Starter Class */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Starter Class (Lowest Class){" "}
                            <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Select
                            value={institution.starterClass}
                            onChange={(e) => {
                              const nextStarter = e.target.value as SchoolClassLevel;
                              const starterIdx = SCHOOL_CLASS_LEVELS.indexOf(nextStarter);
                              const highestIdx = SCHOOL_CLASS_LEVELS.indexOf(institution.highestClass);
                              setInstitution({
                                ...institution,
                                starterClass: nextStarter,
                                highestClass:
                                  highestIdx < starterIdx ? nextStarter : institution.highestClass,
                              });
                            }}
                            options={SCHOOL_CLASS_LEVELS.map((cls) => ({
                              label: cls,
                              value: cls,
                            }))}
                          />
                        </div>

                        {/* Highest Class */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Highest Class of Education{" "}
                            <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Select
                            value={institution.highestClass}
                            onChange={(e) =>
                              setInstitution({
                                ...institution,
                                highestClass: e.target.value as SchoolClassLevel,
                              })
                            }
                            options={SCHOOL_CLASS_LEVELS.filter(
                              (_, idx) =>
                                idx >= SCHOOL_CLASS_LEVELS.indexOf(institution.starterClass),
                            ).map((cls) => ({
                              label: cls,
                              value: cls,
                            }))}
                          />
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#475569] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#CBD5E1]">
                        Present Class Range:{" "}
                        <strong className="text-[#7A38E5] dark:text-[#38BDF8]">
                          {institution.starterClass} to {institution.highestClass}
                        </strong>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {/* Board / Affiliation */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Board / Affiliation
                          </Label>
                          <Select
                            value={institution.affiliationBoard}
                            onChange={(e) =>
                              setInstitution({
                                ...institution,
                                affiliationBoard: e.target.value,
                              })
                            }
                            options={AFFILIATION_BOARDS.map((b) => ({
                              label: b,
                              value: b,
                            }))}
                          />
                        </div>

                        {/* Contact Phone */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Contact Phone (School){" "}
                            <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <div className="flex rounded-[10px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] shadow-xs focus-within:border-[#7A38E5] dark:focus-within:border-[#1FA2FF] focus-within:ring-2 focus-within:ring-[#7A38E5]/20 transition-all">
                            <div className="border-r border-[#CBD5E1] dark:border-[#334155] bg-[#F7F9FC] dark:bg-[#171B38] px-2.5 py-1 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] rounded-l-[10px] shrink-0 flex items-center">
                              <CountryCodeSelect
                                id="register-school-country-code-select"
                                value={schoolCountryCode}
                                onChange={(c) => {
                                  setSchoolCountryCode(c.dialCode);
                                  const digits = institution.contactPhone.replace(/^\+\d+\s*/, "");
                                  setInstitution({
                                    ...institution,
                                    contactPhone: `${c.dialCode} ${digits}`.trim(),
                                  });
                                }}
                              />
                            </div>
                            <input
                              id="register-school-phone-input"
                              type="tel"
                              placeholder="98765 43210"
                              value={institution.contactPhone.replace(/^\+\d+\s*/, "")}
                              onChange={(e) => {
                                const cleaned = e.target.value.replace(/[^\d\s]/g, "");
                                setInstitution({
                                  ...institution,
                                  contactPhone: `${schoolCountryCode} ${cleaned}`.trim(),
                                });
                              }}
                              className="w-full rounded-r-[10px] bg-transparent px-3 py-2 text-xs font-semibold text-[#1E293B] dark:text-[#F8FAFC] placeholder:text-[#999BB2] dark:placeholder:text-[#7A81AC] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Government Registration & U-DISE Code */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="register-govt-reg-no"
                            className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                          >
                            Government Registration No{" "}
                            <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Input
                            id="register-govt-reg-no"
                            required
                            placeholder="e.g. REG/EDU/2024/004512"
                            maxLength={80}
                            value={institution.govtRegistrationNo}
                            onChange={(e) =>
                              setInstitution({
                                ...institution,
                                govtRegistrationNo: e.target.value,
                              })
                            }
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label
                            htmlFor="register-udise-code"
                            className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                          >
                            U-DISE Code (11 digits){" "}
                            <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Input
                            id="register-udise-code"
                            required
                            inputMode="numeric"
                            placeholder="e.g. 09100100101"
                            maxLength={11}
                            value={institution.udiseCode}
                            onChange={(e) =>
                              setInstitution({
                                ...institution,
                                udiseCode: e.target.value.replace(/\D/g, "").slice(0, 11),
                              })
                            }
                          />
                        </div>
                      </div>

                      {/* Official Website */}
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          Official Website (Optional)
                        </Label>
                        <div className="relative">
                          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#7A38E5] dark:text-[#C4B5FD]">
                            <Globe className="h-4 w-4" />
                          </span>
                          <Input
                            placeholder="https://www.sunriseis.edu.in"
                            value={institution.website}
                            onChange={(e) =>
                              setInstitution({ ...institution, website: e.target.value })
                            }
                            className="pl-4"
                          />
                        </div>
                      </div>

                      {/* Registered Address Header */}
                      <div className="pt-2">
                        <Label className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Registered Address{" "}
                          <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                        </Label>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Address Line <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Input
                            placeholder="123, Green Valley Road"
                            value={institution.addressLine}
                            onChange={(e) =>
                              setInstitution({
                                ...institution,
                                addressLine: e.target.value,
                              })
                            }
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Locality / Area{" "}
                            <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Input
                            placeholder="Sector 18"
                            value={institution.locality}
                            onChange={(e) =>
                              setInstitution({ ...institution, locality: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            City <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Input
                            placeholder="Noida"
                            value={institution.city}
                            onChange={(e) =>
                              setInstitution({ ...institution, city: e.target.value })
                            }
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            State <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Select
                            value={institution.state}
                            onChange={(e) =>
                              setInstitution({ ...institution, state: e.target.value })
                            }
                            options={INDIAN_STATES.map((s) => ({ label: s, value: s }))}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            PIN Code <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                          </Label>
                          <Input
                            placeholder="201301"
                            maxLength={6}
                            value={institution.pinCode}
                            onChange={(e) =>
                              setInstitution({ ...institution, pinCode: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      {/* Country */}
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          Country <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                        </Label>
                        <Select
                          value={institution.country}
                          onChange={(e) => {
                            const selectedName = e.target.value;
                            const matchedCountry = COUNTRIES.find((c) => c.name === selectedName);
                            if (matchedCountry) {
                              setSchoolCountryCode(matchedCountry.dialCode);
                              setAdminCountryCode(matchedCountry.dialCode);
                              const schoolDigits = institution.contactPhone.replace(/^\+\d+\s*/, "");
                              const adminDigits = admin.adminPhone.replace(/^\+\d+\s*/, "");
                              setInstitution({
                                ...institution,
                                country: selectedName,
                                contactPhone: `${matchedCountry.dialCode} ${schoolDigits}`.trim(),
                              });
                              setAdmin({
                                ...admin,
                                adminPhone: `${matchedCountry.dialCode} ${adminDigits}`.trim(),
                              });
                            } else {
                              setInstitution({ ...institution, country: selectedName });
                            }
                          }}
                          options={COUNTRIES.map((c) => ({
                            label: `${c.flag} ${c.name} (${c.dialCode})`,
                            value: c.name,
                          }))}
                        />
                      </div>

                      {/* School Logo */}
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            School Logo (Optional)
                          </Label>
                          <span
                            className="text-xs font-medium text-[#475569] dark:text-[#CBD5E1]"
                            title="Optional logo"
                          >
                            ⓘ
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                          {/* Logo Preview Card */}
                          <div className="relative flex h-24 w-28 flex-col items-center justify-center rounded-[14px] border border-[#CBD5E1] dark:border-[#334155] bg-[#F7F9FC] dark:bg-[#0B1222] p-2 text-center shadow-xs">
                            <button
                              type="button"
                              onClick={() =>
                                setInstitution({ ...institution, logoUrl: "" })
                              }
                              className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#0F172A] dark:bg-[#1E2248] text-white shadow-xs hover:bg-[#4666E5]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                            {institution.logoUrl ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={institution.logoUrl}
                                alt="Logo Preview"
                                className="h-16 w-16 object-contain"
                              />
                            ) : (
                              <div className="flex flex-col items-center">
                                <Building2 className="h-8 w-8 text-[#7A38E5] dark:text-[#C4B5FD]" />
                                <span className="mt-1 text-[9px] font-bold uppercase tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                                  {institution.name ? institution.name.slice(0, 12).toUpperCase() : "SCHOOL LOGO"}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Upload Logo CTA */}
                          <div className="space-y-1.5">
                            <label className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] border border-[#E4D8FD] dark:border-[#4B3D91] bg-[#F6F2FF] dark:bg-[#1D1538] px-4 py-2 text-xs font-bold text-[#4666E5] dark:text-[#C4B5FD] shadow-xs transition hover:bg-[#DDD2FE] dark:hover:bg-[#3A2D75]">
                              <Upload className="h-4 w-4" />
                              Upload Logo
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={handleLogoUpload}
                              />
                            </label>
                            <p className="text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                              PNG, JPG or WEBP • Max 2 MB • Recommended: 512 × 512 px
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Related Registration Documents */}
                      <div className="space-y-2.5 pt-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Related Registration Documents{" "}
                              <span className="font-medium text-[#64748B] dark:text-[#94A3B8]">
                                (Optional)
                              </span>
                            </Label>
                            <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                              Upload Government Registration certificate, U-DISE certificate, or board affiliation proof (PDF, JPG, PNG, WEBP • Max 5 MB).
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-[14px] border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 dark:border-[#334155] dark:bg-[#0B1222]">
                          <div className="flex-1">
                            <Select
                              aria-label="Registration Document Type"
                              value={selectedDocType}
                              onChange={(e) =>
                                setSelectedDocType(e.target.value as RegistrationDocumentType)
                              }
                              options={REG_DOC_TYPE_OPTIONS}
                            />
                          </div>

                          <label
                            className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-[#E4D8FD] dark:border-[#4B3D91] bg-[#F6F2FF] dark:bg-[#1D1538] px-4 py-2.5 text-xs font-bold text-[#4666E5] dark:text-[#C4B5FD] shadow-xs transition hover:bg-[#DDD2FE] dark:hover:bg-[#3A2D75] ${
                              isUploadingRegDoc ? "opacity-60 pointer-events-none" : ""
                            }`}
                          >
                            {isUploadingRegDoc ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Upload className="h-4 w-4" />
                            )}
                            <span>
                              {isUploadingRegDoc ? "Uploading..." : "Upload Document"}
                            </span>
                            <input
                              type="file"
                              aria-label="Upload Registration Document"
                              accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                              className="hidden"
                              disabled={isUploadingRegDoc}
                              onChange={handleRegistrationDocUpload}
                            />
                          </label>
                        </div>

                        {institution.registrationDocuments.length > 0 && (
                          <ul className="space-y-2">
                            {institution.registrationDocuments.map((doc) => {
                              const kb = Math.max(1, Math.round(doc.sizeBytes / 1024));
                              const sizeText =
                                kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
                              return (
                                <li
                                  key={doc.storageKey}
                                  className="flex items-center justify-between gap-3 rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs dark:border-[#334155] dark:bg-[#171B38]"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                                      <FileText className="h-4 w-4" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-bold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                                        {doc.documentLabel}
                                      </p>
                                      <p className="text-[11px] font-medium text-[#475569] truncate dark:text-[#CBD5E1]">
                                        {doc.fileName} &middot; {sizeText}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    aria-label={`Remove ${doc.fileName}`}
                                    onClick={() => handleRemoveRegDoc(doc.storageKey)}
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E2E6F5] text-[#475569] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 cursor-pointer dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>

                      {/* Form Actions */}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-4 border-t border-[#E2E8F0] dark:border-[#334155]">
                        <Button
                          id="continue-to-admin-btn"
                          type="submit"
                          variant="gradient"
                          className="w-full sm:w-auto order-1 sm:order-2 rounded-[12px] px-4 py-2.5 text-xs font-bold shadow-md"
                        >
                          Continue to Administrator &rarr;
                        </Button>

                        <Button
                          type="button"
                          variant="secondary"
                          onClick={handleSaveDraft}
                          className="w-full sm:w-auto order-2 sm:order-1 rounded-[12px] px-4 py-2.5 text-xs font-bold shadow-xs"
                        >
                          Save & Continue Later
                        </Button>
                      </div>
                    </form>
                  )}

                  {/* STEP 2: ADMINISTRATOR DETAILS (Screenshot View) */}
                  {currentStep === 2 && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleStep2Next();
                      }}
                      className="space-y-4"
                    >
                      <div>
                        <h2 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                          Administrator Details
                        </h2>
                        <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                          Provide details of the main administrator who will manage this
                          school account.
                        </p>
                      </div>

                      <div className="space-y-4">
                        {/* Row 1: Full Name & Designation */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Administrator Full Name{" "}
                              <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                            </Label>
                            <div className="relative">
                              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#7A38E5] dark:text-[#C4B5FD]">
                                <User className="h-4 w-4" />
                              </span>
                              <Input
                                placeholder="e.g. Rohan Mehta"
                                value={admin.adminName}
                                onChange={(e) =>
                                  setAdmin({ ...admin, adminName: e.target.value })
                                }
                                className="pl-4"
                              />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Designation / Role{" "}
                              <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                            </Label>
                            <div className="relative">
                              <span className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3 text-[#7A38E5] dark:text-[#C4B5FD]">
                                <Briefcase className="h-4 w-4" />
                              </span>
                              <Select
                                value={admin.designation}
                                onChange={(e) =>
                                  setAdmin({ ...admin, designation: e.target.value })
                                }
                                options={DESIGNATION_ROLES.map((r) => ({
                                  label: r,
                                  value: r,
                                }))}
                                className="pl-4"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Row 2: Mobile Number & Email Address */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Mobile Number{" "}
                              <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                            </Label>
                            <div className="flex rounded-[10px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] shadow-xs focus-within:border-[#7A38E5] dark:focus-within:border-[#1FA2FF] focus-within:ring-2 focus-within:ring-[#7A38E5]/20 transition-all">
                              <div className="border-r border-[#CBD5E1] dark:border-[#334155] bg-[#F7F9FC] dark:bg-[#171B38] px-2.5 py-1 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] rounded-l-[10px] shrink-0 flex items-center">
                                <CountryCodeSelect
                                  id="register-admin-country-code-select"
                                  value={adminCountryCode}
                                  onChange={(c) => {
                                    setAdminCountryCode(c.dialCode);
                                    const digits = admin.adminPhone.replace(/^\+\d+\s*/, "");
                                    handlePhoneChange(`${c.dialCode} ${digits}`.trim());
                                  }}
                                />
                              </div>
                              <input
                                id="register-admin-phone-input"
                                type="tel"
                                placeholder="98765 43210"
                                value={admin.adminPhone.replace(/^\+\d+\s*/, "")}
                                onChange={(e) => {
                                  const cleaned = e.target.value.replace(/[^\d\s]/g, "");
                                  handlePhoneChange(`${adminCountryCode} ${cleaned}`.trim());
                                }}
                                className="w-full rounded-r-[10px] bg-transparent px-3 py-2 text-xs font-semibold text-[#1E293B] dark:text-[#F8FAFC] placeholder:text-[#999BB2] dark:placeholder:text-[#7A81AC] focus:outline-none"
                              />
                            </div>
                            <p className="flex items-center gap-1.5 pt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                              <Info className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#C4B5FD]" />
                              Mobile verification with OTP is required in the next step.
                            </p>
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Email Address <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                            </Label>
                            <div className="relative">
                              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#7A38E5] dark:text-[#C4B5FD]">
                                <Mail className="h-4 w-4" />
                              </span>
                              <Input
                                id="admin-email"
                                name="adminEmail"
                                autoComplete="username email"
                                type="email"
                                placeholder="principal@sunriseis.edu.in"
                                value={admin.adminEmail}
                                onChange={(e) => handleEmailChange(e.target.value)}
                                className="pl-4"
                              />
                            </div>
                            <p className="flex items-center gap-1.5 pt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                              <Info className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#C4B5FD]" />
                              Email verification with OTP is required in the next step.
                            </p>
                          </div>
                        </div>

                        {/* Notice Card: Account Access */}
                        <div className="flex items-start gap-3 rounded-[14px] border border-[#DCD3FC] dark:border-[#4C2C96] bg-[#F6F2FF] dark:bg-[#221B44] p-4 text-[#1E293B] dark:text-[#F8FAFC]">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD] ring-1 ring-[#D8CBF9] dark:ring-[#4C2C96]">
                            <Lock className="h-4 w-4" />
                          </div>
                          <div>
                            <h4 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Account Access
                            </h4>
                            <p className="mt-0.5 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                              Use your verified mobile number to sign in. You&apos;ll
                              receive an OTP at login.
                            </p>
                          </div>
                        </div>

                        {/* Set a Password (Optional) */}
                        <div className="pt-2 space-y-3">
                          <div>
                            <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Set a Password (Optional)
                            </h3>
                            <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                              Add a password if your institution prefers password-based
                              login in addition to mobile OTP.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                Password
                              </Label>
                              <div className="relative">
                                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#7A38E5] dark:text-[#C4B5FD]">
                                  <Lock className="h-4 w-4" />
                                </span>
                                <Input
                                  id="admin-password"
                                  name="adminPassword"
                                  autoComplete="new-password"
                                  type={showPassword ? "text" : "password"}
                                  placeholder="••••••••"
                                  value={admin.password}
                                  onChange={(e) =>
                                    setAdmin({ ...admin, password: e.target.value })
                                  }
                                  className="pl-4 pr-4"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPassword(!showPassword)}
                                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-[#666987] dark:text-[#AEB4D8] hover:text-[#0F172A] dark:hover:text-white"
                                  tabIndex={-1}
                                  aria-label={
                                    showPassword ? "Hide password" : "Show password"
                                  }
                                >
                                  {showPassword ? (
                                    <EyeOff className="h-4 w-4" />
                                  ) : (
                                    <Eye className="h-4 w-4" />
                                  )}
                                </button>
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                Confirm Password
                              </Label>
                              <div className="relative">
                                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#7A38E5] dark:text-[#C4B5FD]">
                                  <Lock className="h-4 w-4" />
                                </span>
                                <Input
                                  id="admin-confirm-password"
                                  name="adminConfirmPassword"
                                  autoComplete="new-password"
                                  type={showConfirmPassword ? "text" : "password"}
                                  placeholder="••••••••"
                                  value={admin.confirmPassword}
                                  onChange={(e) =>
                                    setAdmin({
                                      ...admin,
                                      confirmPassword: e.target.value,
                                    })
                                  }
                                  className="pl-4 pr-4"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowConfirmPassword(!showConfirmPassword)
                                  }
                                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-[#666987] dark:text-[#AEB4D8] hover:text-[#0F172A] dark:hover:text-white"
                                  tabIndex={-1}
                                  aria-label={
                                    showConfirmPassword
                                      ? "Hide confirm password"
                                      : "Show confirm password"
                                  }
                                >
                                  {showConfirmPassword ? (
                                    <EyeOff className="h-4 w-4" />
                                  ) : (
                                    <Eye className="h-4 w-4" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Password Criteria Checklist */}
                          <div className="mt-2 space-y-1 text-[11px] font-semibold text-[#15803D] dark:text-[#4ADE80]">
                            <div className="flex items-center gap-1.5">
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D] dark:text-[#4ADE80]" />
                              <span>At least 8 characters</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D] dark:text-[#4ADE80]" />
                              <span>Include a letter and a number</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#15803D] dark:text-[#4ADE80]" />
                              <span>Use a strong, unique password</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Step 2 Actions */}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-4 border-t border-[#E2E8F0] dark:border-[#334155]">
                        <Button
                          id="continue-to-verify-mobile-btn"
                          type="submit"
                          variant="gradient"
                          disabled={isSendingMobileOtp || isSendingEmailOtp}
                          className="w-full sm:w-auto order-1 sm:order-2 rounded-[12px] px-4 py-2.5 text-xs font-bold shadow-md"
                        >
                          {isSendingMobileOtp || isSendingEmailOtp ? (
                            <>
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />{" "}
                              Sending Verification Codes...
                            </>
                          ) : (
                            <>Continue to Verification &rarr;</>
                          )}
                        </Button>

                        <Button
                          id="back-to-step1-btn"
                          type="button"
                          variant="secondary"
                          onClick={() => goToStep(1)}
                          className="w-full sm:w-auto order-2 sm:order-1 rounded-[12px] px-4 py-2.5 text-xs font-bold shadow-xs"
                        >
                          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back
                        </Button>
                      </div>
                    </form>
                  )}

                  {/* STEP 3: DUAL OTP VERIFICATION (Mobile + Email Required) */}
                  {currentStep === 3 && (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                          Verify & Confirm
                        </h2>
                        <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                          Verify both your mobile number and email address to activate your school account. Both verification steps are required.
                        </p>
                      </div>

                      {/* CARD 1: MOBILE NUMBER OTP VERIFICATION */}
                      <div className="rounded-[14px] sm:rounded-[16px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 sm:p-4 shadow-xs space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD]">
                              <Smartphone className="h-5 w-5" />
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                Verify Mobile Number
                              </h3>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#475569] dark:text-[#CBD5E1]">
                                <span>
                                  {mobileOtpSent
                                    ? "Enter the 6-digit OTP sent via SMS to"
                                    : "Click Send OTP to receive code at"}
                                </span>
                                <strong className="text-[#0F172A] dark:text-[#F8FAFC] break-all">{admin.adminPhone}</strong>
                                {!mobileVerified && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInlineNewPhone(admin.adminPhone);
                                      setIsChangingPhoneInStep3(!isChangingPhoneInStep3);
                                    }}
                                    className="inline-flex items-center gap-1 font-bold text-[#7A38E5] dark:text-[#C4B5FD] hover:underline ml-1"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    <span>{isChangingPhoneInStep3 ? "Cancel" : "Change"}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                            {mobileVerified ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] dark:bg-[#0F2C24] px-3 py-1 text-xs font-bold text-[#15803D] dark:text-[#4ADE80]">
                                <Check className="h-3.5 w-3.5 stroke-[3]" />
                                <span>Verified</span>
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#F6F2FF] dark:bg-[#1D1538] px-2.5 py-0.5 text-xs font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                                Required
                              </span>
                            )}
                          </div>
                        </div>

                        {mobileVerified ? (
                          <div className="rounded-[12px] bg-[#F0FDF4] dark:bg-[#0E261F] border border-[#BBF7D0] dark:border-[#1B5742] p-3 sm:p-3.5 space-y-2.5 text-xs">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                              <span className="flex items-center gap-2 font-semibold text-[#15803D] dark:text-[#4ADE80]">
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                                <span className="break-all">Mobile number {admin.adminPhone} verified successfully.</span>
                              </span>
                              <div className="flex items-center gap-3 shrink-0 pt-1 sm:pt-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInlineNewPhone(admin.adminPhone);
                                    setIsChangingPhoneInStep3(!isChangingPhoneInStep3);
                                  }}
                                  className="font-bold text-[#7A38E5] dark:text-[#C4B5FD] hover:underline"
                                >
                                  {isChangingPhoneInStep3 ? "Cancel" : "Change Mobile"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => goToStep(2)}
                                  className="text-[11px] font-semibold text-[#6B7280] dark:text-[#A5ACD2] hover:underline"
                                >
                                  Edit in Step 2
                                </button>
                              </div>
                            </div>
                            {isChangingPhoneInStep3 && (
                              <div className="pt-2 border-t border-[#BBF7D0] dark:border-[#1B5742] flex flex-col sm:flex-row sm:items-center gap-2">
                                <input
                                  type="tel"
                                  value={inlineNewPhone}
                                  onChange={(e) => setInlineNewPhone(e.target.value)}
                                  placeholder="+91 9876543210"
                                  className="h-9 w-full sm:w-auto sm:min-w-[200px] flex-1 rounded-[8px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:outline-none"
                                />
                                <Button
                                  type="button"
                                  variant="gradient"
                                  size="sm"
                                  onClick={handleApplyNewPhoneInStep3}
                                  className="w-full sm:w-auto justify-center rounded-[8px] text-xs font-bold"
                                >
                                  Update & Verify
                                </Button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-3.5">
                            {/* Inline Change Number for Unverified State */}
                            {isChangingPhoneInStep3 && (
                              <div className="rounded-[10px] bg-[#F8F9FE] dark:bg-[#171B38] border border-[#CBD5E1] dark:border-[#334155] p-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                                <input
                                  type="tel"
                                  value={inlineNewPhone}
                                  onChange={(e) => setInlineNewPhone(e.target.value)}
                                  placeholder="+91 9876543210"
                                  className="h-9 w-full sm:w-auto sm:min-w-[200px] flex-1 rounded-[8px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:outline-none"
                                />
                                <div className="flex items-center gap-2">
                                  <Button
                                    type="button"
                                    variant="gradient"
                                    size="sm"
                                    onClick={handleApplyNewPhoneInStep3}
                                    className="w-full sm:w-auto justify-center rounded-[8px] text-xs font-bold"
                                  >
                                    Update & Send OTP
                                  </Button>
                                  <button
                                    type="button"
                                    onClick={() => setIsChangingPhoneInStep3(false)}
                                    className="px-2.5 py-1 text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* 6 Digit Inputs & Actions */}
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 max-w-[320px]">
                                {mobileOtp.map((digit, idx) => (
                                  <input
                                    key={idx}
                                    id={`mobile-otp-${idx}`}
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete={idx === 0 ? "one-time-code" : "off"}
                                    maxLength={idx === 0 ? 6 : 1}
                                    value={digit}
                                    onChange={(e) => {
                                      const val = e.target.value.replace(/\D/g, "");
                                      if (val.length === 6 || (val.length > 1 && !digit)) {
                                        const updated = [...mobileOtp];
                                        for (let i = 0; i < 6 - idx && i < val.length; i++) {
                                          updated[idx + i] = val[i] ?? "";
                                        }
                                        setMobileOtp(updated);
                                        const nextIdx = Math.min(idx + val.length, 5);
                                        document.getElementById(`mobile-otp-${nextIdx}`)?.focus();
                                        return;
                                      }
                                      const updated = [...mobileOtp];
                                      const nextChar = digit && val.length > 1 ? val.slice(-1) : val.slice(-1);
                                      updated[idx] = nextChar;
                                      setMobileOtp(updated);
                                      if (nextChar && idx < 5) {
                                        document.getElementById(`mobile-otp-${idx + 1}`)?.focus();
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Backspace" && !mobileOtp[idx] && idx > 0) {
                                        document.getElementById(`mobile-otp-${idx - 1}`)?.focus();
                                      }
                                    }}
                                    onPaste={(e) => {
                                      e.preventDefault();
                                      const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                                      if (pasted) {
                                        const updated = [...mobileOtp];
                                        for (let i = 0; i < 6; i++) {
                                          updated[i] = pasted[i] || "";
                                        }
                                        setMobileOtp(updated);
                                        const nextIdx = Math.min(pasted.length, 5);
                                        document.getElementById(`mobile-otp-${nextIdx}`)?.focus();
                                      }
                                    }}
                                    className="h-11 w-10 sm:h-12 sm:w-11 flex-1 min-w-0 max-w-[48px] rounded-[10px] border border-[#CBD5E1] dark:border-[#334155] text-center text-lg font-black text-[#0F172A] dark:text-[#F8FAFC] shadow-xs focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 transition-all"
                                  />
                                ))}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                {/* Verify Action */}
                                <Button
                                  type="button"
                                  variant="gradient"
                                  onClick={handleVerifyMobileOtp}
                                  disabled={isVerifyingMobileOtp || mobileOtp.join("").length !== 6}
                                  className="w-full sm:w-auto justify-center rounded-[10px] px-4 py-2.5 text-xs font-bold shadow-xs flex items-center gap-1.5 flex-1 sm:flex-initial min-w-[150px]"
                                >
                                  {isVerifyingMobileOtp ? (
                                    <>
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Verifying...
                                    </>
                                  ) : (
                                    <>
                                      <ShieldCheck className="h-3.5 w-3.5" /> Verify Mobile OTP
                                    </>
                                  )}
                                </Button>

                                {/* Resend Action Button */}
                                <button
                                  type="button"
                                  onClick={() => handleSendMobileOtp()}
                                  disabled={isSendingMobileOtp || mobileResendTimer > 0}
                                  className="w-full sm:w-auto justify-center inline-flex items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3.5 py-2.5 text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F8F9FE] dark:hover:bg-[#1E2248] hover:border-[#B4BBE2] dark:hover:border-[#4B538F] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed transition-all flex-1 sm:flex-initial min-w-[130px]"
                                >
                                  {isSendingMobileOtp ? (
                                    <>
                                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7A38E5] dark:text-[#C4B5FD]" />
                                      <span>Sending code...</span>
                                    </>
                                  ) : mobileResendTimer > 0 ? (
                                    <>
                                      <Clock className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" />
                                      <span>Resend in {mobileResendTimer}s</span>
                                    </>
                                  ) : (
                                    <>
                                      <Send className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" />
                                      <span>Resend Code</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            {/* Notifications / Errors */}
                            {mobileOtpError && (
                              <p className="text-xs font-semibold text-red-600 dark:text-rose-400 flex items-center gap-1.5 break-words">
                                <Info className="h-3.5 w-3.5 shrink-0" />
                                <span>{mobileOtpError}</span>
                              </p>
                            )}
                            {mobileOtpSuccess && (
                              <p className="text-xs font-semibold text-green-600 dark:text-[#4ADE80] flex items-center gap-1.5 break-words">
                                <Check className="h-3.5 w-3.5 shrink-0" />
                                <span>{mobileOtpSuccess}</span>
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* CARD 2: EMAIL ADDRESS OTP VERIFICATION */}
                      <div className="rounded-[14px] sm:rounded-[16px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 sm:p-4 shadow-xs space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#EFFAFF] dark:bg-[#0A2236] text-[#1FA2FF] dark:text-[#29D8F5]">
                              <Mail className="h-5 w-5" />
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                Verify Email Address
                              </h3>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#475569] dark:text-[#CBD5E1]">
                                <span>
                                  {emailOtpSent
                                    ? "Enter the 6-digit verification code sent to"
                                    : "Click Send OTP to receive code at"}
                                </span>
                                <strong className="text-[#0F172A] dark:text-[#F8FAFC] break-all">{admin.adminEmail}</strong>
                                {!emailVerified && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInlineNewEmail(admin.adminEmail);
                                      setIsChangingEmailInStep3(!isChangingEmailInStep3);
                                    }}
                                    className="inline-flex items-center gap-1 font-bold text-[#7A38E5] dark:text-[#C4B5FD] hover:underline ml-1"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    <span>{isChangingEmailInStep3 ? "Cancel" : "Change"}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                            {emailVerified ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] dark:bg-[#0F2C24] px-3 py-1 text-xs font-bold text-[#15803D] dark:text-[#4ADE80]">
                                <Check className="h-3.5 w-3.5 stroke-[3]" />
                                <span>Verified</span>
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#F6F2FF] dark:bg-[#1D1538] px-2.5 py-0.5 text-xs font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                                Required
                              </span>
                            )}
                          </div>
                        </div>

                        {emailVerified ? (
                          <div className="rounded-[12px] bg-[#F0FDF4] dark:bg-[#0E261F] border border-[#BBF7D0] dark:border-[#1B5742] p-3 sm:p-3.5 space-y-2.5 text-xs">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                              <span className="flex items-center gap-2 font-semibold text-[#15803D] dark:text-[#4ADE80]">
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                                <span className="break-all">Email address {admin.adminEmail} verified successfully.</span>
                              </span>
                              <div className="flex items-center gap-3 shrink-0 pt-1 sm:pt-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInlineNewEmail(admin.adminEmail);
                                    setIsChangingEmailInStep3(!isChangingEmailInStep3);
                                  }}
                                  className="font-bold text-[#7A38E5] dark:text-[#C4B5FD] hover:underline"
                                >
                                  {isChangingEmailInStep3 ? "Cancel" : "Change Email"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => goToStep(2)}
                                  className="text-[11px] font-semibold text-[#6B7280] dark:text-[#A5ACD2] hover:underline"
                                >
                                  Edit in Step 2
                                </button>
                              </div>
                            </div>
                            {isChangingEmailInStep3 && (
                              <div className="pt-2 border-t border-[#BBF7D0] dark:border-[#1B5742] flex flex-col sm:flex-row sm:items-center gap-2">
                                <input
                                  type="email"
                                  value={inlineNewEmail}
                                  onChange={(e) => setInlineNewEmail(e.target.value)}
                                  placeholder="new.email@school.com"
                                  className="h-9 w-full sm:w-auto sm:min-w-[220px] flex-1 rounded-[8px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:outline-none"
                                />
                                <Button
                                  type="button"
                                  variant="gradient"
                                  size="sm"
                                  onClick={handleApplyNewEmailInStep3}
                                  className="w-full sm:w-auto justify-center rounded-[8px] text-xs font-bold"
                                >
                                  Update & Verify
                                </Button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-3.5">
                            {/* Inline Change Email for Unverified State */}
                            {isChangingEmailInStep3 && (
                              <div className="rounded-[10px] bg-[#F8F9FE] dark:bg-[#171B38] border border-[#CBD5E1] dark:border-[#334155] p-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                                <input
                                  type="email"
                                  value={inlineNewEmail}
                                  onChange={(e) => setInlineNewEmail(e.target.value)}
                                  placeholder="new.email@school.com"
                                  className="h-9 w-full sm:w-auto sm:min-w-[220px] flex-1 rounded-[8px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:outline-none"
                                />
                                <div className="flex items-center gap-2">
                                  <Button
                                    type="button"
                                    variant="gradient"
                                    size="sm"
                                    onClick={handleApplyNewEmailInStep3}
                                    className="w-full sm:w-auto justify-center rounded-[8px] text-xs font-bold"
                                  >
                                    Update & Send OTP
                                  </Button>
                                  <button
                                    type="button"
                                    onClick={() => setIsChangingEmailInStep3(false)}
                                    className="px-2.5 py-1 text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* 6 Digit Inputs & Actions */}
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 max-w-[320px]">
                                {emailOtp.map((digit, idx) => (
                                  <input
                                    key={idx}
                                    id={`email-otp-${idx}`}
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete={idx === 0 ? "one-time-code" : "off"}
                                    maxLength={idx === 0 ? 6 : 1}
                                    value={digit}
                                    onChange={(e) => {
                                      const val = e.target.value.replace(/\D/g, "");
                                      if (val.length === 6 || (val.length > 1 && !digit)) {
                                        const updated = [...emailOtp];
                                        for (let i = 0; i < 6 - idx && i < val.length; i++) {
                                          updated[idx + i] = val[i] ?? "";
                                        }
                                        setEmailOtp(updated);
                                        const nextIdx = Math.min(idx + val.length, 5);
                                        document.getElementById(`email-otp-${nextIdx}`)?.focus();
                                        return;
                                      }
                                      const updated = [...emailOtp];
                                      const nextChar = digit && val.length > 1 ? val.slice(-1) : val.slice(-1);
                                      updated[idx] = nextChar;
                                      setEmailOtp(updated);
                                      if (nextChar && idx < 5) {
                                        document.getElementById(`email-otp-${idx + 1}`)?.focus();
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Backspace" && !emailOtp[idx] && idx > 0) {
                                        document.getElementById(`email-otp-${idx - 1}`)?.focus();
                                      }
                                    }}
                                    onPaste={(e) => {
                                      e.preventDefault();
                                      const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                                      if (pasted) {
                                        const updated = [...emailOtp];
                                        for (let i = 0; i < 6; i++) {
                                          updated[i] = pasted[i] || "";
                                        }
                                        setEmailOtp(updated);
                                        const nextIdx = Math.min(pasted.length, 5);
                                        document.getElementById(`email-otp-${nextIdx}`)?.focus();
                                      }
                                    }}
                                    className="h-11 w-10 sm:h-12 sm:w-11 flex-1 min-w-0 max-w-[48px] rounded-[10px] border border-[#CBD5E1] dark:border-[#334155] text-center text-lg font-black text-[#0F172A] dark:text-[#F8FAFC] shadow-xs focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 transition-all"
                                  />
                                ))}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                {/* Verify Action */}
                                <Button
                                  type="button"
                                  variant="gradient"
                                  onClick={handleVerifyEmailOtp}
                                  disabled={isVerifyingEmailOtp || emailOtp.join("").length !== 6}
                                  className="w-full sm:w-auto justify-center rounded-[10px] px-4 py-2.5 text-xs font-bold shadow-xs flex items-center gap-1.5 flex-1 sm:flex-initial min-w-[150px]"
                                >
                                  {isVerifyingEmailOtp ? (
                                    <>
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Verifying...
                                    </>
                                  ) : (
                                    <>
                                      <ShieldCheck className="h-3.5 w-3.5" /> Verify Email OTP
                                    </>
                                  )}
                                </Button>

                                {/* Resend Action Button */}
                                <button
                                  type="button"
                                  onClick={() => handleSendEmailOtp()}
                                  disabled={isSendingEmailOtp || emailResendTimer > 0}
                                  className="w-full sm:w-auto justify-center inline-flex items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3.5 py-2.5 text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F8F9FE] dark:hover:bg-[#1E2248] hover:border-[#B4BBE2] dark:hover:border-[#4B538F] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed transition-all flex-1 sm:flex-initial min-w-[130px]"
                                >
                                  {isSendingEmailOtp ? (
                                    <>
                                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7A38E5] dark:text-[#C4B5FD]" />
                                      <span>Sending code...</span>
                                    </>
                                  ) : emailResendTimer > 0 ? (
                                    <>
                                      <Clock className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" />
                                      <span>Resend in {emailResendTimer}s</span>
                                    </>
                                  ) : (
                                    <>
                                      <Send className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" />
                                      <span>Resend Code</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            {/* Notifications / Errors */}
                            {emailOtpError && (
                              <p className="text-xs font-semibold text-red-600 dark:text-rose-400 flex items-center gap-1.5 break-words">
                                <Info className="h-3.5 w-3.5 shrink-0" />
                                <span>{emailOtpError}</span>
                              </p>
                            )}
                            {emailOtpSuccess && (
                              <p className="text-xs font-semibold text-green-600 dark:text-[#4ADE80] flex items-center gap-1.5 break-words">
                                <Check className="h-3.5 w-3.5 shrink-0" />
                                <span>{emailOtpSuccess}</span>
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Overall Verification Status Banner */}
                      <div
                        className={`flex items-start gap-3 rounded-[14px] border p-4 ${
                          mobileVerified && emailVerified
                            ? "border-[#BBF7D0] dark:border-[#1B5742] bg-[#F0FDF4] dark:bg-[#0E261F] text-[#166534] dark:text-[#86EFAC]"
                            : "border-[#CBEBFA] dark:border-[#164E63] bg-[#EFFAFF] dark:bg-[#11203B] text-[#0369A1] dark:text-[#29D8F5]"
                        }`}
                      >
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px]">
                          {mobileVerified && emailVerified ? (
                            <CheckCircle2 className="h-5 w-5 text-[#16A34A] dark:text-[#4ADE80]" />
                          ) : (
                            <Shield className="h-5 w-5 text-[#1FA2FF] dark:text-[#29D8F5]" />
                          )}
                        </div>
                        <div>
                          <h4 className="text-xs font-bold">
                            {mobileVerified && emailVerified
                              ? "Identity verification complete!"
                              : "Dual-Verification Requirement"}
                          </h4>
                          <p className="mt-0.5 text-xs font-medium opacity-90">
                            {mobileVerified && emailVerified
                              ? "Both your mobile number and email address have been verified. You may now continue to select your plan."
                              : "To safeguard student and school records, both mobile (+91) and email verifications are mandatory before creating your school account."}
                          </p>
                        </div>
                      </div>

                      {/* Step 3 Actions */}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-4 border-t border-[#E2E8F0] dark:border-[#334155]">
                        <Button
                          id="continue-to-plan-btn"
                          type="button"
                          variant="gradient"
                          onClick={handleStep3Next}
                          disabled={!mobileVerified || !emailVerified}
                          className="w-full sm:w-auto order-1 sm:order-2 rounded-[12px] px-4 py-2.5 text-xs font-bold shadow-md disabled:opacity-50"
                        >
                          Next: Select Plan &rarr;
                        </Button>

                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => goToStep(2)}
                          className="w-full sm:w-auto order-2 sm:order-1 rounded-[12px] px-4 py-2.5 text-xs font-bold shadow-xs"
                        >
                          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* STEP 4: SELECT PLAN (Pricing Page) */}
                  {currentStep === 4 && (
                    <div className="space-y-4">
                      {/* Header & Billing Toggle */}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex items-center gap-3 flex-wrap">
                            <h2 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-2xl">
                              Select a Plan for Your School
                            </h2>
                            <button
                              type="button"
                              onClick={handleSkipPlan}
                              className="text-xs font-bold text-[#7A38E5] dark:text-[#C4B5FD] hover:text-[#4666E5] dark:hover:text-[#C4B5FD] hover:underline"
                            >
                              Skip later &rarr;
                            </button>
                          </div>
                          <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#CBD5E1] sm:text-sm">
                            Choose the plan that best fits your school&apos;s size and needs.
                            You can upgrade anytime.
                          </p>
                        </div>

                        {/* Toggle Monthly / Yearly */}
                        <div className="inline-flex items-center self-start sm:self-auto rounded-full bg-[#F1F3F9] dark:bg-[#1B1F40] p-1 border border-[#E2E8F0] dark:border-[#334155]">
                          <button
                            type="button"
                            onClick={() => setBillingCycle("monthly")}
                            className={`rounded-full px-3.5 py-1 text-xs font-bold transition-all ${
                              billingCycle === "monthly"
                                ? "bg-[#7A38E5] text-white shadow-xs"
                                : "text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white"
                            }`}
                          >
                            Monthly
                          </button>
                          <button
                            type="button"
                            onClick={() => setBillingCycle("yearly")}
                            className={`rounded-full px-3.5 py-1 text-xs font-bold transition-all flex items-center gap-1.5 ${
                              billingCycle === "yearly"
                                ? "bg-[#7A38E5] text-white shadow-xs"
                                : "text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white"
                            }`}
                          >
                            <span>Yearly</span>
                            <span className="rounded-full bg-[#DCFCE7] dark:bg-[#0F2C24] px-2 py-0.5 text-[10px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                              Save up to {planSettings.yearlyDiscountPercent}%
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Dynamic Pricing Cards Grid */}
                      <div
                        className={`grid grid-cols-1 gap-4 lg:gap-4 items-stretch pt-2 ${
                          livePlans.length >= 4
                            ? "md:grid-cols-2 xl:grid-cols-4"
                            : "md:grid-cols-3"
                        }`}
                      >
                        {livePlans.map((plan) => {
                          const isSelected = selectedPlan === plan.id;
                          const monthlyEquiv =
                            billingCycle === "yearly"
                              ? Math.round(plan.yearlyPaise / 12)
                              : plan.monthlyPaise;
                          return (
                            <div
                              key={plan.id}
                              onClick={() => setSelectedPlan(plan.id)}
                              className={`relative rounded-[20px] bg-white dark:bg-[#0F172A] p-4 flex flex-col justify-between cursor-pointer transition-all duration-200 ${
                                isSelected
                                  ? "border-[3.5px] border-[#7A38E5] dark:border-[#1FA2FF] shadow-[0_16px_36px_rgba(122, 56, 229,0.16)] ring-4 ring-[#F6F2FF] dark:ring-[#7A38E5]/35 scale-[1.01]"
                                  : "border border-[#E6E8F5] dark:border-[#2A2F56] shadow-xs hover:border-[#1FA2FF]/50 dark:hover:border-[#29D8F5]/70"
                              }`}
                            >
                              {/* Popular badge */}
                              {plan.popular && (
                                <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-[#7A38E5] px-3 py-0.5 text-[10px] sm:text-[11px] font-bold text-white shadow-sm">
                                  <Crown className="h-3 w-3" /> Most Popular
                                </div>
                              )}

                              <div>
                                {/* Icon */}
                                <div
                                  className={`flex h-10 w-10 items-center justify-center rounded-[12px] ${plan.iconBg}`}
                                >
                                  {plan.id === "enterprise" ? (
                                    <Building2 className="h-5 w-5" />
                                  ) : (
                                    <GraduationCap className="h-5 w-5" />
                                  )}
                                </div>

                                {/* Plan Title & Tagline */}
                                <h3 className="mt-3 text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                                  {plan.name}
                                </h3>
                                <p className="mt-0.5 text-[11px] text-[#666987] dark:text-[#AEB4D8] min-h-[32px]">
                                  {plan.tagline}
                                </p>

                                {/* Price */}
                                <div className="mt-3 flex items-baseline">
                                  {plan.isCustomPricing ? (
                                    <span className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                                      {plan.customPriceLabel || "Contact Us"}
                                    </span>
                                  ) : (
                                    <>
                                      <span
                                        className={`text-2xl font-black ${
                                          plan.popular
                                            ? "text-[#4666E5] dark:text-[#C4B5FD]"
                                            : "text-[#0F172A] dark:text-[#F8FAFC]"
                                        }`}
                                      >
                                        {formatRegisterRupees(
                                          monthlyEquiv,
                                          planSettings.currencySymbol,
                                        )}
                                      </span>
                                      <span className="ml-1 text-xs font-normal text-[#666987] dark:text-[#AEB4D8]">
                                        /month
                                      </span>
                                    </>
                                  )}
                                </div>

                                {/* Features Checklist */}
                                <div className="mt-4 space-y-2.5 text-xs text-[#1E293B] dark:text-[#F8FAFC]">
                                  {plan.features.map((feat, idx) => (
                                    <div key={idx} className="flex items-start gap-2">
                                      <Check className="h-4 w-4 shrink-0 text-[#15803D] dark:text-[#4ADE80]" />
                                      <span className="leading-snug">{feat}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>

                              {/* Select Button */}
                              <div className="pt-4">
                                {isSelected ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedPlan(plan.id)}
                                    className="w-full rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] py-2.5 text-xs font-bold text-white shadow-md shadow-purple-500/25 flex items-center justify-center gap-1.5 transition-all"
                                  >
                                    <Check className="h-4 w-4" /> Selected
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedPlan(plan.id)}
                                    className="w-full rounded-xl border border-[#1FA2FF] dark:border-[#1FA2FF] bg-white dark:bg-[#0F172A] py-2.5 text-xs font-bold text-[#4666E5] dark:text-[#C4B5FD] hover:bg-[#F6F2FF] dark:hover:bg-[#1D1538] transition-colors"
                                  >
                                    Select Plan
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Coupon & Promotional Offer Code */}
                      <div className="rounded-[14px] border border-[#E2E6F6] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 shadow-xs">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD]">
                              <Tag className="h-4 w-4" />
                            </div>
                            <div>
                              <h4 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                Have a Coupon or Offer Code?
                              </h4>
                              <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                                Apply an institutional launch code or partner discount before
                                completing setup.
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 w-full sm:w-auto">
                            <Input
                              id="registration-coupon-input"
                              type="text"
                              value={couponInput}
                              onChange={(e) => {
                                setCouponInput(e.target.value.toUpperCase());
                                if (couponError) setCouponError(null);
                              }}
                              placeholder="e.g. LAUNCH20"
                              className="h-9 w-full sm:w-44 uppercase font-mono text-xs bg-[#F8F9FE] dark:bg-[#162036] border-[#E2E8F0] dark:border-[#334155] text-[#0F172A] dark:text-[#F8FAFC]"
                            />
                            <Button
                              id="apply-coupon-btn"
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => void handleApplyCoupon()}
                              disabled={isValidatingCoupon || !couponInput.trim()}
                              className="h-9 shrink-0 rounded-lg border border-[#1FA2FF] dark:border-[#1FA2FF] text-[#4666E5] dark:text-[#C4B5FD] text-xs font-bold hover:bg-[#F6F2FF] dark:hover:bg-[#1D1538]"
                            >
                              {isValidatingCoupon ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                "Apply"
                              )}
                            </Button>
                          </div>
                        </div>

                        {activeCampaigns.some(
                          (cm) =>
                            Boolean(cm.promoCode) &&
                            (cm.applicablePlanCodes.length === 0 ||
                              cm.applicablePlanCodes.some(
                                (p) => p.toLowerCase() === selectedPlan.toLowerCase(),
                              )),
                        ) && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#F0F2FA] pt-2.5 dark:border-[#23284A]">
                            <span className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                              Available Offers:
                            </span>
                            {activeCampaigns
                              .filter(
                                (cm) =>
                                  Boolean(cm.promoCode) &&
                                  (cm.applicablePlanCodes.length === 0 ||
                                    cm.applicablePlanCodes.some(
                                      (p) => p.toLowerCase() === selectedPlan.toLowerCase(),
                                    )),
                              )
                              .map((cm) => (
                                <button
                                  key={cm.id}
                                  type="button"
                                  onClick={() => void handleApplyCoupon(cm.promoCode || undefined)}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E4D8FD] bg-[#F8F5FF] px-3 py-1 text-[11px] font-bold text-[#4666E5] hover:bg-[#F6F2FF] cursor-pointer dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                                >
                                  <span className="font-mono font-black">{cm.promoCode}</span>
                                  <span>· {cm.name}</span>
                                </button>
                              ))}
                          </div>
                        )}

                        {couponError && (
                          <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                            {couponError}
                          </p>
                        )}

                        {appliedCoupon && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#ECFDF5] dark:bg-[#0F2C24] border border-[#BBF7D0] dark:border-[#1E4E3D] px-3 py-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2 text-[#15803D] dark:text-[#4ADE80]">
                              <CheckCircle2 className="h-4 w-4 shrink-0" />
                              <span className="font-bold font-mono">
                                {appliedCoupon.couponCode}
                              </span>
                              <span>({appliedCoupon.title}) applied!</span>
                              <span className="font-bold">
                                Save{" "}
                                {formatRegisterRupees(
                                  appliedCoupon.discountPaise,
                                  planSettings.currencySymbol,
                                )}{" "}
                                · Final:{" "}
                                {formatRegisterRupees(
                                  appliedCoupon.finalAmountPaise,
                                  planSettings.currencySymbol,
                                )}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setAppliedCoupon(null);
                                setCouponInput("");
                                setCouponError(null);
                              }}
                              className="text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80] hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Not sure which plan to choose? Callout */}
                      <div className="rounded-[14px] border border-[#DCEAF8] dark:border-[#1E3B60] bg-[#F4F8FD] dark:bg-[#171B38] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <Info className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA] mt-0.5" />
                          <div>
                            <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Not sure which plan to choose?{" "}
                            </span>
                            <span className="text-xs text-[#475569] dark:text-[#CBD5E1]">
                              You can start with the Essential plan and upgrade later, or
                              contact our team for a Custom recommendation.
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => alert("Our sales team will contact you shortly!")}
                          className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3.5 py-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] shadow-xs hover:bg-slate-50 dark:hover:bg-[#1D2145] shrink-0 transition-colors"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" />
                          <span>Talk to Sales</span>
                        </button>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-4 border-t border-[#E2E8F0] dark:border-[#334155]">
                        <div className="flex items-center gap-3 w-full sm:w-auto order-1 sm:order-2">
                          <Button
                            id="skip-plan-btn"
                            type="button"
                            variant="secondary"
                            onClick={handleSkipPlan}
                            className="w-full sm:w-auto rounded-[12px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-4 py-2.5 text-xs font-bold text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F6F2FF] dark:hover:bg-[#1D1538] hover:text-[#7A38E5] dark:hover:text-[#C4B5FD] shadow-xs transition-colors"
                          >
                            Skip for Now
                          </Button>

                          <Button
                            id="continue-to-review-step4-btn"
                            type="button"
                            variant="gradient"
                            onClick={() => {
                              setIsPlanSkipped(false);
                              goToStep(5);
                            }}
                            className="w-full sm:w-auto rounded-[12px] px-4 py-2.5 text-xs font-bold shadow-md"
                          >
                            Continue to Review &rarr;
                          </Button>
                        </div>

                        <Button
                          id="back-to-step3-btn"
                          type="button"
                          variant="secondary"
                          onClick={() => goToStep(3)}
                          className="w-full sm:w-auto order-2 sm:order-1 rounded-[12px] px-4 py-2.5 text-xs font-bold shadow-xs"
                        >
                          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* STEP 5: REVIEW & CREATE (Screenshot View) */}
                  {currentStep === 5 && (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                          Review & Create
                        </h2>
                        <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                          Please review your information below before creating your school
                          account.
                        </p>
                      </div>

                      {/* Section 1: Institution Details */}
                      <div className="rounded-[16px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 shadow-xs space-y-3.5">
                        <div className="flex items-center justify-between border-b border-[#F0F2FA] dark:border-[#23284A] pb-2.5">
                          <div className="flex items-center gap-2">
                            <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD]">
                              <Building2 className="h-4 w-4" />
                            </div>
                            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Institution Details
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => goToStep(1)}
                            className="flex items-center gap-1 text-xs font-bold text-[#7A38E5] dark:text-[#C4B5FD] hover:underline"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
                          {/* Left Column */}
                          <div className="md:col-span-7 space-y-2 text-[#475569] dark:text-[#CBD5E1]">
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:gap-2">
                              <span>School / Institution Name</span>
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                                {institution.name}
                              </strong>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:gap-2">
                              <span>School Type / Category</span>
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                                {institution.category}
                              </strong>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:gap-2">
                              <span>Board / Affiliation</span>
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                                {institution.affiliationBoard}
                              </strong>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:gap-2">
                              <span>Present Class Range</span>
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                                {institution.starterClass} to {institution.highestClass}
                              </strong>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:gap-2">
                              <span>Govt. Registration No</span>
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                                {institution.govtRegistrationNo || "Not provided"}
                              </strong>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:gap-2">
                              <span>U-DISE Code</span>
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold font-mono">
                                {institution.udiseCode || "Not provided"}
                              </strong>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:gap-2">
                              <span>Uploaded Documents</span>
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                                {institution.registrationDocuments.length > 0
                                  ? `${institution.registrationDocuments.length} file(s)`
                                  : "None attached"}
                              </strong>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:gap-2">
                              <span>Contact Phone (School)</span>
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                                {institution.contactPhone}
                              </strong>
                            </div>
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:gap-2">
                              <span>Website</span>
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold truncate max-w-[200px]">
                                {institution.website || "Not provided"}
                              </strong>
                            </div>
                          </div>

                          {/* Right Column: Address, Country, Logo */}
                          <div className="md:col-span-5 space-y-2 text-[#475569] dark:text-[#CBD5E1]">
                            <div>
                              <span>Address</span>
                              <p className="mt-0.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-relaxed">
                                {institution.addressLine}, {institution.locality},{" "}
                                {institution.city}, {institution.state} –{" "}
                                {institution.pinCode}, {institution.country}
                              </p>
                            </div>
                            <div className="flex justify-between items-center pt-1">
                              <span>Country</span>
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                                {institution.country}
                              </strong>
                            </div>
                            <div className="pt-1 flex items-center justify-between">
                              <span>School Logo</span>
                              <div className="flex h-16 w-20 flex-col items-center justify-center rounded-[10px] border border-[#CBD5E1] dark:border-[#334155] bg-[#F7F9FC] dark:bg-[#171B38] p-1 text-center shadow-xs">
                                {institution.logoUrl ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={institution.logoUrl}
                                    alt="Logo"
                                    className="h-10 w-10 object-contain"
                                  />
                                ) : (
                                  <div className="flex flex-col items-center">
                                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#EBF3FF] dark:bg-[#142542] text-[#1683E8] dark:text-[#29D8F5]">
                                      <GraduationCap className="h-3.5 w-3.5" />
                                    </div>
                                    <span className="mt-0.5 text-[7px] font-black uppercase tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                                      {institution.name ? institution.name.slice(0, 10).toUpperCase() : "SCHOLONIX"}
                                    </span>
                                    <span className="text-[5px] font-bold text-[#666987] dark:text-[#AEB4D8]">
                                      {institution.category || "INSTITUTION"}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Section 2: Administrator Details */}
                      <div className="rounded-[16px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 shadow-xs space-y-3.5">
                        <div className="flex items-center justify-between border-b border-[#F0F2FA] dark:border-[#23284A] pb-2.5">
                          <div className="flex items-center gap-2">
                            <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD]">
                              <User className="h-4 w-4" />
                            </div>
                            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Administrator Details
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => goToStep(2)}
                            className="flex items-center gap-1 text-xs font-bold text-[#7A38E5] dark:text-[#C4B5FD] hover:underline"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                          <div className="flex justify-between items-center">
                            <span className="text-[#475569] dark:text-[#CBD5E1]">
                              Administrator Full Name
                            </span>
                            <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                              {admin.adminName}
                            </strong>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-[#475569] dark:text-[#CBD5E1]">Mobile Number</span>
                            <div className="flex items-center gap-1.5">
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                                {admin.adminPhone}
                              </strong>
                              {mobileVerified ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] dark:bg-[#0F2C24] px-2 py-0.5 text-[10px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                                  <Check className="h-3 w-3" /> Verified
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => goToStep(3)}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] dark:bg-[#331624] px-2 py-0.5 text-[10px] font-bold text-[#DC2626] dark:text-[#FB7185] hover:bg-[#FECACA] dark:hover:bg-rose-900/50"
                                >
                                  <X className="h-3 w-3" /> Verify now
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-[#475569] dark:text-[#CBD5E1]">Designation / Role</span>
                            <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold">
                              {admin.designation}
                            </strong>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-[#475569] dark:text-[#CBD5E1]">Email Address</span>
                            <div className="flex items-center gap-1.5">
                              <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-bold truncate max-w-[150px]">
                                {admin.adminEmail || "Not provided"}
                              </strong>
                              {emailVerified ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] dark:bg-[#0F2C24] px-2 py-0.5 text-[10px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                                  <Check className="h-3 w-3" /> Verified
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => goToStep(3)}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] dark:bg-[#331624] px-2 py-0.5 text-[10px] font-bold text-[#DC2626] dark:text-[#FB7185] hover:bg-[#FECACA] dark:hover:bg-rose-900/50"
                                >
                                  <X className="h-3 w-3" /> Verify now
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Section 3: Selected Plan */}
                      <div className="rounded-[16px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 shadow-xs space-y-3">
                        <div className="flex items-center justify-between border-b border-[#F0F2FA] dark:border-[#23284A] pb-2.5">
                          <div className="flex items-center gap-2">
                            <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD]">
                              <Crown className="h-4 w-4" />
                            </div>
                            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              Selected Plan
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => goToStep(4)}
                            className="flex items-center gap-1 text-xs font-bold text-[#7A38E5] dark:text-[#C4B5FD] hover:underline"
                          >
                            <Pencil className="h-3 w-3" /> {isPlanSkipped ? "Choose Plan" : "Edit"}
                          </button>
                        </div>

                        {isPlanSkipped ? (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between rounded-xl bg-[#F8F7FE] dark:bg-[#171B38] p-3.5 text-xs gap-2">
                            <div>
                              <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC] text-sm">
                                {planSettings.defaultTrialDays}-Day Free Trial
                              </span>
                              <span className="ml-2.5 text-[10px] font-bold text-[#7A38E5] dark:text-[#C4B5FD] bg-[#F6F2FF] dark:bg-[#1D1538] px-2 py-0.5 rounded-full">
                                Plan Selection Skipped
                              </span>
                              <p className="mt-1 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                                You can choose a paid plan later anytime from your school settings.
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => goToStep(4)}
                              className="rounded-lg border border-[#1FA2FF] dark:border-[#1FA2FF] text-[#7A38E5] dark:text-[#C4B5FD] text-xs font-bold hover:bg-[#F6F2FF] dark:hover:bg-[#1D1538] shrink-0"
                            >
                              Select Plan Now
                            </Button>
                          </div>
                        ) : (
                          (() => {
                            const activeCard =
                              livePlans.find((p) => p.id === selectedPlan) ?? livePlans[0];
                            const monthlyEquiv = activeCard
                              ? billingCycle === "yearly"
                                ? Math.round(activeCard.yearlyPaise / 12)
                                : activeCard.monthlyPaise
                              : 399900;
                            return (
                              <div className="space-y-2">
                                <div className="flex items-center justify-between rounded-xl bg-[#F8F7FE] dark:bg-[#171B38] p-3.5 text-xs">
                                  <div>
                                    <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC] text-sm">
                                      {activeCard ? activeCard.name : selectedPlan} Plan
                                    </span>
                                    <span className="ml-2.5 text-[10px] font-bold text-[#15803D] dark:text-[#4ADE80] bg-[#DCFCE7] dark:bg-[#0F2C24] px-2 py-0.5 rounded-full">
                                      {billingCycle === "yearly"
                                        ? `Billed Annually (${planSettings.yearlyDiscountPercent}% off)`
                                        : "Billed Monthly"}
                                    </span>
                                  </div>
                                  <span className="text-sm font-black text-[#4666E5] dark:text-[#C4B5FD]">
                                    {activeCard?.isCustomPricing
                                      ? activeCard.customPriceLabel || "Contact Us"
                                      : `${formatRegisterRupees(monthlyEquiv, planSettings.currencySymbol)}/mo`}
                                  </span>
                                </div>
                                {appliedCoupon && (
                                  <div className="flex items-center justify-between rounded-lg bg-[#ECFDF5] dark:bg-[#0F2C24] border border-[#BBF7D0] dark:border-[#1E4E3D] px-3 py-2 text-[11px] font-semibold text-[#15803D] dark:text-[#4ADE80]">
                                    <span>
                                      Coupon{" "}
                                      <strong className="font-mono">
                                        {appliedCoupon.couponCode}
                                      </strong>{" "}
                                      applied (-
                                      {formatRegisterRupees(
                                        appliedCoupon.discountPaise,
                                        planSettings.currencySymbol,
                                      )}
                                      )
                                    </span>
                                    <span>
                                      Net First Cycle:{" "}
                                      {formatRegisterRupees(
                                        appliedCoupon.finalAmountPaise,
                                        planSettings.currencySymbol,
                                      )}
                                    </span>
                                  </div>
                                )}
                              </div>
                            );
                          })()
                        )}
                      </div>

                      {/* Section 4: Verification Status */}
                      <div className="flex items-center justify-between flex-wrap gap-2 rounded-[14px] border border-[#E4D8FD] dark:border-[#4C2C96] bg-[#F8F6FE] dark:bg-[#162036] px-4 py-3 text-xs">
                        <span className="flex items-center gap-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          <Shield className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" />
                          Verification Status
                        </span>
                        <div className="flex items-center flex-wrap gap-2">
                          {mobileVerified ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] dark:bg-[#0F2C24] px-3 py-1 text-xs font-bold text-[#15803D] dark:text-[#4ADE80]">
                              <Check className="h-3.5 w-3.5" /> Mobile Verified
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => goToStep(3)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] dark:bg-[#331624] px-3 py-1 text-xs font-bold text-[#DC2626] dark:text-[#FB7185] hover:bg-[#FECACA] dark:hover:bg-rose-900/50 transition-colors"
                            >
                              <X className="h-3.5 w-3.5" /> Mobile Required &mdash; Verify
                            </button>
                          )}
                          {emailVerified ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] dark:bg-[#0F2C24] px-3 py-1 text-xs font-bold text-[#15803D] dark:text-[#4ADE80]">
                              <Check className="h-3.5 w-3.5" /> Email Verified
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => goToStep(3)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] dark:bg-[#331624] px-3 py-1 text-xs font-bold text-[#DC2626] dark:text-[#FB7185] hover:bg-[#FECACA] dark:hover:bg-rose-900/50 transition-colors"
                            >
                              <X className="h-3.5 w-3.5" /> Email Required &mdash; Verify
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Section 4: Terms and Consent */}
                      <div className="rounded-[16px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 shadow-xs space-y-3">
                        <div className="flex items-center gap-2 pb-1 border-b border-[#F0F2FA] dark:border-[#23284A]">
                          <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD]">
                            <FileText className="h-4 w-4" />
                          </div>
                          <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Terms and Consent
                          </h3>
                        </div>

                        <div className="space-y-2 pt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={agreeTerms}
                              onChange={(e) => setAgreeTerms(e.target.checked)}
                              className="mt-0.5 rounded border-[#CBD5E1] dark:border-[#334155] text-[#7A38E5] dark:text-[#C4B5FD] focus:ring-[#7A38E5]/30 accent-[#7A38E5]"
                            />
                            <span>
                              I agree to the{" "}
                              <a
                                href="#terms"
                                className="font-bold text-[#7A38E5] dark:text-[#C4B5FD] underline"
                              >
                                Terms of Service
                              </a>{" "}
                              and{" "}
                              <a
                                href="#privacy"
                                className="font-bold text-[#7A38E5] dark:text-[#C4B5FD] underline"
                              >
                                Privacy Policy
                              </a>
                              . <span className="text-red-500 dark:text-rose-400 font-bold">*</span>
                            </span>
                          </label>

                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={receiveUpdates}
                              onChange={(e) => setReceiveUpdates(e.target.checked)}
                              className="mt-0.5 rounded border-[#CBD5E1] dark:border-[#334155] text-[#7A38E5] dark:text-[#C4B5FD] focus:ring-[#7A38E5]/30 accent-[#7A38E5]"
                            />
                            <span>
                              I&apos;d like to receive product updates and helpful
                              resources (optional).
                            </span>
                          </label>
                        </div>
                      </div>

                      {/* Step 4 Actions */}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-4 border-t border-[#E2E8F0] dark:border-[#334155]">
                        <Button
                          id="final-create-school-btn"
                          type="button"
                          variant="gradient"
                          onClick={handleFinalSubmit}
                          disabled={isSubmitting}
                          className="w-full sm:w-auto order-1 sm:order-2 rounded-[12px] px-4 py-2.5 text-xs font-bold shadow-md"
                        >
                          {isSubmitting ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Creating School Workspace...
                            </>
                          ) : (
                            <>
                              <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Create School
                              Account
                            </>
                          )}
                        </Button>

                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => goToStep(4)}
                          className="w-full sm:w-auto order-2 sm:order-1 rounded-[12px] px-4 py-2.5 text-xs font-bold shadow-xs"
                        >
                          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back
                        </Button>
                      </div>
                    </div>
                  )}
            </div>

            {/* Value Proposition: Placed at the bottom of the Registration Form on mobile to avoid distracting users (Only on Steps 1, 2, 3) */}
            {currentStep < 4 && (
              <div className="block lg:hidden rounded-[16px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)]">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD] ring-1 ring-[#E4D8FD] dark:ring-[#4C2C96] shadow-xs">
                      <CheckCircle2 className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Your own secure school workspace
                      </h3>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                        Manage students, staff, academics, fees and more
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD] ring-1 ring-[#E4D8FD] dark:ring-[#4C2C96] shadow-xs">
                      <Users className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Multi-user access for your team
                      </h3>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                        Admin, teachers and other staff with role-based access
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD] ring-1 ring-[#E4D8FD] dark:ring-[#4C2C96] shadow-xs">
                      <Zap className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Quick and easy setup
                      </h3>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                        Get started in minutes and configure your school in the onboarding
                        wizard
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: REGISTRATION PROGRESS & CONTEXT (Only on Steps 1, 2, 3) */}
          {currentStep < 4 && (
            <div className="space-y-4 lg:col-span-3 lg:sticky lg:top-24 lg:self-start">
              {/* Card 1: What Happens Next? */}
              <div className="rounded-[16px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.08)]">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD]">
                    <Flag className="h-4 w-4" />
                  </div>
                  <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    What Happens Next?
                  </h3>
                </div>

                <div className="mt-4 space-y-4">
                  {NEXT_STEPS.map((item) => {
                    const isCompleted = item.step < currentStep;
                    const isCurrent = item.step === currentStep;

                    return (
                      <div key={item.step} className="flex items-start gap-3">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                            isCompleted
                              ? "bg-[#7A38E5] text-white shadow-xs"
                              : isCurrent
                                ? "bg-[#7A38E5] text-white ring-2 ring-[#F6F2FF] dark:ring-[#7A38E5]/35 shadow-xs"
                                : "bg-[#ECEEF7] dark:bg-[#232748] text-[#475569] dark:text-[#CBD5E1]"
                          }`}
                        >
                          {isCompleted ? <Check className="h-3.5 w-3.5" /> : item.step}
                        </span>
                        <div>
                          <h4
                            className={`text-xs font-bold ${
                              isCurrent || isCompleted ? "text-[#0F172A] dark:text-[#F8FAFC]" : "text-[#475569] dark:text-[#CBD5E1]"
                            }`}
                          >
                            {item.title}
                          </h4>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Card 2: Your data is secure */}
              <div className="rounded-[16px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.08)]">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-[#15803D] dark:text-[#4ADE80]" />
                  <div>
                    <h4 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Your data is secure
                    </h4>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                      We keep your information safe and use it only to set up and operate
                      your school&apos;s workspace.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* 3. PAGE FOOTER */}
      <footer className="border-t border-[#E2E8F0]/70 dark:border-[#334155]/80 bg-white/70 dark:bg-[#1A1E3E]/80 py-4 mt-4 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs font-semibold text-[#666987] dark:text-[#AEB4D8] sm:flex-row sm:px-4 lg:px-4">
          <p>&copy; {new Date().getFullYear()} ScholoNix. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link href="/#features" className="hover:text-[#7A38E5] dark:hover:text-[#C4B5FD] transition-colors">
              Features
            </Link>
            <Link href="/#pricing" className="hover:text-[#7A38E5] dark:hover:text-[#C4B5FD] transition-colors">
              Pricing
            </Link>
            <Link href="/#for-schools" className="hover:text-[#7A38E5] dark:hover:text-[#C4B5FD] transition-colors">
              For Schools
            </Link>
            <Link href="/#contact" className="hover:text-[#7A38E5] dark:hover:text-[#C4B5FD] transition-colors">
              Support
            </Link>
          </div>
        </div>
      </footer>

      {/* ============================================================== */}
      {/* SUCCESS MODAL POPUP DIALOG                                    */}
      {/* ============================================================== */}
      {registrationSuccess && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="success-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-4 bg-[#0F172A]/40 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-[560px] overflow-hidden rounded-[28px] border border-white/80 dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 sm:p-4 shadow-[0_24px_60px_-15px_rgba(8,9,59,0.25)] text-center animate-in zoom-in-95 duration-200">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setRegistrationSuccess(null)}
              aria-label="Close modal"
              className="absolute top-5 right-5 sm:top-6 sm:right-6 flex h-8 w-8 items-center justify-center rounded-full text-[#666987] dark:text-[#AEB4D8] hover:bg-[#F7F9FC] dark:hover:bg-[#232748] hover:text-[#0F172A] dark:hover:text-white transition-colors"
            >
              <X className="h-5 w-5 stroke-[2.2]" />
            </button>

            {/* Glowing Green Check Badge & Confetti */}
            <div className="relative mx-auto flex h-24 w-24 items-center justify-center pt-1">
              {/* Confetti Particles SVG */}
              <svg
                className="pointer-events-none absolute -top-5 -left-9 h-34 w-42 sm:-top-6 sm:-left-11 sm:h-38 sm:w-46"
                viewBox="0 0 170 140"
                fill="none"
              >
                {/* Left side confetti */}
                <rect
                  x="28"
                  y="30"
                  width="5"
                  height="11"
                  rx="2.5"
                  fill="#1FA2FF"
                  transform="rotate(-35 28 30)"
                />
                <circle cx="20" cy="56" r="3" fill="#06B6D4" />
                <rect
                  x="36"
                  y="50"
                  width="6"
                  height="6"
                  rx="1.5"
                  fill="#EC4899"
                  transform="rotate(20 36 50)"
                />
                <rect
                  x="22"
                  y="72"
                  width="8"
                  height="4"
                  rx="2"
                  fill="#F59E0B"
                  transform="rotate(-15 22 72)"
                />
                <circle cx="42" cy="86" r="2.5" fill="#1FA2FF" />

                {/* Right side confetti */}
                <rect
                  x="138"
                  y="26"
                  width="5"
                  height="11"
                  rx="2.5"
                  fill="#7A38E5"
                  transform="rotate(35 138 26)"
                />
                <circle cx="150" cy="46" r="3" fill="#06B6D4" />
                <rect
                  x="128"
                  y="42"
                  width="6"
                  height="6"
                  rx="1.5"
                  fill="#F59E0B"
                  transform="rotate(-20 128 42)"
                />
                <rect
                  x="140"
                  y="64"
                  width="8"
                  height="4"
                  rx="2"
                  fill="#EC4899"
                  transform="rotate(30 140 64)"
                />
                <circle cx="134" cy="84" r="2.5" fill="#1FA2FF" />
              </svg>

              {/* Outer halo */}
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#E5F9ED] dark:bg-[#0E261F] ring-8 ring-[#ECFDF3] dark:ring-[#164234]">
                {/* Inner green circle */}
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#16B84E] shadow-[0_8px_20px_rgba(22,184,78,0.35)]">
                  <Check className="h-8 w-8 text-white stroke-[3.5]" />
                </div>
              </div>
            </div>

            {/* Headline */}
            <h2
              id="success-modal-title"
              className="mt-4 text-center text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-[28px]"
            >
              School Account Created Successfully!
            </h2>

            {/* Subtitle */}
            <p className="mt-2 text-center text-sm font-medium leading-relaxed text-[#475569] dark:text-[#CBD5E1] sm:text-base">
              {registrationSuccess.schoolName || institution.name} has been registered on
              <br className="hidden sm:inline" /> ScholoNix.
            </p>

            {/* Unique School ID & Unique Login URL */}
            <div className="mt-4 space-y-2.5 rounded-2xl border border-[#E4D8FD] bg-[#F6F2FF] p-4 text-left dark:border-[#372E66] dark:bg-[#0B1222]">
              {registrationSuccess.uniqueId && (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A38E5] dark:text-[#29D8F5]">
                      School Code (Mobile App Login &amp; Unique ID)
                    </p>
                    <p className="text-sm font-black tracking-wide text-[#0F172A] dark:text-[#F8FAFC] font-mono">
                      {registrationSuccess.uniqueId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(registrationSuccess.uniqueId).catch(() => {});
                      setCopiedField("uniqueId");
                      setTimeout(() => setCopiedField(null), 2000);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedField === "uniqueId" ? "Copied" : "Copy ID"}</span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-[#EAE6FD] pt-2.5 dark:border-[#1E293B]">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A38E5] dark:text-[#29D8F5]">
                    Unique Portal Login URL
                  </p>
                  <p className="truncate text-xs font-semibold text-[#475569] dark:text-[#E2E8F0] font-mono">
                    /{registrationSuccess.slug}/login
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const origin = typeof window !== "undefined" ? window.location.origin : "";
                    navigator.clipboard
                      ?.writeText(`${origin}/${registrationSuccess.slug}/login`)
                      .catch(() => {});
                    setCopiedField("loginUrl");
                    setTimeout(() => setCopiedField(null), 2000);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copiedField === "loginUrl" ? "Copied" : "Copy URL"}</span>
                </button>
              </div>
            </div>

            {/* 3-Feature Card Container */}
            <div className="mt-4 rounded-2xl border border-[#EAE6FD] dark:border-[#372E66] bg-[#F7F6FE] dark:bg-[#162036] p-4 sm:p-4">
              <div className="grid grid-cols-3 divide-x divide-[#E5E0FA] dark:divide-[#2A2F56]">
                {/* Feature 1 */}
                <div className="flex flex-col items-center px-1 text-center sm:px-3">
                  <div className="flex h-10 w-10 items-center justify-center text-[#7A38E5] dark:text-[#C4B5FD]">
                    <Building2 className="h-6 w-6 stroke-[2]" />
                  </div>
                  <span className="mt-1 block max-w-[110px] text-xs font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-[13px]">
                    School Account Created
                  </span>
                </div>

                {/* Feature 2 */}
                <div className="flex flex-col items-center px-1 text-center sm:px-3">
                  <div className="flex h-10 w-10 items-center justify-center text-[#7A38E5] dark:text-[#C4B5FD]">
                    <Rocket className="h-6 w-6 stroke-[2]" />
                  </div>
                  <span className="mt-1 block max-w-[110px] text-xs font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-[13px]">
                    Onboarding Wizard Ready
                  </span>
                </div>

                {/* Feature 3 */}
                <div className="flex flex-col items-center px-1 text-center sm:px-3">
                  <div className="flex h-10 w-10 items-center justify-center text-[#7A38E5] dark:text-[#C4B5FD]">
                    <Monitor className="h-6 w-6 stroke-[2]" />
                  </div>
                  <span className="mt-1 block max-w-[120px] text-xs font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-[13px]">
                    Access Your School Web Panel
                  </span>
                </div>
              </div>
            </div>

            {/* CTA Dashboard Button */}
            <div className="mt-4 flex flex-col items-center">
              <Link
                href={`/${registrationSuccess.slug || "workspace"}` as Route}
                className="w-full max-w-sm rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] py-3.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(122, 56, 229,0.3)] transition-all hover:opacity-95 sm:text-base flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
              >
                <span>Go to Dashboard</span>
                <ArrowRight className="h-4 w-4 stroke-[2.5]" />
              </Link>
            </div>

            {/* Bottom decorative wave */}
            <div className="pointer-events-none absolute bottom-0 inset-x-0 h-16 overflow-hidden rounded-b-[28px] opacity-40">
              <svg
                viewBox="0 0 500 80"
                preserveAspectRatio="none"
                className="h-full w-full"
              >
                <path
                  d="M0,40 C150,80 350,0 500,40 L500,80 L0,80 Z"
                  fill="url(#success-modal-wave)"
                />
                <defs>
                  <linearGradient
                    id="success-modal-wave"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#1FA2FF" stopOpacity="0.3" />
                    <stop offset="50%" stopColor="#7A38E5" stopOpacity="0.2" />
                    <stop offset="100%" stopColor="#29D8F5" stopOpacity="0.25" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
