"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

// Toggles the `dark` class on <html>, which switches every design token in globals.css.
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
