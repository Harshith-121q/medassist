const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const isLocalhostUrl = (urlStr) => {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
};

const normalizeBaseUrl = (raw) => {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.startsWith("localhost") || trimmed.startsWith("127.0.0.1")
      ? `http://${trimmed}`
      : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return "";
  }
};

/**
 * Resolve frontend base URL without trailing slash.
 * In production, localhost URLs are strictly rejected; falls back across
 * FRONTEND_URL -> VERCEL_URL -> non-localhost CLIENT_URL -> non-localhost request origin.
 * In development, preserves localhost:5173 cleanly.
 */
const resolveFrontendUrl = (req = null) => {
  const isProd = (process.env.NODE_ENV || "development").trim().toLowerCase() === "production";
  const candidates = [];

  if (process.env.FRONTEND_URL) {
    process.env.FRONTEND_URL.split(",")
      .map(normalizeBaseUrl)
      .filter(Boolean)
      .forEach((u) => candidates.push(u));
  }

  if (process.env.VERCEL_URL) {
    const vercelBase = normalizeBaseUrl(process.env.VERCEL_URL);
    if (vercelBase) candidates.push(vercelBase);
  }

  if (isProd && process.env.CLIENT_URL) {
    process.env.CLIENT_URL.split(",")
      .map(normalizeBaseUrl)
      .filter((u) => u && !isLocalhostUrl(u))
      .forEach((u) => candidates.push(u));
  }

  if (req?.headers) {
    const originUrl = normalizeBaseUrl(req.headers.origin || "");
    if (originUrl) candidates.push(originUrl);
    const refererUrl = normalizeBaseUrl(req.headers.referer || "");
    if (refererUrl) candidates.push(refererUrl);
  }

  for (const url of candidates) {
    if (!url) continue;
    if (isProd && isLocalhostUrl(url)) {
      continue;
    }
    return url;
  }

  if (isProd) {
    const err = new Error(
      "FRONTEND_URL is not configured for production. Set FRONTEND_URL in Render environment variables to your deployed Vercel URL."
    );
    err.statusCode = 500;
    throw err;
  }

  return "http://localhost:5173";
};

const env = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || "development",
  mongoUri: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/medassist",
  jwt: {
    secret: process.env.JWT_SECRET || "medassist_default_secret_key_2026",
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
    refreshSecret: process.env.JWT_REFRESH_SECRET || "medassist_default_refresh_secret_2026",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d"
  },
  clientUrl: process.env.CLIENT_URL || "http://localhost:5173",
  frontendUrl: normalizeBaseUrl(process.env.FRONTEND_URL || "") || "http://localhost:5173",
  resolveFrontendUrl,
  isLocalhostUrl,
  normalizeBaseUrl,
  brevo: {
    apiKey: process.env.BREVO_API_KEY || "",
    senderEmail: process.env.BREVO_SENDER_EMAIL || "",
    senderName: process.env.BREVO_SENDER_NAME || "MedAssist"
  },
  ai: {
    provider: (
      process.env.AI_PROVIDER ||
      (process.env.GROQ_API_KEY || (process.env.AI_API_KEY || "").trim().startsWith("gsk_")
        ? "groq"
        : process.env.GEMINI_API_KEY
          ? "gemini"
          : process.env.OPENAI_API_KEY
            ? "openai"
            : "gemini")
    )
      .trim()
      .toLowerCase(),
    apiKey: (
      process.env.AI_API_KEY ||
      process.env.GROQ_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.OPENAI_API_KEY ||
      ""
    ).trim(),
    model: (process.env.AI_MODEL || "").trim(),
    baseUrl: (process.env.AI_BASE_URL || "").trim(),
    timeoutMs: Math.max(5000, parseInt(process.env.AI_TIMEOUT_MS || "25000", 10) || 25000)
  }
};

module.exports = env;
