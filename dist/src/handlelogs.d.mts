export { default as getDeviceInfo } from './info.mjs';
import '@react-native-community/netinfo';

type LogLevel = "info" | "success" | "warn" | "error";
/** Who and where a log comes from; shown at the top of every message. */
interface LogContext {
    /** App name and version, e.g. "Halo Band 1.9.0". */
    app?: string;
    /** Signed-in user, e.g. "Manoj (manoj@example.com)". */
    user?: string;
    /** Phone, e.g. "Samsung SM-S918B · Android 14". */
    phone?: string;
    /** Paired band id. */
    band?: string;
}
interface LoggerStatus {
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
interface LoggerInstance {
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
/**
 * Sets who and where logs come from (user, phone, app version, band). Every
 * Telegram message starts with this, so a message can be traced to a phone.
 * Fields are merged; pass undefined to clear one.
 */
declare function setLogContext(context: LogContext): void;
/**
 * Creates a Telegram logger instance. Prefer `configureLogger`, which also
 * routes the package-level `consoleApp` (used inside blekit) to this logger.
 *
 * @example
 * const bot = logs("-1001234567890", ["TOKEN_1", "TOKEN_2"]);
 * bot.initializeLogger();
 * bot.consoleApp("Hello");
 */
declare function logs(chatId: string, botTokens: string[]): LoggerInstance;
/**
 * Creates the Telegram logger and makes it the target of the package-level
 * `consoleApp` / `getCurrentStatus` / `initializeLogger`. Calling it again
 * with the same chat and tokens (e.g. on a Fast Refresh) returns the
 * existing logger instead of starting a second one.
 */
declare function configureLogger(chatId: string, botTokens: string[]): LoggerInstance;
/**
 * Turns sending logs to Telegram on or off at runtime (default off). When
 * off, the logger holds no network listener, timer or connection, and any
 * queued messages are dropped.
 */
declare function setTelegramLogging(enabled: boolean): void;
declare function isTelegramLoggingEnabled(): boolean;
/** Whether a Telegram chat and bot token were configured in this build. */
declare function isTelegramLoggerConfigured(): boolean;
declare function consoleApp(...args: any[]): Promise<void>;
/**
 * Sends one readable Telegram message (only while Telegram logging is on).
 * @example logEvent("Band connected", { band: id, battery: "78%" }, "success")
 */
declare function logEvent(title: string, details?: any, level?: LogLevel): Promise<void>;
declare function getCurrentStatus(): LoggerStatus;
declare function initializeLogger(): {
    consoleApp: (...args: any[]) => Promise<void>;
    getCurrentStatus: () => LoggerStatus;
};

export { type LogContext, type LogLevel, type LoggerInstance, type LoggerStatus, configureLogger, consoleApp, getCurrentStatus, initializeLogger, isTelegramLoggerConfigured, isTelegramLoggingEnabled, logEvent, logs, setLogContext, setTelegramLogging };
