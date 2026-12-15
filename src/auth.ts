import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, type AppStateStatus } from "react-native";
import {
  createClient,
  type Session,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";

/* ===========================
   CONFIG & TYPES
=========================== */

export interface AuthStorage {
  getItem: (key: string) => Promise<string | null> | string | null;
  setItem: (key: string, value: string) => Promise<void> | void;
  removeItem: (key: string) => Promise<void> | void;
}

export interface AuthConfig {
  supabaseUrl: string;
  /** The project's publishable (anon) key. Never pass a service-role key. */
  supabaseKey: string;
  /** Where the session is persisted. Defaults to AsyncStorage. */
  storage?: AuthStorage;
}

export interface AuthResult {
  user: User;
  session: Session;
}

export interface SignUpResult {
  user: User;
  session: Session | null;
  /** True when the project has "Confirm email" on: no session until the code is verified. */
  requiresEmailConfirmation: boolean;
}

export interface UpdateUserAttributes {
  email?: string;
  password?: string;
  data?: Record<string, unknown>;
}

export type { Session as AuthSession, User as AuthUser };

let client: SupabaseClient | null = null;
let clientKey: string | null = null;

/**
 * Creates the Supabase auth client used by every `auth.*` call. Call it once
 * at app start, before any auth call. Calling it again with the same URL and
 * key (e.g. on a Fast Refresh) returns the existing client.
 */
export function configureAuth(config: AuthConfig): SupabaseClient {
  if (!config?.supabaseUrl || !config?.supabaseKey) {
    throw new Error("configureAuth needs a supabaseUrl and a supabaseKey.");
  }

  const key = `${config.supabaseUrl}|${config.supabaseKey}`;
  if (client && clientKey === key) {
    return client;
  }

  client = createClient(config.supabaseUrl, config.supabaseKey, {
    auth: {
      storage: config.storage ?? AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  clientKey = key;

  return client;
}

/** The configured Supabase client, for anything `auth.*` does not cover. */
export function getAuthClient(): SupabaseClient {
  if (!client) {
    throw new Error(
      "blekit auth is not configured. Call configureAuth() when the app starts."
    );
  }
  return client;
}

export function normalizeEmail(email: unknown): string {
  return String(email ?? "").trim().toLowerCase();
}

function withCode(message: string, code: string): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}

/* ===========================
   AUTH OPERATIONS
=========================== */

async function signUp(
  email: string,
  password: string,
  metadata: Record<string, unknown> = {}
): Promise<SignUpResult> {
  const { data, error } = await getAuthClient().auth.signUp({
    email: normalizeEmail(email),
    password,
    options: { data: metadata },
  });

  if (error) throw error;

  if (!data?.user) {
    throw new Error("Signup failed. Please try again.");
  }

  // With "Confirm email" on, Supabase does not reveal that an email is
  // taken: it returns a user with no identities instead of an error.
  if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw withCode("User already registered", "user_already_exists");
  }

  return {
    user: data.user,
    session: data.session ?? null,
    requiresEmailConfirmation: !data.session,
  };
}

async function signIn(email: string, password: string): Promise<AuthResult> {
  const { data, error } = await getAuthClient().auth.signInWithPassword({
    email: normalizeEmail(email),
    password,
  });

  if (error) throw error;

  return { user: data.user, session: data.session };
}

// Confirms a new account with the code from the "Confirm signup" email
// (template must include {{ .Token }}) and signs the user in.
async function verifySignupCode(email: string, code: string): Promise<AuthResult> {
  const { data, error } = await getAuthClient().auth.verifyOtp({
    email: normalizeEmail(email),
    token: String(code).trim(),
    type: "email",
  });

  if (error) throw error;

  if (!data?.user || !data?.session) {
    throw new Error("Could not verify the code. Please try again.");
  }

  return { user: data.user, session: data.session };
}

async function resendSignupCode(email: string): Promise<void> {
  const { error } = await getAuthClient().auth.resend({
    type: "signup",
    email: normalizeEmail(email),
  });

  if (error) throw error;
}

// Ends the session on this device only. Never throws: logging out has to
// work offline, so a failed server call is only logged.
async function signOut(): Promise<void> {
  try {
    const { error } = await getAuthClient().auth.signOut({ scope: "local" });
    if (error) console.log("Supabase sign out failed:", error.message);
  } catch (error) {
    console.log("Supabase sign out failed:", error);
  }
}

// Sends the password reset email. The Supabase "Reset Password" template
// must include {{ .Token }} so the user gets a code to type in.
async function requestPasswordReset(email: string): Promise<string> {
  const normalizedEmail = normalizeEmail(email);
  const { error } = await getAuthClient().auth.resetPasswordForEmail(normalizedEmail);

  if (error) throw error;

  return normalizedEmail;
}

// Exchanges the emailed code for a short-lived recovery session.
async function verifyPasswordResetCode(email: string, code: string): Promise<Session> {
  const { data, error } = await getAuthClient().auth.verifyOtp({
    email: normalizeEmail(email),
    token: String(code).trim(),
    type: "recovery",
  });

  if (error) throw error;

  if (!data?.session) {
    throw new Error("Could not verify the code. Please try again.");
  }

  return data.session;
}

// Sets the new password, then ends the recovery session so the user logs
// in again with the new password.
async function updatePassword(password: string): Promise<void> {
  const { error } = await getAuthClient().auth.updateUser({ password });

  if (error) throw error;

  await signOut();
}

// The signed-in user, checked against the server.
async function getUser(): Promise<User> {
  const { data, error } = await getAuthClient().auth.getUser();

  if (error) throw error;

  if (!data?.user) {
    throw new Error("No authenticated user found.");
  }

  return data.user;
}

async function updateUser(attributes: UpdateUserAttributes): Promise<User> {
  const { data, error } = await getAuthClient().auth.updateUser(attributes);

  if (error) throw error;

  return data.user;
}

/**
 * Refreshes the access token only while the app is in the foreground, as
 * Supabase recommends for React Native. Returns a function that stops it.
 */
function manageAutoRefresh(): () => void {
  const supabase = getAuthClient();

  const apply = (appState: AppStateStatus) => {
    const change =
      appState === "active"
        ? supabase.auth.startAutoRefresh()
        : supabase.auth.stopAutoRefresh();

    Promise.resolve(change).catch((error) =>
      console.log("Unable to update Supabase auth refresh state:", error)
    );
  };

  apply(AppState.currentState);
  const subscription = AppState.addEventListener("change", apply);

  return () => {
    subscription.remove();
    Promise.resolve(supabase.auth.stopAutoRefresh()).catch(() => {});
  };
}

export const auth = {
  signUp,
  signIn,
  verifySignupCode,
  resendSignupCode,
  signOut,
  requestPasswordReset,
  verifyPasswordResetCode,
  updatePassword,
  getUser,
  updateUser,
  manageAutoRefresh,
};

/* ===========================
   ERROR MESSAGES
=========================== */

const NETWORK_PATTERNS = [
  "network request failed",
  "failed to fetch",
  "network error",
  "fetch failed",
  "timeout",
];

export function isNetworkError(error: any): boolean {
  if (!error) return false;
  if (error.name === "AuthRetryableFetchError") return true;
  const message = String(error.message || "").toLowerCase();
  return NETWORK_PATTERNS.some((p) => message.includes(p));
}

export function isUserAlreadyExistsError(error: any): boolean {
  if (!error) return false;
  const code = error.code || "";
  const message = String(error.message || "").toLowerCase();

  return (
    code === "user_already_exists" ||
    code === "email_exists" ||
    message.includes("already registered") ||
    message.includes("already been registered") ||
    message.includes("already exists")
  );
}

/** Turns Supabase / validation errors into messages a user can act on. */
export function getAuthErrorMessage(
  error: any,
  fallback = "Something went wrong. Please try again."
): string {
  if (!error) return fallback;

  // zod validation errors
  if (Array.isArray(error.issues) && error.issues[0]?.message) {
    return error.issues[0].message;
  }

  if (isNetworkError(error)) {
    return "No internet connection. Please check your network and try again.";
  }

  const code: string = error.code || "";
  const message = String(error.message || "").toLowerCase();

  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "Invalid email or password.";
  }

  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Please verify your email before logging in.";
  }

  if (isUserAlreadyExistsError(error)) {
    return "An account with this email already exists. Please log in instead.";
  }

  if (
    code === "otp_expired" ||
    message.includes("token has expired") ||
    message.includes("otp has expired") ||
    message.includes("invalid otp")
  ) {
    return "This code is invalid or has expired. Please request a new one.";
  }

  if (code === "same_password" || message.includes("should be different")) {
    return "Your new password must be different from your old password.";
  }

  if (code === "weak_password" || message.includes("password should")) {
    return error.message;
  }

  if (code === "email_address_not_authorized" || message.includes("not authorized")) {
    return "We couldn't send an email to this address. Please contact support.";
  }

  if (code === "signup_disabled" || message.includes("signups not allowed")) {
    return "New sign ups are currently disabled.";
  }

  if (
    code === "email_address_invalid" ||
    (message.includes("email address") && message.includes("invalid"))
  ) {
    return "Please enter a valid email address.";
  }

  // "For security purposes, you can only request this after 42 seconds."
  if (message.includes("for security purposes")) {
    return error.message;
  }

  if (
    error.status === 429 ||
    code.startsWith("over_") ||
    message.includes("rate limit") ||
    message.includes("too many requests")
  ) {
    return "Too many attempts. Please wait a few minutes and try again.";
  }

  if (error.name === "AuthSessionMissingError" || message.includes("session missing")) {
    return "Your session has expired. Please log out and log in again.";
  }

  return fallback;
}
