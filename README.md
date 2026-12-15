# blekit

A robust, TypeScript-ready Bluetooth Low Energy (BLE) SDK for React Native. 
Built specifically for wearables and health devices to read and manage sensors like Heart Rate, SpO2, Temperature, Steps, and Battery.

## Features

- **Built for React Native**: Seamlessly connects to BLE devices.
- **Robust Health Metrics**: Includes built-in Kalman filters to smooth noisy scalar sensor readings (HR, SpO2, Temperature).
- **Background Tasks**: Fully supports background operations for continuous data collection.
- **TypeScript Ready**: Full type definitions included for a great developer experience.

## Installation

You can install `blekit` using your favorite package manager:

```bash
# Using npm
npm i blekit

# Using bun
bun install blekit

# Using yarn
yarn add blekit
```

### Peer Dependencies

Make sure your project includes the required peer dependencies for React Native BLE support (e.g. `react-native-ble-plx`, `react-native-background-actions`).

## Usage

Here's a quick example of how to scan and connect to a device:

```typescript
import BLE from 'blekit';

// Request necessary Bluetooth permissions
const hasPermission = await BLE.requestBlePermission();

if (hasPermission) {
  // Scan for nearby devices
  BLE.scanDevices()
    .then(devices => {
      console.log("Found devices:", devices);
    })
    .catch(error => {
      console.error("Scan error:", error);
    });
}
```

### Connecting & Monitoring Health Data

```typescript
// Connect to a specific device
await BLE.connect(myDevice);

// Monitor incoming health metrics
BLE.monitorHealthMetrics((error, data) => {
  if (error) {
    console.error("Monitoring Error:", error);
    return;
  }
  
  console.log("Heart Rate:", data.heartRate);
  console.log("SpO2:", data.spo2);
  console.log("Temperature:", data.temperature.celsius);
  console.log("Steps:", data.ppg.steps);
  console.log("Battery:", data.battery);
});
```

## Background Processing

`blekit` includes utilities for managing background connections and data syncing:

```typescript
import { startBackgroundService, stopBackgroundService } from 'blekit';

// Start a background service for persistent connection
await startBackgroundService({
  deviceId: "DEVICE_MAC_ADDRESS",
  onHealthMetrics: (metrics) => {
    console.log("Background reading:", metrics);
  }
});
```

## Remote Logging (Telegram)

```typescript
import { configureLogger, consoleApp } from 'blekit';

// Routes every `consoleApp` call (yours and the SDK's) to a Telegram chat.
// Until it is configured, `consoleApp` only logs to the console.
const bot = configureLogger(CHAT_ID, [BOT_TOKEN]);
bot.initializeLogger(); // watches connectivity and retries failed sends

consoleApp('Hello', { any: 'data' });
```

### Readable Telegram messages

Every message starts with who and where it came from, then readable
"Key: value" lines instead of JSON:

```text
🟢 Band connected
🕒 15 Dec, 17:42:04
👤 Manoj (manoj@example.com)
📱 Samsung SM-S918B · Android 14
📦 Halo Band 1.9.0
⌚ Band 17:9A:30:13:BD:BF

• Battery: 78%
```

```ts
import { setLogContext, logEvent } from "blekit";

setLogContext({ app: "Halo Band 1.9.0", user: "Manoj (manoj@example.com)",
  phone: "Samsung SM-S918B · Android 14", band: "17:9A:30:13:BD:BF" });
logEvent("Band connected", { battery: "78%" }, "success"); // info | success | warn | error
```

`consoleApp("Title", data)` still works: the first string becomes the title.

### Turning Telegram logging on and off

Telegram logging is **off by default**. `consoleApp` is the Telegram channel
only: while off it does nothing (no console output, no network listener, timer
or connection). Use `console.log` for logs that belong in the terminal.

```ts
setTelegramLogging(true);   // start sending logs (e.g. from a developer switch)
setTelegramLogging(false);  // stop; queued messages are dropped
isTelegramLoggingEnabled();
isTelegramLoggerConfigured(); // configureLogger was called with a chat and token
```

## Authentication (Supabase)

```typescript
import { configureAuth, auth, getAuthErrorMessage } from 'blekit';

// Once, at app start. The session is persisted in AsyncStorage.
configureAuth({ supabaseUrl: SUPABASE_URL, supabaseKey: SUPABASE_PUBLISHABLE_KEY });

// In the root component: refresh tokens only while the app is in the foreground.
useEffect(() => auth.manageAutoRefresh(), []);

try {
  const { user, session } = await auth.signIn(email, password);
} catch (error) {
  alert(getAuthErrorMessage(error));
}
```

Also available: `auth.signUp`, `auth.verifySignupCode`, `auth.resendSignupCode`,
`auth.signOut`, `auth.requestPasswordReset`, `auth.verifyPasswordResetCode`,
`auth.updatePassword`, `auth.getUser`, `auth.updateUser`, and `getAuthClient()`
for the underlying Supabase client.

### Login sessions

```ts
await auth.registerDevice({ deviceName, platform, osVersion, appVersion }); // after sign-in
const sessions = await auth.listSessions();      // this phone first, current: true
await auth.revokeSession(sessions[1].id);         // sign out one other device
await auth.signOutOtherSessions();                // sign out every other device
const stop = auth.watchRemoteSignOut(() => logout()); // this phone was signed out elsewhere
```

These need a `device_sessions` table and two `security definer` functions
(`list_my_sessions`, `revoke_my_session`) that only touch the caller's own
sessions. The SQL is in the Halo Band app repo:
`supabase/migrations/20261215010000_login_sessions.sql`.

## Expo Plugin

If you are using Expo, `blekit` includes a config plugin to automatically configure Android background services and Bluetooth permissions.

Add the plugin to your `app.json` (or `app.config.js`):

```json
{
  "expo": {
    "plugins": [
      "blekit/plugin"
    ]
  }
}
```

*Note: You can also just use `"blekit"` in the plugins array since the package natively exposes the plugin!*

## License

MIT
# blekit
