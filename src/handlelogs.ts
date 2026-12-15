import NetInfo from "@react-native-community/netinfo";
export { default as getDeviceInfo } from "./info";

/* ===========================
   CONFIG & TYPES
=========================== */

const SEND_DELAY = 2500;
const MAX_QUEUE_SIZE = 100;
const AUTO_RETRY_INTERVAL = 30000; // 30 seconds
const OFFLINE_RECHECK_INTERVAL = 10000; // 10 seconds

export type LogLevel = "info" | "success" | "warn" | "error";

/** Who and where a log comes from; shown at the top of every message. */
export interface LogContext {
  /** App name and version, e.g. "Halo Band 1.9.0". */
  app?: string;
  /** Signed-in user, e.g. "Manoj (manoj@example.com)". */
  user?: string;
  /** Phone, e.g. "Samsung SM-S918B · Android 14". */
  phone?: string;
  /** Paired band id. */
  band?: string;
}

interface QueueItem {
  id: string;
  message: string;
  title: string;
  level: LogLevel;
  timestamp: string;
  status: "pending" | "sent" | "failed";
  attempts: number;
  maxAttempts: number;
  createdAt: number;
  sentAt?: string;
}

export interface LoggerStatus {
  isOnline: boolean;
  status: "online" | "offline";
  queue: {
    total: number;
    pending: number;
    sent: number;
    failed: number;
    items: number;
  };
  processing: boolean;
  timestamp: string;
}

export interface LoggerInstance {
  /** Starts sending (network listener, retries). Used by setTelegramLogging. */
  start: () => void;
  /** Stops sending and drops queued messages. */
  stop: () => void;
  consoleApp: (...args: any[]) => Promise<void>;
  /** Sends one readable message: a title and optional details object. */
  logEvent: (title: string, details?: any, level?: LogLevel) => Promise<void>;
  getCurrentStatus: () => LoggerStatus;
  initializeLogger: () => {
    consoleApp: (...args: any[]) => Promise<void>;
    getCurrentStatus: () => LoggerStatus;
  };
}

/* ===========================
   SHARED HELPERS
=========================== */

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Telegram logging is off unless turned on with setTelegramLogging(true).
// consoleApp is the Telegram channel only: while off it does nothing (no
// console output, no network listener, timer or connection). Use
// console.log for logs that should appear in the terminal.
let loggingEnabled = false;

let logContext: LogContext = {};

/**
 * Sets who and where logs come from (user, phone, app version, band). Every
 * Telegram message starts with this, so a message can be traced to a phone.
 * Fields are merged; pass undefined to clear one.
 */
export function setLogContext(context: LogContext): void {
  logContext = { ...logContext, ...context };
}

const LEVEL_ICON: Record<LogLevel, string> = {
  info: "🔵",
  success: "🟢",
  warn: "🟠",
  error: "🔴",
};

const MAX_BODY = 3300; // Telegram allows 4096 characters per message

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** "heartRate" -> "Heart rate", "spo2" -> "Spo2", "user_id" -> "User id". */
function humanizeKey(key: string): string {
  const words = key
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

function formatValue(value: any): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
  if (value instanceof Date) return value.toLocaleString("en-IN", { hour12: false });
  return String(value);
}

/** Plain "Key: value" lines (nested objects indented) instead of JSON. */
function describeData(data: any, depth = 0): string[] {
  const pad = "   ".repeat(depth);
  if (data instanceof Error) {
    const lines = [`${pad}${data.name}: ${data.message}`];
    const where = (data.stack || "").split("\n").slice(1, 3).map((l) => `${pad}  ${l.trim()}`);
    return lines.concat(where);
  }
  if (Array.isArray(data)) {
    if (data.every((v) => v === null || typeof v !== "object")) return [`${pad}${data.map(formatValue).join(", ")}`];
    return data.flatMap((v, i) => [`${pad}${i + 1}.`, ...describeData(v, depth + 1)]);
  }
  if (data && typeof data === "object") {
    const lines: string[] = [];
    for (const [key, value] of Object.entries(data)) {
      if (typeof value === "function") continue;
      if (value && typeof value === "object" && !(value instanceof Date)) {
        lines.push(`${pad}• ${humanizeKey(key)}:`);
        lines.push(...describeData(value, depth + 1));
      } else {
        lines.push(`${pad}• ${humanizeKey(key)}: ${formatValue(value)}`);
      }
    }
    return lines;
  }
  return [`${pad}${formatValue(data)}`];
}

function formatForTelegram(item: QueueItem): string {
  const when = new Date(item.createdAt).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const who = [
    logContext.user ? `👤 ${logContext.user}` : "👤 Not signed in",
    logContext.phone ? `📱 ${logContext.phone}` : null,
    logContext.app ? `📦 ${logContext.app}` : null,
    logContext.band ? `⌚ Band ${logContext.band}` : null,
  ].filter(Boolean) as string[];

  let body = item.message;
  if (body.length > MAX_BODY) body = body.slice(0, MAX_BODY) + "\n… (cut)";

  return [
    `${LEVEL_ICON[item.level]} <b>${escapeHtml(item.title)}</b>`,
    `🕒 ${escapeHtml(when)}`,
    `<i>${escapeHtml(who.join("\n"))}</i>`,
    body ? `\n${escapeHtml(body)}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

function createQueue() {
  return {
    items: [] as QueueItem[],
    pending: [] as QueueItem[],
    failed: [] as QueueItem[],
    sent: [] as QueueItem[],
    stats: {
      total: 0,
      sent: 0,
      failed: 0,
      pending: 0,
    },

    add(title: string, message: string, level: LogLevel): QueueItem {
      const item: QueueItem = {
        id: Date.now() + "_" + Math.random().toString(36).substring(2, 8),
        title,
        level,
        message,
        timestamp: new Date().toISOString(),
        status: "pending",
        attempts: 0,
        maxAttempts: 3,
        createdAt: Date.now(),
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

    markSent(id: string): QueueItem | undefined {
      const item = this.findItem(id);
      if (item) {
        item.status = "sent";
        item.sentAt = new Date().toISOString();
        this.pending = this.pending.filter((i) => i.id !== id);
        this.sent.push(item);
        this.stats.sent++;
        this.stats.pending--;
      }
      return item;
    },

    markFailed(id: string, _error: string | null = null): QueueItem | undefined {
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
          // Move to back of pending for retry
          this.pending.push(item);
        }
      }
      return item;
    },

    findItem(id: string): QueueItem | undefined {
      return this.items.find((i) => i.id === id);
    },

    retryFailed(): number {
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
    },
  };
}

/* ===========================
   FACTORY
=========================== */

/**
 * Creates a Telegram logger instance. Prefer `configureLogger`, which also
 * routes the package-level `consoleApp` (used inside blekit) to this logger.
 *
 * @example
 * const bot = logs("-1001234567890", ["TOKEN_1", "TOKEN_2"]);
 * bot.initializeLogger();
 * bot.consoleApp("Hello");
 */
export function logs(chatId: string, botTokens: string[]): LoggerInstance {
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
  let retryTimer: ReturnType<typeof setInterval> | null = null;
  let netUnsubscribe: (() => void) | null = null;
  let announced = false;

  const queue = createQueue();

  async function checkOnlineStatus(): Promise<boolean> {
    const net = await NetInfo.fetch();
    isOnline = !!(net.isConnected && net.isInternetReachable);
    return isOnline;
  }

  async function sendToTelegram(message: string): Promise<boolean> {
    const token = tokens[currentBot];
    currentBot = (currentBot + 1) % tokens.length;

    const url = `https://api.telegram.org/bot${token}/sendMessage`;

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      });

      const rawBody = await response.text();
      let data: { ok?: boolean } | null = null;
      try {
        data = JSON.parse(rawBody) as { ok?: boolean };
      } catch {
        // Non-JSON response body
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

  async function processQueue(): Promise<void> {
    if (!loggingEnabled) return;
    if (isProcessing) return;
    if (queue.pending.length === 0) return;

    isProcessing = true;
    let waitingForNetwork = false;

    try {
      await checkOnlineStatus();

      if (!isOnline) {
        // Checked again later; the `finally` below must not also reschedule.
        waitingForNetwork = true;
        return;
      }

      const item = queue.pending[0];

      // Rate limiting
      const now = Date.now();
      const timeSinceLastSend = now - lastSendTime;
      if (timeSinceLastSend < SEND_DELAY) {
        await delay(SEND_DELAY - timeSinceLastSend);
      }

      const success = await sendToTelegram(formatForTelegram(item));

      if (success) {
        queue.markSent(item.id);
        lastSendTime = Date.now();
      } else {
        queue.markFailed(item.id, "Telegram API error");
      }
    } catch (error: any) {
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

  async function logEvent(title: string, details?: any, level: LogLevel = "info"): Promise<void> {
    if (!loggingEnabled) return;

    const body = details === undefined ? "" : describeData(details).join("\n");
    queue.add(String(title || "Log"), body, level);

    await checkOnlineStatus();
    if (isOnline) {
      setTimeout(processQueue, 100);
    }
  }

  /**
   * Older call style: consoleApp("Title", data...) or consoleApp(data). The
   * first string becomes the title, the rest is shown as readable details.
   */
  async function consoleApp(...args: any[]): Promise<void> {
    if (!loggingEnabled) return;

    const [first, ...rest] = args;
    const hasError = args.some((a) => a instanceof Error);
    const level: LogLevel = hasError ? "error" : "info";

    if (typeof first === "string") {
      const extras = rest.filter((a) => a !== undefined);
      // Plain strings after the title stay on the title line.
      if (extras.every((a) => typeof a !== "object" || a === null)) {
        return logEvent([first, ...extras.map(formatValue)].join(" "), undefined, level);
      }
      return logEvent(first, extras.length === 1 ? extras[0] : extras, level);
    }
    return logEvent(hasError ? "Error" : "Details", args.length === 1 ? first : args, level);
  }

  function getCurrentStatus(): LoggerStatus {
    return {
      isOnline,
      status: isOnline ? "online" : "offline",
      queue: {
        total: queue.stats.total,
        pending: queue.stats.pending,
        sent: queue.stats.sent,
        failed: queue.stats.failed,
        items: queue.items.length,
      },
      processing: isProcessing,
      timestamp: new Date().toISOString(),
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

    netUnsubscribe = NetInfo.addEventListener((state) => {
      const wasOnline = isOnline;
      isOnline = !!(state.isConnected && state.isInternetReachable);

      if (isOnline !== wasOnline) {
        if (isOnline) {
          logEvent("Phone is back online", undefined, "success");
          setTimeout(processQueue, 1000);
        } else {
          logEvent("Phone lost internet (logs wait until it is back)", undefined, "warn");
        }
      }
    });

    if (!announced) {
      announced = true;
      logEvent("Telegram logging is on for this phone", undefined, "success");
    }
  }

  function stop() {
    if (retryTimer) clearInterval(retryTimer);
    retryTimer = null;
    if (netUnsubscribe) netUnsubscribe();
    netUnsubscribe = null;
    initialized = false;

    // Nothing queued while logging was on is sent later.
    queue.items = [];
    queue.pending = [];
    queue.failed = [];
    queue.stats.pending = 0;
  }

  // Starts now when logging is on; otherwise when it is turned on.
  function initializeLogger() {
    initRequested = true;
    start();
    return { consoleApp, getCurrentStatus };
  }

  return {
    consoleApp,
    logEvent,
    getCurrentStatus,
    initializeLogger,
    start: () => {
      if (initRequested) start();
    },
    stop,
  };
}

/* ===========================
   GLOBAL LOGGER EXPORTS
=========================== */

let activeLogger: LoggerInstance | null = null;
let activeLoggerKey: string | null = null;

/**
 * Creates the Telegram logger and makes it the target of the package-level
 * `consoleApp` / `getCurrentStatus` / `initializeLogger`. Calling it again
 * with the same chat and tokens (e.g. on a Fast Refresh) returns the
 * existing logger instead of starting a second one.
 */
export function configureLogger(
  chatId: string,
  botTokens: string[]
): LoggerInstance {
  const key = JSON.stringify([chatId, botTokens]);
  if (activeLogger && activeLoggerKey === key) {
    return activeLogger;
  }

  activeLogger = logs(chatId, botTokens);
  activeLoggerKey = key;
  return activeLogger;
}

/**
 * Turns sending logs to Telegram on or off at runtime (default off). When
 * off, the logger holds no network listener, timer or connection, and any
 * queued messages are dropped.
 */
export function setTelegramLogging(enabled: boolean): void {
  const next = Boolean(enabled);
  if (next === loggingEnabled) return;
  loggingEnabled = next;
  if (!activeLogger) return;
  if (next) activeLogger.start();
  else activeLogger.stop();
}

export function isTelegramLoggingEnabled(): boolean {
  return loggingEnabled;
}

/** Whether a Telegram chat and bot token were configured in this build. */
export function isTelegramLoggerConfigured(): boolean {
  return activeLogger !== null;
}

export async function consoleApp(...args: any[]): Promise<void> {
  if (activeLogger) {
    return activeLogger.consoleApp(...args);
  }
}

/**
 * Sends one readable Telegram message (only while Telegram logging is on).
 * @example logEvent("Band connected", { band: id, battery: "78%" }, "success")
 */
export async function logEvent(title: string, details?: any, level: LogLevel = "info"): Promise<void> {
  if (activeLogger) {
    return activeLogger.logEvent(title, details, level);
  }
}

export function getCurrentStatus(): LoggerStatus {
  if (activeLogger) {
    return activeLogger.getCurrentStatus();
  }
  return {
    isOnline: false,
    status: "offline",
    queue: { total: 0, pending: 0, sent: 0, failed: 0, items: 0 },
    processing: false,
    timestamp: new Date().toISOString(),
  };
}

export function initializeLogger() {
  if (activeLogger) {
    return activeLogger.initializeLogger();
  }
  return { consoleApp, getCurrentStatus };
}
