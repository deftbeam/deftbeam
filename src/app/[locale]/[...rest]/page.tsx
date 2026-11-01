import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

// Any address that matches no page renders not-found.tsx inside the layout, in the visitor's
// language (the proxy sends unknown addresses here).

// Nothing here can render, so Next.js's dev check of instant navigation logged an error on every
// unknown address.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return { title: t("title") };
}

export default function CatchAll() {
  notFound();
}
