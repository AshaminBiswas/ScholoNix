import "server-only";

export interface StudentAccountEmailParams {
  studentName: string;
  studentLoginId: string;
  schoolName: string;
  loginUrl: string;
  activationUrl: string;
  temporaryPassword?: string | null;
  supportEmail?: string | null;
  supportPhone?: string | null;
  expiresHours?: number;
}

export interface ParentAccountEmailParams {
  parentName: string;
  linkedStudentNames: string[];
  parentLoginId: string;
  schoolName: string;
  loginUrl: string;
  activationUrl: string;
  temporaryPassword?: string | null;
  supportEmail?: string | null;
  supportPhone?: string | null;
  expiresHours?: number;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderCredentialBlock(params: {
  loginId: string;
  activationUrl: string;
  loginUrl: string;
  temporaryPassword?: string | null;
  expiresHours: number;
}): string {
  const tempBlock = params.temporaryPassword
    ? `
      <tr>
        <td style="padding:8px 0;color:#475569;font-size:13px;">Temporary Password (Single-Use)</td>
        <td style="padding:8px 0;text-align:right;font-family:'DM Mono',monospace;font-weight:700;font-size:14px;color:#0F172A;">
          <span style="background:#F3E8FF;color:#5B21B6;padding:4px 10px;border-radius:8px;">${escapeHtml(params.temporaryPassword)}</span>
        </td>
      </tr>`
    : "";

  return `
    <div style="background:linear-gradient(135deg,#F5F3FF 0%,#EFF6FF 55%,#ECFEFF 100%);border:1px solid #C4B5FD;border-radius:16px;padding:16px;margin:16px 0;">
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td style="padding:8px 0;color:#475569;font-size:13px;">Assigned Login ID</td>
          <td style="padding:8px 0;text-align:right;font-family:'DM Mono',monospace;font-weight:700;font-size:14px;color:#0F172A;">
            <span style="background:#FFFFFF;border:1px solid #DDD6FE;padding:4px 10px;border-radius:8px;">${escapeHtml(params.loginId)}</span>
          </td>
        </tr>
        ${tempBlock}
      </table>
      <div style="margin-top:16px;text-align:center;">
        <a href="${escapeHtml(params.activationUrl)}" style="display:inline-block;background:linear-gradient(90deg,#6D28D9 0%,#2563EB 55%,#0E7490 100%);color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:999px;">
          Activate Account &amp; Set Password
        </a>
      </div>
      <p style="margin:12px 0 0;font-size:12px;color:#475569;text-align:center;">
        Or sign in at <a href="${escapeHtml(params.loginUrl)}" style="color:#6D28D9;font-weight:600;">${escapeHtml(params.loginUrl)}</a> (expires in ${params.expiresHours} hours).
      </p>
    </div>
  `;
}

export function buildStudentAccountEmail(params: StudentAccountEmailParams): {
  subject: string;
  text: string;
  html: string;
} {
  const expiresHours = params.expiresHours ?? 48;
  const supportEmail = params.supportEmail || "support@scholonix.com";
  const supportPhone = params.supportPhone || "";
  const subject = `${params.schoolName} — Student Portal Account & Activation`;

  const textLines = [
    `Hello ${params.studentName},`,
    "",
    `Your Student Portal account for ${params.schoolName} has been created.`,
    "",
    `Student Login ID: ${params.studentLoginId}`,
    params.temporaryPassword
      ? `Single-Use Temporary Password: ${params.temporaryPassword}`
      : "",
    `Activation Link (Single-Use, expires in ${expiresHours}h): ${params.activationUrl}`,
    `Login Page: ${params.loginUrl}`,
    "",
    "Important First-Login Instructions:",
    "- You do NOT need to enter a School ID during login.",
    "- Sign in using your Login ID, registered email, or mobile number.",
    "- On your first login, you will be required to set a strong new password before accessing your dashboard.",
    "",
    `Support: ${supportEmail}${supportPhone ? ` | ${supportPhone}` : ""}`,
  ].filter((line) => line !== undefined);

  const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:20px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#0F0C29 0%,#6D28D9 55%,#2563EB 100%);padding:24px;color:#FFFFFF;">
        <p style="margin:0;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#22D3EE;font-weight:700;">ScholoNix Campus</p>
        <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;">Welcome to ${escapeHtml(params.schoolName)}</h1>
      </div>
      <div style="padding:24px;color:#0F172A;line-height:1.6;font-size:14px;">
        <p style="margin:0 0 12px;">Hello <strong>${escapeHtml(params.studentName)}</strong>,</p>
        <p style="margin:0 0 12px;">Your Student Portal account is ready. Use your Login ID, registered email, or mobile number to sign in (no School ID required).</p>
        ${renderCredentialBlock({
          loginId: params.studentLoginId,
          activationUrl: params.activationUrl,
          loginUrl: params.loginUrl,
          temporaryPassword: params.temporaryPassword,
          expiresHours,
        })}
        <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;padding:12px 14px;font-size:12.5px;color:#92400E;">
          <strong>First-Login Password Policy:</strong> For your security, temporary credentials are single-use. Upon your first login, you must create a strong new password before accessing the dashboard.
        </div>
        <p style="margin:18px 0 0;font-size:12px;color:#64748B;">
          Need help? Contact school support at <strong>${escapeHtml(supportEmail)}</strong>${supportPhone ? ` or <strong>${escapeHtml(supportPhone)}</strong>` : ""}.
        </p>
      </div>
    </div>
  `;

  return { subject, text: textLines.join("\n"), html };
}

export function buildParentAccountEmail(params: ParentAccountEmailParams): {
  subject: string;
  text: string;
  html: string;
} {
  const expiresHours = params.expiresHours ?? 48;
  const supportEmail = params.supportEmail || "support@scholonix.com";
  const supportPhone = params.supportPhone || "";
  const childrenLabel =
    params.linkedStudentNames.length > 0
      ? params.linkedStudentNames.join(", ")
      : "your child";
  const subject = `${params.schoolName} — Parent Portal Account & Activation`;

  const textLines = [
    `Dear ${params.parentName},`,
    "",
    `Your Parent Portal account for ${params.schoolName} is ready and linked to: ${childrenLabel}.`,
    "",
    `Parent Login ID: ${params.parentLoginId}`,
    params.temporaryPassword
      ? `Single-Use Temporary Password: ${params.temporaryPassword}`
      : "",
    `Activation Link (Single-Use, expires in ${expiresHours}h): ${params.activationUrl}`,
    `Login Page: ${params.loginUrl}`,
    "",
    "Important First-Login Instructions:",
    "- You do NOT need to enter a School ID during login.",
    "- Sign in with your Login ID, registered email, or mobile number.",
    "- On first login, you will be required to update your temporary password to a strong personal password.",
    "",
    `Support: ${supportEmail}${supportPhone ? ` | ${supportPhone}` : ""}`,
  ].filter((line) => line !== undefined);

  const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:20px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#0F0C29 0%,#6D28D9 55%,#0E7490 100%);padding:24px;color:#FFFFFF;">
        <p style="margin:0;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#22D3EE;font-weight:700;">ScholoNix Parent Portal</p>
        <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;">${escapeHtml(params.schoolName)}</h1>
      </div>
      <div style="padding:24px;color:#0F172A;line-height:1.6;font-size:14px;">
        <p style="margin:0 0 12px;">Dear <strong>${escapeHtml(params.parentName)}</strong>,</p>
        <p style="margin:0 0 12px;">Your Parent Portal account is active and linked to <strong>${escapeHtml(childrenLabel)}</strong>. You can sign in using your Login ID, registered email, or mobile number (no School ID required).</p>
        ${renderCredentialBlock({
          loginId: params.parentLoginId,
          activationUrl: params.activationUrl,
          loginUrl: params.loginUrl,
          temporaryPassword: params.temporaryPassword,
          expiresHours,
        })}
        <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;padding:12px 14px;font-size:12.5px;color:#92400E;">
          <strong>First-Login Password Policy:</strong> Temporary credentials are single-use and expire in ${expiresHours} hours. You will be prompted to set a strong new password on your first sign-in.
        </div>
        <p style="margin:18px 0 0;font-size:12px;color:#64748B;">
          Support: <strong>${escapeHtml(supportEmail)}</strong>${supportPhone ? ` | <strong>${escapeHtml(supportPhone)}</strong>` : ""}.
        </p>
      </div>
    </div>
  `;

  return { subject, text: textLines.join("\n"), html };
}

export function buildAccountSmsMessage(params: {
  schoolName: string;
  recipientRole: "Student" | "Parent";
  loginId: string;
  temporaryPassword?: string | null;
  activationUrl: string;
}): string {
  const pwdPart = params.temporaryPassword
    ? ` Temp Pass: ${params.temporaryPassword} (change on 1st login).`
    : "";
  return `${params.schoolName} (${params.recipientRole} Portal): Login ID ${params.loginId}.${pwdPart} Activate: ${params.activationUrl}`;
}
