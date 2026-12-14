"use client";

import React, { useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  GraduationCap,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { TeacherRecord } from "../types";

export interface TeacherQualificationsPanelProps {
  teacher: TeacherRecord;
  canWrite: boolean;
  onSaved: (updated: TeacherRecord) => void;
  onOpenUploadDoc: () => void;
  onDeleteDocument: (docId: string) => void;
  onNotify: (tone: "success" | "error", text: string) => void;
}

interface AcademicQualificationRow {
  id: string;
  degree: string;
  specialization: string;
  institution: string;
  year: string;
  score: string;
  verified: boolean;
}

interface CertificationRow {
  id: string;
  name: string;
  issuer: string;
  year: string;
  validity: string;
  verified: boolean;
}

export function TeacherQualificationsPanel({
  teacher,
  canWrite,
  onSaved,
  onOpenUploadDoc,
  onDeleteDocument,
  onNotify,
}: TeacherQualificationsPanelProps) {
  const emp = teacher.employmentDetails;

  const [qualifications, setQualifications] = useState<AcademicQualificationRow[]>(() => {
    if (teacher.qualification) {
      return [
        {
          id: "q-primary",
          degree: teacher.qualification,
          specialization: emp?.specialization || teacher.subjects[0] || "General",
          institution: emp?.institution || "Recognized University",
          year: emp?.yearOfPassing || "—",
          score: emp?.percentageOrCgpa || "—",
          verified: true,
        },
      ];
    }
    return [];
  });

  const [certifications, setCertifications] = useState<CertificationRow[]>([]);
  const [skills, setSkills] = useState<string[]>([
    "Lesson Planning",
    "Classroom Management",
    "Assessment & Evaluation",
    "ICT in Education",
  ]);
  const [newSkill, setNewSkill] = useState("");

  // Add/Edit Qualification Modal
  const [qualModalOpen, setQualModalOpen] = useState(false);
  const [editingQualId, setEditingQualId] = useState<string | null>(null);
  const [qualForm, setQualForm] = useState<Omit<AcademicQualificationRow, "id">>({
    degree: "",
    specialization: "",
    institution: "",
    year: "",
    score: "",
    verified: true,
  });

  // Add/Edit Certification Modal
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [editingCertId, setEditingCertId] = useState<string | null>(null);
  const [certForm, setCertForm] = useState<Omit<CertificationRow, "id">>({
    name: "",
    issuer: "",
    year: "",
    validity: "Lifetime",
    verified: true,
  });

  const [viewingItem, setViewingItem] = useState<{ title: string; details: string } | null>(
    null,
  );

  const persistPrimaryQualification = async (nextList: AcademicQualificationRow[]) => {
    const primary = nextList[0]?.degree?.trim() || null;
    try {
      const res = await fetch(`/api/school/teachers/${teacher.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qualification: primary }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.teacher) onSaved(json.teacher as TeacherRecord);
      }
    } catch {
      // Non-fatal; local list already updated
    }
  };

  const handleSaveQual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !qualForm.degree.trim()) return;
    let nextList: AcademicQualificationRow[];
    if (editingQualId) {
      nextList = qualifications.map((q) =>
        q.id === editingQualId ? { ...qualForm, id: editingQualId } : q,
      );
    } else {
      nextList = [
        ...qualifications,
        { ...qualForm, id: `q-${Date.now()}` },
      ];
    }
    setQualifications(nextList);
    setQualModalOpen(false);
    setEditingQualId(null);
    await persistPrimaryQualification(nextList);
    onNotify("success", "Academic qualification saved.");
  };

  const handleDeleteQual = async (id: string) => {
    if (!canWrite) return;
    const nextList = qualifications.filter((q) => q.id !== id);
    setQualifications(nextList);
    await persistPrimaryQualification(nextList);
    onNotify("success", "Qualification removed.");
  };

  const handleSaveCert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !certForm.name.trim()) return;
    if (editingCertId) {
      setCertifications((prev) =>
        prev.map((c) => (c.id === editingCertId ? { ...certForm, id: editingCertId } : c)),
      );
    } else {
      setCertifications((prev) => [...prev, { ...certForm, id: `c-${Date.now()}` }]);
    }
    setCertModalOpen(false);
    setEditingCertId(null);
    onNotify("success", "Certification saved.");
  };

  const qualDocs = (teacher.documents ?? []).filter(
    (d) =>
      d.category === "QUALIFICATION_CERTIFICATE" || d.category === "OTHER",
  );

  const inputCls =
    "w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Qualifications
            </h2>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Manage academic qualifications, certifications, specialization and related details.
            </p>
          </div>
        </div>
        {!canWrite && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Read-Only Role Access
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 7 Columns: Academic Qualifications + Professional Certifications */}
        <div className="xl:col-span-7 space-y-4">
          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Academic Qualifications
                </h3>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingQualId(null);
                    setQualForm({
                      degree: "",
                      specialization: "",
                      institution: "",
                      year: "",
                      score: "",
                      verified: true,
                    });
                    setQualModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-1.5 text-[11px] font-bold text-[#7A38E5] hover:bg-[#F1EDFF] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#C4B5FD] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Qualification
                </button>
              )}
            </div>

            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-[#F1F5F9] text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 px-1.5">#</th>
                    <th className="py-2 px-1.5">Qualification</th>
                    <th className="py-2 px-1.5">Specialization</th>
                    <th className="py-2 px-1.5">Institution</th>
                    <th className="py-2 px-1.5">Year</th>
                    <th className="py-2 px-1.5">Score</th>
                    <th className="py-2 px-1.5">Status</th>
                    <th className="py-2 px-1.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {qualifications.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-4 text-center text-[#94A3B8]">
                        No academic qualifications recorded yet.
                      </td>
                    </tr>
                  ) : (
                    qualifications.map((q, i) => (
                      <tr key={q.id}>
                        <td className="py-2.5 px-1.5 font-bold">{i + 1}</td>
                        <td className="py-2.5 px-1.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {q.degree}
                        </td>
                        <td className="py-2.5 px-1.5">{q.specialization || "—"}</td>
                        <td className="py-2.5 px-1.5">{q.institution || "—"}</td>
                        <td className="py-2.5 px-1.5">{q.year || "—"}</td>
                        <td className="py-2.5 px-1.5">{q.score || "—"}</td>
                        <td className="py-2.5 px-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            {q.verified ? "Verified" : "Pending"}
                          </span>
                        </td>
                        <td className="py-2.5 px-1.5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setViewingItem({
                                  title: q.degree,
                                  details: `${q.specialization} · ${q.institution} (${q.year}) · ${q.score}`,
                                })
                              }
                              aria-label={`View ${q.degree}`}
                              className="text-[#4666E5] cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {canWrite && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingQualId(q.id);
                                    setQualForm({
                                      degree: q.degree,
                                      specialization: q.specialization,
                                      institution: q.institution,
                                      year: q.year,
                                      score: q.score,
                                      verified: q.verified,
                                    });
                                    setQualModalOpen(true);
                                  }}
                                  aria-label={`Edit ${q.degree}`}
                                  className="text-[#7A38E5] cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteQual(q.id)}
                                  aria-label={`Delete ${q.degree}`}
                                  className="text-rose-500 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Professional Certifications */}
          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Professional Certifications
                </h3>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCertId(null);
                    setCertForm({
                      name: "",
                      issuer: "",
                      year: "",
                      validity: "Lifetime",
                      verified: true,
                    });
                    setCertModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-1.5 text-[11px] font-bold text-[#7A38E5] hover:bg-[#F1EDFF] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#C4B5FD] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Certification
                </button>
              )}
            </div>

            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-[#F1F5F9] text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 px-1.5">#</th>
                    <th className="py-2 px-1.5">Certification / Course</th>
                    <th className="py-2 px-1.5">Issuing Org</th>
                    <th className="py-2 px-1.5">Year</th>
                    <th className="py-2 px-1.5">Validity</th>
                    <th className="py-2 px-1.5">Status</th>
                    <th className="py-2 px-1.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {certifications.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-4 text-center text-[#94A3B8]">
                        No certifications added yet.
                      </td>
                    </tr>
                  ) : (
                    certifications.map((c, i) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-1.5 font-bold">{i + 1}</td>
                        <td className="py-2.5 px-1.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {c.name}
                        </td>
                        <td className="py-2.5 px-1.5">{c.issuer || "—"}</td>
                        <td className="py-2.5 px-1.5">{c.year || "—"}</td>
                        <td className="py-2.5 px-1.5">{c.validity}</td>
                        <td className="py-2.5 px-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            {c.verified ? "Verified" : "Pending"}
                          </span>
                        </td>
                        <td className="py-2.5 px-1.5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setViewingItem({
                                  title: c.name,
                                  details: `${c.issuer} · ${c.year} · Validity: ${c.validity}`,
                                })
                              }
                              className="text-[#4666E5] cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {canWrite && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCertId(c.id);
                                    setCertForm({
                                      name: c.name,
                                      issuer: c.issuer,
                                      year: c.year,
                                      validity: c.validity,
                                      verified: c.verified,
                                    });
                                    setCertModalOpen(true);
                                  }}
                                  className="text-[#7A38E5] cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCertifications((prev) =>
                                      prev.filter((item) => item.id !== c.id),
                                    )
                                  }
                                  className="text-rose-500 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right 5 Columns: Specialization & Skills + Qualification Documents */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <Sparkles className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Specialization &amp; Skills
              </h3>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Subject Specialization</span>
                <span className="rounded-full bg-[#EFE6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#572EE6] dark:bg-[#231942] dark:text-[#C4B5FD]">
                  {emp?.specialization || teacher.subjects[0] || "General"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Subjects Taught</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {teacher.subjects.join(", ") || "—"}
                </span>
              </div>
              <div>
                <p className="text-[#64748B] dark:text-[#94A3B8] mb-1.5">Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {skills.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#F1F5F9] px-2.5 py-1 text-[11px] font-semibold text-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
                    >
                      {s}
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() =>
                            setSkills((prev) => prev.filter((item) => item !== s))
                          }
                          aria-label={`Remove ${s}`}
                          className="hover:text-rose-600 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                  {canWrite && (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newSkill}
                        onChange={(e) => setNewSkill(e.target.value)}
                        placeholder="+ Add skill"
                        className="w-24 rounded-lg border border-dashed border-[#CBD5E1] px-2 py-0.5 text-[11px] bg-transparent"
                      />
                      {newSkill.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!skills.includes(newSkill.trim())) {
                              setSkills((prev) => [...prev, newSkill.trim()]);
                            }
                            setNewSkill("");
                          }}
                          className="rounded-md bg-[#7A38E5] px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                        >
                          Add
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Qualification Documents
                </h3>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={onOpenUploadDoc}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-1.5 text-[11px] font-bold text-[#7A38E5] hover:bg-[#F1EDFF] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#C4B5FD] cursor-pointer"
                >
                  <Upload className="h-3 w-3" />
                  Upload Document
                </button>
              )}
            </div>
            <div className="mt-2 divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-xs">
              {qualDocs.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-[#94A3B8]">
                  No qualification documents uploaded yet.
                </p>
              ) : (
                qualDocs.map((doc, idx) => (
                  <div key={doc.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {idx + 1}. {doc.title}
                      </p>
                      <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        {doc.fileName} · {new Date(doc.uploadedAt).toLocaleDateString()}
                      </p>
                    </div>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(doc.id)}
                        className="text-rose-500 cursor-pointer"
                        aria-label={`Delete ${doc.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add/Edit Qualification Modal */}
      {qualModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 className="text-sm font-black">
                {editingQualId ? "Edit Qualification" : "Add Academic Qualification"}
              </h3>
              <button
                type="button"
                onClick={() => setQualModalOpen(false)}
                className="text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveQual} className="mt-3 space-y-2.5 text-xs">
              <input
                type="text"
                required
                placeholder="Degree (e.g. M.Sc., B.Ed.)"
                value={qualForm.degree}
                onChange={(e) => setQualForm({ ...qualForm, degree: e.target.value })}
                className={inputCls}
              />
              <input
                type="text"
                placeholder="Specialization / Subject"
                value={qualForm.specialization}
                onChange={(e) => setQualForm({ ...qualForm, specialization: e.target.value })}
                className={inputCls}
              />
              <input
                type="text"
                placeholder="Institution / University"
                value={qualForm.institution}
                onChange={(e) => setQualForm({ ...qualForm, institution: e.target.value })}
                className={inputCls}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Year of Passing"
                  value={qualForm.year}
                  onChange={(e) => setQualForm({ ...qualForm, year: e.target.value })}
                  className={inputCls}
                />
                <input
                  type="text"
                  placeholder="Percentage / CGPA"
                  value={qualForm.score}
                  onChange={(e) => setQualForm({ ...qualForm, score: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQualModalOpen(false)}
                  className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add/Edit Certification Modal */}
      {certModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 className="text-sm font-black">
                {editingCertId ? "Edit Certification" : "Add Professional Certification"}
              </h3>
              <button
                type="button"
                onClick={() => setCertModalOpen(false)}
                className="text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCert} className="mt-3 space-y-2.5 text-xs">
              <input
                type="text"
                required
                placeholder="Certification / Course Name (e.g. CTET)"
                value={certForm.name}
                onChange={(e) => setCertForm({ ...certForm, name: e.target.value })}
                className={inputCls}
              />
              <input
                type="text"
                placeholder="Issuing Organization (e.g. CBSE)"
                value={certForm.issuer}
                onChange={(e) => setCertForm({ ...certForm, issuer: e.target.value })}
                className={inputCls}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Year"
                  value={certForm.year}
                  onChange={(e) => setCertForm({ ...certForm, year: e.target.value })}
                  className={inputCls}
                />
                <input
                  type="text"
                  placeholder="Validity (e.g. Lifetime)"
                  value={certForm.validity}
                  onChange={(e) => setCertForm({ ...certForm, validity: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCertModalOpen(false)}
                  className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Detail Modal */}
      {viewingItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A] space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">{viewingItem.title}</h3>
              <button
                type="button"
                onClick={() => setViewingItem(null)}
                className="text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[#475569] dark:text-[#CBD5E1]">{viewingItem.details}</p>
          </div>
        </div>
      )}
    </div>
  );
}
