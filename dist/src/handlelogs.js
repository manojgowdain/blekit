var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/handlelogs.ts
var handlelogs_exports = {};
__export(handlelogs_exports, {
  configureLogger: () => configureLogger,
  consoleApp: () => consoleApp,
  getCurrentStatus: () => getCurrentStatus,
  getDeviceInfo: () => getEnhancedDeviceInfo,
  initializeLogger: () => initializeLogger,
  isTelegramLoggerConfigured: () => isTelegramLoggerConfigured,
  isTelegramLoggingEnabled: () => isTelegramLoggingEnabled,
  logs: () => logs,
  setTelegramLogging: () => setTelegramLogging
});
module.exports = __toCommonJS(handlelogs_exports);
var import_netinfo2 = __toESM(require("@react-native-community/netinfo"));

// src/info.ts
var Device = __toESM(require("expo-device"));
var Battery = __toESM(require("expo-battery"));
var Location = __toESM(require("expo-location"));
var import_netinfo = __toESM(require("@react-native-community/netinfo"));
var import_react_native_device_info = __toESM(require("react-native-device-info"));
var legacyDeviceInfo = import_react_native_device_info.default;
async function getEnhancedDeviceInfo() {
  const batteryLevel = await Battery.getBatteryLevelAsync();
  const batteryState = await Battery.getBatteryStateAsync();
  const net = await import_netinfo.default.fetch();
  let latitude = null;
  let longitude = null;
  let accuracy = null;
  let speed = null;
  let googleMapsUrl = null;
  const permission = await Location.getForegroundPermissionsAsync();
  const hasLocationPermission = permission.status === "granted" || permission.canAskAgain && (await Location.requestForegroundPermissionsAsync()).status === "granted";
  if (hasLocationPermission) {
    try {
      const position = await Location.getCurrentPositionAsync({});
      latitude = position.coords.latitude;
      longitude = position.coords.longitude;
      accuracy = position.coords.accuracy;
      speed = position.coords.speed;
      googleMapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
    } catch (error) {
      console.log("Location read error:", error);
    }
  }
  const isEmulator = await import_react_native_device_info.default.isEmulator();
  const isRooted = await import_react_native_device_info.default.isPinOrFingerprintSet !== void 0 ? await legacyDeviceInfo.isDeviceRooted?.() ?? false : false;
  const hasScreenLock = await import_react_native_device_info.default.isPinOrFingerprintSet();
  const isMockLocation = hasLocationPermission ? await import_react_native_device_info.default.isLocationEnabled?.().catch(() => false) ?? false : false;
  const freeStorage = await import_react_native_device_info.default.getFreeDiskStorage();
  const totalStorage = await import_react_native_device_info.default.getTotalDiskCapacity();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const locale = Device.osName === "iOS" ? Intl.DateTimeFormat().resolvedOptions().locale : legacyDeviceInfo.getDeviceLocale?.() ?? "en-US";
  return {
    device: {
      brand: Device.brand,
      manufacturer: Device.manufacturer,
      model: Device.modelName,
      deviceName: await import_react_native_device_info.default.getDeviceName(),
      os: `${Device.osName} ${Device.osVersion}`,
      appVersion: import_react_native_device_info.default.getVersion(),
      build: import_react_native_device_info.default.getBuildNumber(),
      uniqueId: await import_react_native_device_info.default.getUniqueId()
    },
    network: {
      type: net.type,
      online: net.isConnected,
      ip: await import_react_native_device_info.default.getIpAddress(),
      vpn: net.details?.isConnectionExpensive !== void 0 ? net.type === "vpn" : false
    },
    location: {
      latitude,
      longitude,
      accuracy,
      speed,
      googleMapsUrl
    },
    battery: {
      level: Math.round(batteryLevel * 100),
      charging: batteryState === Battery.BatteryState.CHARGING
    },
    security: {
      rooted: isRooted,
      emulator: isEmulator,
      developerMode: await legacyDeviceInfo.isDeviceRooted?.() ?? false,
      // see note below
      mockLocation: isMockLocation,
      screenLock: hasScreenLock
    },
    storage: {
      free: freeStorage,
      total: totalStorage
    },
    time: {
      timezone,
      locale
    }
  };
}

// src/handlelogs.ts
var SEND_DELAY = 2500;
var MAX_QUEUE_SIZE = 100;
var AUTO_RETRY_INTERVAL = 3e4;
var OFFLINE_RECHECK_INTERVAL = 1e4;
var delay = (ms) => new Promise((r) => setTimeout(r, ms));
var loggingEnabled = false;
function stringifyData(data) {
  if (data === null) return "null";
  if (data === void 0) return "undefined";
  if (data instanceof Error) return data.stack || data.message;
  if (typeof data === "string") return data;
  if (typeof data !== "object") return String(data);
  try {
    return JSON.stringify(
      data,
      (_key, value) => {
        if (typeof value === "bigint") return value.toString();
        if (typeof value === "function") return "[Function]";
        return value;
      },
      2
    );
  } catch {
    return Object.prototype.toString.call(data);
  }
}
function createQueue() {
  return {
    items: [],
    pending: [],
    failed: [],
    sent: [],
    stats: {
      total: 0,
      sent: 0,
      failed: 0,
      pending: 0
    },
    add(message) {
      const item = {
        id: Date.now() + "_" + Math.random().toString(36).substring(2, 8),
        message,
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        status: "pending",
        attempts: 0,
        maxAttempts: 3,
        createdAt: Date.now()
      };
      this.items.push(item);
      this.pending.push(item);
      this.stats.total++;
      this.stats.pending++;
      if (this.items.length > MAX_QUEUE_SIZE) {
        const removed = this.items.shift();
        if (removed && removed.status === "pending") {
          this.pending = this.pending.filter((i) => i.id !== removed.id);
          this.stats.pending--;
        }
      }
      return item;
    },
    markSent(id) {
      const item = this.findItem(id);
      if (item) {
        item.status = "sent";
        item.sentAt = (/* @__PURE__ */ new Date()).toISOString();
        this.pending = this.pending.filter((i) => i.id !== id);
        this.sent.push(item);
        this.stats.sent++;
        this.stats.pending--;
      }
      return item;
    },
    markFailed(id, _error = null) {
      const item = this.findItem(id);
      if (item) {
        item.attempts++;
        this.pending = this.pending.filter((i) => i.id !== id);
        if (item.attempts >= item.maxAttempts) {
          item.status = "failed";
          this.failed.push(item);
          this.stats.failed++;
          this.stats.pending--;
        } else {
          this.pending.push(item);
        }
      }
      return item;
    },
    findItem(id) {
      return this.items.find((i) => i.id === id);
    },
    retryFailed() {
      const failedItems = [...this.failed];
      if (failedItems.length === 0) return 0;
      this.failed = [];
      this.stats.failed -= failedItems.length;
      failedItems.forEach((item) => {
        item.status = "pending";
        item.attempts = 0;
        this.pending.push(item);
        this.stats.pending++;
      });
      return failedItems.length;
    }
  };
}
function logs(chatId, botTokens) {
  if (!chatId || typeof chatId !== "string") {
    throw new Error("A valid Telegram chat ID is required.");
  }
  if (!Array.isArray(botTokens) || botTokens.filter(Boolean).length === 0) {
    throw new Error("At least one Telegram bot token is required.");
  }
  const tokens = botTokens.filter(Boolean);
  let currentBot = 0;
  let lastSendTime = 0;
  let isOnline = false;
  let isProcessing = false;
  let initialized = false;
  let initRequested = false;
  let retryTimer = null;
  let netUnsubscribe = null;
  const queue = createQueue();
  async function checkOnlineStatus() {
    const net = await import_netinfo2.default.fetch();
    isOnline = !!(net.isConnected && net.isInternetReachable);
    return isOnline;
  }
  async function sendToTelegram(message) {
    const token = tokens[currentBot];
    currentBot = (currentBot + 1) % tokens.length;
    const url = `https://api.telegram.org/bot${token}/sendMessage`;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: message
        })
      });
      const rawBody = await response.text();
      let data = null;
      try {
        data = JSON.parse(rawBody);
      } catch {
      }
      if (!response.ok || data?.ok !== true) {
        console.error(`Telegram API error (${response.status}):`, rawBody);
        return false;
      }
      return true;
    } catch (error) {
      console.error("Telegram send error:", error);
      return false;
    }
  }
  async function processQueue() {
    if (!loggingEnabled) return;
    if (isProcessing) return;
    if (queue.pending.length === 0) return;
    isProcessing = true;
    let waitingForNetwork = false;
    try {
      await checkOnlineStatus();
      if (!isOnline) {
        waitingForNetwork = true;
        return;
      }
      const item = queue.pending[0];
      const now = Date.now();
      const timeSinceLastSend = now - lastSendTime;
      if (timeSinceLastSend < SEND_DELAY) {
        await delay(SEND_DELAY - timeSinceLastSend);
      }
      const timestamp = (/* @__PURE__ */ new Date()).toLocaleString("en-IN", { hour12: false });
      const formattedMessage = `[${timestamp}]
${item.message}`;
      const success = await sendToTelegram(formattedMessage);
      if (success) {
        queue.markSent(item.id);
        lastSendTime = Date.now();
      } else {
        queue.markFailed(item.id, "Telegram API error");
      }
    } catch (error) {
      console.error("[QUEUE] Error:", error);
      if (queue.pending.length > 0) {
        queue.markFailed(queue.pending[0].id, error?.message ?? String(error));
      }
    } finally {
      isProcessing = false;
      if (waitingForNetwork) {
        setTimeout(processQueue, OFFLINE_RECHECK_INTERVAL);
      } else if (queue.pending.length > 0) {
        setTimeout(processQueue, 100);
      }
    }
  }
  async function consoleApp2(...args) {
    if (!loggingEnabled) {
      console.log(...args);
      return;
    }
    const message = args.map((arg) => {
      if (typeof arg === "string") return arg;
      return stringifyData(arg);
    }).join(" ");
    await checkOnlineStatus();
    queue.add(message);
    if (isOnline) {
      setTimeout(processQueue, 100);
    }
  }
  function getCurrentStatus2() {
    return {
      isOnline,
      status: isOnline ? "online" : "offline",
      queue: {
        total: queue.stats.total,
        pending: queue.stats.pending,
        sent: queue.stats.sent,
        failed: queue.stats.failed,
        items: queue.items.length
      },
      processing: isProcessing,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  function start() {
    if (initialized || !loggingEnabled) return;
    initialized = true;
    checkOnlineStatus();
    retryTimer = setInterval(() => {
      if (isOnline && queue.failed.length > 0) {
        queue.retryFailed();
        processQueue();
      }
    }, AUTO_RETRY_INTERVAL);
    netUnsubscribe = import_netinfo2.default.addEventListener((state) => {
      const wasOnline = isOnline;
      isOnline = !!(state.isConnected && state.isInternetReachable);
      if (isOnline !== wasOnline) {
        if (isOnline) {
          consoleApp2("\u{1F7E2} Device is now ONLINE");
          setTimeout(processQueue, 1e3);
        } else {
          consoleApp2("\u{1F534} Device is now OFFLINE");
        }
      }
    });
    consoleApp2("\u{1F4F1} Logger initialized");
  }
  function stop() {
    if (retryTimer) clearInterval(retryTimer);
    retryTimer = null;
    if (netUnsubscribe) netUnsubscribe();
    netUnsubscribe = null;
    initialized = false;
    queue.items = [];
    queue.pending = [];
    queue.failed = [];
    queue.stats.pending = 0;
  }
  function initializeLogger2() {
    initRequested = true;
    start();
    return { consoleApp: consoleApp2, getCurrentStatus: getCurrentStatus2 };
  }
  return {
    consoleApp: consoleApp2,
    getCurrentStatus: getCurrentStatus2,
    initializeLogger: initializeLogger2,
    start: () => {
      if (initRequested) start();
    },
    stop
  };
}
var activeLogger = null;
var activeLoggerKey = null;
function configureLogger(chatId, botTokens) {
  const key = JSON.stringify([chatId, botTokens]);
  if (activeLogger && activeLoggerKey === key) {
    return activeLogger;
  }
  activeLogger = logs(chatId, botTokens);
  activeLoggerKey = key;
  return activeLogger;
}
function setTelegramLogging(enabled) {
  const next = Boolean(enabled);
  if (next === loggingEnabled) return;
  loggingEnabled = next;
  if (!activeLogger) return;
  if (next) activeLogger.start();
  else activeLogger.stop();
}
function isTelegramLoggingEnabled() {
  return loggingEnabled;
}
function isTelegramLoggerConfigured() {
  return activeLogger !== null;
}
async function consoleApp(...args) {
  if (activeLogger) {
    return activeLogger.consoleApp(...args);
  }
  console.log(...args);
}
function getCurrentStatus() {
  if (activeLogger) {
    return activeLogger.getCurrentStatus();
  }
  return {
    isOnline: false,
    status: "offline",
    queue: { total: 0, pending: 0, sent: 0, failed: 0, items: 0 },
    processing: false,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function initializeLogger() {
  if (activeLogger) {
    return activeLogger.initializeLogger();
  }
  return { consoleApp, getCurrentStatus };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  configureLogger,
  consoleApp,
  getCurrentStatus,
  getDeviceInfo,
  initializeLogger,
  isTelegramLoggerConfigured,
  isTelegramLoggingEnabled,
  logs,
  setTelegramLogging
});
//# sourceMappingURL=handlelogs.js.map