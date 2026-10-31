import { ChevronDownIcon } from "lucide-react";

// Native <details> elements: accessible and keyboard-friendly with no JavaScript.
export function Faq({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <div className="divide-y rounded-xl border">
      {items.map((item) => (
        <details key={item.question} className="group px-5 py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
            {item.question}
            <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <p className="mt-3 text-sm text-muted-foreground">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
