const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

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
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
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
