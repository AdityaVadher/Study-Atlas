import "server-only";

import { GoogleGenAI } from "@google/genai";

import { getProviderApiKey, getProviderModel, hasProviderKey } from "@/lib/llm-providers";

let client: GoogleGenAI | null = null;

export function hasGeminiKey() {
  return hasProviderKey("gemini");
}

export function getGeminiModel() {
  return getProviderModel("gemini");
}

export function getGeminiClient() {
  if (!hasGeminiKey()) {
    throw new Error("Set GEMINI_API_KEY to enable Gemini-powered study generation.");
  }

  if (!client) {
    client = new GoogleGenAI({
      apiKey: getProviderApiKey("gemini"),
    });
  }

  return client;
}
