import { createHash, randomBytes } from "node:crypto";

const cookieName = "kanban_session";
const lifetime = 365 * 24 * 60 * 60;

export function newToken() {
  return randomBytes(32).toString("base64url");
}

export function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function readToken(header: string | undefined) {
  const matches = header
    ?.split(";")
    .map((pair) => pair.trim())
    .filter((pair) => pair.startsWith(`${cookieName}=`));

  if (matches?.length !== 1) return undefined;
  const token = matches[0].slice(cookieName.length + 1);
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}

export function sessionCookie(token: string, secure: boolean) {
  const maxAge = token ? lifetime : 0;
  return `${cookieName}=${token}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}
