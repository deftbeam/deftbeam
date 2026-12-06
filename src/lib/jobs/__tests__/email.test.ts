import { afterEach, describe, expect, it, vi } from "vitest";

import { emailJob, sendNowOrRetryLater } from "../email";

const email = { to: "ada@example.com", subject: "Hi", html: "<p>hi</p>", text: "hi" };

describe("sendNowOrRetryLater", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sends right away and queues nothing when sending works", async () => {
    const deliver = vi.fn(async () => {});
    const retryLater = vi.fn(async () => {});
    await sendNowOrRetryLater(email, deliver, retryLater);
    expect(deliver).toHaveBeenCalledWith(email);
    expect(retryLater).not.toHaveBeenCalled();
  });

  it("queues the rendered email for a retry when sending fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const retryLater = vi.fn(async () => {});
    await sendNowOrRetryLater(
      email,
      async () => {
        throw new Error("SMTP server unavailable");
      },
      retryLater,
    );
    expect(retryLater).toHaveBeenCalledWith(email);
  });

  it("throws when the email can't even be queued", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(
      sendNowOrRetryLater(
        email,
        async () => {
          throw new Error("SMTP server unavailable");
        },
        async () => {
          throw new Error("database unreachable");
        },
      ),
    ).rejects.toThrow("database unreachable");
  });
});

describe("the email retry policy", () => {
  // pg-boss waits retryDelay * (2^n / 2 + 2^n / 2 * random) seconds after the attempt with
  // retryCount n - 1 fails, where n = retryCount + 1: between retryDelay * 2^(n-1) and
  // retryDelay * 2^n.
  function waitBounds(retryCount: number) {
    const { retryDelay = 0 } = emailJob.options;
    const n = retryCount + 1;
    return [retryDelay * 2 ** (n - 1), retryDelay * 2 ** n] as const;
  }

  it("makes five attempts in all: the immediate send, then four from the queue", () => {
    expect(emailJob.options.retryBackoff).toBe(true);
    expect(1 + 1 + (emailJob.options.retryLimit ?? 0)).toBe(5);
  });

  it("spreads the attempts over about an hour", () => {
    const retries = emailJob.options.retryLimit ?? 0;
    let earliest = 0;
    let latest = 0;
    for (let retryCount = 0; retryCount < retries; retryCount++) {
      const [min, max] = waitBounds(retryCount);
      earliest += min;
      latest += max;
    }
    expect(earliest / 60).toBe(35);
    expect(latest / 60).toBe(70);
  });

  it("names the email in logs by subject and recipient only", () => {
    expect(emailJob.describe?.(email)).toBe('"Hi" to ada@example.com');
  });
});
