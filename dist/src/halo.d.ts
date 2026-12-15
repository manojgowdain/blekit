interface HaloConfig {
    /** Groq API key. It ships inside the app, so anyone with the app can read it. */
    apiKey: string;
    model?: string;
    timeoutMs?: number;
}
/** Call once at app start, before askHalo. */
declare function configureHalo(config: HaloConfig): void;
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
}): Promise<ChatResult>;

export { type ChatResult, type HaloConfig, askHalo, configureHalo };
