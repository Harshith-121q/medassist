const env = require("../config/env");
const { logAudit } = require("./audit.service");

class AiProviderService {
  getConfig() {
    const dynamicCfg = typeof env.getAiEnvConfig === "function" ? env.getAiEnvConfig() : {};
    const hasExplicitOverride = Boolean(env.ai?.apiKey);
    const provider = hasExplicitOverride
      ? env.ai.provider || dynamicCfg.provider || "gemini"
      : dynamicCfg.provider || env.ai?.provider || "gemini";
    const apiKey = env.ai?.apiKey || dynamicCfg.apiKey || "";
    const defaultModel =
      provider === "groq" ? "openai/gpt-oss-20b" : provider === "openai" ? "gpt-4o-mini" : "gemini-2.5-flash";
    const model = (hasExplicitOverride ? env.ai.model : dynamicCfg.model) || env.ai?.model || defaultModel;
    const baseUrl = (hasExplicitOverride ? env.ai.baseUrl : dynamicCfg.baseUrl) || env.ai?.baseUrl || "";
    const timeoutMs = env.ai?.timeoutMs || dynamicCfg.timeoutMs || 25000;
    return {
      configured: Boolean(apiKey),
      provider,
      apiKey,
      model,
      baseUrl,
      timeoutMs
    };
  }

  getPublicStatus() {
    const cfg = this.getConfig();
    return {
      configured: cfg.configured,
      provider: cfg.provider,
      model: cfg.model,
      requiredEnvVars: [
        "AI_PROVIDER (gemini, groq, or openai)",
        "AI_API_KEY (or GEMINI_API_KEY / GROQ_API_KEY / OPENAI_API_KEY)",
        "AI_MODEL (optional)"
      ]
    };
  }

  async generateClinicalText({
    systemInstruction,
    userPrompt,
    actorUserId,
    resourceType,
    resourceId,
    req,
    actionLabel
  }) {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      const err = new Error(
        "AI provider API key is not configured on the server. Set AI_API_KEY (or GROQ_API_KEY / GEMINI_API_KEY / OPENAI_API_KEY) in Render environment variables."
      );
      err.statusCode = 503;
      err.code = "AI_NOT_CONFIGURED";
      err.exposePublicMessage = true;
      throw err;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

    try {
      let generatedText = "";

      if (["openai", "openai_compatible", "groq"].includes(cfg.provider)) {
        const defaultEndpoint =
          cfg.provider === "groq"
            ? "https://api.groq.com/openai/v1/chat/completions"
            : "https://api.openai.com/v1/chat/completions";
        const endpoint = cfg.baseUrl || defaultEndpoint;
        const resp = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cfg.apiKey}`
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: cfg.model,
            temperature: 0.2,
            store: false,
            messages: [
              { role: "system", content: systemInstruction },
              { role: "user", content: userPrompt }
            ]
          })
        });

        const payload = await resp.json().catch(() => null);
        if (!resp.ok) {
          const errMsg = payload?.error?.message || `AI provider returned HTTP ${resp.status}`;
          const err = new Error(errMsg);
          err.statusCode = 502;
          throw err;
        }
        generatedText = payload?.choices?.[0]?.message?.content?.trim() || "";
      } else {
        const base = cfg.baseUrl || "https://generativelanguage.googleapis.com/v1beta";
        const endpoint = `${base}/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
        const resp = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 1200
            }
          })
        });

        const payload = await resp.json().catch(() => null);
        if (!resp.ok) {
          const errMsg = payload?.error?.message || `Gemini provider returned HTTP ${resp.status}`;
          const err = new Error(errMsg);
          err.statusCode = 502;
          throw err;
        }
        generatedText =
          payload?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("")
            .trim() || "";
      }

      if (!generatedText) {
        const err = new Error("AI provider returned an empty response");
        err.statusCode = 502;
        throw err;
      }

      await logAudit({
        userId: actorUserId,
        action: "CREATE",
        resourceType: resourceType || "AiClinicalArtifact",
        resourceId: resourceId || null,
        description: `${actionLabel || "AI clinical generation"} via ${cfg.provider}/${cfg.model}`,
        req,
        metadata: {
          provider: cfg.provider,
          model: cfg.model,
          outputLength: generatedText.length
        }
      });

      return {
        text: generatedText,
        provider: cfg.provider,
        model: cfg.model
      };
    } catch (err) {
      if (err.name === "AbortError") {
        const timeoutErr = new Error("AI provider request timed out. Please try again.");
        timeoutErr.statusCode = 504;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

module.exports = new AiProviderService();
