"use client";

import React, { useMemo } from "react";
import {
  AlertCircle,
  Calendar,
  Droplet,
  GraduationCap,
  Home,
  MapPin,
  Phone,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import type { StudentRecord, StudentSettingRecord } from "@/modules/students/types";
import {
  resolveIdCardFontCssClass,
  type StudentIdCardCustomization,
} from "@/modules/students/id-card-templates";
import { buildUniqueStudentQrMatrix } from "@/modules/students/id-card-codes";

function UniqueQrCodeSvg({
  payload,
  color,
  sizeClass = "h-10 w-10",
}: {
  payload: string;
  color: string;
  sizeClass?: string;
}) {
  const matrix = useMemo(() => buildUniqueStudentQrMatrix(payload), [payload]);
  const size = matrix.length;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={`${sizeClass} shrink-0 rounded-[4px] bg-white p-[2px] ring-1 ring-[#CBD5E1] dark:ring-[#334155]`}
      shapeRendering="crispEdges"
      aria-label={`QR code for ${payload}`}
    >
      {matrix.map((row, rIdx) =>
        row.map((isDark, cIdx) =>
          isDark ? (
            <rect
              key={`${rIdx}-${cIdx}`}
              x={cIdx}
              y={rIdx}
              width={1}
              height={1}
              fill={color}
            />
          ) : null,
        ),
      )}
    </svg>
  );
}

function SchoolLogoMark({
  schoolName,
  schoolLogoUrl,
  primaryColor,
  secondaryColor,
}: {
  schoolName: string;
  schoolLogoUrl?: string | null;
  primaryColor: string;
  secondaryColor: string;
}) {
  if (schoolLogoUrl && (schoolLogoUrl.startsWith("http") || schoolLogoUrl.startsWith("/"))) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={schoolLogoUrl}
        alt={`${schoolName} logo`}
        className="h-7 w-7 shrink-0 rounded-lg border-[1.5px] bg-white object-contain p-0.5 shadow-xs"
        style={{ borderColor: secondaryColor }}
      />
    );
  }
  return (
    <span
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-[1.5px] bg-white shadow-xs dark:bg-[#1E293B]"
      style={{
        borderColor: secondaryColor,
        color: primaryColor,
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      <ShieldCheck className="h-4 w-4" />
    </span>
  );
}

function CardShell({
  children,
  fontClass,
  includeBleedMarks,
}: {
  children: React.ReactNode;
  fontClass: string;
  includeBleedMarks: boolean;
}) {
  return (
    <div
      className={`relative mx-auto w-full max-w-[262px] ${
        includeBleedMarks ? "rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]" : ""
      }`}
    >
      {includeBleedMarks && (
        <>
          <span className="pointer-events-none absolute top-1 left-2.5 h-2 w-px bg-[#475569] dark:bg-[#94A3B8]" />
          <span className="pointer-events-none absolute top-2.5 left-1 h-px w-2 bg-[#475569] dark:bg-[#94A3B8]" />
          <span className="pointer-events-none absolute top-1 right-2.5 h-2 w-px bg-[#475569] dark:bg-[#94A3B8]" />
          <span className="pointer-events-none absolute top-2.5 right-1 h-px w-2 bg-[#475569] dark:bg-[#94A3B8]" />
          <span className="pointer-events-none absolute bottom-1 left-2.5 h-2 w-px bg-[#475569] dark:bg-[#94A3B8]" />
          <span className="pointer-events-none absolute bottom-2.5 left-1 h-px w-2 bg-[#475569] dark:bg-[#94A3B8]" />
          <span className="pointer-events-none absolute bottom-1 right-2.5 h-2 w-px bg-[#475569] dark:bg-[#94A3B8]" />
          <span className="pointer-events-none absolute bottom-2.5 right-1 h-px w-2 bg-[#475569] dark:bg-[#94A3B8]" />
        </>
      )}
      <div
        className={`relative flex w-full aspect-[54/86] flex-col overflow-hidden rounded-[16px] border border-[#CBD5E1] bg-white shadow-md dark:border-[#334155] dark:bg-[#0F172A] ${fontClass}`}
        style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
      >
        {children}
      </div>
    </div>
  );
}

function CardHeaderWave({
  primaryColor,
  secondaryColor,
  showLanyardSlot,
}: {
  primaryColor: string;
  secondaryColor: string;
  showLanyardSlot: boolean;
}) {
  return (
    <div className="relative z-10 h-[36px] w-full shrink-0">
      <svg
        viewBox="0 0 270 40"
        className="absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0,0 L270,0 L270,22 Q135,40 0,32 Z" fill={secondaryColor} />
        <path d="M0,0 L270,0 L270,15 Q135,32 0,24 Z" fill={primaryColor} />
      </svg>

      {showLanyardSlot && (
        <div className="relative z-20 flex justify-center pt-[7px]">
          <div
            title="Lanyard Slot Area (14 × 3.2 mm)"
            className="h-[10px] w-[52px] rounded-full border border-white/70 bg-[#F1F5F9] shadow-inner dark:bg-[#090A1A]"
          />
        </div>
      )}
    </div>
  );
}

function CardFooterWave({
  primaryColor,
  secondaryColor,
  accentColor,
  label,
}: {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  label: string;
}) {
  return (
    <div className="relative z-10 h-[30px] w-full shrink-0 overflow-hidden">
      <svg
        viewBox="0 0 270 36"
        className="absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0,16 Q175,34 270,0 L270,36 L0,36 Z" fill={accentColor} />
        <path d="M0,10 Q150,28 270,8 L270,36 L0,36 Z" fill={secondaryColor} />
        <path d="M0,14 Q140,30 270,13 L270,36 L0,36 Z" fill={primaryColor} />
      </svg>
      <div className="relative z-10 flex h-full items-end justify-center gap-1.5 px-3.5 pb-[6px] text-[8.5px] font-bold leading-none text-white">
        <Calendar className="h-2.5 w-2.5 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
    </div>
  );
}

export function StudentIdCardPreview({
  student,
  schoolName,
  schoolLogoUrl,
  settings,
  customization,
}: {
  student: StudentRecord;
  schoolName: string;
  schoolLogoUrl?: string | null;
  settings: StudentSettingRecord;
  customization: StudentIdCardCustomization;
}) {
  const initials = student.studentName.slice(0, 2).toUpperCase();
  const {
    primaryColor,
    secondaryColor,
    accentColor,
    fontId,
    showLanyardSlot,
    includeBleedMarks,
  } = customization;
  const fontClass = resolveIdCardFontCssClass(fontId);
  const qrPayload = `${student.schoolId}:${student.id}:${student.admissionNumber}`;
  const addressText = [student.address?.addressLine1, student.address?.city]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
      {/* ================= FRONT SIDE ================= */}
      <div className="space-y-1.5">
        <p className="text-center text-[10px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] print:hidden">
          Front Side
        </p>
        <CardShell fontClass={fontClass} includeBleedMarks={includeBleedMarks}>
          <CardHeaderWave
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
            showLanyardSlot={showLanyardSlot}
          />

          {/* Subtle watermark */}
          <svg
            viewBox="0 0 120 120"
            className="pointer-events-none absolute top-[118px] right-1 h-28 w-28 opacity-[0.06] dark:opacity-[0.09]"
            fill={accentColor}
            aria-hidden="true"
          >
            <path d="M60 12L14 42h12v62h68V42h12L60 12zm-8 76H36V66h16v22zm24 0H60V66h16v22zm-8-34a8 8 0 110-16 8 8 0 010 16z" />
          </svg>

          {/* School Logo + Name + STUDENT ID CARD Pill */}
          <div className="relative z-10 shrink-0 px-3.5 pt-1 text-center">
            <div className="mx-auto inline-flex max-w-full items-center justify-center gap-2">
              <SchoolLogoMark
                schoolName={schoolName}
                schoolLogoUrl={schoolLogoUrl}
                primaryColor={primaryColor}
                secondaryColor={secondaryColor}
              />
              <div className="h-6 w-px shrink-0 bg-[#CBD5E1] dark:bg-[#334155]" />
              <div className="min-w-0 text-left">
                <h4 className="truncate text-[11px] font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  {schoolName}
                </h4>
                <p className="truncate text-[7.5px] font-semibold leading-tight text-[#475569] dark:text-[#94A3B8]">
                  {settings.idCardConfig.motto || "Official Student Identity Card"}
                </p>
              </div>
            </div>

            <div className="mt-2 flex justify-center">
              <span
                className="inline-flex items-center justify-center rounded-full border-x-[6px] px-4 py-[3px] text-[9px] font-extrabold leading-none tracking-[0.08em] text-white uppercase shadow-xs"
                style={{
                  backgroundColor: primaryColor,
                  borderColor: secondaryColor,
                }}
              >
                STUDENT ID CARD
              </span>
            </div>
          </div>

          {/* Centered Photo, Name, ID Pill & Centered Details */}
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-3.5 py-1.5 text-center">
            <div
              className="flex h-[70px] w-[66px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] border-[1.5px] bg-[#F1F5F9] text-lg font-black shadow-xs dark:bg-[#1E293B]"
              style={{ borderColor: primaryColor, color: primaryColor }}
            >
              {student.photoKey &&
              (student.photoKey.startsWith("http") || student.photoKey.startsWith("/")) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={student.photoKey}
                  alt={student.studentName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>

            <p className="mt-1.5 max-w-full truncate text-[13px] font-black leading-tight tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {student.studentName}
            </p>

            <div
              className="mt-1 inline-flex items-center justify-center rounded-full border px-3 py-[2px] text-[8.5px] font-extrabold leading-none text-[#0F172A] dark:text-[#F8FAFC]"
              style={{ borderColor: secondaryColor }}
            >
              Student ID: {student.admissionNumber}
            </div>

            {/* Centered & Vertically-Aligned Details with Mandatory Icons */}
            <div className="mt-2 mx-auto w-[196px] space-y-[4.5px] text-[9px] leading-none text-left text-[#0F172A] dark:text-[#E2E8F0]">
              <div className="grid grid-cols-[14px_60px_8px_1fr] items-center gap-x-1">
                <span
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  <GraduationCap className="h-2.5 w-2.5" />
                </span>
                <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">Class / Sec</span>
                <span className="text-center text-[#64748B]">:</span>
                <span className="truncate font-bold">
                  {student.currentGrade} - {student.currentSection}
                </span>
              </div>

              {student.dateOfBirth && (
                <div className="grid grid-cols-[14px_60px_8px_1fr] items-center gap-x-1">
                  <span
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <Calendar className="h-2.5 w-2.5" />
                  </span>
                  <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">Date of Birth</span>
                  <span className="text-center text-[#64748B]">:</span>
                  <span className="truncate font-semibold">{student.dateOfBirth}</span>
                </div>
              )}

              {settings.idCardConfig.showBloodGroup && (
                <div className="grid grid-cols-[14px_60px_8px_1fr] items-center gap-x-1">
                  <span
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <Droplet className="h-2.5 w-2.5" />
                  </span>
                  <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">Blood Group</span>
                  <span className="text-center text-[#64748B]">:</span>
                  <span className="truncate font-semibold">{student.bloodGroup || "—"}</span>
                </div>
              )}

              {settings.idCardConfig.showGuardianPhone && (
                <div className="grid grid-cols-[14px_60px_8px_1fr] items-center gap-x-1">
                  <span
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <Phone className="h-2.5 w-2.5" />
                  </span>
                  <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">Parent</span>
                  <span className="text-center text-[#64748B]">:</span>
                  <span className="truncate font-semibold tabular-nums">{student.guardianPhone}</span>
                </div>
              )}
            </div>
          </div>

          {/* Footer: QR Code Only + Principal Signature */}
          <div className="relative z-10 shrink-0 px-4 pb-1.5">
            <div className="border-t border-[#CBD5E1] pt-1.5 dark:border-[#334155]">
              <div className="flex items-center justify-around gap-3">
                <div className="flex flex-col items-center">
                  <UniqueQrCodeSvg payload={qrPayload} color={primaryColor} sizeClass="h-10 w-10" />
                  <span className="mt-0.5 font-mono text-[7px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    {student.admissionNumber}
                  </span>
                </div>

                <div className="h-10 w-px bg-[#CBD5E1] dark:bg-[#334155]" />

                <div className="flex flex-col items-center text-center">
                  <svg
                    viewBox="0 0 80 26"
                    className="h-5 w-14 text-[#0F172A] dark:text-[#E2E8F0]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M8 18 C16 6, 26 22, 34 11 C40 4, 42 19, 50 13 C56 9, 64 15, 72 12" />
                  </svg>
                  <div
                    className="w-16 border-t-[1.5px] pt-[2px] text-[7.5px] font-bold leading-none text-[#0F172A] dark:text-[#E2E8F0]"
                    style={{ borderColor: secondaryColor }}
                  >
                    Principal
                  </div>
                </div>
              </div>
            </div>
          </div>

          <CardFooterWave
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
            accentColor={accentColor}
            label={`Academic Year: ${student.currentAcademicYear}`}
          />
        </CardShell>
      </div>

      {/* ================= BACK SIDE ================= */}
      <div className="space-y-1.5">
        <p className="text-center text-[10px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] print:hidden">
          Back Side
        </p>
        <CardShell fontClass={fontClass} includeBleedMarks={includeBleedMarks}>
          <CardHeaderWave
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
            showLanyardSlot={showLanyardSlot}
          />

          <div className="relative z-10 flex flex-1 flex-col items-center justify-between px-4 py-2 text-center">
            {/* School Logo & Back Header */}
            <div className="flex flex-col items-center">
              <SchoolLogoMark
                schoolName={schoolName}
                schoolLogoUrl={schoolLogoUrl}
                primaryColor={primaryColor}
                secondaryColor={secondaryColor}
              />
              <h4 className="mt-1 text-[10.5px] font-black text-[#0F172A] truncate max-w-[200px] dark:text-[#F8FAFC]">
                {schoolName}
              </h4>
              <span
                className="mt-1 inline-flex items-center rounded-full border-x-4 px-3 py-[2px] text-[8px] font-extrabold tracking-wider text-white uppercase"
                style={{ backgroundColor: primaryColor, borderColor: secondaryColor }}
              >
                IMPORTANT INFORMATION
              </span>
            </div>

            {/* Centered & Vertically-Aligned Guardian / Emergency / House / Address Details */}
            <div className="mx-auto w-[200px] space-y-1.5 text-left text-[8.5px] leading-none text-[#0F172A] dark:text-[#E2E8F0]">
              {settings.idCardConfig.showGuardianPhone && (
                <div className="grid grid-cols-[14px_56px_8px_1fr] items-center gap-x-1">
                  <span
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <UserCheck className="h-2.5 w-2.5" />
                  </span>
                  <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">Guardian</span>
                  <span className="text-center text-[#64748B]">:</span>
                  <span className="truncate font-bold">{student.guardianName}</span>
                </div>
              )}

              {settings.idCardConfig.showEmergencyContact && (
                <div className="grid grid-cols-[14px_56px_8px_1fr] items-center gap-x-1">
                  <span
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <AlertCircle className="h-2.5 w-2.5" />
                  </span>
                  <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">Emergency</span>
                  <span className="text-center text-[#64748B]">:</span>
                  <span className="truncate font-bold tabular-nums">
                    {student.emergencyContactPhone || student.guardianPhone}
                  </span>
                </div>
              )}

              {student.houseName && (
                <div className="grid grid-cols-[14px_56px_8px_1fr] items-center gap-x-1">
                  <span
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <Home className="h-2.5 w-2.5" />
                  </span>
                  <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">House</span>
                  <span className="text-center text-[#64748B]">:</span>
                  <span className="truncate font-bold">{student.houseName}</span>
                </div>
              )}

              {addressText && (
                <div className="grid grid-cols-[14px_56px_8px_1fr] items-center gap-x-1">
                  <span
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <MapPin className="h-2.5 w-2.5" />
                  </span>
                  <span className="font-semibold text-[#475569] dark:text-[#CBD5E1]">Address</span>
                  <span className="text-center text-[#64748B]">:</span>
                  <span className="truncate font-semibold">{addressText}</span>
                </div>
              )}
            </div>

            {/* Instructions Box */}
            <div className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-[7.5px] leading-relaxed text-[#334155] dark:border-[#334155] dark:bg-[#1E293B]/60 dark:text-[#CBD5E1]">
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Terms &amp; Instructions</p>
              <p>1. This card is non-transferable and property of the school.</p>
              <p>2. Students must wear this ID card inside campus.</p>
              <p>3. If found, please return to the school office.</p>
            </div>

            {/* Centered QR Verification */}
            <div className="flex flex-col items-center">
              <UniqueQrCodeSvg payload={qrPayload} color={primaryColor} sizeClass="h-11 w-11" />
              <span className="mt-0.5 text-[7px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                Scan to Verify · {student.admissionNumber}
              </span>
            </div>
          </div>

          <CardFooterWave
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
            accentColor={accentColor}
            label={settings.idCardConfig.motto || `Valid for AY ${student.currentAcademicYear}`}
          />
        </CardShell>
      </div>
    </div>
  );
}
