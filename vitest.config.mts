import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    // Unit tests live in a __tests__/ folder beside the code they test. Browser flows live in
    // e2e/ (Playwright).
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.{ts,mts}"],
    // Node: the tests are logic, and setting up a browser-like document for each file was over 90%
    // of their time. A test that renders components opts in with `// @vitest-environment jsdom` on
    // its first line.
    environment: "node",
    // next-intl imports `next/navigation` without a file extension, which only bundlers resolve;
    // processing it through Vite makes that work in tests.
    server: { deps: { inline: ["next-intl"] } },
  },
});
