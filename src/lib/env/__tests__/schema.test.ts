import { describe, expect, it, vi } from "vitest";

import { site } from "../../../config/site";
import { parseEnv, withVercelAddress } from "../schema";

const valid = {
  DATABASE_URL: "postgres://deftbeam:deftbeam@localhost:5432/deftbeam",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "a".repeat(32),
};

describe("parseEnv", () => {
  // Modules' variables and defaults (src/lib/env/schema.ts, ENV_MODULES) are tested with them.
  it("accepts a minimal environment and applies defaults", () => {
    expect(parseEnv(valid)).toMatchObject({
      ...valid,
      NODE_ENV: "development",
      EMAIL_TRANSPORT: "outbox",
      BILLING_PROVIDER: "local",
      JOBS_RUNNER: "app",
    });
  });

  it("sends email in the product's name unless EMAIL_FROM is set", async () => {
    // Rebranding src/config/site.ts renames the sender too; an empty line in .env counts as unset.
    vi.resetModules();
    vi.doMock("../../../config/site", () => ({ site: { ...site, name: "Acme" } }));
    try {
      const rebranded = await import("../schema");
      expect(rebranded.parseEnv(valid).EMAIL_FROM).toBe("Acme <noreply@example.com>");
      expect(rebranded.parseEnv({ ...valid, EMAIL_FROM: "" }).EMAIL_FROM).toBe(
        "Acme <noreply@example.com>",
      );
      expect(rebranded.parseEnv({ ...valid, EMAIL_FROM: "Me <hi@me.dev>" }).EMAIL_FROM).toBe(
        "Me <hi@me.dev>",
      );
    } finally {
      vi.doUnmock("../../../config/site");
      vi.resetModules();
    }
  });

  it("leaves Stripe Tax off unless it's turned on", () => {
    expect(parseEnv(valid).STRIPE_TAX).toBe(false);
    expect(parseEnv({ ...valid, STRIPE_TAX: "true" }).STRIPE_TAX).toBe(true);
    expect(() => parseEnv({ ...valid, STRIPE_TAX: "maybe" })).toThrow(/STRIPE_TAX/);
  });

  it("requires a cron secret when the cron route processes jobs", () => {
    expect(() => parseEnv({ ...valid, JOBS_RUNNER: "cron" })).toThrow(/CRON_SECRET/);
    expect(() => parseEnv({ ...valid, JOBS_RUNNER: "cron", CRON_SECRET: "short" })).toThrow(
      /CRON_SECRET/,
    );
    const secret = "c".repeat(32);
    expect(parseEnv({ ...valid, JOBS_RUNNER: "cron", CRON_SECRET: secret })).toMatchObject({
      JOBS_RUNNER: "cron",
    });
  });

  it("refuses a long-running job runner on Vercel", () => {
    expect(() => parseEnv({ ...valid, VERCEL: "1" })).toThrow(/JOBS_RUNNER/);
    expect(
      parseEnv({ ...valid, VERCEL: "1", JOBS_RUNNER: "cron", CRON_SECRET: "c".repeat(32) }),
    ).toMatchObject({ JOBS_RUNNER: "cron" });
  });

  it("refuses the local billing provider on a real domain", () => {
    expect(() => parseEnv({ ...valid, NEXT_PUBLIC_APP_URL: "https://app.example.com" })).toThrow(
      /BILLING_PROVIDER/,
    );
    expect(parseEnv({ ...valid, NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3000" })).toMatchObject({
      BILLING_PROVIDER: "local",
    });
  });

  it("runs without billing on a real domain, with no payment settings", () => {
    // Only billing is checked here: modules may have rules of their own for a real domain.
    const deployed = { ...valid, NEXT_PUBLIC_APP_URL: "https://app.example.com" };
    expect(() => parseEnv({ ...deployed, BILLING_PROVIDER: "none" })).not.toThrow(
      /BILLING_PROVIDER/,
    );
    expect(parseEnv({ ...valid, BILLING_PROVIDER: "none" })).toMatchObject({
      BILLING_PROVIDER: "none",
    });
    expect(() => parseEnv({ ...valid, BILLING_PROVIDER: "paypal" })).toThrow(/BILLING_PROVIDER/);
  });

  describe("withVercelAddress", () => {
    const vercel = { VERCEL: "1", VERCEL_PROJECT_PRODUCTION_URL: "my-app.vercel.app" };

    it("uses the project's production address until NEXT_PUBLIC_APP_URL is set", () => {
      expect(withVercelAddress(vercel).NEXT_PUBLIC_APP_URL).toBe("https://my-app.vercel.app");
    });

    it("keeps an address that is set", () => {
      const source = { ...vercel, NEXT_PUBLIC_APP_URL: "https://app.example.com" };
      expect(withVercelAddress(source).NEXT_PUBLIC_APP_URL).toBe("https://app.example.com");
    });

    it("does nothing elsewhere", () => {
      const { VERCEL_PROJECT_PRODUCTION_URL } = vercel;
      expect(
        withVercelAddress({ VERCEL_PROJECT_PRODUCTION_URL }).NEXT_PUBLIC_APP_URL,
      ).toBeUndefined();
    });

    it("is applied by parseEnv", () => {
      const unset = {
        DATABASE_URL: valid.DATABASE_URL,
        BETTER_AUTH_SECRET: valid.BETTER_AUTH_SECRET,
      };
      expect(() =>
        parseEnv({ ...unset, ...vercel, JOBS_RUNNER: "cron", CRON_SECRET: "c".repeat(32) }),
      ).not.toThrow(/NEXT_PUBLIC_APP_URL/);
      expect(() => parseEnv(unset)).toThrow(/NEXT_PUBLIC_APP_URL/);
    });
  });

  it("keeps the public demo off unless asked, and needs its button's link when on", () => {
    expect(parseEnv(valid)).toMatchObject({ DEMO_MODE: false, DEMO_CTA: "github" });
    expect(() => parseEnv({ ...valid, DEMO_MODE: "true" })).toThrow(/DEMO_CTA_URL/);
    expect(
      parseEnv({ ...valid, DEMO_MODE: "true", DEMO_CTA_URL: "https://example.com/buy" }),
    ).toMatchObject({ DEMO_MODE: true });
    expect(() => parseEnv({ ...valid, DEMO_MODE: "maybe" })).toThrow(/DEMO_MODE/);
  });

  it("refuses sales prices for plans that aren't sold by sales", () => {
    expect(() => parseEnv({ ...valid, STRIPE_SALES_PRICES: "price_1=pro" })).toThrow(
      /STRIPE_SALES_PRICES/,
    );
  });

  it("accepts the postgresql:// scheme", () => {
    const env = parseEnv({ ...valid, DATABASE_URL: "postgresql://u:p@db:5432/app" });
    expect(env.DATABASE_URL).toBe("postgresql://u:p@db:5432/app");
  });

  it("ignores variables it does not declare", () => {
    expect(parseEnv({ ...valid, PATH: "/usr/bin" })).not.toHaveProperty("PATH");
  });

  it("reports every missing variable in one error", () => {
    expect(() => parseEnv({})).toThrow(
      /DATABASE_URL[\s\S]*NEXT_PUBLIC_APP_URL[\s\S]*BETTER_AUTH_SECRET/,
    );
  });

  it("puts each variable's name before its problem, and says where to set it", () => {
    expect(() => parseEnv({ ...valid, EMAIL_TRANSPORT: "resend" })).toThrow(
      /^✖ RESEND_API_KEY: is required when EMAIL_TRANSPORT=resend\n.*\.env/m,
    );
  });

  it("treats empty strings as missing", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: "" })).toThrow(/DATABASE_URL/);
  });

  it("rejects a non-postgres database URL", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: "mysql://u:p@localhost/app" })).toThrow(
      /postgres/,
    );
  });

  it("rejects an invalid NODE_ENV", () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: "staging" })).toThrow(/NODE_ENV/);
  });

  it("rejects a short auth secret", () => {
    expect(() => parseEnv({ ...valid, BETTER_AUTH_SECRET: "too-short" })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
  });

  it("requires both halves of an OAuth provider", () => {
    expect(() => parseEnv({ ...valid, GITHUB_CLIENT_ID: "id" })).toThrow(/GITHUB_CLIENT_SECRET/);
    expect(() => parseEnv({ ...valid, GOOGLE_CLIENT_SECRET: "secret" })).toThrow(
      /GOOGLE_CLIENT_ID/,
    );
    expect(parseEnv({ ...valid, GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "s" })).toMatchObject(
      { GITHUB_CLIENT_ID: "id" },
    );
  });

  it("requires both Turnstile keys for bot protection, and leaves it off by default", () => {
    expect(parseEnv(valid)).toMatchObject({ CAPTCHA_PROVIDER: "none" });
    expect(() => parseEnv({ ...valid, CAPTCHA_PROVIDER: "turnstile" })).toThrow(
      /TURNSTILE_SITE_KEY[\s\S]*TURNSTILE_SECRET_KEY/,
    );
    expect(() =>
      parseEnv({ ...valid, CAPTCHA_PROVIDER: "turnstile", TURNSTILE_SITE_KEY: "site" }),
    ).toThrow(/TURNSTILE_SECRET_KEY/);
    expect(() => parseEnv({ ...valid, CAPTCHA_PROVIDER: "hcaptcha" })).toThrow(/CAPTCHA_PROVIDER/);
    expect(
      parseEnv({
        ...valid,
        CAPTCHA_PROVIDER: "turnstile",
        TURNSTILE_SITE_KEY: "site",
        TURNSTILE_SECRET_KEY: "secret",
      }),
    ).toMatchObject({ CAPTCHA_PROVIDER: "turnstile" });
  });

  it("requires a Resend key when sending through Resend", () => {
    expect(() => parseEnv({ ...valid, EMAIL_TRANSPORT: "resend" })).toThrow(/RESEND_API_KEY/);
    expect(
      parseEnv({ ...valid, EMAIL_TRANSPORT: "resend", RESEND_API_KEY: "re_test" }),
    ).toMatchObject({ EMAIL_TRANSPORT: "resend" });
  });

  describe("SMTP", () => {
    const smtp = {
      ...valid,
      EMAIL_TRANSPORT: "smtp",
      SMTP_HOST: "smtp.qq.com",
      SMTP_USER: "12345@qq.com",
      SMTP_PASSWORD: "authorization-code",
    };

    it("requires a host, user and password for a password login", () => {
      expect(parseEnv(smtp)).toMatchObject({ EMAIL_TRANSPORT: "smtp", SMTP_HOST: "smtp.qq.com" });
      expect(() => parseEnv({ ...valid, EMAIL_TRANSPORT: "smtp" })).toThrow(
        /SMTP_HOST[\s\S]*SMTP_USER[\s\S]*SMTP_PASSWORD/,
      );
      expect(() => parseEnv({ ...smtp, SMTP_PASSWORD: "" })).toThrow(/SMTP_PASSWORD/);
    });

    it("requires the client and refresh token for an OAuth2 login", () => {
      const oauth = {
        ...valid,
        EMAIL_TRANSPORT: "smtp",
        SMTP_HOST: "smtp.gmail.com",
        SMTP_AUTH: "oauth2",
        SMTP_USER: "me@gmail.com",
      };
      expect(() => parseEnv(oauth)).toThrow(
        /SMTP_OAUTH_CLIENT_ID[\s\S]*SMTP_OAUTH_CLIENT_SECRET[\s\S]*SMTP_OAUTH_REFRESH_TOKEN/,
      );
      expect(
        parseEnv({
          ...oauth,
          SMTP_OAUTH_CLIENT_ID: "id",
          SMTP_OAUTH_CLIENT_SECRET: "secret",
          SMTP_OAUTH_REFRESH_TOKEN: "refresh",
        }),
      ).toMatchObject({ SMTP_AUTH: "oauth2" });
    });

    it("accepts SMTP_SERVICE in place of SMTP_HOST, and rejects unknown services", () => {
      const withoutHost = { ...smtp, SMTP_HOST: undefined };
      expect(parseEnv({ ...withoutHost, SMTP_SERVICE: "qq" })).toMatchObject({
        SMTP_SERVICE: "qq",
      });
      expect(() => parseEnv(withoutHost)).toThrow(/SMTP_HOST: .*SMTP_SERVICE/);
      expect(() => parseEnv({ ...withoutHost, SMTP_SERVICE: "no-such-mail" })).toThrow(
        /SMTP_SERVICE/,
      );
    });

    it("needs only a host without a login", () => {
      expect(
        parseEnv({
          ...valid,
          EMAIL_TRANSPORT: "smtp",
          SMTP_HOST: "relay.internal",
          SMTP_AUTH: "none",
        }),
      ).toMatchObject({ SMTP_AUTH: "none" });
    });

    it("reads the port as a number and rejects invalid ones", () => {
      expect(parseEnv({ ...smtp, SMTP_PORT: "465" })).toMatchObject({ SMTP_PORT: 465 });
      expect(() => parseEnv({ ...smtp, SMTP_PORT: "70000" })).toThrow(/SMTP_PORT/);
      expect(() => parseEnv({ ...smtp, SMTP_PORT: "smtp" })).toThrow(/SMTP_PORT/);
    });

    it("accepts only an https token endpoint", () => {
      expect(() =>
        parseEnv({ ...smtp, SMTP_OAUTH_TOKEN_URL: "http://login.example.com/token" }),
      ).toThrow(/SMTP_OAUTH_TOKEN_URL/);
    });
  });
});
