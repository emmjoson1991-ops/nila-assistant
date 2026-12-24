import {
  closeSync,
  constants,
  fstatSync,
  openSync,
  readFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Codex owns and rotates this file. Never cache or import its refresh token.
export function currentCodexBearer(): string | null {
  if (process.env.NILA_CODEX_READ_THROUGH !== "1") {
    return null;
  }
  let fd;
  try {
    fd = openSync(
      join(homedir(), ".codex", "auth.json"),
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    const st = fstatSync(fd);
    if (
      !st.isFile() ||
      st.uid !== process.getuid?.() ||
      st.mode & 0o077 ||
      st.size > 65536
    ) {
      return null;
    }
    const token = JSON.parse(readFileSync(fd, "utf8")).tokens?.access_token;
    if (typeof token !== "string" || token.split(".").length !== 3) {
      return null;
    }
    const { exp } = JSON.parse(
      Buffer.from(token.split(".")[1]!, "base64url").toString(),
    );
    return Number.isFinite(exp) && exp * 1000 > Date.now() + 30000
      ? token
      : null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      closeSync(fd);
    }
  }
}
