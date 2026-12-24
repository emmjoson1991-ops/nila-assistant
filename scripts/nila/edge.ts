import {
  buildRemoteWebIndexHtml,
  buildIngressNginxConfig,
} from "../../cli/src/lib/nginx-ingress.ts";
import fs from "node:fs";
import { dir, host } from "./config";
import { resolve } from "node:path";
const webDistDir = resolve(import.meta.dir, "../../clients/web/dist"),
  indexHtmlPath = dir + "/index.html";
const config = {
  mode: "remote-gateway",
  apiBaseUrl: "/v1",
  platformDisabled: true,
  disablePlatform: true,
  assistantName: "Nila",
  assistantId: "nila",
};
let nilaModels;
try {
  nilaModels = JSON.parse(fs.readFileSync(dir + "/catalog.json", "utf8"));
} catch {}
const tmp = indexHtmlPath + "." + process.pid;
fs.writeFileSync(
  tmp,
  buildRemoteWebIndexHtml(fs.readFileSync(webDistDir + "/index.html", "utf8"), {
    ...config,
    nilaModels,
  }),
);
fs.renameSync(tmp, indexHtmlPath);
if (process.argv.includes("--index-only")) process.exit(0);
const owner = process.env.NILA_OWNER ?? "";
if (!/^[a-zA-Z0-9@._+-]+$/.test(owner)) throw Error("owner format");
let conf = buildIngressNginxConfig({
  listenPort: 18081,
  gatewayPort: 7830,
  remoteWebIngress: { webDistDir, indexHtmlPath, config },
});
if (!conf.includes("listen 127.0.0.1:18081;"))
  throw Error("unexpected listener");
conf = conf
  .replace(
    "listen 127.0.0.1:18081;",
    "listen unix:" +
      dir +
      '/edge.sock;\n    if ($http_tailscale_user_login != "' +
      owner +
      '") { return 403; }',
  )
  .replaceAll(
    "proxy_set_header Host",
    'proxy_set_header Tailscale-User-Login "";\n      proxy_set_header Host',
  );
conf = conf.replace(
  "    location = /healthz {",
  `    location = /start {
      proxy_pass http://unix:${dir}/start.sock:;
      proxy_set_header Host $host;
      proxy_set_header Cookie "";
      proxy_set_header Authorization "";
      proxy_buffering off;
    }
    location = /healthz {`,
);
conf = conf.replaceAll(
  "proxy_set_header Host $host;",
  "proxy_set_header Host " + host + ";",
);
if (
  !conf.includes("location = /start {") ||
  !conf.includes("if ($http_tailscale_user_login") ||
  !conf.includes("listen unix:") ||
  /^\s*listen (?!unix:)/m.test(conf)
)
  throw Error("Unexpected edge configuration");
const paths = ["client_body", "proxy", "fastcgi", "uwsgi", "scgi"]
  .map((name) => "  " + name + "_temp_path " + name + "_temp;")
  .join("\n");
conf = conf.replace("\nhttp {\n", "\nhttp {\n" + paths + "\n");
fs.writeFileSync(dir + "/edge.conf", conf, { mode: 0o600 });
