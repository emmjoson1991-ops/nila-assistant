import { PROVIDER_CATALOG } from "../../assistant/src/providers/model-catalog";
import { mergeModels } from "../../assistant/src/providers/openrouter/discovery";
import { renameSync, writeFileSync } from "node:fs";
if (import.meta.main) {
  const res = await fetch("https://openrouter.ai/api/v1/models", {
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  if (!res.ok) throw Error("metadata HTTP " + res.status);
  const { data } = (await res.json()) as { data: unknown[] };
  const curated = PROVIDER_CATALOG.find((p) => p.id === "openrouter")!.models;
  const models = mergeModels(curated, data);
  if (models.length <= curated.length) throw Error("no usable models");
  const path = process.argv[2]!;
  const tmp = path + "." + process.pid;
  writeFileSync(tmp, JSON.stringify(models), { mode: 0o600, flag: "wx" });
  renameSync(tmp, path);
  console.log(models.length, "merged models");
}
