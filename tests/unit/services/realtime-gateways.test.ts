import { describe, expect, it, vi } from "vitest";
import type { ChatMessageRecord } from "@/modules/communication/chat-video-types";
import { chatRealtimeGateway } from "@/server/school/chat-realtime-gateway";
import { liveBusGateway } from "@/server/school/live-bus-gateway";

describe("Realtime Gateways (Chat & Live Bus Pub/Sub foundations)", () => {
  const schoolA = "11111111-1111-4111-8111-aaaaaaaaaaa1";
  const schoolB = "22222222-2222-4222-8222-bbbbbbbbbbb2";

  it("fans out chat messages only to subscribers in the same school and room, and cleans up cleanly", () => {
    const receivedA1: string[] = [];
    const receivedA2: string[] = [];
    const receivedB: string[] = [];

    const unsubA1 = chatRealtimeGateway.subscribeRoomMessages(schoolA, "room-1", (m) => {
      receivedA1.push(m.body);
    });
    const unsubA2 = chatRealtimeGateway.subscribeRoomMessages(schoolA, "room-1", () => {
      throw new Error("Simulated broken client stream");
    });
    const unsubA3 = chatRealtimeGateway.subscribeRoomMessages(schoolA, "room-1", (m) => {
      receivedA2.push(m.body);
    });
    const unsubB = chatRealtimeGateway.subscribeRoomMessages(schoolB, "room-1", (m) => {
      receivedB.push(m.body);
    });

    expect(chatRealtimeGateway.getActiveRoomViewerCount(schoolA, "room-1")).toBe(3);
    expect(chatRealtimeGateway.getActiveRoomViewerCount(schoolB, "room-1")).toBe(1);

    const now = new Date().toISOString();
    const msg: ChatMessageRecord = {
      id: "msg-1",
      roomId: "room-1",
      schoolId: schoolA,
      senderId: "u-1",
      senderName: "Synthetic Teacher",
      senderRole: "TEACHER",
      body: "Homework posted",
      deletedAt: null,
      deletedByUserId: null,
      createdAt: now,
      updatedAt: now,
    };

    const count = chatRealtimeGateway.publishRoomMessage(schoolA, "room-1", msg);
    expect(count).toBe(3);
    expect(receivedA1).toEqual(["Homework posted"]);
    expect(receivedA2).toEqual(["Homework posted"]);
    expect(receivedB).toEqual([]);

    unsubA1();
    unsubA1(); // Idempotent unsubscribe
    unsubA2();
    unsubA3();
    unsubB();

    expect(chatRealtimeGateway.getActiveRoomViewerCount(schoolA, "room-1")).toBe(0);
    expect(chatRealtimeGateway.getActiveRoomViewerCount(schoolB, "room-1")).toBe(0);
  });

  it("isolates live bus subscribers by tenant and trip while fanning out to school fleet viewers", async () => {
    const tripListener = vi.fn();
    const fleetListener = vi.fn();
    const otherSchoolListener = vi.fn();

    const unsubTrip = liveBusGateway.subscribeTripUpdates(schoolA, "trip-9", tripListener);
    const unsubFleet = liveBusGateway.subscribeSchoolUpdates(schoolA, fleetListener);
    const unsubOther = liveBusGateway.subscribeTripUpdates(schoolB, "trip-9", otherSchoolListener);

    const res = await liveBusGateway.publishBusLocation({
      schoolId: schoolA,
      tripId: "trip-9",
      vehicleId: "veh-1",
      lat: 18.52,
      lng: 73.85,
      speedKmh: 28,
      heading: 180,
      recordedAt: new Date().toISOString(),
      status: "IN_PROGRESS",
    });

    expect(res.fannedOutTo).toBe(2);
    expect(tripListener).toHaveBeenCalledTimes(1);
    expect(fleetListener).toHaveBeenCalledTimes(1);
    expect(otherSchoolListener).not.toHaveBeenCalled();

    unsubTrip();
    unsubFleet();
    unsubOther();

    expect(liveBusGateway.getActiveViewerCount(schoolA, "trip-9")).toBe(0);
  });
});
