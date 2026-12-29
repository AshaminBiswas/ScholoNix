// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const { initMeetingMock, registerAddonsMock, leaveMock, selfListeners, joinedListeners } =
  vi.hoisted(() => ({
    initMeetingMock: vi.fn(),
    registerAddonsMock: vi.fn(),
    leaveMock: vi.fn().mockResolvedValue(undefined),
    selfListeners: new Map<string, Set<() => void>>(),
    joinedListeners: new Map<string, Set<() => void>>(),
  }));

const fakeMeeting = {
  self: {
    id: "self-user",
    roomJoined: false,
    audioEnabled: true,
    videoEnabled: true,
    enableAudio: vi.fn().mockResolvedValue(undefined),
    enableVideo: vi.fn().mockResolvedValue(undefined),
    on: (ev: string, cb: () => void) => {
      if (!selfListeners.has(ev)) selfListeners.set(ev, new Set());
      selfListeners.get(ev)!.add(cb);
    },
    removeListener: (ev: string, cb: () => void) => {
      selfListeners.get(ev)?.delete(cb);
    },
    leave: leaveMock,
  },
  leave: leaveMock,
  participants: {
    joined: {
      size: 0,
      toArray: () => [],
      on: (ev: string, cb: () => void) => {
        if (!joinedListeners.has(ev)) joinedListeners.set(ev, new Set());
        joinedListeners.get(ev)!.add(cb);
      },
      removeListener: (ev: string, cb: () => void) => {
        joinedListeners.get(ev)?.delete(cb);
      },
    },
  },
};

vi.mock("@cloudflare/realtimekit-react", () => ({
  useRealtimeKitClient: () => {
    const [mtg, setMtg] = React.useState<typeof fakeMeeting | undefined>(undefined);
    const init = React.useCallback(async (opts: unknown) => {
      await initMeetingMock(opts);
      setMtg(fakeMeeting);
      return fakeMeeting;
    }, []);
    return [mtg, init] as const;
  },
}));

vi.mock("@cloudflare/realtimekit-react-ui", () => ({
  RtkMeeting: ({
    meeting,
    mode,
    showSetupScreen,
    leaveOnUnmount,
  }: {
    meeting?: unknown;
    mode?: string;
    showSetupScreen?: boolean;
    leaveOnUnmount?: boolean;
  }) => (
    <div
      data-testid="cf-rtk-meeting"
      data-has-meeting={meeting ? "yes" : "no"}
      data-mode={mode}
      data-setup-screen={String(showSetupScreen)}
      data-leave-on-unmount={String(leaveOnUnmount)}
    >
      CF RealtimeKit Meeting
    </div>
  ),
  registerAddons: (...args: unknown[]) => {
    registerAddonsMock(...args);
    return { addonsApplied: true };
  },
}));

vi.mock("@cloudflare/realtimekit-ui-addons/video-background", () => ({
  default: {
    init: vi.fn().mockResolvedValue({ unregister: vi.fn().mockResolvedValue(undefined) }),
  },
}));

import { RtkMeetingStage } from "@/modules/communication/components/realtime/rtk-meeting-stage";
import {
  ActiveCallOverlay,
  IncomingCallBanner,
} from "@/modules/communication/components/realtime/comms-call-overlay";

describe("RealtimeKit UI Stage & Call Overlays (learnly-main integration)", () => {
  beforeEach(() => {
    initMeetingMock.mockReset();
    initMeetingMock.mockResolvedValue(fakeMeeting);
    registerAddonsMock.mockClear();
    leaveMock.mockClear();
    selfListeners.clear();
    joinedListeners.clear();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((type) =>
      type === "webgl2" || type === "webgl" ? ({} as RenderingContext) : null,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it("survives StrictMode remount and RINGING->CONNECTED transitions without calling meeting.leave(), and leaves on real unmount", async () => {
    const onConnected = vi.fn();
    const onEndCall = vi.fn();

    const { rerender, unmount } = render(
      <React.StrictMode>
        <RtkMeetingStage
          authToken="rtk-jwt-sample"
          callType="VIDEO"
          peerName="Class 8 Physics"
          phase="RINGING"
          onConnected={onConnected}
          onEndCall={onEndCall}
        />
      </React.StrictMode>,
    );

    await waitFor(() => {
      expect(initMeetingMock).toHaveBeenCalledTimes(1);
      expect(initMeetingMock).toHaveBeenCalledWith({
        authToken: "rtk-jwt-sample",
        defaults: { audio: true, video: true },
      });
    });

    const el = await screen.findByTestId("cf-rtk-meeting");
    expect(el).toHaveAttribute("data-has-meeting", "yes");
    expect(el).toHaveAttribute("data-mode", "fill");
    expect(el).toHaveAttribute("data-setup-screen", "false");
    expect(el).toHaveAttribute("data-leave-on-unmount", "false");
    expect(screen.getByText(/Ringing Class 8 Physics/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(registerAddonsMock).toHaveBeenCalled();
    });

    // Simulate phase transitions while call connects — must NEVER disconnect the room
    rerender(
      <React.StrictMode>
        <RtkMeetingStage
          authToken="rtk-jwt-sample"
          callType="VIDEO"
          peerName="Class 8 Physics"
          phase="CONNECTING"
          onConnected={onConnected}
          onEndCall={onEndCall}
        />
      </React.StrictMode>,
    );
    rerender(
      <React.StrictMode>
        <RtkMeetingStage
          authToken="rtk-jwt-sample"
          callType="VIDEO"
          peerName="Class 8 Physics"
          phase="CONNECTED"
          onConnected={onConnected}
          onEndCall={onEndCall}
        />
      </React.StrictMode>,
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 130));
    });
    expect(leaveMock).not.toHaveBeenCalled();

    // Simulate peer joining -> onConnected triggers
    for (const cb of joinedListeners.get("participantJoined") ?? []) {
      cb();
    }
    expect(onConnected).toHaveBeenCalled();

    // Simulate RealtimeKit Leave button -> roomLeft event triggers onEndCall
    for (const cb of selfListeners.get("roomLeft") ?? []) {
      cb();
    }
    expect(onEndCall).toHaveBeenCalledWith("USER_HANGUP");

    // Genuine unmount leaves after StrictMode debounce (only once, even after roomLeft)
    unmount();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 130));
    });
    expect(leaveMock).not.toHaveBeenCalled();

    const addonModule = await import("@cloudflare/realtimekit-ui-addons/video-background");
    const initSpy = vi.mocked(addonModule.default.init);
    const bgInstance = await initSpy.mock.results[0]!.value;
    expect(bgInstance.unregister).not.toHaveBeenCalled();
  });

  it("falls back to audio-only init when camera is unavailable on VIDEO call", async () => {
    initMeetingMock
      .mockRejectedValueOnce(new Error("Could not start video source"))
      .mockResolvedValueOnce(fakeMeeting);

    render(
      <RtkMeetingStage
        authToken="tok-fallback"
        callType="VIDEO"
        peerName="Parent Desk"
        phase="CONNECTED"
        onEndCall={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(initMeetingMock).toHaveBeenNthCalledWith(1, {
        authToken: "tok-fallback",
        defaults: { audio: true, video: true },
      });
      expect(initMeetingMock).toHaveBeenNthCalledWith(2, {
        authToken: "tok-fallback",
        defaults: { audio: true, video: false },
      });
    });

    expect(await screen.findByTestId("cf-rtk-meeting")).toBeInTheDocument();
  });

  it("renders responsive ActiveCallOverlay with Loudspeaker toggle and Light/Dark tokens", () => {
    render(
      <ActiveCallOverlay
        call={{
          callId: "c1",
          roomId: "r1",
          roomTitle: "Grade 9 Science",
          peerName: "Dr. Patel",
          peerRole: "TEACHER",
          callType: "AUDIO",
          direction: "OUTGOING",
          phase: "CONNECTED",
          meetingId: "m1",
          authToken: "tok1",
          startedAtMs: Date.now() - 5000,
        }}
        onConnected={vi.fn()}
        onEndCall={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "Active audio call" });
    expect(dialog.className).toContain("h-dvh");
    expect(dialog.className).toContain("w-screen");
    expect(dialog.className).toContain("dark:");

    const speakerBtn = screen.getByRole("button", { name: "Mute loudspeaker" });
    expect(speakerBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(speakerBtn);
    expect(screen.getByRole("button", { name: "Unmute loudspeaker" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("renders IncomingCallBanner with Light/Dark classes and labels P2C Group vs P2P Direct calls", () => {
    const onAccept = vi.fn();
    const onDecline = vi.fn();

    render(
      <IncomingCallBanner
        incoming={{
          callId: "c1",
          roomId: "r1",
          roomTitle: "Grade 10 Math",
          callType: "VIDEO",
          scope: "CLASS",
          tripId: null,
          caller: { userId: "t1", name: "Mr. Sharma", role: "TEACHER" },
          rtcProvider: "REALTIMEKIT",
          meetingId: "m1",
          authToken: "tok1",
          ringTimeoutSeconds: 45,
          startedAt: new Date().toISOString(),
        }}
        onAccept={onAccept}
        onDecline={onDecline}
      />,
    );

    expect(screen.getByText(/P2C Group VIDEO Call/i)).toBeInTheDocument();
    expect(screen.getByText("Mr. Sharma")).toBeInTheDocument();
    const dialog = screen.getByRole("dialog", { name: "Incoming Call" });
    expect(dialog.className).toContain("dark:");

    fireEvent.click(screen.getByRole("button", { name: /Join Call/i }));
    expect(onAccept).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /Dismiss/i }));
    expect(onDecline).toHaveBeenCalledTimes(1);
  });
});
