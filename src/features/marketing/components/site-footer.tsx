import { getTranslations } from "next-intl/server";

import { site } from "@/config/site";
import { Link } from "@/i18n/navigation";

const LINKS = [
  { href: "/pricing", label: "pricing" },
  { href: "/terms", label: "terms" },
  { href: "/privacy", label: "privacy" },
] as const;

export async function SiteFooter() {
  const t = await getTranslations("marketing.footer");
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {site.company}</p>
        <nav aria-label={t("label")} className="flex flex-wrap gap-x-6 gap-y-2">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="hover:text-foreground">
              {t(link.label)}
            </Link>
          ))}
          <a href={`mailto:${site.supportEmail}`} className="hover:text-foreground">
            {t("contact")}
          </a>
        </nav>
      </div>
    </footer>
  );
}
