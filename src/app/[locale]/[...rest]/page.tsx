import { notFound } from "next/navigation";

// Any address that matches no page renders not-found.tsx inside the layout, in the visitor's
// language (the proxy sends unknown addresses here).
export default function CatchAll() {
  notFound();
}
