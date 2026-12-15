import * as Updates from "expo-updates";
import { logEvent } from "./handlelogs";
import { updatePersistentNotification } from "./bgn";

export async function checkForOTAUpdates() {
  // Development Build / Expo Go
  if (__DEV__) {
    updatePersistentNotification({
      title: "OTA Update Check",
      body: "Skipping OTA check (development mode)",
    });
    return;
  }

  // Development Client
  if (Updates.isEmbeddedLaunch) {
    updatePersistentNotification({
      title: "OTA Update Check",
      body: "Embedded launch",
    });
  }

  const build = {
    channel: Updates.channel || "—",
    runtimeVersion: Updates.runtimeVersion || "—",
    runningUpdate: Updates.isEmbeddedLaunch ? "built-in code (no OTA yet)" : Updates.updateId || "—",
  };

  try {
    const update = await Updates.checkForUpdateAsync();

    if (update.isAvailable) {
      logEvent("App update found, downloading and restarting", build);
      updatePersistentNotification({
        title: "OTA Update Available",
        body: "Downloading update...",
      });

      await Updates.fetchUpdateAsync();

      updatePersistentNotification({
        title: "OTA Update Downloaded",
        body: "Reloading app...",
      });

      await Updates.reloadAsync();
    } else {
      logEvent("App is up to date", build, "success");
      updatePersistentNotification({
        title: "OTA Update Check",
        body: "Already up to date",
      });
    }
  } catch (e: any) {
    updatePersistentNotification({
      title: "OTA Update Error",
      body: e?.message || "Unknown error",
    });
    logEvent("App update check failed", { ...build, error: e?.message || String(e) }, "error");
  }
}
