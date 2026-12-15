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

// src/bgn.ts
var bgn_exports = {};
__export(bgn_exports, {
  NOTIFICATION_CHANNELS: () => NOTIFICATION_CHANNELS,
  backgroundServiceOptions: () => backgroundServiceOptions,
  cancelAllNotifications: () => cancelAllNotifications,
  cancelNotification: () => cancelNotification,
  configureNotifications: () => configureNotifications,
  getLastNotificationResponse: () => getLastNotificationResponse,
  isBackgroundServiceRunning: () => isBackgroundServiceRunning,
  requestNotificationPermission: () => requestNotificationPermission,
  sendNormalNotification: () => sendNormalNotification,
  setAppBadgeCount: () => setAppBadgeCount,
  sleep: () => sleep,
  startBackgroundService: () => startBackgroundService,
  stopBackgroundService: () => stopBackgroundService,
  subscribeToBackgroundBle: () => subscribeToBackgroundBle,
  subscribeToBackgroundTicks: () => subscribeToBackgroundTicks,
  subscribeToNotificationTaps: () => subscribeToNotificationTaps,
  updatePersistentNotification: () => updatePersistentNotification,
  veryIntensiveTask: () => veryIntensiveTask
});
module.exports = __toCommonJS(bgn_exports);
var import_react_native2 = require("react-native");
var import_react_native_background_actions = __toESM(require("react-native-background-actions"));
var Notifications = __toESM(require("expo-notifications"));

// src/BLEService.ts
var import_react_native_get_random_values = require("react-native-get-random-values");
var import_react_native_ble_plx = require("react-native-ble-plx");
var import_react_native = require("react-native");
var import_async_storage = __toESM(require("@react-native-async-storage/async-storage"));
var import_base_64 = require("base-64");

// src/BLEConfig.ts
var SERVICE_UUID = "19b10000-e8f2-537e-4f6c-d104768a1214";
var CHARACTERISTICS = {
  data: "19b10001-e8f2-537e-4f6c-d104768a1214",
  reset: "19b10002-e8f2-537e-4f6c-d104768a1214",
  time: "19b10003-e8f2-537e-4f6c-d104768a1214",
  hardware: "19b10004-e8f2-537e-4f6c-d104768a1214"
};

// src/KalmanFilter.ts
var KalmanFilter = class {
  R;
  Q;
  value;
  covariance;
  constructor({ R = 2, Q = 0.01, initialValue = null } = {}) {
    this.R = R;
    this.Q = Q;
    this.value = initialValue;
    this.covariance = 1;
  }
  // Feed in a raw measurement, get back the filtered estimate.
  filter(measurement) {
    if (this.value === null) {
      this.value = measurement;
      return this.value;
    }
    const predictedCovariance = this.covariance + this.Q;
    const kalmanGain = predictedCovariance / (predictedCovariance + this.R);
    this.value = this.value + kalmanGain * (measurement - this.value);
    this.covariance = (1 - kalmanGain) * predictedCovariance;
    return this.value;
  }
  reset(initialValue = null) {
    this.value = initialValue;
    this.covariance = 1;
  }
};

// src/BLEService.schema.ts
var import_zod = require("zod");
var RawPayloadSchema = import_zod.z.string().trim().refine((val) => val.split(",").length === 6, {
  message: "Payload must contain exactly 6 comma-separated fields"
});
var HealthReadingSchema = import_zod.z.object({
  hr: import_zod.z.number().finite().min(0).max(300),
  spo2: import_zod.z.number().finite().min(0).max(100),
  tempC: import_zod.z.number().finite().min(-20).max(60),
  battery: import_zod.z.number().finite().min(0).max(100),
  steps: import_zod.z.number().finite().min(0),
  hrv: import_zod.z.number().finite().min(0).max(200)
});
var HealthMetricsSchema = import_zod.z.object({
  heartRate: import_zod.z.object({
    value: import_zod.z.number(),
    measuring: import_zod.z.boolean()
    // true while hr is 0 / not yet available from the device
  }),
  spo2: import_zod.z.object({
    value: import_zod.z.number(),
    measuring: import_zod.z.boolean()
  }),
  temperature: import_zod.z.object({
    celsius: import_zod.z.number(),
    fahrenheit: import_zod.z.number(),
    kelvin: import_zod.z.number(),
    bodyTemperatureStatus: import_zod.z.union([
      import_zod.z.enum(["Low", "Slightly Low", "Normal", "Elevated", "Fever"]),
      import_zod.z.literal("N/A")
    ]),
    measuring: import_zod.z.boolean()
  }),
  battery: import_zod.z.number(),
  measuring: import_zod.z.boolean(),
  // true if ANY of hr/spo2/temp is currently 0 / unavailable
  ppg: import_zod.z.object({
    steps: import_zod.z.number(),
    calories: import_zod.z.number(),
    distance: import_zod.z.number(),
    walkingSpeedKmh: import_zod.z.number().min(0),
    goal: import_zod.z.object({
      steps: import_zod.z.number().min(0).max(100),
      calories: import_zod.z.number().min(0).max(100),
      distance: import_zod.z.number().min(0).max(100),
      walkingSpeedKmh: import_zod.z.number().min(0).max(100)
    })
  }),
  stress: import_zod.z.object({
    stressScore: import_zod.z.union([import_zod.z.number().min(0).max(100), import_zod.z.literal("N/A")]),
    stressLevel: import_zod.z.union([
      import_zod.z.enum(["Relaxed", "Normal", "Elevated", "High"]),
      import_zod.z.literal("N/A")
    ]),
    readinessScore: import_zod.z.union([import_zod.z.number().min(0).max(100), import_zod.z.literal("N/A")]),
    productivityScore: import_zod.z.union([import_zod.z.number().min(0).max(100), import_zod.z.literal("N/A")]),
    overallHealthScore: import_zod.z.union([import_zod.z.number().min(0).max(100), import_zod.z.literal("N/A")]),
    energyScore: import_zod.z.union([import_zod.z.number().min(0).max(100), import_zod.z.literal("N/A")])
  }),
  bloodPressure: import_zod.z.object({
    systolic: import_zod.z.union([import_zod.z.number().min(80).max(200), import_zod.z.literal("N/A")]),
    diastolic: import_zod.z.union([import_zod.z.number().min(40).max(130), import_zod.z.literal("N/A")]),
    map: import_zod.z.union([import_zod.z.number().min(50).max(150), import_zod.z.literal("N/A")]),
    confidence: import_zod.z.union([import_zod.z.number().min(0).max(100), import_zod.z.literal("N/A")]),
    measuring: import_zod.z.boolean()
  }),
  hrv: import_zod.z.object({
    value: import_zod.z.union([import_zod.z.number().min(0).max(200), import_zod.z.literal("N/A")]),
    measuring: import_zod.z.boolean()
  }),
  vo2Max: import_zod.z.object({
    value: import_zod.z.union([import_zod.z.number().min(0).max(100), import_zod.z.literal("N/A")]),
    level: import_zod.z.union([
      import_zod.z.enum(["Poor", "Below Average", "Average", "Above Average", "Excellent"]),
      import_zod.z.literal("N/A")
    ]),
    measuring: import_zod.z.boolean()
  }),
  activityLevel: import_zod.z.number().min(0).max(100),
  hydrationReminder: import_zod.z.object({
    targetLiters: import_zod.z.number().min(0).max(5),
    baseGoalLiters: import_zod.z.number().min(0),
    activityExtraLiters: import_zod.z.number().min(0),
    waterIntakeLiters: import_zod.z.number().min(0),
    remainingLiters: import_zod.z.number().min(0).max(5),
    suggestedDrinkLiters: import_zod.z.number().min(0).max(5),
    shouldNotify: import_zod.z.boolean()
  })
});
var DeviceIdSchema = import_zod.z.string().min(1, "deviceId must be a non-empty string");
var DeviceObjectSchema = import_zod.z.object({
  connect: import_zod.z.function()
}).passthrough();
var Base64Schema = import_zod.z.string().min(1, "Command must be a non-empty base64 string").regex(/^[A-Za-z0-9+/]+=*$/, "Command must be valid base64");
var CharacteristicUUIDSchema = import_zod.z.string().min(1, "characteristicUUID must be a non-empty string");

// src/BLEService.ts
var LAST_DEVICE_ID_KEY = "haloband:lastBleDeviceId";
var DEFAULT_GOAL_STEPS = 1e4;
var DEFAULT_GOAL_WALKING_SPEED_KMH = 5;
var DEFAULT_WATER_GOAL_LITERS = 3;
function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}
function calculateGoalPercent(value, goal) {
  if (!Number.isFinite(goal) || goal <= 0) return 0;
  return clampScore(Math.min(value / goal * 100, 100));
}
function estimateBP({ hr, hrv, age, height, weight, sex, spo2, temperature }) {
  if (!Number.isFinite(hr) || !Number.isFinite(hrv) || !Number.isFinite(age) || !Number.isFinite(height) || !Number.isFinite(weight)) {
    throw new Error("Invalid BP input");
  }
  const heightM = height / 100;
  const bmi = weight / (heightM * heightM);
  const sexFactor = sex === "male" ? 2 : 0;
  let systolic = 95 + age * 0.35 + bmi * 0.45 + hr * 0.12 + sexFactor - hrv * 0.05;
  let diastolic = 58 + age * 0.2 + bmi * 0.25 + hr * 0.06 + sexFactor * 0.4 - hrv * 0.025;
  systolic = Math.round(Math.max(80, Math.min(200, systolic)));
  diastolic = Math.round(Math.max(40, Math.min(130, diastolic)));
  const map = Math.round(diastolic + (systolic - diastolic) / 3);
  let confidence = 50;
  if (spo2 >= 95) confidence += 10;
  if (hr >= 50 && hr <= 100) confidence += 10;
  if (hrv > 20) confidence += 10;
  if (temperature >= 36 && temperature <= 38) confidence += 5;
  confidence = Math.min(100, confidence);
  return {
    systolic,
    diastolic,
    map,
    confidence
  };
}
function calculateStress({ hr, hrv, spo2, temperature, activity = 0 }) {
  const hrStress = Math.min(100, Math.max(0, (hr - 60) / 60 * 100));
  const hrvStress = Math.min(100, Math.max(0, (60 - hrv) / 60 * 100));
  const spo2Stress = Math.min(100, Math.max(0, (95 - spo2) * 20));
  const temperatureStress = Math.min(100, Math.abs(temperature - 36.7) * 20);
  const activityFactor = Math.min(100, Math.max(0, activity));
  let stress = hrStress * 0.3 + hrvStress * 0.4 + spo2Stress * 0.05 + temperatureStress * 0.05 + activityFactor * 0.2;
  stress = Math.round(Math.max(0, Math.min(100, stress)));
  let level;
  if (stress < 25) {
    level = "Relaxed";
  } else if (stress < 50) {
    level = "Normal";
  } else if (stress < 75) {
    level = "Elevated";
  } else {
    level = "High";
  }
  return {
    score: stress,
    level
  };
}
function estimateVO2Max({ hr, hrv, age, sex, restingHr = 60, maxHr = 220 }) {
  if (!Number.isFinite(hr) || !Number.isFinite(hrv) || !Number.isFinite(age) || !Number.isFinite(restingHr) || !Number.isFinite(maxHr)) {
    throw new Error("Invalid VO2Max input");
  }
  const hrReserve = maxHr - restingHr;
  const hrRatio = (hr - restingHr) / hrReserve;
  let baseVO2Max = sex === "male" ? 60 - age * 0.5 : 48 - age * 0.4;
  const hrvFactor = Math.min(1.3, Math.max(0.7, hrv / 50));
  const hrFactor = Math.max(0.5, 1.5 - hrRatio);
  let vo2Max = baseVO2Max * hrvFactor * hrFactor;
  vo2Max = Math.round(Math.max(15, Math.min(85, vo2Max)));
  let level;
  if (sex === "male") {
    if (vo2Max < 35) level = "Poor";
    else if (vo2Max < 42) level = "Below Average";
    else if (vo2Max < 50) level = "Average";
    else if (vo2Max < 60) level = "Above Average";
    else level = "Excellent";
  } else {
    if (vo2Max < 30) level = "Poor";
    else if (vo2Max < 37) level = "Below Average";
    else if (vo2Max < 44) level = "Average";
    else if (vo2Max < 52) level = "Above Average";
    else level = "Excellent";
  }
  return {
    value: vo2Max,
    level
  };
}
function calculateTemperatureStatus(tempC) {
  if (tempC < 35) return "Low";
  if (tempC <= 36) return "Slightly Low";
  if (tempC <= 37.2) return "Normal";
  if (tempC <= 38) return "Elevated";
  return "Fever";
}
function calculateHydrationReminder({
  calories,
  distance,
  waterGoalLiters = DEFAULT_WATER_GOAL_LITERS,
  waterIntakeLiters = 0
}) {
  const activityExtraLiters = Number(
    (distance * 0.03 + calories / 1e3 * 0.5).toFixed(2)
  );
  const targetLiters = Number(
    Math.min(waterGoalLiters + activityExtraLiters, 5).toFixed(2)
  );
  const remainingLiters = Number(
    Math.max(targetLiters - waterIntakeLiters, 0).toFixed(2)
  );
  return {
    targetLiters,
    baseGoalLiters: waterGoalLiters,
    activityExtraLiters,
    waterIntakeLiters,
    remainingLiters,
    suggestedDrinkLiters: remainingLiters,
    shouldNotify: remainingLiters > 0
  };
}
function calculateHealthScores({
  hr,
  spo2,
  tempC,
  steps,
  calories,
  distance,
  stressScore,
  elapsedHours,
  goalSteps = DEFAULT_GOAL_STEPS,
  goalCalories = goalSteps * 0.04,
  goalDistance = goalSteps * 0.75 / 1e3,
  goalWalkingSpeedKmh = DEFAULT_GOAL_WALKING_SPEED_KMH,
  waterGoalLiters = DEFAULT_WATER_GOAL_LITERS,
  waterIntakeLiters = 0
}) {
  const hrScore = clampScore(100 - Math.abs(hr - 70) * 2);
  const stressScoreNorm = clampScore(100 - stressScore);
  const spo2Score = clampScore(spo2 >= 95 ? 100 : spo2 * 2);
  const tempScore = clampScore(100 - Math.abs(tempC - 36.6) * 25);
  const activityScore = clampScore(Math.min(steps / goalSteps * 100, 100));
  const stressPenalty = stressScore;
  const hrPenalty = 100 - hrScore;
  const oxygenHealth = spo2Score;
  const wellness = clampScore(
    0.35 * hrScore + 0.35 * stressScoreNorm + 0.2 * spo2Score + 0.1 * tempScore
  );
  const readinessScore = clampScore(
    0.35 * hrScore + 0.35 * stressScoreNorm + 0.2 * spo2Score + 0.1 * tempScore
  );
  const activityLevel = activityScore;
  const energyScore = clampScore(
    100 - (0.3 * activityScore + 0.4 * stressPenalty + 0.3 * hrPenalty)
  );
  const hydrationReminder = calculateHydrationReminder({
    calories,
    distance,
    waterGoalLiters,
    waterIntakeLiters
  });
  const walkingSpeedKmh = elapsedHours > 0 ? Number((distance / elapsedHours).toFixed(2)) : 0;
  const goal = {
    steps: calculateGoalPercent(steps, goalSteps),
    calories: calculateGoalPercent(calories, goalCalories),
    distance: calculateGoalPercent(distance, goalDistance),
    walkingSpeedKmh: calculateGoalPercent(walkingSpeedKmh, goalWalkingSpeedKmh)
  };
  const productivityScore = clampScore(
    0.4 * wellness + 0.3 * energyScore + 0.3 * readinessScore
  );
  const overallHealthScore = clampScore(
    0.2 * hrScore + 0.2 * oxygenHealth + 0.15 * activityScore + 0.15 * wellness + 0.15 * readinessScore + 0.15 * stressScoreNorm
  );
  return {
    readinessScore,
    activityLevel,
    energyScore,
    hydrationReminder,
    bodyTemperatureStatus: calculateTemperatureStatus(tempC),
    walkingSpeedKmh,
    goal,
    productivityScore,
    overallHealthScore
  };
}
var BLEService = class {
  manager;
  device;
  subscription;
  hardwareSubscription;
  monitorRestartTimer;
  monitorStartedAt;
  connectionPromise;
  hrFilter;
  spo2Filter;
  tempFilter;
  hrvFilter;
  constructor() {
    this.manager = new import_react_native_ble_plx.BleManager({
      restoreStateIdentifier: "BleBackgroundRestoreId"
    });
    this.device = null;
    this.subscription = null;
    this.hardwareSubscription = null;
    this.monitorRestartTimer = null;
    this.monitorStartedAt = null;
    this.connectionPromise = null;
    this._resetFilters();
  }
  /* ============================================================
     RESET FILTERS
  ============================================================ */
  _resetFilters() {
    this.hrFilter = new KalmanFilter({
      R: 4,
      Q: 0.05
    });
    this.spo2Filter = new KalmanFilter({
      R: 2,
      Q: 0.02
    });
    this.tempFilter = new KalmanFilter({
      R: 0.5,
      Q: 0.01
    });
    this.hrvFilter = new KalmanFilter({
      R: 10,
      Q: 0.1
    });
  }
  /* ============================================================
     PERMISSIONS
  ============================================================ */
  async requestPermissions() {
    if (import_react_native.Platform.OS !== "android") {
      return true;
    }
    if (import_react_native.Platform.Version >= 31) {
      const result2 = await import_react_native.PermissionsAndroid.requestMultiple([
        import_react_native.PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        import_react_native.PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        import_react_native.PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
      ]);
      return result2["android.permission.BLUETOOTH_SCAN"] === "granted" && result2["android.permission.BLUETOOTH_CONNECT"] === "granted";
    }
    const result = await import_react_native.PermissionsAndroid.request(
      import_react_native.PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
    );
    return result === "granted";
  }
  /* ============================================================
     BLUETOOTH STATE
  ============================================================ */
  onStateChange(callback, emitCurrentState = true) {
    return this.manager.onStateChange(callback, emitCurrentState);
  }
  /* ============================================================
     SCAN
  ============================================================ */
  scanDevices(onDevice, onFinish, timeout = 5e3) {
    const found = {};
    this.manager.startDeviceScan([SERVICE_UUID], null, (error, device) => {
      if (error) {
        console.log(error);
        onFinish(error);
        return;
      }
      if (!device) return;
      if (!found[device.id]) {
        found[device.id] = true;
        onDevice(device);
      }
    });
    setTimeout(() => {
      this.manager.stopDeviceScan();
      onFinish(null);
    }, timeout);
  }
  stopScan() {
    this.manager.stopDeviceScan();
  }
  /* ============================================================
     CONNECT
  ============================================================ */
  async connect(device) {
    const hasPermission = await this.requestPermissions();
    if (!hasPermission) {
      throw new Error("Bluetooth permission denied");
    }
    const parsed = DeviceObjectSchema.safeParse(device);
    if (!parsed.success) {
      throw new Error(
        `connect() expects a scanned device object with a connect() method: ${parsed.error.message}`
      );
    }
    this.stopScan();
    this.device = await device.connect();
    await this.device.discoverAllServicesAndCharacteristics();
    await this.rememberDeviceId(this.device.id);
    this._resetFilters();
    await this.syncDeviceTime();
    return this.device;
  }
  /* ============================================================
     AUTO CONNECT
  ============================================================ */
  async autoConnect(deviceId) {
    const hasPermission = await this.requestPermissions();
    if (!hasPermission) {
      throw new Error("Bluetooth permission denied");
    }
    const parsed = DeviceIdSchema.safeParse(deviceId);
    if (!parsed.success) {
      throw new Error(
        `autoConnect() invalid deviceId: ${parsed.error.message}`
      );
    }
    if (this.connectionPromise) {
      return this.connectionPromise;
    }
    await this.rememberDeviceId(parsed.data);
    this.connectionPromise = (async () => {
      try {
        this.stopMonitoring();
        const currentDeviceIsConnected = this.device?.id === parsed.data && await this.isConnected();
        const connectedDevices = currentDeviceIsConnected ? [] : await this.manager.connectedDevices([SERVICE_UUID]);
        this.device = (currentDeviceIsConnected ? this.device : null) || connectedDevices.find((device) => device.id === parsed.data) || await this.manager.connectToDevice(parsed.data, {
          autoConnect: false,
          timeout: 15e3
        });
        await this.device.discoverAllServicesAndCharacteristics();
        this._resetFilters();
        try {
          await this.syncDeviceTime();
        } catch (err) {
          console.log("Device time sync failed:", this.describeBleError(err));
        }
        return this.device;
      } catch (err) {
        console.log("autoConnect failed:", this.describeBleError(err));
        this.stopMonitoring();
        this.stopReceivingHardwareData();
        this.device = null;
        throw err;
      } finally {
        this.connectionPromise = null;
      }
    })();
    return this.connectionPromise;
  }
  /* ============================================================
     FORCE RECONNECT
  ============================================================ */
  async forceReconnect(deviceId) {
    console.log("Forcing hard reconnect due to stale GATT state");
    this.stopMonitoring();
    this.stopReceivingHardwareData();
    if (this.device) {
      try {
        await this.device.cancelConnection();
      } catch (err) {
        console.log(
          "cancelConnection during forceReconnect failed:",
          this.describeBleError(err)
        );
      }
    }
    this.device = null;
    this.connectionPromise = null;
    await new Promise((resolve) => setTimeout(resolve, 500));
    return this.autoConnect(deviceId);
  }
  /* ============================================================
     IS CONNECTED
  ============================================================ */
  async isConnected() {
    if (!this.device) return false;
    try {
      return await this.device.isConnected();
    } catch (err) {
      console.log("isConnected check failed:", err);
      return false;
    }
  }
  /* ============================================================
     DISCONNECT
  ============================================================ */
  async disconnect() {
    if (!this.device) return;
    this.stopMonitoring();
    this.stopReceivingHardwareData();
    await this.device.cancelConnection();
    this.device = null;
    await this.clearRememberedDeviceId();
  }
  /* ============================================================
     HEALTH METRICS
  ============================================================ */
  monitorHealthMetrics(callback, options = {}) {
    const {
      replaceExisting = true,
      restartOnCancel = true,
      restartDelay = 1e3,
      goalSteps = DEFAULT_GOAL_STEPS,
      goalCalories = goalSteps * 0.04,
      goalDistance = goalSteps * 0.75 / 1e3,
      goalWalkingSpeedKmh = DEFAULT_GOAL_WALKING_SPEED_KMH,
      waterGoalLiters = DEFAULT_WATER_GOAL_LITERS,
      waterIntakeLiters = 0,
      age = 30,
      height = 170,
      weight = 70,
      sex = "male"
    } = options;
    if (!this.device) return;
    this.clearMonitorRestart();
    if (this.subscription) {
      if (!replaceExisting) {
        return this.subscription;
      }
      this.subscription.remove();
      this.subscription = null;
    }
    this.monitorStartedAt = Date.now();
    this.subscription = this.device.monitorCharacteristicForService(
      SERVICE_UUID,
      CHARACTERISTICS.data,
      (error, characteristic) => {
        if (error) {
          this.subscription = null;
          if (this.isServiceNotFoundError(error)) {
            const staleDeviceId = this.device?.id;
            this.clearMonitorRestart();
            if (staleDeviceId) {
              this.monitorRestartTimer = setTimeout(() => {
                this.monitorRestartTimer = null;
                this.forceReconnect(staleDeviceId).then(() => {
                  this.monitorHealthMetrics(callback, {
                    ...options,
                    replaceExisting: false
                  });
                }).catch(
                  (err) => console.log(
                    "forceReconnect after service-not-found failed:",
                    this.describeBleError(err)
                  )
                );
              }, restartDelay);
            }
            callback(error, null);
            return;
          }
          if (restartOnCancel && this.isMonitorCancellationError(error)) {
            this.scheduleMonitorRestart(callback, {
              ...options,
              replaceExisting: false,
              restartOnCancel,
              restartDelay
            });
          }
          callback(error, null);
          return;
        }
        if (!characteristic?.value) return;
        try {
          const raw = (0, import_base_64.decode)(characteristic.value).trim();
          const rawResult = RawPayloadSchema.safeParse(raw);
          if (!rawResult.success) {
            callback(
              new Error(
                `Invalid BLE payload "${raw}": ${rawResult.error.message}`
              ),
              null
            );
            return;
          }
          const parts = rawResult.data.split(",");
          const [hr, spo2, tempC, battery, steps, hrv] = parts.map(Number);
          const readingResult = HealthReadingSchema.safeParse({
            hr,
            spo2,
            tempC,
            battery,
            steps,
            hrv
          });
          if (!readingResult.success) {
            callback(
              new Error(
                `BLE payload out of range "${raw}": ${readingResult.error.message}`
              ),
              null
            );
            return;
          }
          const {
            hr: validHr,
            spo2: validSpo2,
            tempC: validTempC,
            battery: validBattery,
            steps: validSteps,
            hrv: validHrv
          } = readingResult.data;
          const hrHasReading = validHr > 0;
          const spo2HasReading = validSpo2 > 0;
          const tempHasReading = validTempC > 0;
          const hrvHasReading = validHrv > 0;
          if (hrHasReading) {
            this.hrFilter.filter(validHr);
          }
          if (spo2HasReading) {
            this.spo2Filter.filter(validSpo2);
          }
          if (tempHasReading) {
            this.tempFilter.filter(validTempC);
          }
          if (hrvHasReading) {
            this.hrvFilter.filter(validHrv);
          }
          const hrReady = this.hrFilter.value !== null;
          const spo2Ready = this.spo2Filter.value !== null;
          const tempReady = this.tempFilter.value !== null;
          const hrvReady = this.hrvFilter.value !== null;
          const allReady = hrReady && spo2Ready && tempReady && hrvReady;
          const hrMeasuring = !hrReady;
          const spo2Measuring = !spo2Ready;
          const tempMeasuring = !tempReady;
          const hrvMeasuring = !hrvReady;
          const smoothedHr = hrReady ? Math.round(this.hrFilter.value) : 0;
          const smoothedSpo2 = spo2Ready ? Math.round(this.spo2Filter.value) : 0;
          const smoothedTempC = tempReady ? Number(this.tempFilter.value.toFixed(2)) : 0;
          const smoothedHrv = hrvReady ? Math.round(this.hrvFilter.value) : 0;
          const tempF = Number((smoothedTempC * 9 / 5 + 32).toFixed(2));
          const tempK = Number((smoothedTempC + 273.15).toFixed(2));
          const calories = Number((validSteps * 0.04).toFixed(2));
          const distance = Number((validSteps * 0.75 / 1e3).toFixed(2));
          const rawStress = allReady ? calculateStress({
            hr: smoothedHr,
            hrv: smoothedHrv,
            spo2: smoothedSpo2,
            temperature: smoothedTempC,
            activity: 0
          }) : {
            score: 0,
            level: "Normal"
          };
          const bpEstimate = allReady ? estimateBP({
            hr: smoothedHr,
            hrv: smoothedHrv,
            age,
            height,
            weight,
            sex,
            spo2: smoothedSpo2,
            temperature: smoothedTempC
          }) : null;
          const bloodPressure = bpEstimate ? {
            ...bpEstimate,
            measuring: false
          } : {
            systolic: "N/A",
            diastolic: "N/A",
            map: "N/A",
            confidence: "N/A",
            measuring: true
          };
          const vo2MaxEstimate = allReady ? estimateVO2Max({
            hr: smoothedHr,
            hrv: smoothedHrv,
            age,
            sex
          }) : null;
          const vo2Max = vo2MaxEstimate ? {
            ...vo2MaxEstimate,
            measuring: false
          } : {
            value: "N/A",
            level: "N/A",
            measuring: true
          };
          const elapsedHours = this.monitorStartedAt ? (Date.now() - this.monitorStartedAt) / 36e5 : 0;
          const healthScores = calculateHealthScores({
            hr: smoothedHr,
            spo2: smoothedSpo2,
            tempC: smoothedTempC,
            steps: validSteps,
            calories,
            distance,
            stressScore: rawStress.score,
            elapsedHours,
            goalSteps,
            goalCalories,
            goalDistance,
            goalWalkingSpeedKmh,
            waterGoalLiters,
            waterIntakeLiters
          });
          const healthMetrics = {
            heartRate: {
              value: smoothedHr,
              measuring: hrMeasuring
            },
            spo2: {
              value: smoothedSpo2,
              measuring: spo2Measuring
            },
            temperature: {
              celsius: smoothedTempC,
              fahrenheit: tempF,
              kelvin: tempK,
              bodyTemperatureStatus: tempReady ? healthScores.bodyTemperatureStatus : "N/A",
              measuring: tempMeasuring
            },
            battery: validBattery,
            measuring: hrMeasuring || spo2Measuring || tempMeasuring || hrvMeasuring,
            ppg: {
              steps: validSteps,
              calories,
              distance,
              walkingSpeedKmh: healthScores.walkingSpeedKmh,
              goal: healthScores.goal
            },
            stress: {
              stressScore: allReady ? rawStress.score : "N/A",
              stressLevel: allReady ? rawStress.level : "N/A",
              readinessScore: allReady ? healthScores.readinessScore : "N/A",
              productivityScore: allReady ? healthScores.productivityScore : "N/A",
              overallHealthScore: allReady ? healthScores.overallHealthScore : "N/A",
              energyScore: allReady ? healthScores.energyScore : "N/A"
            },
            bloodPressure: {
              systolic: bloodPressure.systolic,
              diastolic: bloodPressure.diastolic,
              map: bloodPressure.map,
              confidence: bloodPressure.confidence,
              measuring: bloodPressure.measuring
            },
            hrv: {
              value: allReady ? smoothedHrv : "N/A",
              measuring: hrvMeasuring
            },
            vo2Max: {
              value: vo2Max.value,
              level: vo2Max.level,
              measuring: vo2Max.measuring
            },
            activityLevel: healthScores.activityLevel,
            hydrationReminder: healthScores.hydrationReminder
          };
          const outputResult = HealthMetricsSchema.safeParse(healthMetrics);
          if (!outputResult.success) {
            callback(
              new Error(
                `Failed to build healthMetrics object: ${outputResult.error.message}`
              ),
              null
            );
            return;
          }
          callback(null, outputResult.data);
        } catch (err) {
          callback(err, null);
        }
      }
    );
    return this.subscription;
  }
  /* ============================================================
     STOP HEALTH MONITOR
  ============================================================ */
  stopMonitoring() {
    this.clearMonitorRestart();
    if (this.subscription) {
      this.subscription.remove();
      this.subscription = null;
    }
    this.monitorStartedAt = null;
  }
  hasActiveMonitor() {
    return Boolean(this.subscription);
  }
  /* ============================================================
     HARDWARE DATA
  ============================================================ */
  async receiveHardwareData(callback) {
    if (!this.device) {
      callback(null, new Error("No Device Connected"));
      return null;
    }
    this.stopReceivingHardwareData();
    try {
      this.hardwareSubscription = this.device.monitorCharacteristicForService(
        SERVICE_UUID,
        CHARACTERISTICS.hardware,
        (error, characteristic) => {
          if (error) {
            this.hardwareSubscription = null;
            callback(null, error);
            return;
          }
          if (!characteristic?.value) {
            return;
          }
          try {
            const base64Data = characteristic.value;
            const decodedData = (0, import_base_64.decode)(base64Data);
            callback(decodedData);
          } catch (err) {
            callback(
              null,
              err instanceof Error ? err : new Error("Failed to decode hardware data")
            );
          }
        }
      );
      return this.hardwareSubscription;
    } catch (err) {
      callback(
        null,
        err instanceof Error ? err : new Error("Failed to monitor hardware characteristic")
      );
      return null;
    }
  }
  /* ============================================================
     STOP HARDWARE DATA
  ============================================================ */
  async stopReceivingHardwareData() {
    if (this.hardwareSubscription) {
      try {
        this.hardwareSubscription.remove();
      } catch (err) {
        console.log("Failed to remove hardware subscription:", err);
      }
      this.hardwareSubscription = null;
    }
  }
  /* ============================================================
     HARDWARE MONITOR STATUS
  ============================================================ */
  async hasActiveHardwareMonitor() {
    return Boolean(this.hardwareSubscription);
  }
  /* ============================================================
     MONITOR RESTART
  ============================================================ */
  clearMonitorRestart() {
    if (this.monitorRestartTimer) {
      clearTimeout(this.monitorRestartTimer);
      this.monitorRestartTimer = null;
    }
  }
  isMonitorCancellationError(error) {
    const message = String(error?.message || error || "").toLowerCase();
    return message.includes("operation was cancelled") || message.includes("operation canceled");
  }
  isServiceNotFoundError(error) {
    const message = String(error?.message || error || "").toLowerCase();
    return error?.errorCode === 302 || message.includes("not found");
  }
  scheduleMonitorRestart(callback, options) {
    this.clearMonitorRestart();
    this.monitorRestartTimer = setTimeout(async () => {
      this.monitorRestartTimer = null;
      if (!await this.isConnected()) {
        return;
      }
      console.log("BLE monitor cancelled while connected, restarting monitor");
      this.monitorHealthMetrics(callback, options);
    }, options.restartDelay);
  }
  /* ============================================================
     BLE ERROR DESCRIPTION
  ============================================================ */
  describeBleError(error) {
    if (!error) {
      return "Unknown BLE error";
    }
    return JSON.stringify({
      message: error.message,
      reason: error.reason,
      errorCode: error.errorCode,
      attErrorCode: error.attErrorCode,
      iosErrorCode: error.iosErrorCode,
      androidErrorCode: error.androidErrorCode
    });
  }
  /* ============================================================
     SYNC DEVICE TIME
  ============================================================ */
  async syncDeviceTime() {
    if (!this.device) {
      throw new Error("No Device Connected");
    }
    const now = /* @__PURE__ */ new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const timeString = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const base64Time = (0, import_base_64.encode)(timeString);
    return this.sendCommand(base64Time, CHARACTERISTICS.time);
  }
  /* ============================================================
     WRITE COMMAND
  ============================================================ */
  async sendCommand(base64Command, characteristicUUID = CHARACTERISTICS.reset) {
    if (!this.device) {
      throw new Error("No Device Connected");
    }
    const commandResult = Base64Schema.safeParse(base64Command);
    if (!commandResult.success) {
      throw new Error(
        `sendCommand() invalid base64Command: ${commandResult.error.message}`
      );
    }
    const uuidResult = CharacteristicUUIDSchema.safeParse(characteristicUUID);
    if (!uuidResult.success) {
      throw new Error(
        `sendCommand() invalid characteristicUUID: ${uuidResult.error.message}`
      );
    }
    try {
      return await this.device.writeCharacteristicWithResponseForService(
        SERVICE_UUID,
        uuidResult.data,
        commandResult.data
      );
    } catch {
      return await this.device.writeCharacteristicWithoutResponseForService(
        SERVICE_UUID,
        uuidResult.data,
        commandResult.data
      );
    }
  }
  /* ============================================================
     READ CHARACTERISTIC
  ============================================================ */
  async read(uuid) {
    if (!this.device) return null;
    const uuidResult = CharacteristicUUIDSchema.safeParse(uuid);
    if (!uuidResult.success) {
      throw new Error(`read() invalid uuid: ${uuidResult.error.message}`);
    }
    const value = await this.device.readCharacteristicForService(
      SERVICE_UUID,
      uuidResult.data
    );
    return value;
  }
  /* ============================================================
     GET SERVICES
  ============================================================ */
  async getServices() {
    if (!this.device) return [];
    return await this.device.services();
  }
  /* ============================================================
     CURRENT DEVICE
  ============================================================ */
  getConnectedDevice() {
    return this.device;
  }
  /* ============================================================
     REMEMBER DEVICE
  ============================================================ */
  async rememberDeviceId(deviceId) {
    const parsed = DeviceIdSchema.safeParse(deviceId);
    if (!parsed.success) {
      return false;
    }
    await import_async_storage.default.setItem(LAST_DEVICE_ID_KEY, parsed.data);
    return true;
  }
  async getRememberedDeviceId() {
    const deviceId = await import_async_storage.default.getItem(LAST_DEVICE_ID_KEY);
    const parsed = DeviceIdSchema.safeParse(deviceId);
    return parsed.success ? parsed.data : null;
  }
  async clearRememberedDeviceId() {
    await import_async_storage.default.removeItem(LAST_DEVICE_ID_KEY);
  }
  /* ============================================================
     DESTROY
  ============================================================ */
  destroy() {
    this.stopMonitoring();
    this.stopReceivingHardwareData();
    this.manager.destroy();
    this.device = null;
    this.connectionPromise = null;
  }
};
var BLEService_default = new BLEService();

// src/bgn.ts
var BACKGROUND_TICK_EVENT = "haloband-background-tick";
var BACKGROUND_BLE_EVENT = "haloband-background-ble";
var DEFAULT_LINKING_URI = "haloband://";
var backgroundReconnectPromise = null;
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = notification?.request?.content?.data || {};
    const foreground = import_react_native2.AppState.currentState === "active";
    const show = !foreground || data.showInForeground === true;
    return {
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: true
    };
  }
});
var NOTIFICATION_CHANNELS = {
  alerts: "alerts",
  general: "general",
  default: "default"
};
var configureNotifications = async () => {
  if (import_react_native2.Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.alerts, {
    name: "Health & band alerts",
    description: "Health alerts, band disconnected, low battery and Find my Band.",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    showBadge: true,
    enableLights: true
  });
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.general, {
    name: "General",
    description: "Account and other notices.",
    importance: Notifications.AndroidImportance.DEFAULT,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    showBadge: true
  });
  await Notifications.setNotificationChannelAsync("default", {
    name: "Default",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: false,
    showBadge: true,
    enableLights: true
  });
};
var requestNotificationPermission = async () => {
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
var backgroundServiceOptions = {
  taskName: "MBService",
  taskTitle: "Welcome to HaloBand",
  taskDesc: "Waiting for Health Data...",
  taskIcon: {
    name: "ic_launcher",
    type: "mipmap"
  },
  color: "#2196F3",
  linkingURI: DEFAULT_LINKING_URI,
  foregroundServiceType: ["connectedDevice"],
  parameters: {
    delay: 2e3
  }
};
var sleep = (time) => new Promise((resolve) => setTimeout(resolve, time));
var getBackgroundDeviceId = async (deviceId) => {
  if (deviceId) {
    await BLEService_default.rememberDeviceId(deviceId);
    return deviceId;
  }
  const connectedDevice = BLEService_default.getConnectedDevice();
  if (connectedDevice?.id) {
    await BLEService_default.rememberDeviceId(connectedDevice.id);
    return connectedDevice.id;
  }
  return BLEService_default.getRememberedDeviceId();
};
var emitBleStatus = (status) => {
  import_react_native2.DeviceEventEmitter.emit(BACKGROUND_BLE_EVENT, {
    ...status,
    timestamp: Date.now()
  });
};
var describeBleError = (error) => {
  if (!error) return "Unknown BLE error";
  return JSON.stringify({
    message: error.message,
    reason: error.reason,
    errorCode: error.errorCode,
    attErrorCode: error.attErrorCode,
    iosErrorCode: error.iosErrorCode,
    androidErrorCode: error.androidErrorCode
  });
};
var ensureBackgroundBleConnection = async ({
  deviceId,
  onHealthMetrics,
  onBleError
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
    const connectedDevice = BLEService_default.getConnectedDevice();
    const alreadyConnected = connectedDevice?.id === activeDeviceId && await BLEService_default.isConnected();
    if (!alreadyConnected) {
      BLEService_default.stopMonitoring();
      await BLEService_default.autoConnect(activeDeviceId);
      emitBleStatus({ connected: true, deviceId: activeDeviceId, reconnected: true });
    } else {
      if (!BLEService_default.hasActiveMonitor()) {
        await BLEService_default.autoConnect(activeDeviceId);
        emitBleStatus({
          connected: true,
          deviceId: activeDeviceId,
          reconnected: false,
          servicesRediscovered: true
        });
      } else {
        emitBleStatus({ connected: true, deviceId: activeDeviceId, reconnected: false });
      }
    }
    if (BLEService_default.hasActiveMonitor()) {
      return true;
    }
    BLEService_default.monitorHealthMetrics((error, metrics) => {
      if (error) {
        emitBleStatus({
          connected: false,
          deviceId: activeDeviceId,
          error: error.message,
          reason: error.reason
        });
        onBleError?.(error);
        return;
      }
      emitBleStatus({ connected: true, deviceId: activeDeviceId, metrics });
      onHealthMetrics?.(metrics);
    }, {
      replaceExisting: false
    });
    return true;
  })();
  try {
    return await backgroundReconnectPromise;
  } finally {
    backgroundReconnectPromise = null;
  }
};
var veryIntensiveTask = async (taskDataArguments = {}) => {
  const {
    delay = backgroundServiceOptions.parameters.delay,
    deviceId,
    onHealthMetrics,
    onBleError,
    reconnectEveryTicks = 5
  } = taskDataArguments;
  let counter = 0;
  while (import_react_native_background_actions.default.isRunning()) {
    counter++;
    let bleConnected = false;
    console.log("Background Tick:", counter);
    if (counter === 1 || counter % reconnectEveryTicks === 0) {
      try {
        bleConnected = await ensureBackgroundBleConnection({
          deviceId,
          onHealthMetrics,
          onBleError
        });
      } catch (e) {
        console.log("Background BLE reconnect error:", describeBleError(e));
        emitBleStatus({
          connected: false,
          deviceId,
          error: e.message,
          reason: e.reason
        });
      }
    } else {
      bleConnected = await BLEService_default.isConnected();
      if (bleConnected && !BLEService_default.hasActiveMonitor()) {
        bleConnected = await ensureBackgroundBleConnection({
          deviceId,
          onHealthMetrics,
          onBleError
        });
      }
    }
    if (!appStatusActive()) {
      await writeStatus(
        backgroundServiceOptions.taskTitle,
        bleConnected ? "Connected to your band" : "Reconnecting to your band\u2026"
      );
    }
    import_react_native2.DeviceEventEmitter.emit(BACKGROUND_TICK_EVENT, {
      counter,
      timestamp: Date.now()
    });
    await sleep(delay);
  }
};
var startBackgroundService = async (options = {}) => {
  try {
    if (import_react_native_background_actions.default.isRunning()) {
      console.log("Background Service already running");
      return true;
    }
    const bleGranted = await BLEService_default.requestPermissions();
    if (!bleGranted) {
      console.log("Bluetooth permission denied");
      return false;
    }
    const granted = await requestNotificationPermission();
    if (!granted) {
      console.log("Notification permission denied");
      return false;
    }
    await import_react_native_background_actions.default.start(veryIntensiveTask, {
      ...backgroundServiceOptions,
      ...options,
      parameters: {
        ...backgroundServiceOptions.parameters,
        ...options.parameters || {}
      }
    });
    console.log("Background Service Started");
    return true;
  } catch (e) {
    console.log("Start Background Service Error:", e);
    return false;
  }
};
var stopBackgroundService = async () => {
  try {
    if (import_react_native_background_actions.default.isRunning()) {
      await import_react_native_background_actions.default.stop();
      console.log("Background Service Stopped");
    }
    return true;
  } catch (e) {
    console.log("Stop Background Service Error:", e);
    return false;
  }
};
var isBackgroundServiceRunning = () => {
  return import_react_native_background_actions.default.isRunning();
};
var subscribeToBackgroundTicks = (listener) => {
  return import_react_native2.DeviceEventEmitter.addListener(
    BACKGROUND_TICK_EVENT,
    listener
  );
};
var subscribeToBackgroundBle = (listener) => {
  return import_react_native2.DeviceEventEmitter.addListener(BACKGROUND_BLE_EVENT, listener);
};
var getLastNotificationResponse = () => {
  return Notifications.getLastNotificationResponseAsync();
};
var subscribeToNotificationTaps = (listener) => {
  return Notifications.addNotificationResponseReceivedListener(listener);
};
var sendNormalNotification = async (title, body, data = {}, options = {}) => {
  try {
    await configureNotifications();
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: {
          url: DEFAULT_LINKING_URI,
          ...data
        },
        sound: options.sound === false ? void 0 : "default"
      },
      trigger: import_react_native2.Platform.OS === "android" ? { channelId: options.channelId || NOTIFICATION_CHANNELS.default } : null
    });
    console.log("Local Notification Sent");
  } catch (e) {
    console.log("Failed to send normal notification:", e);
  }
};
var STATUS_MIN_INTERVAL_MS = 30 * 1e3;
var APP_STATUS_HOLD_MS = 2 * 60 * 1e3;
var lastStatus = { title: "", desc: "", at: 0 };
var lastAppStatusAt = 0;
function appStatusActive() {
  return Date.now() - lastAppStatusAt < APP_STATUS_HOLD_MS;
}
async function writeStatus(title, desc, force = false) {
  if (!import_react_native_background_actions.default.isRunning()) return;
  if (title === lastStatus.title && desc === lastStatus.desc) return;
  const now = Date.now();
  if (!force && title === lastStatus.title && now - lastStatus.at < STATUS_MIN_INTERVAL_MS) {
    return;
  }
  lastStatus = { title, desc, at: now };
  try {
    await import_react_native_background_actions.default.updateNotification({ taskTitle: title, taskDesc: desc });
  } catch (e) {
    console.log("Failed to update persistent notification:", e);
  }
}
var updatePersistentNotification = async (options = {}) => {
  lastAppStatusAt = Date.now();
  await writeStatus(
    options.title || backgroundServiceOptions.taskTitle,
    options.body || options.desc || options.message || backgroundServiceOptions.taskDesc,
    options.force === true
  );
};
var setAppBadgeCount = async (count) => {
  try {
    await Notifications.setBadgeCountAsync(Math.max(0, Math.floor(count || 0)));
  } catch (e) {
    console.log("Failed to set badge count:", e);
  }
};
var cancelAllNotifications = async () => {
  try {
    await Notifications.dismissAllNotificationsAsync();
  } catch (e) {
    console.log("Cancel notifications error:", e);
  }
};
var cancelNotification = async (identifier) => {
  try {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  } catch (e) {
    console.log("Cancel notification error:", e);
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  NOTIFICATION_CHANNELS,
  backgroundServiceOptions,
  cancelAllNotifications,
  cancelNotification,
  configureNotifications,
  getLastNotificationResponse,
  isBackgroundServiceRunning,
  requestNotificationPermission,
  sendNormalNotification,
  setAppBadgeCount,
  sleep,
  startBackgroundService,
  stopBackgroundService,
  subscribeToBackgroundBle,
  subscribeToBackgroundTicks,
  subscribeToNotificationTaps,
  updatePersistentNotification,
  veryIntensiveTask
});
//# sourceMappingURL=bgn.js.map