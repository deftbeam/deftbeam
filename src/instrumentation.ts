import type { Instrumentation } from "next";

// Runs once when a Next.js server starts, before it handles any request.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}

// Every error a server request didn't handle: pages, route handlers, Server Actions and the
// proxy. Next.js has logged it already; this hands it to the listeners in lib/errors/listeners.ts.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportRequestError } = await import("./instrumentation-node");
  await reportRequestError(error, request, context);
};
