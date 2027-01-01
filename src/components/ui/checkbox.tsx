"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

function Checkbox({
  className,
  indeterminate,
  ...props
}: Omit<CheckboxPrimitive.Root.Props, "inputRef">) {
  // React resets a form after its action, which sets the hidden input back to how it first was
  // while the box still shows the person's choice: the next submit would send the old one. Making
  // the current choice the input's default, just before a reset, keeps the two the same.
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = inputRef.current;
    const form = input?.form;
    if (!form) return;
    const keepChoice = () => {
      input.defaultChecked = input.checked;
    };
    form.addEventListener("reset", keepChoice);
    return () => form.removeEventListener("reset", keepChoice);
  }, []);

  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      indeterminate={indeterminate}
      className={cn(
        "peer flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-input bg-background text-primary-foreground shadow-xs transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-indeterminate:border-primary data-indeterminate:bg-primary dark:bg-input/30 dark:data-indeterminate:bg-primary data-checked:border-primary data-checked:bg-primary dark:data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
      inputRef={inputRef}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current"
      >
        {indeterminate ? (
          <MinusIcon className="size-3 stroke-[2.5]" aria-hidden />
        ) : (
          <CheckIcon className="size-3.5 stroke-[2.5]" aria-hidden />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
