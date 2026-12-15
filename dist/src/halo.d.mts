interface HaloLimits {
    /** Groq calls allowed per rolling hour on this phone. Default 15. */
    perHour?: number;
    /** Groq calls allowed per rolling 24 hours on this phone. Default 50. */
    perDay?: number;
}
interface HaloHistoryMessage {
    role: "user" | "assistant";
    content: string;
}
interface HaloConfig {
    /** Groq API key. It ships inside the app, so anyone with the app can read it. */
    apiKey: string;
    model?: string;
    timeoutMs?: number;
    /** Usage limit per phone. Answers your app serves from its own cache don't count. */
    limits?: HaloLimits;
}
/** Call once at app start, before askHalo. */
declare function configureHalo(config: HaloConfig): void;
/** How many Halo questions are left on this phone, and when the next one frees up. */
declare function getHaloUsage(): Promise<{
    usedThisHour: number;
    usedToday: number;
    limits: {
        perHour: number;
        perDay: number;
    };
    remainingThisHour: number;
    remainingToday: number;
}>;
declare function isHaloRateLimited(error: any): boolean;
interface ChatResult {
    success: boolean;
    question: string;
    answer: string;
    usedLiveData: boolean;
}
declare function askHalo(prompt: string, options?: {
    language?: string;
    data?: unknown;
    userName?: string;
    /** Recent conversation, oldest first. Only the last few turns are sent. */
    history?: HaloHistoryMessage[];
}): Promise<ChatResult>;

export { type ChatResult, type HaloConfig, type HaloHistoryMessage, type HaloLimits, askHalo, configureHalo, getHaloUsage, isHaloRateLimited };
