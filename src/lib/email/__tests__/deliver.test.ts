import { afterEach, describe, expect, it, vi } from "vitest";

const { writeToOutbox, sendMail } = vi.hoisted(() => ({
  writeToOutbox: vi.fn(async () => "file.json"),
  sendMail: vi.fn(async () => ({})),
}));
vi.mock("../outbox", () => ({ writeToOutbox }));
vi.mock("nodemailer", () => ({ createTransport: () => ({ sendMail }) }));

import { deliverRenderedEmail, type EmailEnv } from "../deliver";

const email = { to: "ada@example.com", subject: "Hi", html: "<p>hi</p>", text: "hi" };
const base: EmailEnv = {
  NODE_ENV: "test",
  EMAIL_TRANSPORT: "outbox",
  EMAIL_FROM: "App <noreply@example.com>",
  DEMO_MODE: false,
};

describe("deliverRenderedEmail", () => {
  afterEach(() => vi.clearAllMocks());

  it("sends nothing in a public demo, whatever the transport", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    await deliverRenderedEmail({ ...base, DEMO_MODE: true }, email);
    await deliverRenderedEmail(
      { ...base, DEMO_MODE: true, EMAIL_TRANSPORT: "smtp", SMTP_HOST: "smtp.example.com" },
      email,
    );
    expect(writeToOutbox).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("delivers through the chosen transport otherwise", async () => {
    await deliverRenderedEmail(base, email);
    expect(writeToOutbox).toHaveBeenCalledWith(email);
  });
});
