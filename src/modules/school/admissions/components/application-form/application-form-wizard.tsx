"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  Loader2,
  Save,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  AdmissionApplicationRecord,
  AdmissionClassFeeStructureItem,
  AdmissionUploadedDocument,
} from "@/modules/school/admissions/types";
import type {
  CreateApplicationInput,
  UpdateApplicationInput,
} from "@/modules/school/admissions/schemas";
import { Step1StudentDetails } from "./step-1-student-details";
import { Step2ParentGuardian } from "./step-2-parent-guardian";
import { Step3AcademicDetails } from "./step-3-academic-details";
import { Step4ReviewSubmit } from "./step-4-review-submit";
import { ApplicationSubmittedView } from "./application-submitted-view";
import {
  buildDocumentViewUrl,
  buildInitialWizardState,
  type ApplicationWizardFormState,
} from "./wizard-types";

interface ApplicationFormWizardProps {
  schoolName: string;
  schoolSlug: string;
  schoolContactEmail?: string | null;
  schoolContactPhone?: string | null;
  availableGrades: string[];
  availableAcademicYears: string[];
  defaultAcademicYear: string;
  classFeeStructures?: AdmissionClassFeeStructureItem[];
  drafts: AdmissionApplicationRecord[];
  editingApplication?: AdmissionApplicationRecord | null;
  canWrite: boolean;
  onViewApplications: () => void;
  onCreateApplication: (payload: CreateApplicationInput) => Promise<AdmissionApplicationRecord>;
  onUpdateApplication: (
    applicationId: string,
    payload: UpdateApplicationInput,
  ) => Promise<AdmissionApplicationRecord>;
}

const WIZARD_STEPS = [
  { step: 1 as const, label: "Student Details" },
  { step: 2 as const, label: "Parent/Guardian Info" },
  { step: 3 as const, label: "Academic Details" },
  { step: 4 as const, label: "Review & Submit" },
];

export function ApplicationFormWizard({
  schoolName,
  schoolSlug,
  schoolContactEmail,
  schoolContactPhone,
  availableGrades,
  availableAcademicYears,
  defaultAcademicYear,
  classFeeStructures = [],
  drafts,
  editingApplication = null,
  canWrite,
  onViewApplications,
  onCreateApplication,
  onUpdateApplication,
}: ApplicationFormWizardProps) {
  const defaultGrade = availableGrades[0] || "Class I";
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [submittedApplication, setSubmittedApplication] =
    useState<AdmissionApplicationRecord | null>(null);
  const [state, setState] = useState<ApplicationWizardFormState>(() =>
    buildInitialWizardState({
      defaultGrade,
      defaultAcademicYear,
      draft: editingApplication,
    }),
  );

  useEffect(() => {
    if (!editingApplication) return;
    setSubmittedApplication(null);
    setErrorMsg(null);
    setDraftNotice(null);
    setState(
      buildInitialWizardState({
        defaultGrade,
        defaultAcademicYear,
        draft: editingApplication,
      }),
    );
    if (editingApplication.isDraft) {
      const s = editingApplication.currentStep;
      setCurrentStep(s === 2 || s === 3 || s === 4 ? s : 1);
    } else {
      setCurrentStep(1);
    }
  }, [editingApplication, defaultGrade, defaultAcademicYear]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<AdmissionUploadedDocument | null>(null);
  const previewDialogRef = useRef<HTMLDialogElement>(null);

  const progressPct = currentStep * 25;

  const patchState = (patch: Partial<ApplicationWizardFormState>) => {
    setErrorMsg(null);
    setDraftNotice(null);
    setState((prev) => ({ ...prev, ...patch }));
  };

  const handleLoadDraft = (draftId: string) => {
    setErrorMsg(null);
    setDraftNotice(null);
    if (!draftId) {
      setState(buildInitialWizardState({ defaultGrade, defaultAcademicYear }));
      setCurrentStep(1);
      return;
    }
    const found = drafts.find((d) => d.id === draftId);
    if (!found) return;
    setState(buildInitialWizardState({ defaultGrade, defaultAcademicYear, draft: found }));
    const step = found.currentStep;
    setCurrentStep(step === 2 || step === 3 || step === 4 ? step : 1);
  };

  const validateStep = (step: 1 | 2 | 3 | 4): string | null => {
    if (step === 1) {
      if (!state.studentName.trim() || state.studentName.trim().length < 2) {
        return "Please enter the student's full name.";
      }
      if (!state.dateOfBirth) return "Please select Date of Birth.";
      if (!state.gender) return "Please select Gender.";
      if (!state.nationality) return "Please select Nationality.";
      if (!state.gradeApplied) return "Please select Grade Applying For.";
      if (!state.studentAddressLine1.trim()) return "Please enter Address Line 1.";
      if (!state.studentCity.trim()) return "Please enter City.";
      if (!state.studentState.trim()) return "Please select State.";
      if (!state.studentPostalCode.trim()) return "Please enter Postal Code.";
    }
    if (step === 2) {
      if (!state.primaryName.trim() || state.primaryName.trim().length < 2) {
        return "Please enter Primary Parent/Guardian Full Name.";
      }
      if (!state.primaryEmail.trim() || !state.primaryEmail.includes("@")) {
        return "Please enter a valid Primary Parent/Guardian Email Address.";
      }
      if (!state.primaryPhone.trim() || state.primaryPhone.trim().length < 7) {
        return "Please enter a valid Primary Parent/Guardian Phone Number.";
      }
      if (!state.emergencyContactNumber.trim() || state.emergencyContactNumber.trim().length < 7) {
        return "Please enter a valid Emergency Contact Number.";
      }
    }
    if (step === 3) {
      const hasParentAadhaar = Boolean(
        state.uploadedDocuments.father_aadhaar || state.uploadedDocuments.mother_aadhaar,
      );
      if (!hasParentAadhaar) {
        return "Please upload at least one Parent/Guardian Aadhaar Card.";
      }
      if (!state.uploadedDocuments.birth_certificate) {
        return "Please upload the student's Birth Certificate.";
      }
      if (!state.uploadedDocuments.student_aadhaar) {
        return "Please upload the student's Aadhaar Card.";
      }
      if (state.admissionType === "TRANSFER") {
        if (!state.previousSchoolName.trim()) return "Please enter Previous School Name.";
        if (!state.boardCurriculum.trim()) return "Please select Board / Curriculum.";
        if (!state.lastStandardStudied.trim()) return "Please select Last Standard Studied.";
        if (!state.yearOfCompletion.trim()) return "Please select Year of Completion.";
        const total = Number(state.totalMarks);
        const obtained = Number(state.marksObtained);
        if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(obtained) || obtained < 0) {
          return "Please enter valid Total Marks and Marks Obtained.";
        }
        if (obtained > total) {
          return "Marks Obtained cannot exceed Total Marks.";
        }
        if (!state.uploadedDocuments.last_marksheet) {
          return "Please upload the Last Passing Marksheet for Transfer Admission.";
        }
      }
    }
    if (step === 4) {
      if (!state.declarationAccepted) {
        return "Please accept the declaration checkbox before submitting the application.";
      }
    }
    return null;
  };

  const buildPayload = (isDraft: boolean) => {
    const uploadedDocsList = Object.values(state.uploadedDocuments).filter(
      (doc): doc is AdmissionUploadedDocument => Boolean(doc),
    );
    const guardianAddr = state.sameAsStudentAddress
      ? {
          addressLine1: state.studentAddressLine1,
          addressLine2: state.studentAddressLine2,
          city: state.studentCity,
          state: state.studentState,
          postalCode: state.studentPostalCode,
        }
      : {
          addressLine1: state.guardianAddressLine1,
          addressLine2: state.guardianAddressLine2,
          city: state.guardianCity,
          state: state.guardianState,
          postalCode: state.guardianPostalCode,
        };

    const totalNum = state.totalMarks ? Number(state.totalMarks) : null;
    const obtainedNum = state.marksObtained ? Number(state.marksObtained) : null;
    const computedPct =
      totalNum && obtainedNum !== null && totalNum > 0
        ? Math.round((obtainedNum / totalNum) * 1000) / 10
        : null;

    return {
      studentName: state.studentName.trim() || "Draft Student",
      gender: state.gender,
      dateOfBirth: state.dateOfBirth,
      gradeApplied: state.gradeApplied || defaultGrade,
      academicYear: state.academicYear || defaultAcademicYear,
      guardianName: state.primaryName.trim() || "Draft Guardian",
      guardianRelation: state.primaryRelationship || "Father",
      guardianPhone:
        state.primaryPhone.trim().length >= 7 ? state.primaryPhone.trim() : "0000000000",
      guardianEmail: state.primaryEmail.trim(),
      previousSchool:
        state.admissionType === "TRANSFER" ? state.previousSchoolName.trim() : "",
      notes: "",
      admissionType: state.admissionType,
      isDraft,
      currentStep,
      studentPhotoKey: state.studentPhotoKey,
      nationality: state.nationality,
      bloodGroup: state.bloodGroup,
      studentIdNumber: state.studentIdNumber,
      studentDetails: {
        email: state.studentEmail,
        phone: state.studentPhone,
        address: {
          addressLine1: state.studentAddressLine1,
          addressLine2: state.studentAddressLine2,
          city: state.studentCity,
          state: state.studentState,
          postalCode: state.studentPostalCode,
        },
      },
      guardianDetails: {
        primary: {
          fullName: state.primaryName,
          relationship: state.primaryRelationship,
          occupation: state.primaryOccupation,
          annualIncome: state.primaryAnnualIncome,
          email: state.primaryEmail,
          phone: state.primaryPhone,
        },
        secondary: state.secondaryName.trim()
          ? {
              fullName: state.secondaryName,
              relationship: state.secondaryRelationship,
              occupation: state.secondaryOccupation,
              annualIncome: state.secondaryAnnualIncome,
              email: state.secondaryEmail,
              phone: state.secondaryPhone,
            }
          : null,
        sameAsStudentAddress: state.sameAsStudentAddress,
        address: guardianAddr,
        emergencyContactNumber: state.emergencyContactNumber,
        preferredCommunicationMode: state.preferredCommunicationMode,
      },
      academicDetails:
        state.admissionType === "TRANSFER"
          ? {
              previousSchoolName: state.previousSchoolName,
              boardCurriculum: state.boardCurriculum,
              lastStandardStudied: state.lastStandardStudied,
              yearOfCompletion: state.yearOfCompletion,
              schoolAddress: state.previousSchoolAddress,
              totalMarks: totalNum,
              marksObtained: obtainedNum,
              percentage: computedPct,
              previousAcademics: state.previousAcademics,
            }
          : null,
      uploadedDocuments: uploadedDocsList,
      declarationAccepted: state.declarationAccepted,
    };
  };

  const handleNext = () => {
    const err = validateStep(currentStep);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    if (currentStep < 4) {
      setCurrentStep((prev) => (prev + 1) as 1 | 2 | 3 | 4);
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (currentStep > 1) {
      setCurrentStep((prev) => (prev - 1) as 1 | 2 | 3 | 4);
    }
  };

  const handleSaveDraft = async () => {
    setErrorMsg(null);
    setDraftNotice(null);
    setSavingDraft(true);
    try {
      const basePayload = buildPayload(true);
      if (state.draftId) {
        await onUpdateApplication(state.draftId, {
          ...basePayload,
          status: editingApplication?.status ?? "UNDER_REVIEW",
        });
        setDraftNotice("Draft updated.");
      } else {
        const created = await onCreateApplication({
          ...basePayload,
          status: "UNDER_REVIEW",
        });
        setState((prev) => ({ ...prev, draftId: created.id }));
        setDraftNotice(`Saved as draft (${created.applicationCode}).`);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to save draft.");
    } finally {
      setSavingDraft(false);
    }
  };

  const submitApplicationWithStatus = async (targetStatus: "UNDER_REVIEW" | "ADMITTED") => {
    for (const s of [1, 2, 3, 4] as const) {
      const err = validateStep(s);
      if (err) {
        setCurrentStep(s);
        setErrorMsg(err);
        return;
      }
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const basePayload = buildPayload(false);
      const resolvedStatus =
        targetStatus === "ADMITTED"
          ? "ADMITTED"
          : editingApplication && !editingApplication.isDraft
            ? editingApplication.status
            : "UNDER_REVIEW";
      const saved = state.draftId
        ? await onUpdateApplication(state.draftId, {
            ...basePayload,
            status: resolvedStatus,
          })
        : await onCreateApplication({
            ...basePayload,
            status: resolvedStatus,
          });
      setState(buildInitialWizardState({ defaultGrade, defaultAcademicYear }));
      setCurrentStep(1);
      setSubmittedApplication(saved);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to submit application.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitApplicationWithStatus("UNDER_REVIEW");
  };

  const openPreview = (doc: AdmissionUploadedDocument) => {
    setPreviewDoc(doc);
    setTimeout(() => {
      previewDialogRef.current?.showModal();
    }, 0);
  };

  const closePreview = () => {
    previewDialogRef.current?.close();
    setPreviewDoc(null);
  };

  const nextButtonLabel = useMemo(() => {
    if (currentStep === 1) return "Next: Parent/Guardian Info";
    if (currentStep === 2) return "Next: Academic Details";
    return "Next: Review & Submit";
  }, [currentStep]);

  const backButtonLabel = useMemo(() => {
    if (currentStep === 2) return "Back: Student Details";
    if (currentStep === 3) return "Back: Parent/Guardian Info";
    return "Back: Academic Details";
  }, [currentStep]);

  if (submittedApplication) {
    return (
      <ApplicationSubmittedView
        schoolName={schoolName}
        schoolSlug={schoolSlug}
        schoolContactEmail={schoolContactEmail}
        schoolContactPhone={schoolContactPhone}
        application={submittedApplication}
        onAdmitNow={async (applicationId) => {
          const updated = await onUpdateApplication(applicationId, { status: "ADMITTED" });
          setSubmittedApplication(updated);
        }}
        onViewApplications={() => {
          setSubmittedApplication(null);
          onViewApplications();
        }}
        onSubmitAnother={() => setSubmittedApplication(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 sm:p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] space-y-4 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {editingApplication && !editingApplication.isDraft
                ? `Edit Application (${editingApplication.applicationCode})`
                : "Application Form"}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {editingApplication && !editingApplication.isDraft
                ? `Updating submitted admission record for ${editingApplication.studentName}${editingApplication.studentIdNumber ? ` (${editingApplication.studentIdNumber})` : ""} at ${schoolName}.`
                : `Complete the application form to apply for admission at ${schoolName}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {drafts.length > 0 && !(editingApplication && !editingApplication.isDraft) && (
              <select
                aria-label="Resume saved draft"
                value={state.draftId || ""}
                onChange={(e) => handleLoadDraft(e.target.value)}
                className="rounded-[10px] border border-[#CBD5E1] bg-[#F6F2FF] px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <option value="">New Blank Application ({drafts.length} draft{drafts.length === 1 ? "" : "s"})</option>
                {drafts.map((d) => (
                  <option key={d.id} value={d.id}>
                    Resume: {d.studentName} ({d.gradeApplied})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* 4-Step Stepper */}
        <nav aria-label="Application form steps" className="pt-1">
          <ol className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {WIZARD_STEPS.map(({ step, label }) => {
              const isCompleted = currentStep > step;
              const isCurrent = currentStep === step;
              const canJump = Boolean(editingApplication && !editingApplication.isDraft) || step <= currentStep;
              return (
                <li key={step} className="flex flex-col items-center text-center gap-1.5">
                  <button
                    type="button"
                    aria-current={isCurrent ? "step" : undefined}
                    onClick={() => {
                      if (canJump) {
                        setErrorMsg(null);
                        setCurrentStep(step);
                      }
                    }}
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold transition ${
                      isCompleted
                        ? "bg-[#7A38E5] text-white shadow-sm cursor-pointer"
                        : isCurrent
                          ? "bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-white ring-4 ring-[#F6F2FF] dark:ring-[#1D1538]"
                          : canJump
                            ? "border border-[#7A38E5]/40 bg-[#F6F2FF] text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#5D45B3] dark:bg-[#1D1538] dark:text-[#C4B5FD]"
                            : "border border-[#CBD5E1] bg-white text-[#64748B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                    }`}
                  >
                    {isCompleted ? <Check className="h-4 w-4" /> : step}
                  </button>
                  <span
                    className={`text-xs font-bold ${
                      isCurrent
                        ? "text-[#0F172A] dark:text-[#F8FAFC]"
                        : isCompleted
                          ? "text-[#7A38E5] dark:text-[#29D8F5]"
                          : "text-[#64748B] dark:text-[#94A3B8]"
                    }`}
                  >
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {!canWrite ? (
        <div className="rounded-[16px] border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
          Your current role has read-only access and cannot submit new applications.
        </div>
      ) : (
        <form onSubmit={handleSubmitApplication} className="space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-[14px] border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          {draftNotice && (
            <div
              role="status"
              className="rounded-[14px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              {draftNotice}
            </div>
          )}

          {currentStep === 1 && (
            <Step1StudentDetails
              schoolSlug={schoolSlug}
              state={state}
              availableGrades={availableGrades}
              onChange={patchState}
            />
          )}

          {currentStep === 2 && <Step2ParentGuardian state={state} onChange={patchState} />}

          {currentStep === 3 && (
            <Step3AcademicDetails
              schoolName={schoolName}
              schoolSlug={schoolSlug}
              state={state}
              availableGrades={availableGrades}
              availableAcademicYears={availableAcademicYears}
              onChange={patchState}
              onPreviewDoc={openPreview}
            />
          )}

          {currentStep === 4 && (
            <Step4ReviewSubmit
              schoolSlug={schoolSlug}
              state={state}
              matchedFeeStructure={
                classFeeStructures.find(
                  (cf) => cf.grade.trim().toLowerCase() === state.gradeApplied.trim().toLowerCase(),
                ) ?? null
              }
              onJumpToStep={(step) => {
                setErrorMsg(null);
                setCurrentStep(step);
              }}
              onChange={patchState}
              onPreviewDoc={openPreview}
            />
          )}

          {/* Action Buttons Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              {currentStep > 1 && (
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{backButtonLabel}</span>
                </button>
              )}

              {!(editingApplication && !editingApplication.isDraft) && (
                <button
                  type="button"
                  disabled={savingDraft || submitting}
                  onClick={handleSaveDraft}
                  className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#4666E5] shadow-2xs transition hover:border-[#7A38E5] disabled:opacity-60 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#C4B5FD]"
                >
                  {savingDraft ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{savingDraft ? "Saving Draft..." : "Save as Draft"}</span>
                </button>
              )}
            </div>

            {currentStep < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-2 rounded-[12px] bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:opacity-95 cursor-pointer"
              >
                <span>{nextButtonLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={submitting || savingDraft}
                  className="inline-flex items-center gap-2 rounded-[12px] border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] disabled:opacity-60 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {submitting
                      ? editingApplication && !editingApplication.isDraft
                        ? "Updating..."
                        : "Submitting..."
                      : editingApplication && !editingApplication.isDraft
                        ? "Update Application"
                        : "Submit for Review"}
                  </span>
                </button>

                {(!editingApplication || editingApplication.status !== "ADMITTED") && (
                  <button
                    type="button"
                    disabled={submitting || savingDraft}
                    onClick={() => void submitApplicationWithStatus("ADMITTED")}
                    className="inline-flex items-center gap-2 rounded-[12px] bg-gradient-to-r from-[#059669] via-[#10B981] to-[#0D9488] px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{submitting ? "Admitting..." : "Submit & Admit Now"}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Security Assurance Bar */}
          <div className="flex items-center justify-center gap-2 rounded-[12px] border border-[#E2E8F0] bg-[#F6F2FF] px-4 py-2.5 text-xs text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Your information is secure with us. We follow strict data protection policies.</span>
          </div>

          {/* Application Progress Card */}
          <div className="rounded-[18px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] space-y-2.5 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Application Progress
                  </h4>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Complete {currentStep} of 4 steps
                  </p>
                </div>
              </div>
              <span className="text-sm font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {progressPct}%
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F6F2FF] dark:bg-[#1E293B]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </form>
      )}

      {/* Document Preview Modal */}
      <dialog
        ref={previewDialogRef}
        onClose={() => setPreviewDoc(null)}
        aria-labelledby="doc-preview-title"
        className="m-auto w-[min(95vw,680px)] rounded-[20px] border border-[#E2E8F0]/95 surface-glass-chrome p-0 text-[#1E293B] shadow-2xl dark:border-[#334155] dark:text-[#E2E8F0]"
      >
        {previewDoc && (
          <div>
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3.5 dark:border-[#1E293B]">
              <div>
                <h3 id="doc-preview-title" className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {previewDoc.label}
                </h3>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {previewDoc.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={closePreview}
                aria-label="Close document preview"
                className="rounded-full p-1.5 text-[#64748B] hover:bg-[#F6F2FF] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#162036]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 bg-[#F6F2FF] dark:bg-[#0B1222]">
              {previewDoc.mimeType.startsWith("image/") ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={buildDocumentViewUrl(schoolSlug, previewDoc.storageKey)}
                  alt={previewDoc.label}
                  className="mx-auto max-h-[65vh] rounded-[12px] object-contain"
                />
              ) : (
                <iframe
                  title={previewDoc.label}
                  src={buildDocumentViewUrl(schoolSlug, previewDoc.storageKey)}
                  className="h-[65vh] w-full rounded-[12px] border border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0F172A]"
                />
              )}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
