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
declare const auth: {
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

export { type AuthConfig, type AuthResult, type AuthStorage, type SignUpResult, type UpdateUserAttributes, auth, configureAuth, getAuthClient, getAuthErrorMessage, isNetworkError, isUserAlreadyExistsError, normalizeEmail };
