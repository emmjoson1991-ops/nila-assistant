import type { CatalogModel } from "../model-catalog.js";
const positive = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : fallback;

export function mergeModels(curated: CatalogModel[], rows: unknown[]) {
  const models = new Map(curated.map((m) => [m.id, m]));
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") {
      continue;
    }
    const m = raw as {
      id?: unknown;
      name?: unknown;
      context_length?: unknown;
      supported_parameters?: unknown;
      architecture?: {
        input_modalities?: unknown;
        output_modalities?: unknown;
      };
      top_provider?: { max_completion_tokens?: unknown };
    };
    const a = m.architecture;
    if (
      typeof m.id !== "string" ||
      !/^[\w~.:-]+(?:\/[\w~.:-]+)*$/.test(m.id) ||
      !Array.isArray(a?.input_modalities) ||
      !a.input_modalities.includes("text") ||
      !Array.isArray(a.output_modalities) ||
      !a.output_modalities.includes("text")
    ) {
      continue;
    }
    const old = models.get(m.id);
    const params = Array.isArray(m.supported_parameters)
      ? m.supported_parameters
      : null;
    const thinking = params?.some(
      (p: string) => p === "reasoning" || p === "reasoning_effort",
    );
    const context = positive(
      m.context_length,
      old?.contextWindowTokens ?? 8192,
    );
    models.set(m.id, {
      id: m.id,
      displayName: typeof m.name === "string" ? m.name.slice(0, 200) : m.id,
      vendor: m.id.split("/")[0],
      contextWindowTokens: context,
      defaultContextWindowTokens: Math.min(context, 200000),
      maxOutputTokens: positive(
        m.top_provider?.max_completion_tokens,
        Math.min(context, 8192),
      ),
      supportsVision: a.input_modalities.includes("image"),
      supportsToolUse: params?.includes("tools"),
      ...old,
      ...(thinking === undefined
        ? {}
        : {
            supportsThinking: thinking || !!old?.adaptiveThinkingOnly,
            supportsEffort: thinking,
          }),
    });
  }
  return [...models.values()];
}
