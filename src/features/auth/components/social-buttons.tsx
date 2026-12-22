"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/client";
import type { SocialButton } from "@/lib/auth/providers";

import { useAuthErrorText } from "../error-text";
import { providerIcon } from "./provider-icons";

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
  const errorText = useAuthErrorText();
  const [pending, setPending] = useState<string | null>(null);
  if (providers.length === 0) return null;

  async function signIn({ id, label }: SocialButton) {
    setPending(id);
    // On success the browser leaves for the provider, so only the error path returns here.
    const { error } = await authClient.signIn.social({ provider: id, callbackURL: callbackUrl });
    if (error) {
      onError(errorText(error, t("continueWithFailed", { provider: label })));
      setPending(null);
    }
  }

  return (
    <div className="grid gap-2">
      {providers.map((provider) => {
        const Icon = providerIcon(provider.id);
        return (
          <Button
            key={provider.id}
            type="button"
            variant="outline"
            size="lg"
            disabled={pending !== null}
            onClick={() => signIn(provider)}
          >
            {/* The spinner takes the mark's place while the provider opens. */}
            {pending === provider.id ? <Spinner /> : <Icon className="size-4" />}
            {t("continueWith", { provider: provider.label })}
          </Button>
        );
      })}
    </div>
  );
}
