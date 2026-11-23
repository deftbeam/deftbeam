"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect } from "react";

import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage } from "@/features/auth/components/form-message";
import {
  NOTIFICATION_TYPE_IDS,
  NOTIFICATION_TYPES,
  type Channels,
  type NotificationType,
} from "@/lib/notifications/types";

import { savePreferences, type PreferencesState } from "../actions";

const CHANNELS = ["inApp", "email"] as const;

// One row per notification type with a checkbox per channel. Essential types show their
// channels ticked and disabled; the action ignores them.
export function NotificationPreferences({
  preferences,
}: {
  preferences: Record<NotificationType, Channels>;
}) {
  const t = useTranslations("notifications");
  const [state, formAction, pending] = useActionState(savePreferences, {
    status: "idle",
  } as PreferencesState);

  // Each save that comes back saved says so briefly (a new state object every time).
  useEffect(() => {
    if (state.status === "saved") toast.success(t("preferences.saved"));
  }, [state, t]);

  return (
    <form action={formAction} className="grid gap-4">
      {state.status === "error" && (
        <FormMessage tone="error">{t("preferences.failed")}</FormMessage>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="pb-2 font-normal">{t("preferences.type")}</th>
            {CHANNELS.map((channel) => (
              <th key={channel} className="w-24 pb-2 text-center font-normal">
                {t(`preferences.${channel}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {NOTIFICATION_TYPE_IDS.map((type) => {
            const essential: boolean = NOTIFICATION_TYPES[type].essential;
            const label = t(`types.${type}.label`);
            return (
              <tr key={type} className="border-t">
                <th scope="row" className="py-2 text-left font-normal">
                  {label}
                  {essential && (
                    <span className="block text-xs text-muted-foreground">
                      {t("preferences.essential")}
                    </span>
                  )}
                </th>
                {CHANNELS.map((channel) => (
                  <td key={channel} className="py-2 text-center">
                    <input
                      type="checkbox"
                      name={`${type}.${channel}`}
                      aria-label={`${label}: ${t(`preferences.${channel}`)}`}
                      defaultChecked={preferences[type][channel]}
                      disabled={essential}
                      className="size-4 accent-primary"
                    />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending && <Spinner />}
        {t("preferences.save")}
      </Button>
    </form>
  );
}
