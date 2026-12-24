# Private Nila deployment

This directory targets a single existing local assistant named `nila` on Linux with systemd. The gateway and credential executor in this fork bind to IPv4 loopback, including health endpoints. This changes container deployments that probe a pod IP. The edge listens on a Unix socket in a private directory. Only Tailscale Serve should forward requests there. The owner check trusts the login header supplied by Serve. Anyone with access to the service account can also access that socket. Use a dedicated account and restrict the tailnet ACL.

## Prepare

Run from the checkout root as the service user. Install Git, curl, unzip, Node 20.12+ and Python 3. Use the Bun version in `.tool-versions` under `~/.bun/bin`. Provide an nginx executable on PATH without starting a system nginx listener. On Debian-based systems a user-local extraction using `apt-get download nginx` and `dpkg-deb -x` works with the required shared libraries installed.

```sh
export PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"
umask 077
install -d -m 700 ~/.config/nila ~/.local/lib/nila
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 bash setup.sh
(cd clients/web && bun run openapi-ts && bun run build)
bun scripts/nila/check-edge.ts
```

Setup links local packages and may mark CLI source files executable. The Playwright setting skips the optional test browser. For an existing installation, retain its workspace, lockfile and protected credential store. Only for a new installation, run `vellum hatch -d --name nila --disable-platform` once, then `vellum sleep nila` before handing control to systemd. Check that the gateway has loopback port 7830 and the daemon has 7821. The templates assume these defaults.

## Configure locally

Use `tailscale status` and `tailscale whois` to verify the server hostname and the intended owner's login on an untagged device. Enable HTTPS certificates in the tailnet. Create a mode 600 file at `~/.config/nila/edge.env` with these two entries, replacing both examples. All devices for that login are eligible.

```ini
NILA_HOST=node.example.ts.net
NILA_OWNER=owner@example.com
```

Use the paired UI for OpenRouter and ChatGPT Subscription sign-in. Native sign-in uses the application's protected store. Never put keys in a unit, command line or checkout.

Optional Codex read-through applies only to a separate OAuth credential reference `credential/nila-codex/access_token`. To opt in, set `NILA_CODEX_READ_THROUGH=1` in a mode 600 `~/.config/nila/backend.env` and select that reference when creating a ChatGPT connection. Only use this on a trusted service account. The daemon reads the current unexpired bearer from the owner's private `~/.codex/auth.json` for standard OpenAI or ChatGPT endpoints. Codex alone owns renewal. An inactive Codex session can expire. Existing native ChatGPT connections keep their own renewal path.

## Install

Review the rendered files before installing. The renderer uses the current account, home, checkout, Node and nginx locations. Keep rendered files outside Git. Re-render after changing paths.

```sh
state="$HOME/.local/lib/nila"
python3 scripts/nila/render.py "$state/units"
systemd-analyze verify "$state"/units/nila*.service "$state"/units/nila*.timer
sudo install -m 644 "$state"/units/nila*.service "$state"/units/nila*.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now nila.service nila-start.service nila-edge.service nila-catalog.timer
sudo systemctl start nila-catalog.service
sudo tailscale serve --bg --https=443 "unix:$state/edge.sock"
tailscale serve status
```

Check for an existing Serve mapping before assigning port 443. Do not enable Funnel. The edge generator uses the CLI's remote-web HTML serializer to escape catalog JSON inside the script element and retains its local-route denylist. The timer fetches public OpenRouter text-model metadata every six hours and atomically replaces the merged cache. On failure the previous cache remains. The daemon checks for updates every minute. Reload the page for new models. Curated defaults work without a cache, and custom model IDs remain available.

## Verify and personalize

Check `systemctl is-active nila nila-start nila-edge nila-catalog.timer`, the loopback listeners with `ss -ltn`, and the tailnet-only mapping after reboot. Use HTTPS on the configured host. A different login should receive 403. The owner opens `/start` and explicitly pairs a fresh browser. The POST requires the exact origin, same-origin fetch metadata and a single-use nonce. Existing sessions can go straight to `/assistant/`.

On `/assistant/identity`, select the avatar to change the name. On `/assistant/personality`, adjust the five sliders and choose Update personality. Each save runs a model-backed identity rewrite. Wait for one to finish before starting another. Opening either page leaves the identity unchanged. The workspace is `~/.local/share/vellum/assistants/nila/.vellum/workspace`; identity files are `IDENTITY.md` and `SOUL.md`. The slider sidecar is `data/personality-sliders.json`.

After rebuilding, restart `nila-edge` to regenerate the served index. Restart `nila-start` for pairing code changes and `nila` for backend changes during an idle period. The backend unit tracks wake and sleep as a oneshot. Check HTTP health separately. To withdraw access, remove this Serve mapping with `sudo tailscale serve --https=443 off` and disable the units with `sudo systemctl disable --now nila-catalog.timer nila-start nila-edge nila`. This retains local data.
