import { describe, expect, it } from "vitest";

import { smtpOptions, smtpService, type SmtpEnv } from "../smtp";

const login = { SMTP_USER: "me@example.com", SMTP_PASSWORD: "app-password" };

describe("smtpOptions", () => {
  it("uses implicit TLS on port 465 (QQ Mail)", () => {
    const env: SmtpEnv = { SMTP_HOST: "smtp.qq.com", SMTP_PORT: 465, ...login };
    expect(smtpOptions(env)).toEqual({
      host: "smtp.qq.com",
      port: 465,
      secure: true,
      requireTLS: false,
      auth: { user: "me@example.com", pass: "app-password" },
    });
  });

  it("requires STARTTLS on port 587 (Gmail, Outlook)", () => {
    for (const host of ["smtp.gmail.com", "smtp-mail.outlook.com", "smtp.office365.com"]) {
      expect(smtpOptions({ SMTP_HOST: host, SMTP_PORT: 587, ...login })).toMatchObject({
        host,
        port: 587,
        secure: false,
        requireTLS: true,
      });
    }
  });

  it("defaults to port 587 with STARTTLS", () => {
    expect(smtpOptions({ SMTP_HOST: "smtp.example.com", ...login })).toMatchObject({
      port: 587,
      secure: false,
      requireTLS: true,
    });
  });

  it("lets SMTP_SECURITY override the port's usual security", () => {
    expect(
      smtpOptions({ SMTP_HOST: "mail.example.com", SMTP_PORT: 2465, SMTP_SECURITY: "tls" }),
    ).toMatchObject({ secure: true, requireTLS: false });
    expect(
      smtpOptions({ SMTP_HOST: "mail.example.com", SMTP_PORT: 465, SMTP_SECURITY: "starttls" }),
    ).toMatchObject({ secure: false, requireTLS: true });
  });

  it("uses Google's token endpoint by default for OAuth2 (Gmail)", () => {
    const env: SmtpEnv = {
      SMTP_HOST: "smtp.gmail.com",
      SMTP_AUTH: "oauth2",
      SMTP_USER: "me@gmail.com",
      SMTP_OAUTH_CLIENT_ID: "id",
      SMTP_OAUTH_CLIENT_SECRET: "secret",
      SMTP_OAUTH_REFRESH_TOKEN: "refresh",
    };
    expect(smtpOptions(env).auth).toEqual({
      type: "OAuth2",
      user: "me@gmail.com",
      clientId: "id",
      clientSecret: "secret",
      refreshToken: "refresh",
      accessUrl: undefined,
      customParams: undefined,
    });
  });

  it("sends Microsoft's token endpoint and scope for OAuth2 (Outlook)", () => {
    const env: SmtpEnv = {
      SMTP_HOST: "smtp.office365.com",
      SMTP_AUTH: "oauth2",
      SMTP_USER: "me@contoso.com",
      SMTP_OAUTH_CLIENT_ID: "id",
      SMTP_OAUTH_CLIENT_SECRET: "secret",
      SMTP_OAUTH_REFRESH_TOKEN: "refresh",
      SMTP_OAUTH_TOKEN_URL: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
      SMTP_OAUTH_SCOPE: "https://outlook.office.com/SMTP.Send offline_access",
    };
    expect(smtpOptions(env).auth).toMatchObject({
      type: "OAuth2",
      accessUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
      customParams: { scope: "https://outlook.office.com/SMTP.Send offline_access" },
    });
  });

  it("fills in the server from SMTP_SERVICE", () => {
    expect(smtpOptions({ SMTP_SERVICE: "qq", ...login })).toMatchObject({
      host: "smtp.qq.com",
      port: 465,
      secure: true,
      requireTLS: false,
    });
    expect(smtpOptions({ SMTP_SERVICE: "Gmail", ...login })).toMatchObject({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
    });
    expect(smtpOptions({ SMTP_SERVICE: "outlook365", ...login })).toMatchObject({
      host: "smtp.office365.com",
      port: 587,
      secure: false,
      requireTLS: true,
    });
    expect(smtpOptions({ SMTP_SERVICE: "hotmail", ...login })).toMatchObject({
      host: "smtp-mail.outlook.com",
      port: 587,
      requireTLS: true,
    });
  });

  it("lets SMTP_HOST, SMTP_PORT and SMTP_SECURITY override a service", () => {
    expect(smtpOptions({ SMTP_SERVICE: "qq", SMTP_PORT: 587, ...login })).toMatchObject({
      host: "smtp.qq.com",
      port: 587,
      secure: false,
      requireTLS: true,
    });
    expect(
      smtpOptions({ SMTP_SERVICE: "gmail", SMTP_HOST: "smtp-relay.gmail.com", ...login }),
    ).toMatchObject({ host: "smtp-relay.gmail.com", port: 465 });
  });

  it("passes on a service's required login method", () => {
    expect(smtpOptions({ SMTP_SERVICE: "zoho", ...login })).toMatchObject({ authMethod: "LOGIN" });
    expect(smtpOptions({ SMTP_SERVICE: "qq", ...login })).not.toHaveProperty("authMethod");
  });

  it("refuses an unknown service", () => {
    expect(() => smtpOptions({ SMTP_SERVICE: "no-such-mail", ...login })).toThrow(
      /Unknown SMTP_SERVICE/,
    );
  });

  it("sends no credentials when SMTP_AUTH=none", () => {
    expect(smtpOptions({ SMTP_HOST: "relay.internal", SMTP_AUTH: "none" }).auth).toBeUndefined();
  });
});

describe("smtpService", () => {
  it("finds providers by name, alias or email domain, ignoring case", () => {
    expect(smtpService("QQ")?.host).toBe("smtp.qq.com");
    expect(smtpService("Google Mail")?.host).toBe("smtp.gmail.com");
    expect(smtpService("outlook.com")?.host).toBe("smtp-mail.outlook.com");
    expect(smtpService("qiye.aliyun")?.port).toBe(465);
  });

  it("ignores unknown names and entries without a real server", () => {
    expect(smtpService("no-such-mail")).toBeUndefined();
    expect(smtpService("maildev")).toBeUndefined();
  });
});
