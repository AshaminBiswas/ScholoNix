export type StudioWorkflowId =
  | "report-cards"
  | "fee-receipts"
  | "class-calls"
  | "file-sharing";

export interface StudioStep {
  id: string;
  title: string;
  detail: string;
  icon: "pencil" | "palette" | "file-text" | "wallet" | "sparkles" | "download" | "users" | "phone" | "video" | "folder" | "shield" | "send";
  tone: "lavender" | "amber" | "mint" | "sky";
}

export interface StudioWorkflowConfig {
  id: StudioWorkflowId;
  buttonLabel: string;
  buttonIcon: "graduation-cap" | "receipt" | "video" | "folder";
  cardTitle: string;
  cardSubtitle: string;
  steps: [StudioStep, StudioStep, StudioStep];
  outputTitle: string;
  outputSubtitle: string;
  outputIcon: "archive" | "file-check" | "phone-call" | "cloud-check";
  completionLabel: string;
}

export const STUDIO_WORKFLOWS: [StudioWorkflowConfig, ...StudioWorkflowConfig[]] = [
  {
    id: "report-cards",
    buttonLabel: "Report cards",
    buttonIcon: "graduation-cap",
    cardTitle: "Report Card Studio",
    cardSubtitle: "Sample preview",
    steps: [
      {
        id: "marks",
        title: "Enter marks",
        detail: "Class 10-A · Science",
        icon: "pencil",
        tone: "lavender",
      },
      {
        id: "theme",
        title: "Choose a theme",
        detail: "Royal Indigo · 1 of 12",
        icon: "palette",
        tone: "amber",
      },
      {
        id: "pdfs",
        title: "Generate PDFs",
        detail: "40 student reports",
        icon: "file-text",
        tone: "mint",
      },
    ],
    outputTitle: "Class ZIP ready",
    outputSubtitle: "40 PDFs in one download",
    outputIcon: "archive",
    completionLabel: "Report card PDFs generated",
  },
  {
    id: "fee-receipts",
    buttonLabel: "Fee receipts",
    buttonIcon: "receipt",
    cardTitle: "Fee Receipt Engine",
    cardSubtitle: "Sample preview",
    steps: [
      {
        id: "record",
        title: "Record payment",
        detail: "Term 2 · ₹18,500",
        icon: "wallet",
        tone: "lavender",
      },
      {
        id: "populate",
        title: "Auto-fill receipt",
        detail: "Student & ledger details",
        icon: "sparkles",
        tone: "amber",
      },
      {
        id: "generate",
        title: "Generate PDF receipt",
        detail: "Receipt #SN-2041 cached",
        icon: "download",
        tone: "mint",
      },
    ],
    outputTitle: "Receipt ready to download",
    outputSubtitle: "Instant verified PDF on CDN",
    outputIcon: "file-check",
    completionLabel: "Fee receipt PDF ready",
  },
  {
    id: "class-calls",
    buttonLabel: "Class calls",
    buttonIcon: "video",
    cardTitle: "Class Call Workspace",
    cardSubtitle: "Sample preview",
    steps: [
      {
        id: "mode",
        title: "Choose call mode",
        detail: "1:1 or teacher group",
        icon: "video",
        tone: "lavender",
      },
      {
        id: "participants",
        title: "Select participants",
        detail: "Class 8-B · 32 members",
        icon: "users",
        tone: "sky",
      },
      {
        id: "start",
        title: "Start the call",
        detail: "HD audio & Bluetooth",
        icon: "phone",
        tone: "mint",
      },
    ],
    outputTitle: "Call preview ready",
    outputSubtitle: "Teacher-hosted encrypted room",
    outputIcon: "phone-call",
    completionLabel: "Calling interface preview ready",
  },
  {
    id: "file-sharing",
    buttonLabel: "File sharing",
    buttonIcon: "folder",
    cardTitle: "Private R2 Vault",
    cardSubtitle: "Sample preview",
    steps: [
      {
        id: "select",
        title: "Select document",
        detail: "PDF, PPT, DOCX or ZIP",
        icon: "folder",
        tone: "lavender",
      },
      {
        id: "validate",
        title: "Validate type & size",
        detail: "Magic-byte · 100 MB max",
        icon: "shield",
        tone: "amber",
      },
      {
        id: "share",
        title: "Share document",
        detail: "Signed short-lived URL",
        icon: "send",
        tone: "mint",
      },
    ],
    outputTitle: "Shared securely",
    outputSubtitle: "Stored in private 100 MB R2 vault",
    outputIcon: "cloud-check",
    completionLabel: "Document shared successfully",
  },
];
