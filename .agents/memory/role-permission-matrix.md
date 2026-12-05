# Canonical Role-Permission Matrix

Source of truth in code: [permissions.ts](file:///d:/ScholoNix/src/server/authorization/permissions.ts)

| Role | Portal Scope | Summary Capabilities |
|---|---|---|
| `PLATFORM_SUPER_ADMIN` | Company Admin | Cross-tenant governance, plans, feature overrides, billing, suspension, audit logs |
| `SCHOOL_ADMIN` | School Admin | Full tenant administration across academics, students, staff, fees, exams, events, settings |
| `PRINCIPAL` | School Admin | Academic & operational leadership, publishing timetables/results, staff leave/approvals |
| `ACCOUNTANT` | School Admin | Fee plans, collections, receipts, concessions, refunds, dues reporting |
| `TEACHER` | Teacher Portal | Assigned classes/subjects, student attendance, homework, marks entry, parent communication |
| `STAFF` | Staff / Operations | Non-teaching campus operations, library/transport/front-desk tasks per assigned permissions |
| `DRIVER` *(Mobile Driver App)* | Driver App | Assigned bus routes, trip start/end, student pickup/drop check-ins, live GPS stream, SOS |
| `PARENT` / `GUARDIAN` | Parent Portal / Campus App | Linked wards' attendance, fee payments, published report cards, notices, live bus tracking |
| `STUDENT` | Student Portal / Campus App | Own timetable, homework, published exam results, notices, library card |
