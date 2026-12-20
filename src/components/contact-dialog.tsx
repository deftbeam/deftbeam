"use client";

import { CheckIcon, CopyIcon, MailIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactElement, type ReactNode } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { site } from "@/config/site";

/**
 * "Contact us" / "Contact sales": the support address, a button that copies it and one that opens
 * the visitor's email app. A bare `mailto:` link does nothing at all on a computer with no email
 * app set up (most Windows browsers), so it looked broken.
 *
 * `render` is the trigger's element (a plain `<button>` from a server component, a `Button` from a
 * client one); `subject` fills the email's subject.
 */
export function ContactDialog({
  render,
  subject,
  children,
}: {
  render: ReactElement;
  subject?: string;
  children: ReactNode;
}) {
  const t = useTranslations("common.contact");
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const mailto = `mailto:${site.supportEmail}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(site.supportEmail);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  return (
    // Nothing typed here to lose, so a click on the backdrop may close it.
    <Dialog
      open={open}
      disablePointerDismissal={false}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setCopied(null);
      }}
    >
      <DialogTrigger render={render}>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2 pl-3">
          <span
            title={site.supportEmail}
            className="min-w-0 flex-1 truncate font-mono text-sm select-all"
          >
            {site.supportEmail}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={copy}>
            {copied === "yes" ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
            {copied === "yes" ? t("copied") : t("copy")}
          </Button>
        </div>
        {/* Announced either way: a label changing under focus isn't read out by every screen reader. */}
        <p
          role="status"
          className={copied === "failed" ? "text-sm text-muted-foreground" : "sr-only"}
        >
          {copied === "failed"
            ? t("copyFailed", { email: site.supportEmail })
            : copied === "yes"
              ? t("copied")
              : ""}
        </p>
        <DialogFooter>
          <a href={mailto} className={buttonVariants()}>
            <MailIcon aria-hidden />
            {t("openMail")}
          </a>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
