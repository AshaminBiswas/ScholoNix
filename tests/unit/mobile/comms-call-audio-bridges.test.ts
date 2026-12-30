import { createRequire } from "node:module";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BLUETOOTH_CONNECT_PERMISSION,
  clearRegisteredLocalMicTracks,
  getBridgePreferredSpeaker,
  installNativeCallBridgeCore,
  installWebAudioSelfPlaybackGuard,
  registerLocalMicTrack,
  setBridgePreferredSpeaker,
  toInlineCommsMediaUrl,
  type GuardedAudioTrackLike,
} from "@scholonix/comms-contracts";
import { parseByteRangeHeader } from "@/lib/http/byte-range";

const checkMock = vi.fn<(...args: unknown[]) => Promise<boolean>>();

describe("Communication Audio, URL & Range Regression Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRegisteredLocalMicTracks();
    setBridgePreferredSpeaker(true);
  });

  describe("installWebAudioSelfPlaybackGuard", () => {
    it("mutes detached probe elements playing local mic tracks while leaving remote speaker unmuted", async () => {
      const micTrack: GuardedAudioTrackLike = { id: "local-mic-track-1", kind: "audio" };
      const remoteTrack: GuardedAudioTrackLike = { id: "remote-peer-track-2", kind: "audio" };

      const fakeSpeakerEl = {
        id: "scholonix-web-call-speaker",
        isConnected: true,
        paused: false,
        muted: false,
        volume: 1,
        srcObject: { getAudioTracks: () => [remoteTrack] },
        play: vi.fn().mockResolvedValue(undefined),
      };

      const playOrig = vi.fn().mockResolvedValue(undefined);
      class FakeMediaElement {
        id = "";
        isConnected = false;
        muted = false;
        volume = 1;
        srcObject: unknown = null;
        play() {
          return playOrig();
        }
      }

      const fakeMediaDevices = {
        getUserMedia: vi.fn().mockResolvedValue({
          getAudioTracks: () => [micTrack],
        }),
      };

      const fakeGlobal = {
        navigator: { mediaDevices: fakeMediaDevices },
        HTMLMediaElement: FakeMediaElement,
        document: {
          getElementById: (id: string) =>
            id === "scholonix-web-call-speaker" ? fakeSpeakerEl : null,
        },
      };

      const res = installWebAudioSelfPlaybackGuard(fakeGlobal);
      expect(res).toEqual({ gumPatched: true, playPatched: true });

      // Idempotent second call
      expect(installWebAudioSelfPlaybackGuard(fakeGlobal)).toEqual({
        gumPatched: true,
        playPatched: true,
      });

      // Local capture registers track automatically
      await fakeMediaDevices.getUserMedia({ audio: true });

      // Simulated RealtimeKit silent-mic checker (`new Audio()` with local mic track, unmuted)
      const umProbe = new FakeMediaElement();
      umProbe.srcObject = { getAudioTracks: () => [micTrack] };
      await FakeMediaElement.prototype.play.call(umProbe);
      expect(umProbe.muted).toBe(true);
      expect(umProbe.volume).toBe(0);
      expect(playOrig).toHaveBeenCalledTimes(1);

      // Detached anonymous SDK remote audio element (`RtkAudio`) silenced when managed speaker is active
      const rtkAudio = new FakeMediaElement();
      rtkAudio.srcObject = { getAudioTracks: () => [remoteTrack] };
      await FakeMediaElement.prototype.play.call(rtkAudio);
      expect(rtkAudio.muted).toBe(true);
      expect(rtkAudio.volume).toBe(0);

      // If managed speaker is paused/not playing, detached SDK remote audio stays unmuted as backup
      fakeSpeakerEl.paused = true;
      const rtkBackupAudio = new FakeMediaElement();
      rtkBackupAudio.srcObject = { getAudioTracks: () => [remoteTrack] };
      await FakeMediaElement.prototype.play.call(rtkBackupAudio);
      expect(rtkBackupAudio.muted).toBe(false);
      expect(rtkBackupAudio.volume).toBe(1);
      fakeSpeakerEl.paused = false;

      // Managed speaker element stays unmuted
      await FakeMediaElement.prototype.play.call(fakeSpeakerEl);
      expect(fakeSpeakerEl.muted).toBe(false);
      expect(fakeSpeakerEl.volume).toBe(1);
    });

    it("supports manual local track registration via client.self.audioTrack", () => {
      registerLocalMicTrack({ id: "self-track-xyz", kind: "audio" });
      const playOrig = vi.fn();
      class FakeMedia {
        id = "";
        isConnected = false;
        muted = false;
        volume = 1;
        srcObject: unknown = { getAudioTracks: () => [{ id: "self-track-xyz", kind: "audio" }] };
        play() {
          return playOrig();
        }
      }
      installWebAudioSelfPlaybackGuard({ HTMLMediaElement: FakeMedia });
      const el = new FakeMedia();
      FakeMedia.prototype.play.call(el);
      expect(el.muted).toBe(true);
      expect(el.volume).toBe(0);
    });
  });

  describe("installNativeCallBridge", () => {
    it("short-circuits BLUETOOTH_CONNECT to granted without waiting on OS prompt while keeping mic/camera real", async () => {
      const origReqMult = vi.fn().mockResolvedValue({
        "android.permission.RECORD_AUDIO": "granted",
        "android.permission.CAMERA": "prompted",
      });
      const origCheckMult = vi.fn().mockResolvedValue({
        "android.permission.RECORD_AUDIO": "granted",
      });
      const origReq = vi.fn().mockResolvedValue("granted");
      const origCheck = vi.fn().mockResolvedValue("prompted");

      checkMock.mockImplementation(async (perm: unknown) => {
        return perm === "android.permission.CAMERA";
      });

      const snxStart = vi.fn();
      const snxSetSpeaker = vi.fn();
      const snxStop = vi.fn();

      const fakeModules = {
        RTKRNPermissions: {
          available: ["android.permission.RECORD_AUDIO", "android.permission.CAMERA"],
          requestMultiplePermissions: origReqMult,
          checkMultiplePermissions: origCheckMult,
          request: origReq,
          check: origCheck,
        },
        ScholoNixCallAudio: {
          start: snxStart,
          setSpeakerOn: snxSetSpeaker,
          stop: snxStop,
        },
        InCallManager: {
          start: vi.fn(),
          setVoiceCallMode: vi.fn(),
          setSpeakerphoneOn: vi.fn(),
          setForceSpeakerphoneOn: vi.fn(),
          stop: vi.fn(),
        },
      };

      const status = installNativeCallBridgeCore({
        nativeModules: fakeModules,
        platformOs: "android",
        checkAndroidPermission: checkMock,
      });
      expect(status).toEqual({ permissionsPatched: true, audioPatched: true });

      const multiRes = await fakeModules.RTKRNPermissions.requestMultiplePermissions(
        [
          BLUETOOTH_CONNECT_PERMISSION,
          "android.permission.RECORD_AUDIO",
          "android.permission.CAMERA",
        ],
        true,
      );
      expect(origReqMult).toHaveBeenCalledWith(
        ["android.permission.RECORD_AUDIO", "android.permission.CAMERA"],
        true,
      );
      expect(multiRes).toEqual({
        [BLUETOOTH_CONNECT_PERMISSION]: "granted",
        "android.permission.RECORD_AUDIO": "granted",
        "android.permission.CAMERA": "granted",
      });

      expect(await fakeModules.RTKRNPermissions.request(BLUETOOTH_CONNECT_PERMISSION)).toBe(
        "granted",
      );
      expect(origReq).not.toHaveBeenCalled();

      expect(await fakeModules.RTKRNPermissions.check("android.permission.CAMERA")).toBe("granted");

      // InCallManager delegation
      setBridgePreferredSpeaker(true);
      fakeModules.InCallManager.start();
      expect(snxStart).toHaveBeenCalledWith(true);

      fakeModules.InCallManager.setForceSpeakerphoneOn(-1);
      expect(snxSetSpeaker).toHaveBeenCalledWith(false);
      expect(getBridgePreferredSpeaker()).toBe(false);

      fakeModules.InCallManager.setSpeakerphoneOn(true);
      expect(snxSetSpeaker).toHaveBeenCalledWith(true);
      expect(getBridgePreferredSpeaker()).toBe(true);

      fakeModules.InCallManager.stop();
      expect(snxStop).toHaveBeenCalledTimes(1);
      expect(getBridgePreferredSpeaker()).toBe(true);
    });
  });

  describe("toInlineCommsMediaUrl", () => {
    it("removes download=1 while keeping other query params and URI schemes intact", () => {
      expect(
        toInlineCommsMediaUrl(
          "/api/school/communication-hub/asset?key=s1%2Fcommunication%2Fmessage%2Fvn.m4a&provider=local&download=1",
        ),
      ).toBe("/api/school/communication-hub/asset?key=s1%2Fcommunication%2Fmessage%2Fvn.m4a&provider=local");

      expect(
        toInlineCommsMediaUrl("https://cdn.example.com/asset?download=1&token=abc"),
      ).toBe("https://cdn.example.com/asset?token=abc");

      expect(toInlineCommsMediaUrl("blob:http://localhost:3000/1234")).toBe(
        "blob:http://localhost:3000/1234",
      );
    });
  });

  describe("parseByteRangeHeader", () => {
    it("parses valid, open-ended, suffix, clamped, and unsatisfiable byte ranges", () => {
      expect(parseByteRangeHeader(null, 100)).toEqual({ kind: "none" });
      expect(parseByteRangeHeader("bytes=0-15", 100)).toEqual({
        kind: "range",
        start: 0,
        end: 15,
        total: 100,
      });
      expect(parseByteRangeHeader("bytes=80-", 100)).toEqual({
        kind: "range",
        start: 80,
        end: 99,
        total: 100,
      });
      expect(parseByteRangeHeader("bytes=-12", 100)).toEqual({
        kind: "range",
        start: 88,
        end: 99,
        total: 100,
      });
      expect(parseByteRangeHeader("bytes=50-500", 100)).toEqual({
        kind: "range",
        start: 50,
        end: 99,
        total: 100,
      });
      expect(parseByteRangeHeader("bytes=120-150", 100)).toEqual({
        kind: "unsatisfiable",
        total: 100,
      });
      expect(parseByteRangeHeader("bytes=20-10", 100)).toEqual({
        kind: "unsatisfiable",
        total: 100,
      });
    });
  });

  describe("webrtc-audio-plugin background call service and Android PiP", () => {
    it("patches AndroidManifest, MainActivity, and generates permission-safe call service idempotently", () => {
      const req = createRequire(import.meta.url);
      const pluginMod = req("../../../packages/mobile-shared/webrtc-audio-plugin.js") as {
        applyAndroidManifestPatch: (m: {
          manifest: {
            application: Array<{
              activity?: Array<{ $: Record<string, string> }>;
              service?: Array<{ $: Record<string, string> }>;
            }>;
          };
        }) => {
          manifest: {
            application: Array<{
              activity?: Array<{ $: Record<string, string> }>;
              service?: Array<{ $: Record<string, string> }>;
            }>;
          };
        };
        applyMainActivityPatch: (kt: string) => string;
        buildCallServiceKt: (pkg: string) => string;
        buildCallAudioModuleKt: (pkg: string) => string;
      };

      const manifest = {
        manifest: {
          application: [
            {
              activity: [
                {
                  $: {
                    "android:name": ".MainActivity",
                    "android:configChanges": "keyboard|keyboardHidden",
                  },
                },
              ],
            },
          ],
        },
      };

      const patchedOnce = pluginMod.applyAndroidManifestPatch(manifest);
      const patchedTwice = pluginMod.applyAndroidManifestPatch(patchedOnce);
      const app = patchedTwice.manifest.application[0]!;
      expect(app.activity?.[0]?.$["android:supportsPictureInPicture"]).toBe("true");
      expect(app.activity?.[0]?.$["android:configChanges"]).toContain("smallestScreenSize");
      expect(app.activity?.[0]?.$["android:configChanges"]).toContain("screenLayout");
      const services = app.service ?? [];
      expect(services).toHaveLength(1);
      expect(services[0]?.$["android:name"]).toBe(".ScholoNixCallService");
      expect(services[0]?.$["android:foregroundServiceType"]).toBe(
        "microphone|camera|mediaPlayback",
      );

      const rawKt = `package com.scholonix.driver\nimport android.os.Build\nclass MainActivity : ReactActivity() {\n}\n`;
      const ktOnce = pluginMod.applyMainActivityPatch(rawKt);
      const ktTwice = pluginMod.applyMainActivityPatch(ktOnce);
      expect(ktOnce).toBe(ktTwice);
      expect(ktOnce.match(/import android\.os\.Build/g) ?? []).toHaveLength(1);
      expect(ktOnce).not.toContain("import android.content.res.Configuration");
      expect(ktOnce).toContain("newConfig: android.content.res.Configuration");
      expect(ktOnce).toContain("android.os.Build.VERSION.SDK_INT");
      expect(ktOnce).toContain("override fun onUserLeaveHint()");
      expect(ktOnce).toContain("override fun onPictureInPictureModeChanged");
      expect(ktOnce).toContain("ScholoNixCallAudioModule.notifyPipChanged");

      const serviceKt = pluginMod.buildCallServiceKt("com.scholonix.campus");
      expect(serviceKt).toContain("Manifest.permission.RECORD_AUDIO");
      expect(serviceKt).toContain("Manifest.permission.CAMERA");
      expect(serviceKt).toContain("FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK");
      expect(serviceKt).toContain("PARTIAL_WAKE_LOCK");

      const moduleKt = pluginMod.buildCallAudioModuleKt("com.scholonix.campus");
      expect(moduleKt).toContain("fun setCallForegroundInfo");
      expect(moduleKt).toContain("fun enterPictureInPicture");
      expect(moduleKt).toContain("fun setAudioRoute");
      expect(moduleKt).toContain("fun getAudioRouteState");
      expect(moduleKt).toContain("ScholoNixPipModeChanged");
      expect(moduleKt).toContain("ScholoNixAudioRouteChanged");
      expect(moduleKt).toContain("TYPE_BLE_HEADSET");
      expect(moduleKt).toContain("TYPE_HEARING_AID");
      expect(moduleKt).toContain("startBluetoothSco");
      expect(moduleKt).toContain("stopBluetoothSco");
      expect(moduleKt).toContain("AudioDeviceCallback");
      expect(moduleKt).toContain("ACTION_CONNECTION_STATE_CHANGED");
      expect(moduleKt).toContain("RECEIVER_NOT_EXPORTED");

      const manifestObj = patchedTwice.manifest as {
        "uses-permission"?: Array<{ $: Record<string, string> }>;
      };
      const permNames = (manifestObj["uses-permission"] ?? []).map((p) => p.$["android:name"]);
      expect(permNames).toContain("android.permission.BLUETOOTH");
      expect(permNames).toContain("android.permission.BLUETOOTH_CONNECT");
      expect(permNames).toContain("android.permission.MODIFY_AUDIO_SETTINGS");
    });
  });
});
