"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";
import { XIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { DialogSendingContext } from "@/components/dialog-sending";
import { Button } from "@/components/ui/button";

/** Whether the form in this dialog is being sent. */
const SendingContext = React.createContext(false);

// Every dialog here holds a form, so a stray click on the backdrop must not throw away what was
// typed: only the close button, Cancel or Escape close it. Pass `disablePointerDismissal={false}`
// for a dialog with nothing to lose. While the form's `SubmitButton` waits for its answer nothing
// closes it: closing wouldn't stop what's already on its way, and an error would go unseen.
function Dialog({
  disablePointerDismissal = true,
  onOpenChange,
  ...props
}: DialogPrimitive.Root.Props) {
  const [sending, setSending] = React.useState(false);
  return (
    <DialogSendingContext value={setSending}>
      <SendingContext value={sending}>
        <DialogPrimitive.Root
          data-slot="dialog"
          disablePointerDismissal={disablePointerDismissal}
          onOpenChange={(open, details) => {
            if (!open && sending) return details.cancel();
            onOpenChange?.(open, details);
          }}
          {...props}
        />
      </SendingContext>
    </DialogSendingContext>
  );
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The dialog's window, with a close button in its top corner (`showCloseButton={false}` for one
 * that must be answered). Escape closes it too; a click outside doesn't (see `Dialog`).
 */
function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & { showCloseButton?: boolean }) {
  const t = useTranslations("common");
  const sending = React.useContext(SendingContext);
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl bg-popover text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className,
        )}
        {...props}
      >
        {/* The scroll padding keeps a field reached with Shift+Tab out from under the header. */}
        <div
          data-slot="dialog-body"
          className="grid max-h-[calc(100svh-2rem)] scroll-pt-24 gap-4 overflow-y-auto p-4"
        >
          {children}
        </div>
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            disabled={sending}
            render={
              <Button variant="ghost" size="icon-sm" className="absolute top-3 right-3 z-20" />
            }
          >
            <XIcon />
            <span className="sr-only">{t("close")}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  // Pinned to the top of scrollable dialogs, with room on the right for the close button.
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "sticky -top-4 z-10 -mx-4 -mt-4 grid gap-1.5 bg-popover px-4 pt-4 pr-12 pb-2",
        className,
      )}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("font-heading text-base font-medium", className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

function DialogClose({
  className,
  variant = "outline",
  size = "default",
  disabled,
  ...props
}: DialogPrimitive.Close.Props & Pick<React.ComponentProps<typeof Button>, "variant" | "size">) {
  const sending = React.useContext(SendingContext);
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      disabled={disabled || sending}
      className={cn(className)}
      render={<Button variant={variant} size={size} />}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
