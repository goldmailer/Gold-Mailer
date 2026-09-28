import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY || "";
const genAI = new GoogleGenerativeAI(apiKey);

const MODEL_CANDIDATES = [
  "gemini-3.8-flash",
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-1.5-flash",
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
      if (
        msg.includes("not found") ||
        msg.includes("404") ||
        msg.includes("unsupported") ||
        msg.includes("is not supported")
      ) {
        continue;
      }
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
