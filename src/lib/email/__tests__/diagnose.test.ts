import { describe, expect, it } from "vitest";

import { explainEmailError } from "../diagnose";

function smtpError(cause: object) {
  return new Error("Sending the email over SMTP failed", { cause });
}

describe("explainEmailError", () => {
  it("explains a rejected login per provider", () => {
    const hint = explainEmailError(smtpError({ code: "EAUTH", responseCode: 535 }));
    expect(hint).toMatch(/QQ Mail[\s\S]*authorization code/);
    expect(hint).toMatch(/app password/);
    expect(hint).toMatch(/SMTP_AUTH=oauth2/);
  });

  it("explains connection, DNS, TLS and OAuth2 failures", () => {
    expect(explainEmailError(smtpError({ code: "ETIMEDOUT" }))).toMatch(/block outgoing SMTP/);
    expect(explainEmailError(smtpError({ code: "ECONNECTION" }))).toMatch(/SMTP_PORT/);
    expect(
      explainEmailError(
        smtpError({ code: "ESOCKET", message: "connect ECONNREFUSED 1.2.3.4:587" }),
      ),
    ).toMatch(/SMTP_PORT/);
    expect(explainEmailError(smtpError({ code: "EDNS" }))).toMatch(/SMTP_HOST/);
    expect(explainEmailError(smtpError({ code: "EREQUIRETLS" }))).toMatch(/SMTP_SECURITY/);
    expect(explainEmailError(smtpError({ code: "EOAUTH2" }))).toMatch(/SMTP_OAUTH_REFRESH_TOKEN/);
  });

  it("explains an unverifiable certificate whatever the code", () => {
    expect(
      explainEmailError(smtpError({ code: "ESOCKET", message: "self-signed certificate" })),
    ).toMatch(/certificate/);
  });

  it("points a refused sender at EMAIL_FROM", () => {
    expect(explainEmailError(smtpError({ code: "EENVELOPE" }))).toMatch(/EMAIL_FROM/);
    expect(explainEmailError(smtpError({ responseCode: 553 }))).toMatch(/EMAIL_FROM/);
  });

  it("says nothing extra when there's no SMTP cause", () => {
    expect(explainEmailError(new Error("Resend rejected the email"))).toBeUndefined();
    expect(explainEmailError(smtpError({ code: "EMESSAGE", responseCode: 451 }))).toBeUndefined();
    expect(explainEmailError("not an error")).toBeUndefined();
  });
});
