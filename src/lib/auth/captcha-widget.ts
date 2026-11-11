import "server-only";

import { io } from "next/cache";

import { env } from "@/lib/env";

import { captchaWidget, type CaptchaWidget } from "./captcha";

/**
 * The bot check the sign-up, sign-in and password reset forms show (./captcha.ts). Call it inside
 * `<Suspense>`: it waits for the request, because a prerendered page would otherwise show the
 * build's setting rather than the running server's.
 */
export async function formCaptcha(): Promise<CaptchaWidget | null> {
  await io();
  return captchaWidget(env);
}
