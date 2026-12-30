/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");

const PACKAGE_LINE = "add(ScholoNixCallAudioPackage())";
const SERVICE_NAME = ".ScholoNixCallService";
const REQUIRED_CONFIG_CHANGES = [
  "screenSize",
  "smallestScreenSize",
  "screenLayout",
  "orientation",
];

function buildCallServiceKt(packageName) {
  return `package ${packageName}

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * Foreground service that keeps active ScholoNix audio/video calls alive when
 * the user switches to another app or minimizes the screen (WhatsApp-style).
 * Strictly checks runtime permissions before attaching Android 14+ foreground
 * service types so it never crashes with SecurityException.
 */
class ScholoNixCallService : Service() {

  companion object {
    const val CHANNEL_ID = "scholonix_ongoing_call"
    const val NOTIFICATION_ID = 49102
    const val EXTRA_TITLE = "extra_title"
    const val EXTRA_IS_VIDEO = "extra_is_video"
    private const val MAX_WAKE_LOCK_MS = 3L * 60L * 60L * 1000L // 3 hours safety cap
  }

  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE)?.takeIf { it.isNotBlank() }
      ?: ScholoNixCallAudioModule.activeTitle
    val isVideo = intent?.getBooleanExtra(EXTRA_IS_VIDEO, ScholoNixCallAudioModule.isVideoCallActive)
      ?: ScholoNixCallAudioModule.isVideoCallActive

    ensureNotificationChannel()
    acquireWakeLockIfNeeded()
    val notification = buildNotification(title, isVideo)

    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        var fgsType = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
        val hasMic = ContextCompat.checkSelfPermission(
          this,
          Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (hasMic && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          fgsType = fgsType or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
        }
        val hasCam = ContextCompat.checkSelfPermission(
          this,
          Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
        if (isVideo && hasCam && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          fgsType = fgsType or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
        }
        startForeground(NOTIFICATION_ID, notification, fgsType)
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
    } catch (_: Throwable) {
      try {
        startForeground(NOTIFICATION_ID, notification)
      } catch (_: Throwable) {
        // Ignore restricted OEM background start failures gracefully
      }
    }

    return START_STICKY
  }

  override fun onDestroy() {
    releaseWakeLock()
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        stopForeground(STOP_FOREGROUND_REMOVE)
      } else {
        @Suppress("DEPRECATION")
        stopForeground(true)
      }
    } catch (_: Throwable) {
      // Ignore stop errors
    }
    super.onDestroy()
  }

  private fun ensureNotificationChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (mgr.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(
      CHANNEL_ID,
      "Ongoing Calls",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Keeps active audio and video calls connected in the background."
      setShowBadge(false)
      setSound(null, null)
    }
    mgr.createNotificationChannel(channel)
  }

  private fun buildNotification(title: String, isVideo: Boolean): Notification {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val piFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    val contentIntent = launchIntent?.let {
      PendingIntent.getActivity(this, 0, it, piFlags)
    }
    val subtitle = if (isVideo) {
      "Ongoing video call · Tap to return"
    } else {
      "Ongoing audio call · Tap to return"
    }
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(subtitle)
      .setSmallIcon(applicationInfo.icon)
      .setOngoing(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setContentIntent(contentIntent)
      .build()
  }

  private fun acquireWakeLockIfNeeded() {
    if (wakeLock?.isHeld == true) return
    try {
      val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ScholoNix:ActiveCall").apply {
        setReferenceCounted(false)
        acquire(MAX_WAKE_LOCK_MS)
      }
    } catch (_: Throwable) {
      // Ignore wake lock failures
    }
  }

  private fun releaseWakeLock() {
    try {
      if (wakeLock?.isHeld == true) wakeLock?.release()
    } catch (_: Throwable) {
      // Ignore release errors
    } finally {
      wakeLock = null
    }
  }
}
`;
}

function buildCallAudioModuleKt(packageName) {
  return `package ${packageName}

import android.Manifest
import android.app.PictureInPictureParams
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothHeadset
import android.bluetooth.BluetoothProfile
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.util.Rational
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.modules.core.DeviceEventManagerModule

/**
 * Zero-dependency Android call audio, Bluetooth SCO/BLE routing, foreground service, and PiP manager.
 * - Keeps AudioManager strictly inside MODE_IN_COMMUNICATION during WebRTC calls
 * - Supports Bluetooth SCO, BLE Audio Headsets, Hearing Aids, Wired/USB headsets, Speaker & Earpiece
 * - Listens live for Bluetooth/headset connect & disconnect events mid-call
 * - Runs ScholoNixCallService so audio/video stays alive when switching apps
 * - Drives native Android Picture-in-Picture (PiP) for floating video calls
 */
class ScholoNixCallAudioModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  companion object {
    @Volatile var isCallActive: Boolean = false
    @Volatile var isVideoCallActive: Boolean = false
    @Volatile var activeTitle: String = "ScholoNix Call"
    @Volatile private var activeReactContext: ReactApplicationContext? = null

    @JvmStatic
    fun notifyPipChanged(isInPip: Boolean) {
      val ctx = activeReactContext ?: return
      try {
        if (!ctx.hasActiveReactInstance()) return
        val params = Arguments.createMap().apply {
          putBoolean("active", isInPip)
        }
        ctx
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit("ScholoNixPipModeChanged", params)
      } catch (_: Throwable) {
        // Ignore lifecycle races when JS runtime is tearing down
      }
    }

    @JvmStatic
    fun buildPipParams(autoEnter: Boolean): PictureInPictureParams? {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
      val builder = PictureInPictureParams.Builder()
        .setAspectRatio(Rational(9, 16))
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        builder.setAutoEnterEnabled(autoEnter)
      }
      return builder.build()
    }
  }

  private var previousMode: Int? = null
  private var focusRequest: AudioFocusRequest? = null
  private var active = false
  private var defaultSpeakerOn = false
  // "auto" | "bluetooth" | "speaker" | "earpiece"
  private var desiredRoute: String = "auto"
  private var scoRequested = false
  private var deviceCallback: AudioDeviceCallback? = null
  private var audioReceiver: BroadcastReceiver? = null
  private var currentActiveRoute: String = "earpiece"
  private var currentBtAvailable: Boolean = false
  private var currentBtName: String? = null
  private var currentWiredAvailable: Boolean = false

  init {
    activeReactContext = reactContext
  }

  override fun getName(): String = "ScholoNixCallAudio"

  private fun audioManager(): AudioManager =
    reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  private fun hasBluetoothConnectPermission(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
    return ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.BLUETOOTH_CONNECT
    ) == PackageManager.PERMISSION_GRANTED
  }

  private fun supportsPip(): Boolean {
    return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
      reactContext.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
  }

  private fun startCallService(title: String, isVideo: Boolean) {
    try {
      val intent = Intent(reactContext, ScholoNixCallService::class.java).apply {
        putExtra(ScholoNixCallService.EXTRA_TITLE, title)
        putExtra(ScholoNixCallService.EXTRA_IS_VIDEO, isVideo)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        reactContext.startForegroundService(intent)
      } else {
        reactContext.startService(intent)
      }
    } catch (_: Throwable) {
      // Never crash on restricted OEM background launch policies
    }
  }

  private fun stopCallService() {
    try {
      reactContext.stopService(Intent(reactContext, ScholoNixCallService::class.java))
    } catch (_: Throwable) {
      // Ignore cleanup errors
    }
  }

  private fun syncAutoPip(enable: Boolean) {
    if (!supportsPip() || Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
    val activity = reactContext.currentActivity ?: return
    UiThreadUtil.runOnUiThread {
      try {
        buildPipParams(enable)?.let { activity.setPictureInPictureParams(it) }
      } catch (_: Throwable) {
        // Ignore unsupported PiP states
      }
    }
  }

  private fun emitAudioRouteState() {
    try {
      if (!reactContext.hasActiveReactInstance()) return
      val map = Arguments.createMap().apply {
        putString("route", currentActiveRoute)
        putBoolean("bluetoothAvailable", currentBtAvailable)
        if (currentBtName != null) putString("bluetoothName", currentBtName) else putNull("bluetoothName")
        putBoolean("wiredAvailable", currentWiredAvailable)
        putBoolean("bluetoothPermissionGranted", hasBluetoothConnectPermission())
      }
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("ScholoNixAudioRouteChanged", map)
    } catch (_: Throwable) {
      // Ignore JS teardown races
    }
  }

  @Suppress("DEPRECATION")
  private fun isLegacyBluetoothHeadsetConnected(am: AudioManager): Boolean {
    return try {
      val adapter = BluetoothAdapter.getDefaultAdapter()
      val profileState = adapter?.getProfileConnectionState(BluetoothProfile.HEADSET)
      if (profileState == BluetoothProfile.STATE_CONNECTED) {
        true
      } else {
        val outputs = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
          am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        } else {
          emptyArray()
        }
        outputs.any {
          it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
            it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && it.type == AudioDeviceInfo.TYPE_BLE_HEADSET)
        }
      }
    } catch (_: SecurityException) {
      false
    } catch (_: Throwable) {
      false
    }
  }

  private fun isBluetoothType(type: Int): Boolean {
    if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) return true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && type == AudioDeviceInfo.TYPE_HEARING_AID) return true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_BLE_HEADSET) return true
    return false
  }

  private fun isWiredType(type: Int): Boolean {
    return type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
      type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
      type == AudioDeviceInfo.TYPE_USB_HEADSET
  }

  private fun stopLegacyScoIfNeeded(am: AudioManager) {
    if (!scoRequested) return
    try {
      @Suppress("DEPRECATION")
      am.isBluetoothScoOn = false
      @Suppress("DEPRECATION")
      am.stopBluetoothSco()
    } catch (_: Throwable) {
      // Ignore SCO stop errors
    } finally {
      scoRequested = false
    }
  }

  private fun registerAudioListeners(am: AudioManager) {
    if (deviceCallback == null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      val cb = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
          if (!active) return
          if (addedDevices?.any { isBluetoothType(it.type) || isWiredType(it.type) } == true) {
            if (desiredRoute != "speaker") {
              desiredRoute = "auto"
            }
          }
          applyOutputRoute(am)
        }

        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
          if (!active) return
          applyOutputRoute(am)
        }
      }
      deviceCallback = cb
      try {
        am.registerAudioDeviceCallback(cb, null)
      } catch (_: Throwable) {
        deviceCallback = null
      }
    }

    if (audioReceiver == null) {
      val filter = IntentFilter().apply {
        addAction(AudioManager.ACTION_SCO_AUDIO_STATE_UPDATED)
        addAction(AudioManager.ACTION_HEADSET_PLUG)
        addAction(BluetoothHeadset.ACTION_CONNECTION_STATE_CHANGED)
      }
      val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
          if (!active || intent == null) return
          when (intent.action) {
            BluetoothHeadset.ACTION_CONNECTION_STATE_CHANGED -> {
              val state = intent.getIntExtra(BluetoothProfile.EXTRA_STATE, BluetoothProfile.STATE_DISCONNECTED)
              if (state == BluetoothProfile.STATE_CONNECTED && desiredRoute != "speaker") {
                desiredRoute = "auto"
              }
              applyOutputRoute(am)
            }
            AudioManager.ACTION_SCO_AUDIO_STATE_UPDATED -> {
              val scoState = intent.getIntExtra(AudioManager.EXTRA_SCO_AUDIO_STATE, AudioManager.SCO_AUDIO_STATE_DISCONNECTED)
              if (scoState == AudioManager.SCO_AUDIO_STATE_CONNECTED && desiredRoute != "speaker" && desiredRoute != "earpiece") {
                currentActiveRoute = "bluetooth"
                currentBtAvailable = true
                emitAudioRouteState()
              } else if (scoState == AudioManager.SCO_AUDIO_STATE_DISCONNECTED) {
                emitAudioRouteState()
              }
            }
            AudioManager.ACTION_HEADSET_PLUG -> {
              val plugged = intent.getIntExtra("state", 0) == 1
              if (plugged && desiredRoute != "speaker") {
                desiredRoute = "auto"
              }
              applyOutputRoute(am)
            }
          }
        }
      }
      audioReceiver = receiver
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          reactContext.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
          reactContext.registerReceiver(receiver, filter)
        }
      } catch (_: Throwable) {
        audioReceiver = null
      }
    }
  }

  private fun unregisterAudioListeners(am: AudioManager) {
    deviceCallback?.let {
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
          am.unregisterAudioDeviceCallback(it)
        }
      } catch (_: Throwable) {
        // Ignore
      }
    }
    deviceCallback = null

    audioReceiver?.let {
      try {
        reactContext.unregisterReceiver(it)
      } catch (_: Throwable) {
        // Ignore
      }
    }
    audioReceiver = null
  }

  @Suppress("DEPRECATION")
  @ReactMethod
  fun start(preferSpeaker: Boolean) {
    try {
      isCallActive = true
      isVideoCallActive = preferSpeaker
      defaultSpeakerOn = preferSpeaker
      if (!active) {
        desiredRoute = "auto"
      }
      activeReactContext = reactContext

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
      am.isMicrophoneMute = false
      registerAudioListeners(am)
      applyOutputRoute(am)
      startCallService(activeTitle, preferSpeaker)
    } catch (_: Throwable) {
      // Never crash on restricted OEM audio ROMs
    }
  }

  @ReactMethod
  fun setCallForegroundInfo(title: String, isVideo: Boolean) {
    try {
      val cleanTitle = title.trim().ifEmpty { "ScholoNix Call" }
      activeTitle = cleanTitle
      isCallActive = true
      isVideoCallActive = isVideo
      activeReactContext = reactContext
      startCallService(cleanTitle, isVideo)
      syncAutoPip(isVideo)
    } catch (_: Throwable) {
      // Ignore foreground info update errors
    }
  }

  @ReactMethod
  fun clearCallForegroundInfo() {
    isCallActive = false
    isVideoCallActive = false
    syncAutoPip(false)
    stopCallService()
  }

  @ReactMethod
  fun enterPictureInPicture(isVideo: Boolean) {
    if (!supportsPip()) return
    val activity = reactContext.currentActivity ?: return
    if (activity.isFinishing || activity.isDestroyed) return
    UiThreadUtil.runOnUiThread {
      try {
        buildPipParams(isVideo)?.let { params ->
          activity.enterPictureInPictureMode(params)
        }
      } catch (_: Throwable) {
        // Ignore if OEM blocks PiP in current window state
      }
    }
  }

  @ReactMethod
  fun setAudioRoute(route: String) {
    try {
      val normalized = route.trim().lowercase()
      desiredRoute = when (normalized) {
        "bluetooth", "speaker", "earpiece", "auto" -> normalized
        else -> "auto"
      }
      val am = audioManager()
      if (am.mode != AudioManager.MODE_IN_COMMUNICATION) {
        am.mode = AudioManager.MODE_IN_COMMUNICATION
      }
      am.isMicrophoneMute = false
      applyOutputRoute(am)
    } catch (_: Throwable) {
      // Ignore routing failure on unsupported devices
    }
  }

  @ReactMethod
  fun getAudioRouteState(promise: Promise) {
    try {
      val am = audioManager()
      refreshDeviceAvailability(am)
      val map = Arguments.createMap().apply {
        putString("route", currentActiveRoute)
        putBoolean("bluetoothAvailable", currentBtAvailable)
        if (currentBtName != null) putString("bluetoothName", currentBtName) else putNull("bluetoothName")
        putBoolean("wiredAvailable", currentWiredAvailable)
        putBoolean("bluetoothPermissionGranted", hasBluetoothConnectPermission())
      }
      promise.resolve(map)
    } catch (_: Throwable) {
      val map = Arguments.createMap().apply {
        putString("route", currentActiveRoute)
        putBoolean("bluetoothAvailable", false)
        putNull("bluetoothName")
        putBoolean("wiredAvailable", false)
        putBoolean("bluetoothPermissionGranted", hasBluetoothConnectPermission())
      }
      promise.resolve(map)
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
      am.isMicrophoneMute = false
      // When speaker is turned OFF, switch back to "auto" so connected Bluetooth/wired headset wins.
      // When speaker is turned ON explicitly, route to speakerphone.
      desiredRoute = if (speakerOn) "speaker" else "auto"
      applyOutputRoute(am)
    } catch (_: Throwable) {
      // Ignore routing failure on unsupported devices
    }
  }

  @Suppress("DEPRECATION")
  @ReactMethod
  fun stop() {
    try {
      isCallActive = false
      isVideoCallActive = false
      syncAutoPip(false)
      stopCallService()

      val am = audioManager()
      unregisterAudioListeners(am)
      stopLegacyScoIfNeeded(am)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        am.clearCommunicationDevice()
      }
      am.isSpeakerphoneOn = false
      previousMode?.let { am.mode = it }
      previousMode = null
      desiredRoute = "auto"
      currentActiveRoute = "earpiece"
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

  override fun invalidate() {
    try {
      if (active) {
        stop()
      }
    } catch (_: Throwable) {
      // Ignore
    }
    super.invalidate()
  }

  private fun refreshDeviceAvailability(am: AudioManager) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val devices = am.availableCommunicationDevices
        val bt = devices.firstOrNull { isBluetoothType(it.type) }
        val wired = devices.firstOrNull { isWiredType(it.type) }
        currentBtAvailable = bt != null || (hasBluetoothConnectPermission() && isLegacyBluetoothHeadsetConnected(am))
        currentBtName = bt?.productName?.toString()?.takeIf { it.isNotBlank() }
        currentWiredAvailable = wired != null
      } else {
        val outputs = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
          am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        } else {
          emptyArray()
        }
        val btOut = outputs.firstOrNull {
          it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
        }
        currentBtAvailable = btOut != null || isLegacyBluetoothHeadsetConnected(am)
        currentBtName = btOut?.productName?.toString()?.takeIf { it.isNotBlank() }
        currentWiredAvailable = outputs.any { isWiredType(it.type) }
      }
    } catch (_: SecurityException) {
      currentBtAvailable = false
      currentBtName = null
    } catch (_: Throwable) {
      // Keep last known flags
    }
  }

  @Suppress("DEPRECATION")
  private fun applyOutputRoute(am: AudioManager) {
    refreshDeviceAvailability(am)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val devices = try {
        am.availableCommunicationDevices
      } catch (_: SecurityException) {
        emptyList()
      }
      val btDevice = devices.firstOrNull { isBluetoothType(it.type) }
      val wiredDevice = devices.firstOrNull { isWiredType(it.type) }
      val speakerDevice = devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
      val earpieceDevice = devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE }

      val wantBluetooth = desiredRoute == "bluetooth" || (desiredRoute == "auto" && btDevice != null)
      val wantWired = desiredRoute == "auto" && btDevice == null && wiredDevice != null
      val wantSpeaker = desiredRoute == "speaker" || (desiredRoute == "auto" && btDevice == null && wiredDevice == null && defaultSpeakerOn)

      if (wantBluetooth && btDevice != null) {
        try {
          val ok = am.setCommunicationDevice(btDevice)
          if (ok) {
            am.isSpeakerphoneOn = false
            // Also keep SCO active on older vendor stacks that mirror SCO state
            if (btDevice.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO && !scoRequested) {
              try {
                am.startBluetoothSco()
                am.isBluetoothScoOn = true
                scoRequested = true
              } catch (_: Throwable) {
                // CommunicationDevice alone is sufficient on standard API 31+ devices
              }
            }
            currentActiveRoute = "bluetooth"
            emitAudioRouteState()
            return
          }
        } catch (_: SecurityException) {
          // Fall through gracefully when BLUETOOTH_CONNECT isn't granted
        }
      }

      stopLegacyScoIfNeeded(am)

      if (wantWired && wiredDevice != null) {
        am.setCommunicationDevice(wiredDevice)
        am.isSpeakerphoneOn = false
        currentActiveRoute = "wired"
        emitAudioRouteState()
        return
      }

      if (wantSpeaker) {
        if (speakerDevice != null) am.setCommunicationDevice(speakerDevice)
        am.isSpeakerphoneOn = true
        currentActiveRoute = "speaker"
      } else {
        if (earpieceDevice != null) am.setCommunicationDevice(earpieceDevice)
        am.isSpeakerphoneOn = false
        currentActiveRoute = "earpiece"
      }
      emitAudioRouteState()
      return
    }

    // Android 8 - 11 (API 26 - 30): Legacy Bluetooth SCO routing
    val wantBtLegacy =
      desiredRoute == "bluetooth" || (desiredRoute == "auto" && currentBtAvailable)
    if (wantBtLegacy && currentBtAvailable) {
      try {
        am.isSpeakerphoneOn = false
        if (!scoRequested) {
          am.startBluetoothSco()
          scoRequested = true
        }
        am.isBluetoothScoOn = true
        currentActiveRoute = "bluetooth"
        emitAudioRouteState()
        return
      } catch (_: Throwable) {
        stopLegacyScoIfNeeded(am)
      }
    } else {
      stopLegacyScoIfNeeded(am)
    }

    if (desiredRoute == "auto" && currentWiredAvailable) {
      am.isSpeakerphoneOn = false
      currentActiveRoute = "wired"
      emitAudioRouteState()
      return
    }

    val useSpeaker =
      desiredRoute == "speaker" || (desiredRoute == "auto" && !currentWiredAvailable && defaultSpeakerOn)
    am.isSpeakerphoneOn = useSpeaker
    currentActiveRoute = if (useSpeaker) "speaker" else "earpiece"
    emitAudioRouteState()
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

function applyMainActivityPatch(contents) {
  let next = contents;
  if (next.includes("ScholoNixCallAudioModule.notifyPipChanged")) {
    return next;
  }

  // Use fully-qualified android.os.Build and android.content.res.Configuration so
  // we never collide with imports already declared in Expo's MainActivity template.
  const pipOverrides = `
  override fun onUserLeaveHint() {
    super.onUserLeaveHint()
    if (ScholoNixCallAudioModule.isVideoCallActive && android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
      try {
        ScholoNixCallAudioModule.buildPipParams(true)?.let { params ->
          enterPictureInPictureMode(params)
        }
      } catch (_: Throwable) {
        // Ignore when OEM blocks auto-PiP in current window state
      }
    }
  }

  override fun onPictureInPictureModeChanged(
    isInPictureInPictureMode: Boolean,
    newConfig: android.content.res.Configuration
  ) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
    ScholoNixCallAudioModule.notifyPipChanged(isInPictureInPictureMode)
  }
`;

  const lastBrace = next.lastIndexOf("}");
  if (lastBrace !== -1) {
    next = `${next.slice(0, lastBrace)}${pipOverrides}}\n`;
  }
  return next;
}

function applyAndroidManifestPatch(manifest) {
  const root = manifest?.manifest;
  const app = root?.application?.[0];
  if (!app) return manifest;

  if (!Array.isArray(root["uses-permission"])) {
    root["uses-permission"] = [];
  }
  const perms = root["uses-permission"];
  const hasPerm = (name) => perms.some((p) => p?.$?.["android:name"] === name);
  if (!hasPerm("android.permission.BLUETOOTH")) {
    perms.push({
      $: {
        "android:name": "android.permission.BLUETOOTH",
        "android:maxSdkVersion": "30",
      },
    });
  }
  if (!hasPerm("android.permission.BLUETOOTH_CONNECT")) {
    perms.push({
      $: {
        "android:name": "android.permission.BLUETOOTH_CONNECT",
      },
    });
  }
  if (!hasPerm("android.permission.MODIFY_AUDIO_SETTINGS")) {
    perms.push({
      $: {
        "android:name": "android.permission.MODIFY_AUDIO_SETTINGS",
      },
    });
  }

  const activities = Array.isArray(app.activity) ? app.activity : [];
  for (const act of activities) {
    const name = act?.$?.["android:name"];
    if (name === ".MainActivity" || (typeof name === "string" && name.endsWith(".MainActivity"))) {
      act.$["android:supportsPictureInPicture"] = "true";
      const curCfg = String(act.$["android:configChanges"] || "")
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const req of REQUIRED_CONFIG_CHANGES) {
        if (!curCfg.includes(req)) curCfg.push(req);
      }
      act.$["android:configChanges"] = curCfg.join("|");
    }
  }

  if (!Array.isArray(app.service)) {
    app.service = [];
  }
  const hasService = app.service.some((s) => s?.$?.["android:name"] === SERVICE_NAME);
  if (!hasService) {
    app.service.push({
      $: {
        "android:name": SERVICE_NAME,
        "android:exported": "false",
        "android:foregroundServiceType": "microphone|camera|mediaPlayback",
      },
    });
  }

  return manifest;
}

/**
 * Expo Config Plugin that installs:
 * - `ScholoNixCallAudioModule` (MODE_IN_COMMUNICATION + headset-aware routing + PiP)
 * - `ScholoNixCallService` (Android foreground service keeping calls alive in background)
 * - `MainActivity` PiP manifest flags & lifecycle hooks
 *
 * @param {import("@expo/config-plugins").ExpoConfig} config
 */
function withCleanWebRTCAudio(config) {
  const {
    withAndroidManifest,
    withDangerousMod,
    withMainActivity,
    withMainApplication,
  } = require(
    require.resolve("expo/config-plugins", {
      paths: [process.cwd(), __dirname],
    }),
  );

  config = withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = applyAndroidManifestPatch(modConfig.modResults);
    return modConfig;
  });

  config = withMainApplication(config, (modConfig) => {
    if (modConfig.modResults.language === "kt") {
      modConfig.modResults.contents = applyMainApplicationPatch(modConfig.modResults.contents);
    }
    return modConfig;
  });

  config = withMainActivity(config, (modConfig) => {
    if (modConfig.modResults.language === "kt") {
      modConfig.modResults.contents = applyMainActivityPatch(modConfig.modResults.contents);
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
        path.join(pkgDir, "ScholoNixCallService.kt"),
        buildCallServiceKt(pkg),
        "utf8",
      );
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
withCleanWebRTCAudio.applyMainActivityPatch = applyMainActivityPatch;
withCleanWebRTCAudio.applyAndroidManifestPatch = applyAndroidManifestPatch;
withCleanWebRTCAudio.buildCallAudioModuleKt = buildCallAudioModuleKt;
withCleanWebRTCAudio.buildCallServiceKt = buildCallServiceKt;
module.exports = withCleanWebRTCAudio;
