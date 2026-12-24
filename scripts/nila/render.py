"""Render system units as the intended unprivileged service account."""
import getpass
import os
from pathlib import Path
import re
import shutil
import sys

home = Path.home()
repo = Path(__file__).resolve().parents[2]
state = home / ".local/lib/nila"
out = Path(sys.argv[1])
if os.getuid() == 0:
    sys.exit("Run as the service user")
values = {
    "HOME": str(home),
    "USER": getpass.getuser(),
    "REPO": str(repo),
    "DIR": str(state),
    "NGINX": shutil.which("nginx") or "",
    "PATH": f"{home}/.bun/bin:{home}/.local/bin:{Path(shutil.which('node') or '').parent}:/usr/bin:/bin",
}
if not shutil.which("node") or not all(
    re.fullmatch(r"[a-zA-Z0-9_.:/-]+", value) for value in values.values()
):
    sys.exit("Check node, nginx and paths")
out.mkdir(parents=True, exist_ok=True)
for template in (repo / "scripts/nila/systemd").iterdir():
    unit = template.read_text()
    for key, value in values.items():
        unit = unit.replace(f"@{key}@", value)
    (out / template.name).write_text(unit)
