import type { SchoolEventsWorkspaceSnapshot } from "./types";

function escapeXml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function downloadExcelWorkbook(
  sheetName: string,
  headers: Array<{ label: string; width: number }>,
  rows: Array<Array<string | number>>,
  filename: string,
) {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const cols = headers.map((h) => `<Column ss:Width="${h.width}"/>`).join("");
  const headerCells = headers
    .map(
      (h) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h.label)}</Data></Cell>`,
    )
    .join("");

  const dataRows = rows
    .map(
      (row) =>
        `<Row>${row
          .map((cell) =>
            typeof cell === "number"
              ? `<Cell><Data ss:Type="Number">${cell}</Data></Cell>`
              : `<Cell><Data ss:Type="String">${escapeXml(String(cell))}</Data></Cell>`,
          )
          .join("")}</Row>`,
    )
    .join("");

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#4F46E5" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${escapeXml(sheetName)}">
  <Table>
   ${cols}
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function exportParticipantsExcel(
  snapshot: SchoolEventsWorkspaceSnapshot,
  eventIdFilter = "ALL",
) {
  const list = snapshot.participants.filter(
    (p) => eventIdFilter === "ALL" || p.eventId === eventIdFilter,
  );
  downloadExcelWorkbook(
    "Participants",
    [
      { label: "Event", width: 160 },
      { label: "Participant Name", width: 150 },
      { label: "Role", width: 85 },
      { label: "Class", width: 85 },
      { label: "House / Team", width: 100 },
      { label: "Attendance", width: 95 },
      { label: "Remarks", width: 140 },
    ],
    list.map((p) => [
      p.eventTitle || "School Event",
      p.participantName,
      p.role,
      p.className || "—",
      p.houseOrTeam || "—",
      p.attendanceStatus,
      p.remarks || "",
    ]),
    `event-participants-${snapshot.academicYear.replace(/\s+/g, "")}.xls`,
  );
}

export function exportVolunteersExcel(
  snapshot: SchoolEventsWorkspaceSnapshot,
  eventIdFilter = "ALL",
) {
  const list = (snapshot.volunteers ?? []).filter(
    (v) => eventIdFilter === "ALL" || v.eventId === eventIdFilter,
  );
  downloadExcelWorkbook(
    "Volunteers",
    [
      { label: "Event", width: 160 },
      { label: "Volunteer Name", width: 150 },
      { label: "Role", width: 85 },
      { label: "Duty", width: 140 },
      { label: "Venue", width: 110 },
      { label: "Shift Time", width: 100 },
      { label: "Phone", width: 100 },
      { label: "Status", width: 90 },
    ],
    list.map((v) => [
      v.eventTitle || "School Event",
      v.volunteerName,
      v.role,
      v.dutyTitle,
      v.assignedVenue || "—",
      v.shiftTime || "—",
      v.contactPhone || "—",
      v.status,
    ]),
    `event-volunteers-${snapshot.academicYear.replace(/\s+/g, "")}.xls`,
  );
}

export function exportWinnersExcel(
  snapshot: SchoolEventsWorkspaceSnapshot,
  eventIdFilter = "ALL",
) {
  const list = (snapshot.winners ?? []).filter(
    (w) => eventIdFilter === "ALL" || w.eventId === eventIdFilter,
  );
  downloadExcelWorkbook(
    "Winners",
    [
      { label: "Event", width: 150 },
      { label: "Contest", width: 140 },
      { label: "Position", width: 75 },
      { label: "Winner Name", width: 150 },
      { label: "Class", width: 80 },
      { label: "House / Team", width: 100 },
      { label: "Award", width: 110 },
      { label: "Points", width: 65 },
      { label: "Published", width: 75 },
    ],
    list.map((w) => [
      w.eventTitle || "School Event",
      w.competitionName || "General",
      w.position,
      w.winnerName,
      w.className || "—",
      w.houseOrTeam || "—",
      w.awardTitle || "—",
      w.scorePoints,
      w.isPublished ? "Yes" : "Draft",
    ]),
    `event-winners-${snapshot.academicYear.replace(/\s+/g, "")}.xls`,
  );
}

export function exportEventsSummaryExcel(snapshot: SchoolEventsWorkspaceSnapshot) {
  downloadExcelWorkbook(
    "School Events",
    [
      { label: "Title", width: 170 },
      { label: "Category", width: 100 },
      { label: "Type", width: 100 },
      { label: "Start Date", width: 90 },
      { label: "End Date", width: 90 },
      { label: "Venue", width: 120 },
      { label: "Status", width: 85 },
      { label: "Participants", width: 80 },
    ],
    snapshot.events.map((ev) => [
      ev.title,
      ev.categoryName,
      ev.eventType,
      ev.startDate,
      ev.endDate,
      ev.venueName || "—",
      ev.status,
      ev.registeredParticipantsCount ?? ev.expectedParticipants,
    ]),
    `school-events-${snapshot.academicYear.replace(/\s+/g, "")}.xls`,
  );
}
