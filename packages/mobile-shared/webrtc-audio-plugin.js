/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");

const MODULE_MARKER = "// ScholoNix WebRTC clean voice audio pipeline";
const PACKAGE_LINE = "add(ScholoNixCallAudioPackage())";

function buildCallAudioModuleKt(packageName) {
  return `package ${packageName}

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Lightweight zero-dependency Android call audio session manager.
 * Keeps AudioManager strictly inside MODE_IN_COMMUNICATION during WebRTC calls
 * (never MODE_NORMAL like expo-audio), requests transient voice focus, and cleanly
 * switches loudspeaker vs earpiece while respecting connected headsets.
 */
class ScholoNixCallAudioModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  private var previousMode: Int? = null
  private var focusRequest: AudioFocusRequest? = null
  private var active = false

  override fun getName(): String = "ScholoNixCallAudio"

  private fun audioManager(): AudioManager =
    reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  @Suppress("DEPRECATION")
  @ReactMethod
  fun start(preferSpeaker: Boolean) {
    try {
      val am = audioManager()
      if (!active) {
        previousMode = am.mode
        active = true
      }

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val attrs = AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build()
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
          .setAudioAttributes(attrs)
          .setAcceptsDelayedFocusGain(false)
          .setOnAudioFocusChangeListener { }
          .build()
        focusRequest = req
        am.requestAudioFocus(req)
      } else {
        am.requestAudioFocus(
          null,
          AudioManager.STREAM_VOICE_CALL,
          AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
        )
      }

      am.mode = AudioManager.MODE_IN_COMMUNICATION
      applyOutputRoute(am, preferSpeaker)
    } catch (_: Throwable) {
      // Never crash on restricted OEM audio ROMs
    }
  }

  @Suppress("DEPRECATION")
  @ReactMethod
  fun setSpeakerOn(speakerOn: Boolean) {
    try {
      val am = audioManager()
      if (am.mode != AudioManager.MODE_IN_COMMUNICATION) {
        am.mode = AudioManager.MODE_IN_COMMUNICATION
      }
      applyOutputRoute(am, speakerOn)
    } catch (_: Throwable) {
      // Ignore routing failure on unsupported devices
    }
  }

  @Suppress("DEPRECATION")
  @ReactMethod
  fun stop() {
    try {
      val am = audioManager()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        am.clearCommunicationDevice()
      }
      am.isSpeakerphoneOn = false
      previousMode?.let { am.mode = it }
      previousMode = null
      active = false

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        focusRequest?.let { am.abandonAudioFocusRequest(it) }
        focusRequest = null
      } else {
        am.abandonAudioFocus(null)
      }
    } catch (_: Throwable) {
      // Ignore cleanup errors
    }
  }

  @Suppress("DEPRECATION")
  private fun applyOutputRoute(am: AudioManager, preferSpeaker: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val devices = am.availableCommunicationDevices
      val headset = devices.firstOrNull {
        it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
          it.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
          it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
          it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
          it.type == AudioDeviceInfo.TYPE_USB_HEADSET
      }
      if (headset != null) {
        am.setCommunicationDevice(headset)
        return
      }
      val desiredType = if (preferSpeaker) {
        AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
      } else {
        AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
      }
      val target = devices.firstOrNull { it.type == desiredType }
      if (target != null) {
        am.setCommunicationDevice(target)
      }
      am.isSpeakerphoneOn = preferSpeaker
      return
    }

    am.isSpeakerphoneOn = preferSpeaker
  }
}
`;
}

function buildCallAudioPackageKt(packageName) {
  return `package ${packageName}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class ScholoNixCallAudioPackage : ReactPackage {
  override fun createNativeModules(
    reactContext: ReactApplicationContext
  ): List<NativeModule> = listOf(ScholoNixCallAudioModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
`;
}

function applyMainApplicationPatch(contents) {
  let next = contents;

  const requiredImports = [
    "import android.media.AudioAttributes",
    "import android.media.AudioFormat",
    "import android.media.MediaRecorder",
    "import com.oney.WebRTCModule.WebRTCModuleOptions",
    "import org.webrtc.audio.JavaAudioDeviceModule",
  ];

  const missingImports = requiredImports.filter((imp) => !next.includes(imp));
  if (missingImports.length > 0) {
    if (/^import\s+/m.test(next)) {
      next = next.replace(/^(import\s+[^\r\n]+\r?\n)/m, `$1${missingImports.join("\n")}\n`);
    } else if (/^package\s+[^\r\n]+\r?\n/m.test(next)) {
      next = next.replace(/^(package\s+[^\r\n]+\r?\n)/m, `$1\n${missingImports.join("\n")}\n`);
    }
  }

  if (!next.includes(MODULE_MARKER)) {
    const admBlock = `    ${MODULE_MARKER} (disables buggy OEM HW AEC/NS)
    try {
      val snxAudioAttrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
      WebRTCModuleOptions.getInstance().audioDeviceModule =
        JavaAudioDeviceModule.builder(this)
          .setAudioSource(MediaRecorder.AudioSource.VOICE_COMMUNICATION)
          .setAudioFormat(AudioFormat.ENCODING_PCM_16BIT)
          .setAudioAttributes(snxAudioAttrs)
          .setUseHardwareAcousticEchoCanceler(false)
          .setUseHardwareNoiseSuppressor(false)
          .setUseLowLatency(false)
          .setUseStereoInput(false)
          .setUseStereoOutput(false)
          .setEnableVolumeLogger(false)
          .createAudioDeviceModule()
    } catch (_: Throwable) {
      // Keep default WebRTCModule AudioDeviceModule if customization fails
    }
`;
    if (/super\.onCreate\(\)/.test(next)) {
      next = next.replace(/super\.onCreate\(\)/, `super.onCreate()\n${admBlock}`);
    }
  }

  if (!next.includes(PACKAGE_LINE)) {
    if (/PackageList\(this\)\.packages\.apply\s*\{/.test(next)) {
      next = next.replace(
        /(PackageList\(this\)\.packages\.apply\s*\{)/,
        `$1\n            ${PACKAGE_LINE}`,
      );
    } else if (/val\s+packages\s*=\s*PackageList\(this\)\.packages/.test(next)) {
      next = next.replace(
        /(val\s+packages\s*=\s*PackageList\(this\)\.packages)/,
        `$1.apply { ${PACKAGE_LINE} }`,
      );
    }
  }

  return next;
}

/**
 * Expo Config Plugin that fixes Android WebRTC static / buzzing / garbled audio by:
 * 1) Overriding `WebRTCModuleOptions.audioDeviceModule` with mono 16-bit PCM software AEC3/NS
 *    (`useHardwareAcousticEchoCanceler=false`, `useHardwareNoiseSuppressor=false`, `useLowLatency=false`).
 * 2) Installing `ScholoNixCallAudioModule` to hold `AudioManager.MODE_IN_COMMUNICATION`,
 *    transient voice focus, and proper speaker/earpiece/headset routing.
 *
 * @param {import("@expo/config-plugins").ExpoConfig} config
 */
function withCleanWebRTCAudio(config) {
  const { withDangerousMod, withMainApplication } = require(
    require.resolve("expo/config-plugins", {
      paths: [process.cwd(), __dirname],
    }),
  );

  config = withMainApplication(config, (modConfig) => {
    if (modConfig.modResults.language === "kt") {
      modConfig.modResults.contents = applyMainApplicationPatch(modConfig.modResults.contents);
    }
    return modConfig;
  });

  config = withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const pkg = modConfig.android?.package || "com.scholonix.app";
      const pkgDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
        "java",
        ...pkg.split("."),
      );
      fs.mkdirSync(pkgDir, { recursive: true });
      fs.writeFileSync(
        path.join(pkgDir, "ScholoNixCallAudioModule.kt"),
        buildCallAudioModuleKt(pkg),
        "utf8",
      );
      fs.writeFileSync(
        path.join(pkgDir, "ScholoNixCallAudioPackage.kt"),
        buildCallAudioPackageKt(pkg),
        "utf8",
      );
      return modConfig;
    },
  ]);

  return config;
}

withCleanWebRTCAudio.applyMainApplicationPatch = applyMainApplicationPatch;
withCleanWebRTCAudio.buildCallAudioModuleKt = buildCallAudioModuleKt;
module.exports = withCleanWebRTCAudio;
