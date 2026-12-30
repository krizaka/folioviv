import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { migrate, query } from "@/lib/db";
import { resetRateLimits } from "@/lib/rate-limit";

import { apiCall, closeSuite, openBookableShop, testAccount } from "./test-api";
import { GET as readSettings, PUT as saveSettings } from "./walker/invoices/settings/route";

/** The invoice e-mail settings over HTTP, on a real PostgreSQL (CI's service; locally DATABASE_IT=1 DATABASE_URL=…). */
const enabled = process.env.DATABASE_IT === "1" && !!process.env.DATABASE_URL;

describe.runIf(enabled)("the invoice e-mail settings of a shop (krizaka-internal#8268)", () => {
  const stamp = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const TYPED = { message: "Merci de votre visite", fromName: "Atelier Test", copy: true, linkDays: 10 };
  const INITIAL = { message: "", fromName: null, copy: false, linkDays: 30 };
  let creator: { id: string; token: string };
  let shopId: string;

  beforeAll(async () => {
    await migrate();
    creator = await testAccount("creator", stamp);
    ({ shopId } = await openBookableShop(creator.token, "Atelier Test", `atelier-${randomUUID().slice(0, 8)}`));
  });
  beforeEach(() => resetRateLimits());
  afterAll(() => closeSuite(stamp));

  const member = async (role: "owner" | "manager") => {
    const account = await testAccount(role, stamp);
    await query("INSERT INTO memberships (scope_id, account_id, role, created_at) VALUES ($1, $2, $3, now())", [
      shopId,
      account.id,
      role,
    ]);
    return account;
  };
  const read = async (token: string) => (await apiCall(readSettings, "GET", "/x", { token })).body;
  const save = (token: string, json: unknown) => apiCall(saveSettings, "PUT", "/x", { token, json });

  it("refuses a manager, and changes nothing", async () => {
    expect(await save((await member("manager")).token, TYPED)).toMatchObject({
      status: 403,
      body: { code: "FORBIDDEN" },
    });
    expect(await read(creator.token)).toEqual(INITIAL);
  });

  it("saves what an owner who did not create the shop types: both owners read it", async () => {
    const partner = await member("owner");
    expect(await save(partner.token, TYPED)).toEqual({ status: 200, body: TYPED });
    expect(await read(partner.token)).toEqual(TYPED);
    expect(await read(creator.token)).toEqual(TYPED);
  });
});
