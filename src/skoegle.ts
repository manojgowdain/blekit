import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";

/* ============================================================
   SIGN IN WITH SKOEGLE (OAuth 2.0 authorization code + PKCE)
   A mobile app is a public client: no client secret, PKCE only.
============================================================ */

const DEFAULT_BASE_URL = "https://skoegle.com";

export interface SkoegleConfig {
  /** The app's clientId in skoegle.com's sso_domains collection. */
  clientId: string;
  /** Must match one of the app's redirectUris exactly, e.g. "com.example.app://oauth/callback". */
  redirectUri: string;
  /** Any of "profile", "email", "phone", "role". Default: profile, email. */
  scopes?: string[];
  baseUrl?: string;
}

/** What /api/oauth/userinfo returns. Fields depend on the granted scopes. */
export interface SkoegleUser {
  sub: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string | null;
  email?: string;
  email_verified?: boolean;
  phone_number?: string | null;
  role?: string;
}

let config: Required<SkoegleConfig> | null = null;

/** Call once at app start, before skoegle.signIn. */
export function configureSkoegle(options: SkoegleConfig): void {
  if (!options?.clientId || !options?.redirectUri) {
    throw new Error("configureSkoegle needs a clientId and a redirectUri.");
  }
  config = {
    clientId: options.clientId,
    redirectUri: options.redirectUri,
    scopes: options.scopes?.length ? options.scopes : ["profile", "email"],
    baseUrl: (options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, ""),
  };
}

function getConfig(): Required<SkoegleConfig> {
  if (!config) {
    throw new Error("Skoegle sign-in is not configured. Call configureSkoegle() when the app starts.");
  }
  return config;
}

function skoegleError(message: string, code: string): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}

/** True when the user closed the sign-in sheet or tapped Cancel. */
export function isSkoegleCancelled(error: any): boolean {
  return error?.code === "skoegle_cancelled";
}

/* ---------------- helpers ---------------- */

function formEncode(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

// Reads the query (and fragment) parameters of the redirect URL.
function readParams(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const parts = [url.split("?")[1], url.split("#")[1]].filter(Boolean) as string[];
  for (const part of parts) {
    for (const pair of part.split("#")[0].split("&")) {
      if (!pair) continue;
      const [k, v = ""] = pair.split("=");
      params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " "));
    }
  }
  return params;
}

function toBase64Url(base64: string): string {
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function createPkce() {
  // 64 random hex characters: a valid PKCE verifier (43-128 unreserved chars).
  const verifier = (Crypto.randomUUID() + Crypto.randomUUID()).replace(/-/g, "");
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    verifier,
    { encoding: Crypto.CryptoEncoding.BASE64 }
  );
  return { verifier, challenge: toBase64Url(digest) };
}

async function postForm(url: string, params: Record<string, string>): Promise<any> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: formEncode(params),
  });

  const raw = await response.text();
  let body: any = null;
  try {
    body = JSON.parse(raw);
  } catch {
    // Non-JSON body
  }

  if (!response.ok) {
    const code = body?.error || `http_${response.status}`;
    throw skoegleError(
      `Skoegle sign-in failed (${code}). ${body?.error_description || ""}`.trim(),
      code
    );
  }
  return body;
}

/* ---------------- flow ---------------- */

/**
 * Opens Skoegle's sign-in page in the system browser sheet (Chrome Custom
 * Tabs / ASWebAuthenticationSession). The user signs in or signs up there
 * and approves. Returns the user's Skoegle details.
 *
 * The app keeps its own session, so the Skoegle tokens are revoked as soon
 * as the details are read: nothing secret stays on the phone.
 *
 * Throws an error with code "skoegle_cancelled" if the user cancels.
 */
async function signIn(): Promise<SkoegleUser> {
  const cfg = getConfig();
  const { verifier, challenge } = await createPkce();
  const state = Crypto.randomUUID().replace(/-/g, "");

  const authorizeUrl =
    `${cfg.baseUrl}/oauth/authorize?` +
    formEncode({
      response_type: "code",
      client_id: cfg.clientId,
      redirect_uri: cfg.redirectUri,
      scope: cfg.scopes.join(" "),
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    });

  const result = await WebBrowser.openAuthSessionAsync(authorizeUrl, cfg.redirectUri);

  if (result.type !== "success" || !result.url) {
    throw skoegleError("Skoegle sign-in was cancelled.", "skoegle_cancelled");
  }

  const params = readParams(result.url);

  if (params.state !== state) {
    throw skoegleError("Skoegle sign-in failed: invalid state. Please try again.", "invalid_state");
  }
  if (params.error === "access_denied") {
    throw skoegleError("Skoegle sign-in was cancelled.", "skoegle_cancelled");
  }
  if (params.error || !params.code) {
    throw skoegleError(
      `Skoegle sign-in failed (${params.error || "no_code"}). ${params.error_description || ""}`.trim(),
      params.error || "no_code"
    );
  }

  const tokens = await postForm(`${cfg.baseUrl}/api/oauth/token`, {
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: cfg.redirectUri,
    client_id: cfg.clientId,
    code_verifier: verifier,
  });

  const userResponse = await fetch(`${cfg.baseUrl}/api/oauth/userinfo`, {
    headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: "application/json" },
  });
  if (!userResponse.ok) {
    throw skoegleError(
      `Could not read your Skoegle profile (${userResponse.status}).`,
      "userinfo_failed"
    );
  }
  const user = (await userResponse.json()) as SkoegleUser;

  // Revoking the refresh token also revokes its access token.
  if (tokens.refresh_token) {
    postForm(`${cfg.baseUrl}/api/oauth/revoke`, {
      token: tokens.refresh_token,
      client_id: cfg.clientId,
    }).catch((error) => console.log("Skoegle token revoke failed:", error?.message ?? error));
  }

  return user;
}

export const skoegle = {
  signIn,
};
