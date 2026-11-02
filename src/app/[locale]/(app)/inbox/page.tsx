import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/page-skeleton";
import { DemoInbox } from "@/features/demo/components/demo-inbox";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("demo.inbox");
  return { title: t("metaTitle") };
}

// The public demo's inbox (DEMO_MODE, docs/demo.md): a 404 everywhere else. The page's content
// reads the session and data, so it streams in behind a placeholder.
export default function InboxPage({ searchParams }: PageProps<"/[locale]/inbox">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Inbox searchParams={searchParams} />
    </Suspense>
  );
}

async function Inbox({ searchParams }: Pick<PageProps<"/[locale]/inbox">, "searchParams">) {
  const { email } = await searchParams;
  return <DemoInbox selectedId={typeof email === "string" ? email : undefined} />;
}
