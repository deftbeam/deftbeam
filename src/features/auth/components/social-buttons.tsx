"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/client";
import type { SocialButton } from "@/lib/auth/providers";

export function SocialButtons({
  providers,
  callbackUrl,
  onError,
}: {
  providers: SocialButton[];
  callbackUrl: string;
  onError: (message: string) => void;
}) {
  const t = useTranslations("auth");
  const [pending, setPending] = useState<string | null>(null);
  if (providers.length === 0) return null;

  async function signIn({ id, label }: SocialButton) {
    setPending(id);
    // On success the browser leaves for the provider, so only the error path returns here.
    const { error } = await authClient.signIn.social({ provider: id, callbackURL: callbackUrl });
    if (error) {
      onError(error.message || t("continueWithFailed", { provider: label }));
      setPending(null);
    }
  }

  return (
    <div className="grid gap-2">
      {providers.map((provider) => (
        <Button
          key={provider.id}
          type="button"
          variant="outline"
          size="lg"
          disabled={pending !== null}
          onClick={() => signIn(provider)}
        >
          {pending === provider.id && <Spinner />}
          {t("continueWith", { provider: provider.label })}
        </Button>
      ))}
    </div>
  );
}
