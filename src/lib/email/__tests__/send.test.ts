import { beforeEach, describe, expect, it, vi } from "vitest";

import { sendEmail } from "../send";

// A public demo (DEMO_MODE) must never send an email: anyone can type any address into it. Its
// emails go to the sandbox inbox, with the account that asked for them, so a code sent to an
// address the sandbox doesn't know yet (changing an account's email) still arrives there.

const mocks = vi.hoisted(() => ({
  env: { DEMO_MODE: false },
  keepDemoEmail: vi.fn(),
  deliver: vi.fn(),
  enqueue: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: mocks.env }));
vi.mock("../demo", () => ({ keepDemoEmail: mocks.keepDemoEmail }));
vi.mock("../deliver", () => ({
  renderEmail: async (message: { to: string; subject: string }) => ({
    to: message.to,
    subject: message.subject,
    html: "<p>code</p>",
    text: "code",
  }),
  deliverRenderedEmail: mocks.deliver,
}));
vi.mock("@/lib/jobs/server", () => ({ enqueue: mocks.enqueue }));
vi.mock("@/lib/jobs/email", () => ({
  emailJob: {},
  sendNowOrRetryLater: async (
    email: unknown,
    send: (email: unknown) => Promise<void>,
    retry: (email: unknown) => Promise<void>,
  ) => {
    try {
      await send(email);
    } catch {
      await retry(email);
    }
  },
}));

const message = {
  to: "new-address@example.com",
  subject: "Your code",
  requestedBy: "ada@example.com",
} as unknown as Parameters<typeof sendEmail>[0];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("sendEmail", () => {
  it("sends nothing in a public demo and keeps the email with the account that asked", async () => {
    mocks.env.DEMO_MODE = true;
    await sendEmail(message);
    expect(mocks.keepDemoEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "new-address@example.com" }),
      { requestedBy: "ada@example.com", invitationId: undefined },
    );
    expect(mocks.deliver).not.toHaveBeenCalled();
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("sends, and keeps nothing in a demo inbox, outside a demo", async () => {
    mocks.env.DEMO_MODE = false;
    await sendEmail(message);
    expect(mocks.deliver).toHaveBeenCalledTimes(1);
    expect(mocks.keepDemoEmail).not.toHaveBeenCalled();
  });

  it("queues a retry when sending fails, outside a demo", async () => {
    mocks.env.DEMO_MODE = false;
    mocks.deliver.mockRejectedValueOnce(new Error("smtp down"));
    await sendEmail(message);
    expect(mocks.enqueue).toHaveBeenCalledTimes(1);
  });
});
