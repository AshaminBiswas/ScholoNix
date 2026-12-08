// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TransportWorkspace } from "@/modules/transport/components/transport-workspace";
import type { TransportWorkspaceSnapshot } from "@/modules/transport/types";

function buildTransportWorkspace(
  overrides?: Partial<TransportWorkspaceSnapshot>,
): TransportWorkspaceSnapshot {
  return {
    schoolId: "sch-1",
    schoolName: "Transit Public School",
    schoolSlug: "transit",
    canManageTransport: true,
    viewerRole: "SCHOOL_ADMIN",
    summary: {
      totalVehicles: 1,
      activeVehicles: 1,
      totalRoutes: 1,
      totalStops: 2,
      totalSeatCapacity: 35,
      activeAllocatedStudents: 1,
    },
    vehicles: [
      {
        id: "veh-1",
        schoolId: "sch-1",
        vehicleCode: "VEH-001",
        registrationNumber: "KA01SC4422",
        vehicleType: "BUS",
        seatingCapacity: 35,
        driverName: "Shankar Kumar",
        driverPhone: "9845111222",
        attendantName: "Lakshmi Devi",
        attendantPhone: null,
        emergencyContact: "9845999000",
        status: "ACTIVE",
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
    ],
    routes: [
      {
        id: "rt-1",
        schoolId: "sch-1",
        routeCode: "RT-01",
        routeName: "Indiranagar Express",
        vehicleId: "veh-1",
        vehicleCode: "VEH-001",
        registrationNumber: "KA01SC4422",
        driverName: "Shankar Kumar",
        driverPhone: "9845111222",
        attendantName: "Lakshmi Devi",
        emergencyContact: "9845999000",
        seatingCapacity: 35,
        allocatedSeats: 1,
        status: "ACTIVE",
        stops: [
          {
            id: "stop-1",
            stopOrder: 1,
            stopName: "CMH Road Metro",
            pickupTime: "07:25",
            dropTime: "15:10",
            landmark: "Near Pillar 78",
            monthlyFeeInr: null,
          },
          {
            id: "stop-2",
            stopOrder: 2,
            stopName: "Domlur Flyover",
            pickupTime: "07:40",
            dropTime: "14:55",
            landmark: null,
            monthlyFeeInr: null,
          },
        ],
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
    ],
    allocations: [
      {
        id: "alloc-1",
        schoolId: "sch-1",
        allocationRef: "TRN-2026-0001",
        studentId: "stu-1",
        studentName: "Aarav Rao",
        admissionNumber: "ADM-2026-001",
        className: "Class VII",
        sectionName: "A",
        routeId: "rt-1",
        routeCode: "RT-01",
        routeName: "Indiranagar Express",
        stopId: "stop-1",
        stopName: "CMH Road Metro",
        pickupTime: "07:25",
        dropTime: "15:10",
        vehicleCode: "VEH-001",
        registrationNumber: "KA01SC4422",
        driverName: "Shankar Kumar",
        driverPhone: "9845111222",
        attendantName: "Lakshmi Devi",
        emergencyContact: "9845999000",
        tripMode: "BOTH_WAYS",
        status: "ACTIVE",
        allocatedAt: "2026-12-01",
        releasedAt: null,
        remarks: null,
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-01T08:00:00.000Z",
      },
    ],
    studentOptions: [
      {
        id: "stu-1",
        studentName: "Aarav Rao",
        admissionNumber: "ADM-2026-001",
        className: "Class VII",
        sectionName: "A",
      },
      {
        id: "stu-2",
        studentName: "Riya Hegde",
        admissionNumber: "ADM-2026-002",
        className: "Class VII",
        sectionName: "A",
      },
    ],
    ...overrides,
  };
}

describe("Transport Basic Micro-Structure UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders dual light/dark cards, route stops, and creates a new route", async () => {
    const initial = buildTransportWorkspace();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, workspace: initial }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(
      <TransportWorkspace initialWorkspace={initial} planTier="ESSENTIAL" />,
    );

    expect(screen.getByText("Transport")).toBeTruthy();
    expect(container.querySelector(".dark\\:bg-\\[\\#0F172A\\]\\/95")).toBeTruthy();
    expect(container.querySelector(".dark\\:text-\\[\\#F8FAFC\\]")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Routes & Stops (1)" }));
    expect(screen.getAllByText("Indiranagar Express").length).toBeGreaterThan(0);
    expect(screen.getAllByText("#1 CMH Road Metro").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Add Route" }));
    fireEvent.change(screen.getByLabelText("Route Code"), { target: { value: "RT-02" } });
    fireEvent.change(screen.getByLabelText("Route Name"), { target: { value: "Whitefield Loop" } });
    fireEvent.change(screen.getByLabelText("Stop 1 Name"), { target: { value: "Marathahalli" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Route" }));

    const getPostCalls = () =>
      fetchMock.mock.calls.filter(
        ([url, init]) => url === "/api/school/transport" && init?.method === "POST",
      );

    await waitFor(() => expect(getPostCalls()).toHaveLength(1));
    expect(JSON.parse(String(getPostCalls()[0]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "UPSERT_ROUTE",
      routeCode: "RT-02",
      routeName: "Whitefield Loop",
      stops: [expect.objectContaining({ stopOrder: 1, stopName: "Marathahalli" })],
    });
  });

  it("switches to Vehicles & Crew and Student Allocations tabs and executes actions", async () => {
    const initial = buildTransportWorkspace();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, workspace: initial }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<TransportWorkspace initialWorkspace={initial} planTier="ESSENTIAL" />);

    const getPostCalls = () =>
      fetchMock.mock.calls.filter(
        ([url, init]) => url === "/api/school/transport" && init?.method === "POST",
      );

    // 1. Vehicles Tab
    fireEvent.click(screen.getByRole("tab", { name: "Vehicles (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Vehicle" }));
    fireEvent.change(screen.getByLabelText("Registration Number"), {
      target: { value: "KA01SC8888" },
    });
    fireEvent.change(screen.getByLabelText("Driver Name"), { target: { value: "Raju Gowda" } });
    fireEvent.change(screen.getByLabelText("Driver Phone"), { target: { value: "9880012345" } });
    fireEvent.change(screen.getByLabelText("Emergency Helpline"), {
      target: { value: "9880098765" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Vehicle" }));

    await waitFor(() => expect(getPostCalls()).toHaveLength(1));
    expect(JSON.parse(String(getPostCalls()[0]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "UPSERT_VEHICLE",
      registrationNumber: "KA01SC8888",
      driverName: "Raju Gowda",
    });

    // 2. Student Allocations Tab
    fireEvent.click(screen.getByRole("tab", { name: "Student Allocation (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Allocate Students" }));
    fireEvent.change(screen.getByLabelText("Select Student"), { target: { value: "stu-2" } });
    fireEvent.change(screen.getByLabelText("Boarding / Drop Stop"), {
      target: { value: "stop-2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Allocate Student" }));

    await waitFor(() => expect(getPostCalls()).toHaveLength(2));
    expect(JSON.parse(String(getPostCalls()[1]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "ALLOCATE_STUDENT",
      studentId: "stu-2",
      routeId: "rt-1",
      stopId: "stop-2",
    });

    fireEvent.click(screen.getByRole("button", { name: "Release Seat" }));
    await waitFor(() => expect(getPostCalls()).toHaveLength(3));
    expect(JSON.parse(String(getPostCalls()[2]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "RELEASE_ALLOCATION",
      allocationId: "alloc-1",
    });

    // 3. Live Tracking Tab
    fireEvent.click(screen.getByRole("tab", { name: "Live Tracking" }));
    fireEvent.click(screen.getByRole("button", { name: "Update Live Location" }));
    await waitFor(() => expect(getPostCalls()).toHaveLength(4));
    expect(JSON.parse(String(getPostCalls()[3]?.[1]?.body ?? "{}"))).toMatchObject({
      action: "UPDATE_LIVE_TELEMETRY",
      vehicleId: "veh-1",
    });
  });
});
