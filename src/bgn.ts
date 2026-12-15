import { AppState, DeviceEventEmitter, Platform } from "react-native";
import BackgroundService from "react-native-background-actions";
import * as Notifications from "expo-notifications";
import BLE from "./BLEService.js";

const BACKGROUND_TICK_EVENT = "haloband-background-tick";
const BACKGROUND_BLE_EVENT = "haloband-background-ble";
const DEFAULT_LINKING_URI = "haloband://";
let backgroundReconnectPromise = null;

/**
 * Configure how notifications are displayed
 */
// While the app is open, notifications are not shown as system banners:
// the app shows them in its own notification bell instead. A notification
// can opt back in with data.showInForeground = true.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data: any = notification?.request?.content?.data || {};
    const foreground = AppState.currentState === "active";
    const show = !foreground || data.showInForeground === true;
    return {
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: true,
    };
  },
});

/** Android notification channels. "default" is kept for older callers. */
export const NOTIFICATION_CHANNELS = {
  alerts: "alerts",
  general: "general",
  default: "default",
};

/**
 * Configure notification channel (Android)
 */
export const configureNotifications = async () => {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.alerts, {
    name: "Health & band alerts",
    description: "Health alerts, band disconnected, low battery and Find my Band.",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    showBadge: true,
    enableLights: true,
  });

  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.general, {
    name: "General",
    description: "Account and other notices.",
    importance: Notifications.AndroidImportance.DEFAULT,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    showBadge: true,
  });

  await Notifications.setNotificationChannelAsync("default", {
    name: "Default",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    enableVibrate: true,
    lockscreenVisibility:
      Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: false,
    showBadge: true,
    enableLights: true,
  });
};

/**
 * Request notification permission
 */
export const requestNotificationPermission = async () => {
  try {
    await configureNotifications();

    const { status } = await Notifications.getPermissionsAsync();

    if (status === "granted") {
      return true;
    }

    const request = await Notifications.requestPermissionsAsync();

    return request.status === "granted";
  } catch (e) {
    console.log("Notification permission error:", e);
    return false;
  }
};

/**
 * Background Service Options
 */
export const backgroundServiceOptions = {
  taskName: "MBService",
  taskTitle: "Welcome to HaloBand",
  taskDesc: "Waiting for Health Data...",
  taskIcon: {
    name: "ic_launcher",
    type: "mipmap",
  },
  color: "#2196F3",
  linkingURI: DEFAULT_LINKING_URI,
  foregroundServiceType: ["connectedDevice"] as any,
  parameters: {
    delay: 2000,
  },
};

/**
 * Sleep helper
 */
export const sleep = (time) =>
  new Promise((resolve) => setTimeout(resolve, time));

const getBackgroundDeviceId = async (deviceId) => {
  if (deviceId) {
    await BLE.rememberDeviceId(deviceId);
    return deviceId;
  }

  const connectedDevice = BLE.getConnectedDevice();
  if (connectedDevice?.id) {
    await BLE.rememberDeviceId(connectedDevice.id);
    return connectedDevice.id;
  }

  return BLE.getRememberedDeviceId();
};

const emitBleStatus = (status) => {
  DeviceEventEmitter.emit(BACKGROUND_BLE_EVENT, {
    ...status,
    timestamp: Date.now(),
  });
};

const describeBleError = (error) => {
  if (!error) return "Unknown BLE error";

  return JSON.stringify({
    message: error.message,
    reason: error.reason,
    errorCode: error.errorCode,
    attErrorCode: error.attErrorCode,
    iosErrorCode: error.iosErrorCode,
    androidErrorCode: error.androidErrorCode,
  });
};

const ensureBackgroundBleConnection = async ({
  deviceId,
  onHealthMetrics,
  onBleError,
}) => {
  if (backgroundReconnectPromise) {
    return backgroundReconnectPromise;
  }

  backgroundReconnectPromise = (async () => {
  const activeDeviceId = await getBackgroundDeviceId(deviceId);

  if (!activeDeviceId) {
    emitBleStatus({ connected: false, reason: "missing-device-id" });
    return false;
  }

  // A connected BLE link does not guarantee that this JS instance has a
  // discovered GATT database. This is common after Android restores a
  // background process: isConnected() is true, while a subsequent monitor
  // fails with "Service ... not found". Also ensure the active connection is
  // for the device requested by the background task.
  const connectedDevice = BLE.getConnectedDevice();
  const alreadyConnected =
    connectedDevice?.id === activeDeviceId && (await BLE.isConnected());

  if (!alreadyConnected) {
    BLE.stopMonitoring();
    await BLE.autoConnect(activeDeviceId);
    emitBleStatus({ connected: true, deviceId: activeDeviceId, reconnected: true });
  } else {
    // A missing subscription means the prior monitor failed or was cancelled.
    // Re-run discovery before creating it again; merely reusing the native
    // connection leaves the service cache unavailable after process restore.
    if (!BLE.hasActiveMonitor()) {
      await BLE.autoConnect(activeDeviceId);
      emitBleStatus({
        connected: true,
        deviceId: activeDeviceId,
        reconnected: false,
        servicesRediscovered: true,
      });
    } else {
      emitBleStatus({ connected: true, deviceId: activeDeviceId, reconnected: false });
    }
  }

  if (BLE.hasActiveMonitor()) {
    return true;
  }

  BLE.monitorHealthMetrics((error, metrics) => {
    if (error) {
      emitBleStatus({
        connected: false,
        deviceId: activeDeviceId,
        error: error.message,
        reason: error.reason,
      });
      onBleError?.(error);
      return;
    }

    emitBleStatus({ connected: true, deviceId: activeDeviceId, metrics });
    onHealthMetrics?.(metrics);
  }, {
    replaceExisting: false,
  });

  return true;
  })();

  try {
    return await backgroundReconnectPromise;
  } finally {
    backgroundReconnectPromise = null;
  }
};

/**
 * Background Loop
 */
export const veryIntensiveTask = async (taskDataArguments: any = {}) => {
  const {
    delay = backgroundServiceOptions.parameters.delay,
    deviceId,
    onHealthMetrics,
    onBleError,
    reconnectEveryTicks = 5,
  } = taskDataArguments;

  let counter = 0;

  while (BackgroundService.isRunning()) {
    counter++;
    let bleConnected = false;

    console.log("Background Tick:", counter);

    if (counter === 1 || counter % reconnectEveryTicks === 0) {
      try {
        bleConnected = await ensureBackgroundBleConnection({
          deviceId,
          onHealthMetrics,
          onBleError,
        });
      } catch (e) {
        console.log("Background BLE reconnect error:", describeBleError(e));
        emitBleStatus({
          connected: false,
          deviceId,
          error: e.message,
          reason: e.reason,
        });
      }
    } else {
      bleConnected = await BLE.isConnected();

      if (bleConnected && !BLE.hasActiveMonitor()) {
        bleConnected = await ensureBackgroundBleConnection({
          deviceId,
          onHealthMetrics,
          onBleError,
        });
      }
    }

    // Only the connection state; the app adds details with
    // updatePersistentNotification. Unchanged text is not rewritten.
    if (!appStatusActive()) {
      await writeStatus(
        backgroundServiceOptions.taskTitle,
        bleConnected ? "Connected to your band" : "Reconnecting to your band…"
      );
    }

    DeviceEventEmitter.emit(BACKGROUND_TICK_EVENT, {
      counter,
      timestamp: Date.now(),
    });

    await sleep(delay);
  }
};

/**
 * Start Background Service
 */
export const startBackgroundService = async (options: any = {}) => {
  try {
    if (BackgroundService.isRunning()) {
      console.log("Background Service already running");
      return true;
    }

    const bleGranted = await BLE.requestPermissions();

    if (!bleGranted) {
      console.log("Bluetooth permission denied");
      return false;
    }

    const granted = await requestNotificationPermission();

    if (!granted) {
      console.log("Notification permission denied");
      return false;
    }

    await BackgroundService.start(veryIntensiveTask, {
      ...backgroundServiceOptions,
      ...options,
      parameters: {
        ...backgroundServiceOptions.parameters,
        ...(options.parameters || {}),
      },
    });

    console.log("Background Service Started");

    return true;
  } catch (e) {
    console.log("Start Background Service Error:", e);
    return false;
  }
};

/**
 * Stop Background Service
 */
export const stopBackgroundService = async () => {
  try {
    if (BackgroundService.isRunning()) {
      await BackgroundService.stop();
      console.log("Background Service Stopped");
    }

    return true;
  } catch (e) {
    console.log("Stop Background Service Error:", e);
    return false;
  }
};

/**
 * Check if Background Service is Running
 */
export const isBackgroundServiceRunning = () => {
  return BackgroundService.isRunning();
};

/**
 * Subscribe to Background Tick Events
 */
export const subscribeToBackgroundTicks = (listener) => {
  return DeviceEventEmitter.addListener(
    BACKGROUND_TICK_EVENT,
    listener
  );
};

/**
 * Subscribe to Background BLE Events
 */
export const subscribeToBackgroundBle = (listener) => {
  return DeviceEventEmitter.addListener(BACKGROUND_BLE_EVENT, listener);
};

export const getLastNotificationResponse = () => {
  return Notifications.getLastNotificationResponseAsync();
};

export const subscribeToNotificationTaps = (listener) => {
  return Notifications.addNotificationResponseReceivedListener(listener);
};

/**
 * Send Local Notification
 */
export const sendNormalNotification = async (
  title,
  body,
  data = {},
  options: { channelId?: string; sound?: boolean } = {}
) => {
  try {
    await configureNotifications();

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: {
          url: DEFAULT_LINKING_URI,
          ...data,
        },
        sound: options.sound === false ? undefined : "default",
      },
      trigger:
        Platform.OS === "android"
          ? { channelId: options.channelId || NOTIFICATION_CHANNELS.default }
          : null,
    });

    console.log("Local Notification Sent");
  } catch (e) {
    console.log("Failed to send normal notification:", e);
  }
};

/**
 * Update Foreground Notification
 */
// The ongoing (foreground service) notification. Identical text is never
// rewritten, and the same title is updated at most every 30 s, unless
// force is set. A new title (e.g. connected -> disconnected) shows at once.
const STATUS_MIN_INTERVAL_MS = 30 * 1000;
const APP_STATUS_HOLD_MS = 2 * 60 * 1000;
let lastStatus = { title: "", desc: "", at: 0 };
let lastAppStatusAt = 0;

function appStatusActive() {
  return Date.now() - lastAppStatusAt < APP_STATUS_HOLD_MS;
}

async function writeStatus(title: string, desc: string, force = false) {
  if (!BackgroundService.isRunning()) return;
  if (title === lastStatus.title && desc === lastStatus.desc) return;

  const now = Date.now();
  if (!force && title === lastStatus.title && now - lastStatus.at < STATUS_MIN_INTERVAL_MS) {
    return;
  }

  lastStatus = { title, desc, at: now };
  try {
    await BackgroundService.updateNotification({ taskTitle: title, taskDesc: desc });
  } catch (e) {
    console.log("Failed to update persistent notification:", e);
  }
}

export const updatePersistentNotification = async (options: any = {}) => {
  lastAppStatusAt = Date.now();
  await writeStatus(
    options.title || backgroundServiceOptions.taskTitle,
    options.body || options.desc || options.message || backgroundServiceOptions.taskDesc,
    options.force === true
  );
};

/** The red number on the app icon (iOS, and Android launchers that show it). */
export const setAppBadgeCount = async (count: number) => {
  try {
    await Notifications.setBadgeCountAsync(Math.max(0, Math.floor(count || 0)));
  } catch (e) {
    console.log("Failed to set badge count:", e);
  }
};

/**
 * Cancel all notifications
 */
export const cancelAllNotifications = async () => {
  try {
    await Notifications.dismissAllNotificationsAsync();
  } catch (e) {
    console.log("Cancel notifications error:", e);
  }
};

/**
 * Cancel a scheduled notification
 */
export const cancelNotification = async (identifier) => {
  try {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  } catch (e) {
    console.log("Cancel notification error:", e);
  }
};
