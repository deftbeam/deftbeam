/** What a module's e2e tests need: servers besides the app, and variables for the app. */
export type TestModule = {
  servers?: { command: string; url: string }[];
  appEnv?: Record<string, string>;
};

export const testModules: TestModule[] = [];
