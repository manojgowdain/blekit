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

// src/skoegle.ts
var skoegle_exports = {};
__export(skoegle_exports, {
  configureSkoegle: () => configureSkoegle,
  isSkoegleCancelled: () => isSkoegleCancelled,
  skoegle: () => skoegle
});
module.exports = __toCommonJS(skoegle_exports);
var Crypto = __toESM(require("expo-crypto"));
var WebBrowser = __toESM(require("expo-web-browser"));
var DEFAULT_BASE_URL = "https://skoegle.com";
var config = null;
function configureSkoegle(options) {
  if (!options?.clientId || !options?.redirectUri) {
    throw new Error("configureSkoegle needs a clientId and a redirectUri.");
  }
  config = {
    clientId: options.clientId,
    redirectUri: options.redirectUri,
    scopes: options.scopes?.length ? options.scopes : ["profile", "email"],
    baseUrl: (options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "")
  };
}
function getConfig() {
  if (!config) {
    throw new Error("Skoegle sign-in is not configured. Call configureSkoegle() when the app starts.");
  }
  return config;
}
function skoegleError(message, code) {
  return Object.assign(new Error(message), { code });
}
function isSkoegleCancelled(error) {
  return error?.code === "skoegle_cancelled";
}
function formEncode(params) {
  return Object.entries(params).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
}
function readParams(url) {
  const params = {};
  const parts = [url.split("?")[1], url.split("#")[1]].filter(Boolean);
  for (const part of parts) {
    for (const pair of part.split("#")[0].split("&")) {
      if (!pair) continue;
      const [k, v = ""] = pair.split("=");
      params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, " "));
    }
  }
  return params;
}
function toBase64Url(base64) {
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function createPkce() {
  const verifier = (Crypto.randomUUID() + Crypto.randomUUID()).replace(/-/g, "");
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    verifier,
    { encoding: Crypto.CryptoEncoding.BASE64 }
  );
  return { verifier, challenge: toBase64Url(digest) };
}
async function postForm(url, params) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json"
    },
    body: formEncode(params)
  });
  const raw = await response.text();
  let body = null;
  try {
    body = JSON.parse(raw);
  } catch {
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
async function signIn() {
  const cfg = getConfig();
  const { verifier, challenge } = await createPkce();
  const state = Crypto.randomUUID().replace(/-/g, "");
  const authorizeUrl = `${cfg.baseUrl}/oauth/authorize?` + formEncode({
    response_type: "code",
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    scope: cfg.scopes.join(" "),
    state,
    code_challenge: challenge,
    code_challenge_method: "S256"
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
    code_verifier: verifier
  });
  const userResponse = await fetch(`${cfg.baseUrl}/api/oauth/userinfo`, {
    headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: "application/json" }
  });
  if (!userResponse.ok) {
    throw skoegleError(
      `Could not read your Skoegle profile (${userResponse.status}).`,
      "userinfo_failed"
    );
  }
  const user = await userResponse.json();
  if (tokens.refresh_token) {
    postForm(`${cfg.baseUrl}/api/oauth/revoke`, {
      token: tokens.refresh_token,
      client_id: cfg.clientId
    }).catch((error) => console.log("Skoegle token revoke failed:", error?.message ?? error));
  }
  return user;
}
var skoegle = {
  signIn
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  configureSkoegle,
  isSkoegleCancelled,
  skoegle
});
//# sourceMappingURL=skoegle.js.map