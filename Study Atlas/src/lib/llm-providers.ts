import "server-only";

import type { LlmProvider, LlmProviderStatus } from "@/lib/types";

type ProviderConfig = {
  provider: LlmProvider;
  label: string;
  apiKeyEnv: string;
  modelEnv: string;
  defaultModel: string;
};

const providerConfigs: ProviderConfig[] = [
  {
    provider: "gemini",
    label: "Gemini",
    apiKeyEnv: "GEMINI_API_KEY",
    modelEnv: "GEMINI_MODEL",
    defaultModel: "gemini-2.5-flash",
  },
  {
    provider: "openrouter",
    label: "OpenRouter",
    apiKeyEnv: "OPENROUTER_API_KEY",
    modelEnv: "OPENROUTER_MODEL",
    defaultModel: "google/gemini-2.5-flash",
  },
  {
    provider: "groq",
    label: "Groq",
    apiKeyEnv: "GROQ_API_KEY",
    modelEnv: "GROQ_MODEL",
    defaultModel: "llama-3.3-70b-versatile",
  },
];

function envValue(key: string) {
  return process.env[key]?.trim() ?? "";
}

function configuredOrder() {
  const raw =
    envValue("STUDY_ATLAS_LLM_PROVIDERS") ||
    envValue("STUDY_ATLAS_LLM_PROVIDER");

  if (!raw) {
    return providerConfigs.map((config) => config.provider);
  }

  const requested = raw
    .split(",")
    .map((provider) => provider.trim().toLowerCase())
    .filter((provider): provider is LlmProvider =>
      provider === "gemini" || provider === "openrouter" || provider === "groq",
    );
  const missing = providerConfigs
    .map((config) => config.provider)
    .filter((provider) => !requested.includes(provider));

  return [...requested, ...missing];
}

export function getProviderConfig(provider: LlmProvider) {
  const config = providerConfigs.find((candidate) => candidate.provider === provider);

  if (!config) {
    throw new Error(`Unsupported LLM provider: ${provider}`);
  }

  return config;
}

export function hasProviderKey(provider: LlmProvider) {
  return Boolean(envValue(getProviderConfig(provider).apiKeyEnv));
}

export function getProviderApiKey(provider: LlmProvider) {
  return envValue(getProviderConfig(provider).apiKeyEnv);
}

export function getProviderModel(provider: LlmProvider) {
  const config = getProviderConfig(provider);
  return envValue(config.modelEnv) || config.defaultModel;
}

export function getLlmProviderStatuses(): LlmProviderStatus[] {
  return providerConfigs.map((config) => ({
    provider: config.provider,
    label: config.label,
    connected: Boolean(envValue(config.apiKeyEnv)),
    model: envValue(config.modelEnv) || config.defaultModel,
  }));
}

export function getConfiguredLlmProviders(preferredProvider?: LlmProvider | null) {
  const statuses = new Map(
    getLlmProviderStatuses().map((status) => [status.provider, status]),
  );
  const order = configuredOrder();
  const orderedProviders = preferredProvider
    ? [preferredProvider, ...order.filter((provider) => provider !== preferredProvider)]
    : order;

  return orderedProviders
    .map((provider) => statuses.get(provider))
    .filter((status): status is LlmProviderStatus => Boolean(status?.connected));
}

export function hasAnyLlmProvider() {
  return getConfiguredLlmProviders().length > 0;
}

export function getPrimaryLlmProvider() {
  return getConfiguredLlmProviders()[0] ?? null;
}

export function getLlmStatus() {
  const primary = getPrimaryLlmProvider();

  return {
    provider: primary?.provider ?? null,
    connected: Boolean(primary),
    model: primary?.model ?? null,
    providers: getLlmProviderStatuses(),
  };
}

export function describeConnectedLlmProviders() {
  const connected = getConfiguredLlmProviders();

  if (connected.length === 0) {
    return "No LLM provider is connected. Set GEMINI_API_KEY, OPENROUTER_API_KEY, or GROQ_API_KEY.";
  }

  return connected.map((provider) => `${provider.label} (${provider.model})`).join(" -> ");
}
