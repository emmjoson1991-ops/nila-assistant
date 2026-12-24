import { expect, test } from "bun:test";

import { OpenRouterProvider } from "./openrouter/client.js";
import { mergeModels } from "./openrouter/discovery.js";
class Probe extends OpenRouterProvider {
  params() {
    return this.buildExtraCreateParams({
      config: { thinking: { type: "enabled" }, effort: "max" },
    });
  }
}
for (const id of [
  "deepseek/deepseek-v4.1-flash",
  "deepseek/deepseek-v4.1-flash-1214",
]) {
  test(id, () => {
    expect(new Probe("dummy", id).params()).toMatchObject({
      reasoning: { effort: "xhigh" },
    });
  });
}
test("metadata flags, aliases, offline fallback, curated fields and text filtering", () => {
  const base = [{ id: "a", displayName: "A", supportsCaching: true }];
  const architecture = {
    input_modalities: ["text"],
    output_modalities: ["text"],
  };
  expect(mergeModels(base, [])).toEqual(base);
  const items = mergeModels(base, [
    { id: "a", architecture, supported_parameters: ["reasoning"] },
    {
      id: "~b/latest",
      architecture,
      supported_parameters: ["reasoning_effort"],
    },
    { id: "x", architecture, supported_parameters: [] },
    {
      id: "image",
      architecture: { ...architecture, output_modalities: ["image"] },
    },
  ]);
  expect(items).toHaveLength(3);
  expect(items[0]).toMatchObject({
    supportsThinking: true,
    supportsCaching: true,
    displayName: "A",
  });
  expect(items[1].supportsEffort).toBe(true);
  expect(items[2].supportsThinking).toBe(false);
});
