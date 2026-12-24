import { unlinkSync } from "node:fs";
import { origin, dir } from "./config";
const socket = dir + "/start.sock";
const challenges = new Map<string, number>();
const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
};
async function local(path: string, body: object) {
  const res = await fetch("http://127.0.0.1:7830/v1/remote-web/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw Error();
  return (await res.json()) as Record<string, string>;
}
try {
  unlinkSync(socket);
} catch {}
Bun.serve({
  unix: socket,
  maxRequestBodySize: 2048,
  fetch: async (req) => {
    const deny = (status = 403) => new Response(null, { status, headers });
    if (
      new URL(req.url).pathname !== "/start" ||
      req.headers.get("host") !== new URL(origin).host
    )
      return deny();
    if (req.method === "GET") {
      const nonce = crypto.randomUUID();
      for (const [key, expiry] of challenges)
        if (expiry < Date.now()) challenges.delete(key);
      if (challenges.size >= 64) return deny(429);
      challenges.set(nonce, Date.now() + 300000);
      return new Response(
        `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nila · Pair browser</title>
  <style nonce="${nonce}">body{font:18px/1.6 system-ui;background:#10292e;color:#eef8ec;max-width:28em;margin:12vh auto;padding:2em}h1{font-size:3em;margin:0}button,a{font:inherit;color:#9ce3d6}button{background:#9ce3d6;color:#10292e;padding:.7em 1em;border:0;border-radius:.6em;cursor:pointer}</style>
  <main><h1>Nila</h1><p>Pair this browser only on a device you control. Anyone using this browser profile may be able to access Nila.</p><button>Pair this browser</button><p><a href="/assistant/">Open an existing session</a></p><p role="status"></p><section><h2>Personalize your assistant</h2>
<p>Already paired? Open the avatar on the identity page to edit the name, or adjust the five personality sliders. Saving asks your model to update the assistant’s identity files. Wait for one change to finish before starting another.</p>
<p><a href="/assistant/identity">Edit name and avatar</a></p>
<p><a href="/assistant/personality">Adjust personality</a></p></section></main>
  <script nonce="${nonce}">
  const button=document.querySelector("button");
  button.onclick=async()=>{
    button.disabled=true;
    try{
      const res=await fetch("/start",{method:"POST",headers:{"X-Nila-CSRF":"${nonce}"}});
      if(!res.ok)throw Error();
      const {deviceCode}=await res.json();
      const auth=await fetch("/v1/remote-web/pairing-token",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({deviceCode})});
      if(!auth.ok||(await auth.json()).status!=="approved")throw Error();
      location.replace("/assistant/");
    }catch{document.querySelector("[role=status]").textContent="Pairing failed. Reload this page and try again."}
  };
  </script></html>`,
        {
          headers: {
            ...headers,
            "Content-Type": "text/html; charset=utf-8",
            "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
          },
        },
      );
    }
    const csrf = req.headers.get("x-nila-csrf") ?? "";
    if (
      req.method !== "POST" ||
      req.headers.get("origin") !== origin ||
      req.headers.get("sec-fetch-site") !== "same-origin" ||
      (challenges.get(csrf) ?? 0) <= Date.now()
    )
      return deny();
    challenges.delete(csrf);
    try {
      const c = await local("pairing-challenge", { publicBaseUrl: origin });
      if (!c.userCode || !c.deviceCode) return deny(502);
      await local("pairing-verification", { userCode: c.userCode });
      return Response.json({ deviceCode: c.deviceCode }, { headers });
    } catch {
      return deny(502);
    }
  },
  error: () => new Response(null, { status: 500, headers }),
});
