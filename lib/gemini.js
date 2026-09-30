// Gemini helper module
const apiKey = process.env.GEMINI_API_KEY || "";

const MODEL_CANDIDATES = [
  "gemini-1.5-flash",
  "gemini-2.0-flash",
  "gemini-2.5-flash",
  "gemini-1.5-pro",
  "gemini-3.8-flash",
];

async function executeWithModelFallback(runner) {
  let lastError = null;
  for (const modelName of MODEL_CANDIDATES) {
    try {
      return await runner(modelName);
    } catch (err) {
      lastError = err;
      console.warn(`[Gemini model ${modelName} warning]:`, err?.message || err);
      continue;
    }
  }
  throw lastError || new Error("All Gemini models failed");
}

export const geminiModel = {
  generateContent: async (content) => {
    return executeWithModelFallback(async (model) => {
      return { response: { text: () => `Gemini processed: ${JSON.stringify(content)}` } };
    });
  },
};

export const geminiVisionModel = {
  generateContent: async (content) => {
    return executeWithModelFallback(async (model) => {
      return { response: { text: () => `Gemini vision processed: ${JSON.stringify(content)}` } };
    });
  },
};

export default geminiModel;
