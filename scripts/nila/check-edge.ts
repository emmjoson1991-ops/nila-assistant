// Exercise the generated edge in an isolated home without opening a socket.
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const home = mkdtempSync(join(tmpdir(), "nila-check-"));
try {
  const dir = join(home, ".local/lib/nila");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const displayName = "</script><script>unexpected()</script>";
  writeFileSync(
    join(dir, "catalog.json"),
    JSON.stringify([{ id: "vendor/example", displayName }]),
  );
  const render = (owner: string) =>
    Bun.spawnSync([process.execPath, join(import.meta.dir, "edge.ts")], {
      env: {
        HOME: home,
        PATH: process.env.PATH,
        NILA_HOST: "node.example.ts.net",
        NILA_OWNER: owner,
      },
    });
  assert.notEqual(render("").exitCode, 0);
  assert.equal(render("owner@example.com").exitCode, 0);
  const conf = readFileSync(join(dir, "edge.conf"), "utf8");
  assert.match(conf, /listen unix:/);
  assert.doesNotMatch(conf, /^\s*listen (?!unix:)/m);
  assert.ok(
    conf.includes(
      'if ($http_tailscale_user_login != "owner@example.com") { return 403; }',
    ),
  );
  assert.ok(conf.includes("proxy_set_header Host node.example.ts.net;"));
  const page = readFileSync(join(dir, "index.html"), "utf8");
  assert.ok(!page.includes(displayName));
  const script = page
    .split("window.__VELLUM_CONFIG__=")
    .at(-1)!
    .split("</script>")[0]!;
  assert.equal(JSON.parse(script).nilaModels[0].displayName, displayName);
  console.log("Private listener, owner gate and escaped catalog passed");
} finally {
  rmSync(home, { recursive: true, force: true });
}
