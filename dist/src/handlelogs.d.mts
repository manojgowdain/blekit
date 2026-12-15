export { default as getDeviceInfo } from './info.mjs';
import '@react-native-community/netinfo';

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
    consoleApp: (...args: any[]) => Promise<void>;
    getCurrentStatus: () => LoggerStatus;
    initializeLogger: () => {
        consoleApp: (...args: any[]) => Promise<void>;
        getCurrentStatus: () => LoggerStatus;
    };
}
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
declare function consoleApp(...args: any[]): Promise<void>;
declare function getCurrentStatus(): LoggerStatus;
declare function initializeLogger(): {
    consoleApp: (...args: any[]) => Promise<void>;
    getCurrentStatus: () => LoggerStatus;
};

export { type LoggerInstance, type LoggerStatus, configureLogger, consoleApp, getCurrentStatus, initializeLogger, logs };
