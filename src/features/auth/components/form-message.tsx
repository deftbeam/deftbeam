import { CircleAlertIcon, CircleCheckIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";

const TONES = {
  error: { variant: "destructive", Icon: CircleAlertIcon },
  warning: { variant: "warning", Icon: TriangleAlertIcon },
  success: { variant: "success", Icon: CircleCheckIcon },
  info: { variant: "info", Icon: InfoIcon },
} as const;

/**
 * One line of feedback above or in a form, colored by its tone: `error` (it failed), `warning`
 * (it needs attention), `success` (it's done, or check your inbox) and `info` (in progress, or
 * something to know). Errors are announced at once; the others politely.
 */
export function FormMessage({
  tone,
  children,
}: {
  tone: keyof typeof TONES;
  children: React.ReactNode;
}) {
  const { variant, Icon } = TONES[tone];
  return (
    <Alert variant={variant} role={tone === "error" ? "alert" : "status"}>
      <Icon />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
