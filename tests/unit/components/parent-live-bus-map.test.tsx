// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { ParentLiveBusMap } from "@/modules/transport/components/parent-live-bus-map";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ParentLiveBusMap UI", () => {
  it("renders active trip coordinates, speed, driver info, SOS alert, and checkpoints", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          snapshot: {
            schoolId: "school-1",
            activeTrips: [
              {
                id: "trip-1",
                schoolId: "school-1",
                routeId: "route-1",
                routeName: "North Sector Express",
                vehicleId: "veh-1",
                vehicleCode: "BUS-01",
                driverUserId: "drv-1",
                driverName: "Ramesh Kumar",
                tripMode: "PICKUP",
                status: "SOS_ALERT",
                lastLat: 18.53,
                lastLng: 73.865,
                lastSpeedKmh: 38,
                lastHeading: 120,
                lastPingAt: "2026-12-05T04:30:00.000Z",
                sosReason: "Traffic diversion ahead",
                startedAt: "2026-12-05T04:00:00.000Z",
                endedAt: null,
                checkpoints: [
                  {
                    id: "cp-1",
                    schoolId: "school-1",
                    tripId: "trip-1",
                    studentId: "stu-1",
                    studentName: "Ward Alpha",
                    stopName: "Maple Gate",
                    action: "BOARDED",
                    recordedAt: "2026-12-05T04:20:00.000Z",
                    notes: null,
                  },
                ],
              },
            ],
            recentTrips: [],
            livePositions: {},
            activeViewerCounts: {},
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", mockFetch);

    render(
      <ParentLiveBusMap
        routeId="route-1"
        routeName="North Sector Express"
        stopName="Maple Gate"
        studentName="Ward Alpha"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/18\.5300, 73\.8650/)).toBeTruthy();
    });

    expect(screen.getByText("38 km/h")).toBeTruthy();
    expect(screen.getByText(/Emergency Alert from Driver: Traffic diversion ahead/)).toBeTruthy();
    expect(screen.getByText(/Ward Alpha · Maple Gate/)).toBeTruthy();
    expect(screen.getByText("BOARDED")).toBeTruthy();
  });

  it("shows plan upgrade message cleanly when API returns 403", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: {
              code: "FEATURE_LOCKED",
              message: "Live Bus GPS is not enabled for your school's Essential plan.",
            },
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    render(<ParentLiveBusMap routeId="route-1" />);

    await waitFor(() => {
      expect(
        screen.getByText(/Live Bus GPS is not enabled for your school's Essential plan/i),
      ).toBeTruthy();
    });
  });
});
