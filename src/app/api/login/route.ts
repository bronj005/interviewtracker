import { NextResponse } from "next/server";
import { AUTH_COOKIE, AUTH_MAX_AGE_SECONDS, authToken, getAppPassword, safeEqual, safeNextPath } from "@/lib/auth";

/** Plain HTML form POST (works without JavaScript): sets the auth cookie and redirects back. */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const next = safeNextPath(form?.get("next"));
  const password = getAppPassword();

  if (!password) return NextResponse.redirect(new URL(next, request.url), 303);

  const given = form?.get("password");
  const [expected, actual] = await Promise.all([
    authToken(password),
    authToken(typeof given === "string" ? given : ""),
  ]);

  if (!safeEqual(expected, actual)) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    const back = new URL("/login", request.url);
    back.searchParams.set("error", "1");
    if (next !== "/") back.searchParams.set("next", next);
    return NextResponse.redirect(back, 303);
  }

  const response = NextResponse.redirect(new URL(next, request.url), 303);
  response.cookies.set(AUTH_COOKIE, expected, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: AUTH_MAX_AGE_SECONDS,
  });
  return response;
}
