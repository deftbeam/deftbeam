import { z } from "zod";

import { site } from "../../config/site";
import { analyticsEnv } from "../analytics/env";
import { parseSalesPrices } from "../billing/internal/price-ids";
import { smtpService } from "../email/smtp";
import { isLocalUrl, moduleShapes, type EnvModule } from "./module";
import { monitoringEnv } from "../monitoring/env";

const STRIPE_KEYS = [
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_PRICE_PRO_MONTHLY",
  "STRIPE_PRICE_PRO_YEARLY",
  "STRIPE_PRICE_BUSINESS_MONTHLY",
  "STRIPE_PRICE_BUSINESS_YEARLY",
] as const;

// Modules with variables of their own (their files say what each is for): their variables join the
// schema below (`moduleShapes()`), their checks run after the app's, and `Env` types them all.
const ENV_MODULES = [monitoringEnv, analyticsEnv] as const satisfies readonly EnvModule[];
// The same list where only what every module has is read, so an empty list type-checks too.
const MODULE_LIST: readonly EnvModule[] = ENV_MODULES;

const PAYMENT_PROVIDERS = [
  "stripe",
  ...MODULE_LIST.flatMap((entry) => entry.billingProviders ?? []),
];

// "local" is the test provider for localhost; "none" runs without billing, everyone on Free (a
// fresh deploy before payments are set up).
const BILLING_PROVIDERS = ["local", "none", ...PAYMENT_PROVIDERS];

/** A sales prices variable (parseSalesPrices in ./billing/internal/price-ids). Exported for env modules. */
export const salesPrices = z
  .string()
  .optional()
  .refine((value) => parseSalesPrices(value) !== null, {
    error: "must be price_id=plan pairs separated by commas, for plans in SALES_PLAN_IDS",
  });

// Every environment variable the app reads is declared here or in a module listed above, and only
// there. Add new variables to .env.example in the same change.
export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.url({
      protocol: /^postgres(ql)?$/,
      error: "must be a postgres:// or postgresql:// connection URL",
    }),
    NEXT_PUBLIC_APP_URL: z.url({
      protocol: /^https?$/,
      error: "must be the app's public http(s) URL, e.g. http://localhost:3000",
    }),

    // Auth
    BETTER_AUTH_SECRET: z
      .string({ error: "is required; generate one with `openssl rand -base64 32`" })
      .min(32, "must be at least 32 characters; generate one with `openssl rand -base64 32`"),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GITHUB_CLIENT_ID: z.string().optional(),
    GITHUB_CLIENT_SECRET: z.string().optional(),
    // Bot protection on sign-up, sign-in, magic links and password resets (docs/auth.md): `none`
    // or `turnstile` (Cloudflare Turnstile, with the site key and secret of a widget).
    CAPTCHA_PROVIDER: z.enum(["none", "turnstile"]).default("none"),
    TURNSTILE_SITE_KEY: z.string().optional(),
    TURNSTILE_SECRET_KEY: z.string().optional(),

    // Email
    EMAIL_TRANSPORT: z.enum(["outbox", "smtp", "resend"]).default("outbox"),
    // Unset, the sender follows the product's name in src/config/site.ts, so rebranding there
    // renames it too; the address still has to be one your provider sends from.
    EMAIL_FROM: z.string().default(`${site.name} <noreply@example.com>`),
    RESEND_API_KEY: z.string().optional(),
    SMTP_SERVICE: z.string().optional(),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce
      .number({ error: "must be a port number, e.g. 465 or 587" })
      .int()
      .min(1)
      .max(65535)
      .optional(),
    SMTP_SECURITY: z.enum(["tls", "starttls"]).optional(),
    SMTP_AUTH: z.enum(["password", "oauth2", "none"]).optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_OAUTH_CLIENT_ID: z.string().optional(),
    SMTP_OAUTH_CLIENT_SECRET: z.string().optional(),
    SMTP_OAUTH_REFRESH_TOKEN: z.string().optional(),
    SMTP_OAUTH_TOKEN_URL: z
      .url({ protocol: /^https$/, error: "must be an https:// URL" })
      .optional(),
    SMTP_OAUTH_SCOPE: z.string().optional(),

    // Billing
    BILLING_PROVIDER: z
      .string()
      .default("local")
      .refine((value) => BILLING_PROVIDERS.includes(value), {
        error: `must be one of ${BILLING_PROVIDERS.join(", ")}`,
      }),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    STRIPE_PRICE_PRO_MONTHLY: z.string().optional(),
    STRIPE_PRICE_PRO_YEARLY: z.string().optional(),
    STRIPE_PRICE_BUSINESS_MONTHLY: z.string().optional(),
    STRIPE_PRICE_BUSINESS_YEARLY: z.string().optional(),
    STRIPE_SALES_PRICES: salesPrices,
    // The customer portal configuration `pnpm billing:setup` creates (bpc_...): no plan
    // switching, which the app does itself. Unset, portals open with the account's default one.
    STRIPE_PORTAL_CONFIGURATION: z.string().optional(),
    // Stripe Tax at checkout: tax calculated from the customer's billing address, which is then
    // required, and a field for a business tax ID (VAT number) on their invoices. Turn on Stripe
    // Tax in the Dashboard first (docs/billing.md, "Taxes with Stripe").
    STRIPE_TAX: z.stringbool({ error: "must be true or false" }).default(false),

    // Public demo (docs/demo.md): each visitor gets a private sandbox with sample data, deleted
    // after a day. Off unless set; a product built from the kit never needs it.
    DEMO_MODE: z.stringbool({ error: "must be true or false" }).default(false),
    DEMO_CTA_URL: z.url({ protocol: /^https?$/, error: "must be an http(s) URL" }).optional(),
    DEMO_CTA: z.enum(["github", "buy"]).default("github"),

    // Background jobs
    JOBS_RUNNER: z.enum(["app", "worker", "cron"]).default("app"),
    CRON_SECRET: z.string().min(16, "must be at least 16 characters").optional(),
    // Set by Vercel on its builds and functions. The production address stands in for
    // NEXT_PUBLIC_APP_URL until that's set (parseEnv below).
    VERCEL: z.string().optional(),
    VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
    // A direct (unpooled) connection for migrations only (scripts/migrate.mjs); Neon's Vercel
    // integration sets it.
    DATABASE_URL_UNPOOLED: z
      .url({ protocol: /^postgres(ql)?$/, error: "must be a postgres:// connection URL" })
      .optional(),

    ...moduleShapes(ENV_MODULES),
  })
  .superRefine((env, ctx) => {
    if (env.JOBS_RUNNER === "cron" && !env.CRON_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["CRON_SECRET"],
        message: "is required when JOBS_RUNNER=cron; generate one with `openssl rand -base64 32`",
      });
    }
    // Serverless functions stop between requests, so nothing there could keep processing jobs.
    if (env.VERCEL && env.JOBS_RUNNER !== "cron") {
      ctx.addIssue({
        code: "custom",
        path: ["JOBS_RUNNER"],
        message: "must be 'cron' on Vercel, with CRON_SECRET set (docs/deployment.md)",
      });
    }
    if (env.BILLING_PROVIDER === "local" && !isLocalUrl(env.NEXT_PUBLIC_APP_URL)) {
      // The local provider lets anyone "pay" with one click. It must never run on a real
      // domain, so a deployed app can't end up on it by forgetting to set BILLING_PROVIDER.
      ctx.addIssue({
        code: "custom",
        path: ["BILLING_PROVIDER"],
        message: `is 'local', which only works on localhost; set BILLING_PROVIDER=${PAYMENT_PROVIDERS.join(" or ")}, or none to run without billing`,
      });
    }
    if (env.DEMO_MODE && !env.DEMO_CTA_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["DEMO_CTA_URL"],
        message: "is required when DEMO_MODE=true: where the demo's banner button leads",
      });
    }
    if (env.BILLING_PROVIDER === "stripe") {
      for (const key of STRIPE_KEYS) {
        if (!env[key]) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: key.startsWith("STRIPE_PRICE_")
              ? "is required when BILLING_PROVIDER=stripe; `pnpm billing:setup` creates the prices and prints their IDs"
              : "is required when BILLING_PROVIDER=stripe",
          });
        }
      }
    }
    // A half-configured OAuth provider fails at sign-in time with an opaque error, so
    // require both halves or neither.
    for (const provider of ["GOOGLE", "GITHUB"] as const) {
      const id = env[`${provider}_CLIENT_ID`];
      const secret = env[`${provider}_CLIENT_SECRET`];
      if (Boolean(id) !== Boolean(secret)) {
        ctx.addIssue({
          code: "custom",
          path: [id ? `${provider}_CLIENT_SECRET` : `${provider}_CLIENT_ID`],
          message: `set both ${provider}_CLIENT_ID and ${provider}_CLIENT_SECRET, or neither`,
        });
      }
    }
    if (env.CAPTCHA_PROVIDER === "turnstile") {
      for (const key of ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message:
              "is required when CAPTCHA_PROVIDER=turnstile; copy it from the widget in Cloudflare's dashboard",
          });
        }
      }
    }
    if (env.EMAIL_TRANSPORT === "resend" && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "is required when EMAIL_TRANSPORT=resend",
      });
    }
    if (env.EMAIL_TRANSPORT === "smtp") {
      const auth = env.SMTP_AUTH ?? "password";
      if (env.SMTP_SERVICE && !smtpService(env.SMTP_SERVICE)) {
        ctx.addIssue({
          code: "custom",
          path: ["SMTP_SERVICE"],
          message: `"${env.SMTP_SERVICE}" is not a known provider; set SMTP_HOST instead (docs/email.md)`,
        });
      } else if (!env.SMTP_SERVICE && !env.SMTP_HOST) {
        ctx.addIssue({
          code: "custom",
          path: ["SMTP_HOST"],
          message: "is required when EMAIL_TRANSPORT=smtp, unless SMTP_SERVICE names the provider",
        });
      }
      const required = {
        password: ["SMTP_USER", "SMTP_PASSWORD"],
        oauth2: [
          "SMTP_USER",
          "SMTP_OAUTH_CLIENT_ID",
          "SMTP_OAUTH_CLIENT_SECRET",
          "SMTP_OAUTH_REFRESH_TOKEN",
        ],
        none: [],
      } as const;
      for (const key of required[auth]) {
        if (!env[key]) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: `is required when EMAIL_TRANSPORT=smtp and SMTP_AUTH=${auth}`,
          });
        }
      }
    }
    for (const envModule of MODULE_LIST) envModule.check?.(env, ctx);
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Validates an environment and throws one readable error listing every problem.
 * Empty strings count as missing: `FOO=` in a .env file is a common copy-paste slip.
 */
/**
 * A new Vercel project doesn't know its address until Vercel creates it, so on Vercel the
 * production address stands in until NEXT_PUBLIC_APP_URL is set. Vercel gives it without a
 * protocol, at build time and at runtime.
 */
export function withVercelAddress(
  source: Record<string, string | undefined>,
): Record<string, string | undefined> {
  if (source.NEXT_PUBLIC_APP_URL || !source.VERCEL || !source.VERCEL_PROJECT_PRODUCTION_URL) {
    return source;
  }
  return { ...source, NEXT_PUBLIC_APP_URL: `https://${source.VERCEL_PROJECT_PRODUCTION_URL}` };
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ""),
  );
  const result = envSchema.safeParse(withVercelAddress(cleaned));
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `✖ ${issue.path.join(".")}: ${issue.message}`,
    );
    throw new Error(
      `Invalid environment variables:\n${problems.join("\n")}\n` +
        "Locally, set them in .env (pnpm dev:setup creates it; .env.example explains each one).\n" +
        "On a server, set them in the deployment's environment (docs/deployment.md).",
    );
  }
  return result.data;
}
