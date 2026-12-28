/**
 * Simple shared-password lock. Set APP_PASSWORD in the environment to turn it on;
 * without it the app stays open (handy for local development).
 *
 * The cookie holds a SHA-256 of the password, never the password itself, so changing
 * APP_PASSWORD signs every device out. Works in both the Edge (middleware) and Node runtimes.
 */

export const AUTH_COOKIE = "it_auth";
export const AUTH_MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // browsers cap cookies at ~400 days

export function getAppPassword(): string | undefined {
  return process.env.APP_PASSWORD?.trim().replace(/^["']+|["']+$/g, "") || undefined;
}

export async function authToken(password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`interview-tracker:v1:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Same-length strings compared without an early exit. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Only allow redirects back into this site (blocks "//evil.com" style values). */
export function safeNextPath(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : "/";
}
