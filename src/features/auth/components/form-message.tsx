import { CircleAlertIcon, MailCheckIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";

// One line of feedback above a form: an error, or a "check your inbox" style notice.
export function FormMessage({
  tone,
  children,
}: {
  tone: "error" | "success";
  children: React.ReactNode;
}) {
  return (
    <Alert
      variant={tone === "error" ? "destructive" : "default"}
      role={tone === "error" ? "alert" : "status"}
    >
      {tone === "error" ? <CircleAlertIcon /> : <MailCheckIcon />}
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
