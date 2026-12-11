import { expect, it as test } from "vitest";

import { createSendWebhook } from "./webhooks";

const call = { url: "https://hooks.example.test/in", body: "{}", headers: { "content-type": "application/json" } };

test("a name that answers public then private is resolved once and the call goes to the checked address", async () => {
  const answers = [[{ address: "93.184.216.34", family: 4 }], [{ address: "10.0.0.5", family: 4 }]];
  let lookups = 0;
  const posted: string[] = [];
  const send = createSendWebhook({
    lookup: async () => answers[Math.min(lookups++, 1)]!,
    post: async (target) => {
      posted.push(target.address);
      return { status: 204 };
    },
  });
  expect(await send(call)).toEqual({ status: 204 });
  expect(lookups).toBe(1);
  expect(posted).toEqual(["93.184.216.34"]);
});

test("a name with one private address is refused and nothing is sent", async () => {
  let sent = false;
  const send = createSendWebhook({
    lookup: async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ],
    post: async () => {
      sent = true;
      return { status: 200 };
    },
  });
  await expect(send(call)).rejects.toThrow(/private network/);
  expect(sent).toBe(false);
});
