"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect } from "react";

import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/components/ui/sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  const [state, formAction] = useActionState(savePreferences, {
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
      {/* Starts over when the saved choices change (an unsubscribe link in another tab), as the
          checkboxes keep state: saving would turn the old ones back on. */}
      <Table key={JSON.stringify(preferences)} aria-label={t("preferences.title")}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{t("preferences.type")}</TableHead>
            {CHANNELS.map((channel) => (
              <TableHead key={channel} className="w-24 text-center">
                {t(`preferences.${channel}`)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {NOTIFICATION_TYPE_IDS.map((type) => {
            const essential: boolean = NOTIFICATION_TYPES[type].essential;
            const label = t(`types.${type}.label`);
            return (
              <TableRow key={type}>
                <th scope="row" className="py-2.5 pr-2.5 text-left font-normal">
                  {label}
                  {essential && (
                    <span className="block text-xs text-muted-foreground">
                      {t("preferences.essential")}
                    </span>
                  )}
                </th>
                {CHANNELS.map((channel) => (
                  <TableCell
                    key={channel}
                    // Even padding, so the box is centered under its heading.
                    className="text-center not-last:[&:has([role=checkbox])]:pr-2.5"
                  >
                    <Checkbox
                      name={`${type}.${channel}`}
                      aria-label={`${label}: ${t(`preferences.${channel}`)}`}
                      defaultChecked={preferences[type][channel]}
                      disabled={essential}
                      className="mx-auto"
                    />
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <SubmitButton className="justify-self-start">{t("preferences.save")}</SubmitButton>
    </form>
  );
}
