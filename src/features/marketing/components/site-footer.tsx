import { getTranslations } from "next-intl/server";

import { BrandMark } from "@/components/brand-mark";
import { ContactDialog } from "@/components/contact-dialog";
import { site } from "@/config/site";
import { footerLinks, marketingLinks } from "@/features/site-extensions";
import { Link } from "@/i18n/navigation";

const LINKS = [
  { href: "/pricing", label: "pricing" },
  { href: "/terms", label: "terms" },
  { href: "/privacy", label: "privacy" },
] as const;

export async function SiteFooter() {
  const [t, added] = await Promise.all([
    getTranslations("marketing.footer"),
    Promise.all([...marketingLinks, ...footerLinks].map((link) => link())),
  ]);
  return (
    <footer className="border-t bg-muted/20">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2.5">
          <BrandMark className="size-6 rounded-md" />
          <p>© {site.company}</p>
        </div>
        <nav aria-label={t("label")} className="flex flex-wrap gap-x-6 gap-y-2">
          {[...LINKS.map((link) => ({ href: link.href, label: t(link.label) })), ...added].map(
            (link) => (
              <Link
                key={link.href}
                href={link.href}
                className="transition-colors hover:text-foreground"
              >
                {link.label}
              </Link>
            ),
          )}
          <ContactDialog
            render={
              <button
                type="button"
                className="cursor-pointer transition-colors hover:text-foreground"
              />
            }
          >
            {t("contact")}
          </ContactDialog>
        </nav>
      </div>
    </footer>
  );
}
