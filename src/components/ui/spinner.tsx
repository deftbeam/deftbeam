import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { useTranslations } from "next-intl";

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  // Announced by screen readers, so it's in the visitor's language like any other text.
  const t = useTranslations("common");
  return (
    <Loader2Icon
      data-slot="spinner"
      role="status"
      aria-label={t("loading")}
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  );
}

export { Spinner };
