import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY || "";
const genAI = new GoogleGenerativeAI(apiKey);

// Model list ordered by availability & capability in @google/generative-ai SDK.
// When one model hits quota or resource_exhausted, immediately fallback to next available model.
const MODEL_CANDIDATES = [
  "gemini-1.5-flash",
  "gemini-2.0-flash",
  "gemini-2.5-flash",
  "gemini-1.5-pro",
  "gemini-3.8-flash",
];

async function executeWithModelFallback(runner: (model: any) => Promise<any>) {
  let lastError: any = null;
  for (const modelName of MODEL_CANDIDATES) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      return await runner(model);
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || err);
      console.warn(`[Gemini model ${modelName} warning]:`, msg);
      // Continue to next model on quota / rate limit / 404 / unsupported / etc.
      continue;
    }
  }
  throw lastError || new Error("All Gemini models failed");
}

export const geminiModel = {
  generateContent: async (content: any) => {
    return executeWithModelFallback((model) => model.generateContent(content));
  },
};

export const geminiVisionModel = {
  generateContent: async (content: any) => {
    return executeWithModelFallback((model) => model.generateContent(content));
  },
};

export default genAI;
