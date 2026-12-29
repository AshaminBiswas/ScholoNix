// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  RTK_UI_CDN_ESM_URL,
  buildRtkUiScriptCandidates,
  resetRtkUiScriptLoadCache,
} from "../../../packages/mobile-ui/src/comms/rtk-ui-loader";

interface RtkWebMeetingStagePropsContract {
  authToken: string;
  callType: "AUDIO" | "VIDEO";
  title?: string;
  peerName?: string;
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  startedAtMs?: number;
  serverBaseUrl?: string;
  speakerMuted?: boolean;
  onConnected?: () => void;
  onEndCall: (reason?: string) => void;
}

const { initMeetingMock, leaveMock, selfListeners, joinedListeners } = vi.hoisted(() => ({
  initMeetingMock: vi.fn(),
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

vi.mock("react-native", () => ({
  ActivityIndicator: ({ color }: { color?: string }) =>
    React.createElement("span", { "data-testid": "rn-spinner", "data-color": color }),
  Pressable: ({
    children,
    onPress,
  }: {
    children?: React.ReactNode;
    onPress?: () => void;
  }) => React.createElement("button", { type: "button", onClick: onPress }, children),
  StyleSheet: {
    hairlineWidth: 1,
    create: <T extends Record<string, unknown>>(styles: T): T => styles,
  },
  Text: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("span", null, children),
  View: ({ children }: { children?: React.ReactNode }) =>
    React.createElement("div", null, children),
  useColorScheme: () => "light",
}));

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

describe("Expo Web RtkWebMeetingStage (Metro-safe single-bundle <rtk-meeting> loader)", () => {
  beforeEach(() => {
    resetRtkUiScriptLoadCache();
    initMeetingMock.mockReset();
    initMeetingMock.mockResolvedValue(fakeMeeting);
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
    delete (globalThis as { __SCHOLONIX_RTK_UI__?: unknown }).__SCHOLONIX_RTK_UI__;
    document.head.querySelectorAll("script[data-rtk-ui-esm]").forEach((s) => s.remove());
  });

  it("does not statically or dynamically import @cloudflare/realtimekit-react-ui in Metro-bundled mobile UI", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "packages/mobile-ui/src/comms/RtkWebMeetingStage.tsx"),
      "utf8",
    );
    expect(source).not.toContain("@cloudflare/realtimekit-react-ui");
    expect(source).not.toContain("@cloudflare/realtimekit-ui/loader");
    expect(source).not.toContain("@cloudflare/realtimekit-ui-addons");
  });

  it("builds deduplicated candidate URLs prioritizing single-bundle rtk-web-kit.js before chunked ESM and CDN", () => {
    expect(buildRtkUiScriptCandidates("http://localhost:3000/", "http://localhost:8081")).toEqual([
      "http://localhost:3000/rtk-ui/rtk-web-kit.js",
      "http://localhost:3000/api/school/comms/rtk-ui/rtk-web-kit.js",
      "http://localhost:8081/rtk-ui/rtk-web-kit.js",
      "http://localhost:8081/api/school/comms/rtk-ui/rtk-web-kit.js",
      "http://localhost:3000/api/school/comms/rtk-ui/realtimekit-ui.esm.js",
      "http://localhost:8081/api/school/comms/rtk-ui/realtimekit-ui.esm.js",
      RTK_UI_CDN_ESM_URL,
    ]);

    expect(buildRtkUiScriptCandidates("http://localhost:3000", "http://localhost:3000")).toEqual([
      "http://localhost:3000/rtk-ui/rtk-web-kit.js",
      "http://localhost:3000/api/school/comms/rtk-ui/rtk-web-kit.js",
      "http://localhost:3000/api/school/comms/rtk-ui/realtimekit-ui.esm.js",
      RTK_UI_CDN_ESM_URL,
    ]);

    expect(buildRtkUiScriptCandidates(undefined, "null")).toEqual([RTK_UI_CDN_ESM_URL]);
  });

  it("mounts <rtk-meeting> with design system & video-background addon, preserves call across StrictMode/phase changes, toggles loudspeaker, and leaves on unmount", async () => {
    const unregisterMock = vi.fn().mockResolvedValue(undefined);
    const bgInitMock = vi.fn().mockResolvedValue({ unregister: unregisterMock });
    const registerAddonsMock = vi.fn().mockReturnValue({ withBackground: true });
    (globalThis as { __SCHOLONIX_RTK_UI__?: unknown }).__SCHOLONIX_RTK_UI__ = {
      RealtimeKitVideoBackground: { init: bgInitMock },
      registerAddons: registerAddonsMock,
    };

    const { RtkWebMeetingStage } = await vi.importActual<{
      RtkWebMeetingStage: React.ComponentType<RtkWebMeetingStagePropsContract>;
    }>("../../../packages/mobile-ui/src/comms/RtkWebMeetingStage");

    if (!customElements.get("rtk-meeting")) {
      customElements.define(
        "rtk-meeting",
        class FakeRtkMeeting extends HTMLElement {
          meeting?: unknown;
          config?: unknown;
          mode?: string;
          showSetupScreen?: boolean;
          leaveOnUnmount?: boolean;
          applyDesignSystem?: boolean;
        },
      );
    }

    const onConnected = vi.fn();
    const onEndCall = vi.fn();

    const { rerender, unmount } = render(
      <React.StrictMode>
        <RtkWebMeetingStage
          authToken="rtk-mobile-jwt"
          callType="VIDEO"
          title="Grade 9 Science"
          phase="RINGING"
          serverBaseUrl="http://localhost:3000"
          speakerMuted={false}
          onConnected={onConnected}
          onEndCall={onEndCall}
        />
      </React.StrictMode>,
    );

    await waitFor(() => {
      expect(initMeetingMock).toHaveBeenCalledTimes(1);
      expect(initMeetingMock).toHaveBeenCalledWith({
        authToken: "rtk-mobile-jwt",
        defaults: { audio: true, video: true },
      });
    });

    const host = screen.getByTestId("expo-rtk-meeting-host");
    let meetingPresentAtAppend: boolean | undefined;
    const origAppend = host.appendChild.bind(host);
    host.appendChild = ((node: Node) => {
      if ((node as Element).tagName?.toLowerCase() === "rtk-meeting") {
        meetingPresentAtAppend = Boolean((node as { meeting?: unknown }).meeting);
      }
      return origAppend(node);
    }) as typeof host.appendChild;

    await waitFor(() => {
      const el = host.querySelector("rtk-meeting") as
        | (HTMLElement & {
            meeting?: unknown;
            config?: unknown;
            mode?: string;
            showSetupScreen?: boolean;
            leaveOnUnmount?: boolean;
            applyDesignSystem?: boolean;
          })
        | null;
      expect(el).not.toBeNull();
      expect(meetingPresentAtAppend).toBe(true);
      expect(el?.meeting).toBe(fakeMeeting);
      expect(el?.mode).toBe("fill");
      expect(el?.showSetupScreen).toBe(false);
      expect(el?.leaveOnUnmount).toBe(false);
      expect(el?.applyDesignSystem).toBe(true);
      expect(el?.config).toMatchObject({
        withBackground: true,
        styles: expect.objectContaining({
          "rtk-controlbar": expect.objectContaining({ marginTop: "auto" }),
        }),
      });
    });

    expect(bgInitMock).toHaveBeenCalled();
    expect(registerAddonsMock).toHaveBeenCalled();

    // Must NEVER render a duplicate #scholonix-call-speaker audio sink (prevents double-audio echo!)
    expect(document.getElementById("scholonix-call-speaker")).toBeNull();

    // Attach a mock <rtk-participants-audio> inside the meeting host to verify shadow/DOM loudspeaker mute
    const rtkEl = host.querySelector("rtk-meeting")!;
    const partAudio = document.createElement("rtk-participants-audio") as HTMLElement & {
      audio?: { audio: HTMLAudioElement };
    };
    const internalAudio = document.createElement("audio");
    partAudio.audio = { audio: internalAudio };
    rtkEl.appendChild(partAudio);

    rerender(
      <React.StrictMode>
        <RtkWebMeetingStage
          authToken="rtk-mobile-jwt"
          callType="VIDEO"
          title="Grade 9 Science"
          phase="CONNECTED"
          serverBaseUrl="http://localhost:3000"
          speakerMuted={true}
          onConnected={onConnected}
          onEndCall={onEndCall}
        />
      </React.StrictMode>,
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 130));
    });
    expect(internalAudio.muted).toBe(true);
    expect(leaveMock).not.toHaveBeenCalled();

    for (const cb of joinedListeners.get("participantJoined") ?? []) {
      cb();
    }
    expect(onConnected).toHaveBeenCalledTimes(1);

    for (const cb of selfListeners.get("roomLeft") ?? []) {
      cb();
    }
    expect(onEndCall).toHaveBeenCalledWith("USER_HANGUP");

    unmount();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 130));
    });
    expect(leaveMock).not.toHaveBeenCalled();
    expect(unregisterMock).not.toHaveBeenCalled();
  });

  it("falls back to audio-only init when camera fails to open on VIDEO calls", async () => {
    const { RtkWebMeetingStage } = await vi.importActual<{
      RtkWebMeetingStage: React.ComponentType<RtkWebMeetingStagePropsContract>;
    }>("../../../packages/mobile-ui/src/comms/RtkWebMeetingStage");

    if (!customElements.get("rtk-meeting")) {
      customElements.define("rtk-meeting", class FakeRtkMeeting extends HTMLElement {});
    }

    initMeetingMock
      .mockRejectedValueOnce(new Error("NotReadableError: Device in use"))
      .mockResolvedValueOnce(fakeMeeting);

    render(
      <RtkWebMeetingStage
        authToken="tok-mob"
        callType="VIDEO"
        title="Bus Audio Fallback"
        phase="CONNECTED"
        serverBaseUrl="http://localhost:3000"
        onEndCall={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(initMeetingMock).toHaveBeenNthCalledWith(1, {
        authToken: "tok-mob",
        defaults: { audio: true, video: true },
      });
      expect(initMeetingMock).toHaveBeenNthCalledWith(2, {
        authToken: "tok-mob",
        defaults: { audio: true, video: false },
      });
    });
  });
});
