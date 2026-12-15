import { User, Session, SupabaseClient } from '@supabase/supabase-js';
export { Session as AuthSession, User as AuthUser } from '@supabase/supabase-js';

interface AuthStorage {
    getItem: (key: string) => Promise<string | null> | string | null;
    setItem: (key: string, value: string) => Promise<void> | void;
    removeItem: (key: string) => Promise<void> | void;
}
interface AuthConfig {
    supabaseUrl: string;
    /** The project's publishable (anon) key. Never pass a service-role key. */
    supabaseKey: string;
    /** Where the session is persisted. Defaults to AsyncStorage. */
    storage?: AuthStorage;
}
interface AuthResult {
    user: User;
    session: Session;
}
interface SignUpResult {
    user: User;
    session: Session | null;
    /** True when the project has "Confirm email" on: no session until the code is verified. */
    requiresEmailConfirmation: boolean;
}
interface UpdateUserAttributes {
    email?: string;
    password?: string;
    data?: Record<string, unknown>;
}

/**
 * Creates the Supabase auth client used by every `auth.*` call. Call it once
 * at app start, before any auth call. Calling it again with the same URL and
 * key (e.g. on a Fast Refresh) returns the existing client.
 */
declare function configureAuth(config: AuthConfig): SupabaseClient;
/** The configured Supabase client, for anything `auth.*` does not cover. */
declare function getAuthClient(): SupabaseClient;
declare function normalizeEmail(email: unknown): string;
declare function signUp(email: string, password: string, metadata?: Record<string, unknown>): Promise<SignUpResult>;
declare function signIn(email: string, password: string): Promise<AuthResult>;
declare function verifySignupCode(email: string, code: string): Promise<AuthResult>;
declare function resendSignupCode(email: string): Promise<void>;
declare function signOut(): Promise<void>;
declare function requestPasswordReset(email: string): Promise<string>;
declare function verifyPasswordResetCode(email: string, code: string): Promise<Session>;
declare function updatePassword(password: string): Promise<void>;
declare function getUser(): Promise<User>;
declare function updateUser(attributes: UpdateUserAttributes): Promise<User>;
/**
 * Refreshes the access token only while the app is in the foreground, as
 * Supabase recommends for React Native. Returns a function that stops it.
 */
declare function manageAutoRefresh(): () => void;
interface DeviceInfo {
    deviceName?: string;
    platform?: string;
    osVersion?: string;
    appVersion?: string;
}
interface LoginSession {
    id: string;
    current: boolean;
    createdAt: string | null;
    lastActiveAt: string | null;
    userAgent: string | null;
    ip: string | null;
    deviceName: string | null;
    platform: string | null;
    osVersion: string | null;
    appVersion: string | null;
}
/** The id of this phone's Supabase session, or null when signed out. */
declare function getCurrentSessionId(): Promise<string | null>;
/** Saves this phone's name for the current session, so the list can show it. */
declare function registerDevice(info: DeviceInfo): Promise<void>;
/** Every signed-in session of this user, this phone first. */
declare function listSessions(): Promise<LoginSession[]>;
/**
 * Signs out one session (another phone). Its refresh token stops working at
 * once; an access token it already holds expires within the JWT expiry
 * (1 hour by default).
 */
declare function revokeSession(sessionId: string): Promise<boolean>;
/** Signs out every session except this phone's. */
declare function signOutOtherSessions(): Promise<void>;
/**
 * Calls onRevoked when this phone's session was ended elsewhere (another
 * device signed it out, or the account was signed out everywhere).
 * Network problems never count. Returns an unsubscribe function.
 */
declare function watchRemoteSignOut(onRevoked: () => void): () => void;
declare const auth: {
    getCurrentSessionId: typeof getCurrentSessionId;
    registerDevice: typeof registerDevice;
    listSessions: typeof listSessions;
    revokeSession: typeof revokeSession;
    signOutOtherSessions: typeof signOutOtherSessions;
    watchRemoteSignOut: typeof watchRemoteSignOut;
    signUp: typeof signUp;
    signIn: typeof signIn;
    verifySignupCode: typeof verifySignupCode;
    resendSignupCode: typeof resendSignupCode;
    signOut: typeof signOut;
    requestPasswordReset: typeof requestPasswordReset;
    verifyPasswordResetCode: typeof verifyPasswordResetCode;
    updatePassword: typeof updatePassword;
    getUser: typeof getUser;
    updateUser: typeof updateUser;
    manageAutoRefresh: typeof manageAutoRefresh;
};
declare function isNetworkError(error: any): boolean;
declare function isUserAlreadyExistsError(error: any): boolean;
/** Turns Supabase / validation errors into messages a user can act on. */
declare function getAuthErrorMessage(error: any, fallback?: string): string;

export { type AuthConfig, type AuthResult, type AuthStorage, type DeviceInfo, type LoginSession, type SignUpResult, type UpdateUserAttributes, auth, configureAuth, getAuthClient, getAuthErrorMessage, isNetworkError, isUserAlreadyExistsError, normalizeEmail };
