var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/auth.ts
var auth_exports = {};
__export(auth_exports, {
  auth: () => auth,
  configureAuth: () => configureAuth,
  getAuthClient: () => getAuthClient,
  getAuthErrorMessage: () => getAuthErrorMessage,
  isNetworkError: () => isNetworkError,
  isUserAlreadyExistsError: () => isUserAlreadyExistsError,
  normalizeEmail: () => normalizeEmail
});
module.exports = __toCommonJS(auth_exports);
var import_auto = require("react-native-url-polyfill/auto");
var import_async_storage = __toESM(require("@react-native-async-storage/async-storage"));
var import_react_native = require("react-native");
var import_supabase_js = require("@supabase/supabase-js");
var client = null;
var clientKey = null;
function configureAuth(config) {
  if (!config?.supabaseUrl || !config?.supabaseKey) {
    throw new Error("configureAuth needs a supabaseUrl and a supabaseKey.");
  }
  const key = `${config.supabaseUrl}|${config.supabaseKey}`;
  if (client && clientKey === key) {
    return client;
  }
  client = (0, import_supabase_js.createClient)(config.supabaseUrl, config.supabaseKey, {
    auth: {
      storage: config.storage ?? import_async_storage.default,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false
    }
  });
  clientKey = key;
  return client;
}
function getAuthClient() {
  if (!client) {
    throw new Error(
      "blekit auth is not configured. Call configureAuth() when the app starts."
    );
  }
  return client;
}
function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}
function withCode(message, code) {
  return Object.assign(new Error(message), { code });
}
async function signUp(email, password, metadata = {}) {
  const { data, error } = await getAuthClient().auth.signUp({
    email: normalizeEmail(email),
    password,
    options: { data: metadata }
  });
  if (error) throw error;
  if (!data?.user) {
    throw new Error("Signup failed. Please try again.");
  }
  if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw withCode("User already registered", "user_already_exists");
  }
  return {
    user: data.user,
    session: data.session ?? null,
    requiresEmailConfirmation: !data.session
  };
}
async function signIn(email, password) {
  const { data, error } = await getAuthClient().auth.signInWithPassword({
    email: normalizeEmail(email),
    password
  });
  if (error) throw error;
  return { user: data.user, session: data.session };
}
async function verifySignupCode(email, code) {
  const { data, error } = await getAuthClient().auth.verifyOtp({
    email: normalizeEmail(email),
    token: String(code).trim(),
    type: "email"
  });
  if (error) throw error;
  if (!data?.user || !data?.session) {
    throw new Error("Could not verify the code. Please try again.");
  }
  return { user: data.user, session: data.session };
}
async function resendSignupCode(email) {
  const { error } = await getAuthClient().auth.resend({
    type: "signup",
    email: normalizeEmail(email)
  });
  if (error) throw error;
}
async function signOut() {
  try {
    const { error } = await getAuthClient().auth.signOut({ scope: "local" });
    if (error) console.log("Supabase sign out failed:", error.message);
  } catch (error) {
    console.log("Supabase sign out failed:", error);
  }
}
async function requestPasswordReset(email) {
  const normalizedEmail = normalizeEmail(email);
  const { error } = await getAuthClient().auth.resetPasswordForEmail(normalizedEmail);
  if (error) throw error;
  return normalizedEmail;
}
async function verifyPasswordResetCode(email, code) {
  const { data, error } = await getAuthClient().auth.verifyOtp({
    email: normalizeEmail(email),
    token: String(code).trim(),
    type: "recovery"
  });
  if (error) throw error;
  if (!data?.session) {
    throw new Error("Could not verify the code. Please try again.");
  }
  return data.session;
}
async function updatePassword(password) {
  const { error } = await getAuthClient().auth.updateUser({ password });
  if (error) throw error;
  await signOut();
}
async function getUser() {
  const { data, error } = await getAuthClient().auth.getUser();
  if (error) throw error;
  if (!data?.user) {
    throw new Error("No authenticated user found.");
  }
  return data.user;
}
async function updateUser(attributes) {
  const { data, error } = await getAuthClient().auth.updateUser(attributes);
  if (error) throw error;
  return data.user;
}
function manageAutoRefresh() {
  const supabase = getAuthClient();
  const apply = (appState) => {
    const change = appState === "active" ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh();
    Promise.resolve(change).catch(
      (error) => console.log("Unable to update Supabase auth refresh state:", error)
    );
  };
  apply(import_react_native.AppState.currentState);
  const subscription = import_react_native.AppState.addEventListener("change", apply);
  return () => {
    subscription.remove();
    Promise.resolve(supabase.auth.stopAutoRefresh()).catch(() => {
    });
  };
}
var auth = {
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
  manageAutoRefresh
};
var NETWORK_PATTERNS = [
  "network request failed",
  "failed to fetch",
  "network error",
  "fetch failed",
  "timeout"
];
function isNetworkError(error) {
  if (!error) return false;
  if (error.name === "AuthRetryableFetchError") return true;
  const message = String(error.message || "").toLowerCase();
  return NETWORK_PATTERNS.some((p) => message.includes(p));
}
function isUserAlreadyExistsError(error) {
  if (!error) return false;
  const code = error.code || "";
  const message = String(error.message || "").toLowerCase();
  return code === "user_already_exists" || code === "email_exists" || message.includes("already registered") || message.includes("already been registered") || message.includes("already exists");
}
function getAuthErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  if (Array.isArray(error.issues) && error.issues[0]?.message) {
    return error.issues[0].message;
  }
  if (isNetworkError(error)) {
    return "No internet connection. Please check your network and try again.";
  }
  const code = error.code || "";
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
  if (code === "otp_expired" || message.includes("token has expired") || message.includes("otp has expired") || message.includes("invalid otp")) {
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
  if (code === "email_address_invalid" || message.includes("email address") && message.includes("invalid")) {
    return "Please enter a valid email address.";
  }
  if (message.includes("for security purposes")) {
    return error.message;
  }
  if (error.status === 429 || code.startsWith("over_") || message.includes("rate limit") || message.includes("too many requests")) {
    return "Too many attempts. Please wait a few minutes and try again.";
  }
  if (error.name === "AuthSessionMissingError" || message.includes("session missing")) {
    return "Your session has expired. Please log out and log in again.";
  }
  return fallback;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  auth,
  configureAuth,
  getAuthClient,
  getAuthErrorMessage,
  isNetworkError,
  isUserAlreadyExistsError,
  normalizeEmail
});
//# sourceMappingURL=auth.js.map