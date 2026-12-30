import { randomUUID } from "node:crypto";

import { hashPassword } from "@krizaka/auth";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { migrate, pool, query } from "@/lib/db";
import { memberOf } from "@/lib/member-shop";
import { resetRateLimits } from "@/lib/rate-limit";
import { createSession, SESSION_COOKIE } from "@/lib/session";

import { GET as exportAccount } from "./me/account-export/route";
import { POST as createKey } from "./me/api-keys/route";
import { POST as book } from "./me/bookings/route";
import { POST as deleteAccount } from "./me/delete/route";
import { POST as join } from "./me/join/route";
import { openBookableShop, testAccount } from "./test-api";
import { GET as clientsWithKey } from "./v1/clients/route";
import { POST as payInvoice } from "./walker/invoices/[id]/payments/route";
import { POST as invoices } from "./walker/invoices/route";
import { POST as services } from "./walker/services/route";
import { GET as openShop, POST as saveShop } from "./walker/shop/route";
import { POST as addTag } from "./walker/shop-tags/route";
import { POST as makeDefault } from "./walker/shops/[id]/default/route";
import { PATCH as patchShop } from "./walker/shops/[id]/route";
import { GET as listShops } from "./walker/shops/route";
import { POST as addHook } from "./walker/webhooks/route";

/** A shop with two owners, over HTTP, on a real PostgreSQL (CI's service; locally DATABASE_IT=1 DATABASE_URL=…). */
const enabled = process.env.DATABASE_IT === "1" && !!process.env.DATABASE_URL;
type Handler = (req: Request, ctx: { params: Promise<never> }) => Promise<Response>;
async function call(
  handler: unknown,
  method: string,
  path: string,
  opts: { token?: string; bearer?: string; json?: unknown; params?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = {};
  if (opts.token) {
    headers.cookie = `${SESSION_COOKIE}=${opts.token}`;
  }
  if (opts.bearer) {
    headers.authorization = `Bearer ${opts.bearer}`;
  }
  if (opts.json !== undefined) {
    headers["content-type"] = "application/json";
  }
  const res = await (handler as Handler)(
    new Request(`http://localhost${path}`, {
      method,
      headers,
      body: opts.json !== undefined ? JSON.stringify(opts.json) : undefined,
    }),
    { params: Promise.resolve((opts.params ?? {}) as never) },
  );
  return {
    status: res.status,
    body: (res.headers.get("content-type") ?? "").includes("json") ? await res.json() : null,
  };
}

interface Listed {
  id: string;
  name: string;
  isDefault: boolean;
}

describe.runIf(enabled)("a shop with two owners over HTTP", () => {
  // Unique across test files run in parallel: two files starting in the same millisecond collided on accounts_email_unique.
  const stamp = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const tokens: Record<string, string> = {};
  const accounts: Record<string, string> = {};
  const shops: Record<string, string> = {};
  const page = (slug: string) => ({
    name: slug,
    legalName: slug,
    address: "1 rue Test",
    slug: `${slug}-${stamp}`,
    ownerName: "Éric (démo)",
  });
  const shopRow = async (id: string) =>
    (
      await query<Record<string, unknown>>(
        "SELECT name, slug, description, is_default, owner_id, published FROM shops WHERE id = $1",
        [id],
      )
    )[0];
  const member = (shopId: string, label: string, role: string) =>
    query("INSERT INTO memberships (scope_id, account_id, role, created_at) VALUES ($1, $2, $3, now())", [
      shopId,
      accounts[label],
      role,
    ]);
  const listed = async (label: string) =>
    (await call(listShops, "GET", "/api/walker/shops", { token: tokens[label] })).body.shops as Listed[];

  beforeAll(async () => {
    await migrate();
    for (const label of ["first", "second", "manager", "former", "stranger", "client"]) {
      const [row] = await query<{ id: string }>(
        "INSERT INTO accounts (email, password_hash, email_verified_at) VALUES ($1, 'x', now()) RETURNING id",
        [`${label}-${stamp}@folioviv.test`],
      );
      accounts[label] = row!.id;
      tokens[label] = (await createSession(row!.id, { ip: null, userAgent: "vitest" })).token;
    }
    for (const [label, slug] of [
      ["first", "commun"],
      ["stranger", "autre"],
    ] as const)
      shops[slug] = (
        await call(saveShop, "POST", "/api/walker/shop", { token: tokens[label], json: page(slug) })
      ).body.shopId;
    await member(shops.commun!, "second", "owner");
    await member(shops.commun!, "manager", "manager");
    await member(shops.commun!, "former", "owner");
    await query("DELETE FROM memberships WHERE scope_id = $1 AND account_id = $2", [shops.commun, accounts.former]);
  });
  beforeEach(() => resetRateLimits());
  afterAll(async () => {
    await query("DELETE FROM accounts WHERE email LIKE $1", [`%-${stamp}@folioviv.test`]);
    await pool().end();
  });

  it("a second owner who saves the page with no shop id and a new address updates the shop, and creates no other one", async () => {
    const saved = await call(saveShop, "POST", "/api/walker/shop", {
      token: tokens.second,
      json: { ...page("commun-renomme"), name: "Commun, renommé" },
    });
    expect(saved).toMatchObject({ status: 200, body: { shopId: shops.commun, created: false } });
    expect(await shopRow(shops.commun!)).toMatchObject({
      name: "Commun, renommé",
      slug: `commun-renomme-${stamp}`,
      owner_id: accounts.first,
    });
    expect(await query("SELECT id FROM shops WHERE owner_id = $1", [accounts.second])).toEqual([]);
  });

  it("a second owner lists, opens and changes the shop with the first owner's answers", async () => {
    expect(await listed("second")).toEqual(await listed("first"));
    expect(await listed("second")).toMatchObject([{ id: shops.commun, isDefault: true }]);
    const opened = (label: string) => call(openShop, "GET", "/api/walker/shop", { token: tokens[label] });
    expect((await opened("second")).body).toEqual((await opened("first")).body);

    const tag = await call(addTag, "POST", "/api/walker/shop-tags", {
      token: tokens.first,
      json: { name: "centre", color: "blue" },
    });
    const patched = await call(patchShop, "PATCH", "/x", {
      token: tokens.second,
      params: { id: shops.commun! },
      json: { description: "Par la seconde", avatar: { kind: "set", seed: "plain-2" }, tagIds: [tag.body.tag.id] },
    });
    expect(patched).toMatchObject({
      status: 200,
      body: { shop: { id: shops.commun, description: "Par la seconde" }, tags: [{ name: "centre" }] },
    });
    expect(await listed("second")).toEqual(await listed("first"));
  });

  it("each owner chooses the shop their own app opens on, and never moves the other owner's choice", async () => {
    const own = (
      await call(saveShop, "POST", "/api/walker/shop?additional=1", { token: tokens.second, json: page("a-elle") })
    ).body.shopId as string;
    const opens = async (label: string) => {
      const list = await listed(label);
      expect(list.filter((shop) => shop.isDefault)).toHaveLength(1);
      const screen = await call(openShop, "GET", "/api/walker/shop", { token: tokens[label] });
      expect(screen.body.shop.id).toBe(list[0]!.id);
      return list.find((shop) => shop.isDefault)!.id;
    };
    expect(await opens("second"), "a shop added is not the one the app opens on").toBe(shops.commun);
    for (const chosen of [shops.commun!, own, shops.commun!]) {
      const done = await call(makeDefault, "POST", "/x", { token: tokens.second, params: { id: chosen } });
      expect(done.status).toBe(200);
      expect(await opens("second")).toBe(chosen);
      expect(await opens("first")).toBe(shops.commun);
    }
    const second = (
      await call(saveShop, "POST", "/api/walker/shop?additional=1", { token: tokens.first, json: page("a-lui") })
    ).body.shopId as string;
    expect((await call(makeDefault, "POST", "/x", { token: tokens.first, params: { id: second } })).status).toBe(200);
    expect(await opens("first")).toBe(second);
    expect(await opens("second")).toBe(shops.commun);
  });

  it("a second owner's API key reads the shop, and nothing once they are not an owner any more", async () => {
    const key = (
      await call(createKey, "POST", "/api/me/api-keys", {
        token: tokens.second,
        json: { name: "Tableau", scopes: ["clients:read"], expiresInDays: 30 },
      })
    ).body.key as string;
    const read = () => call(clientsWithKey, "GET", `/api/v1/clients?shopId=${shops.commun}`, { bearer: key });
    expect((await read()).status).toBe(200);
    await query("UPDATE memberships SET role = 'manager' WHERE scope_id = $1 AND account_id = $2", [
      shops.commun,
      accounts.second,
    ]);
    expect((await read()).status).toBe(404);
    await query("UPDATE memberships SET role = 'owner' WHERE scope_id = $1 AND account_id = $2", [
      shops.commun,
      accounts.second,
    ]);
  });

  it("the webhooks of each owner are told of a paid invoice, once, whoever records the payment", async () => {
    const clientId = (
      await call(join, "POST", "/api/me/join", {
        token: tokens.client,
        json: {
          shopId: shops.commun,
          fullName: "Client (démo)",
          phone: "514-555-0100",
          language: "fr",
          consentService: true,
        },
      })
    ).body.clientId as string;
    const at = `?shopId=${shops.commun}`;
    const serviceId = (
      await call(services, "POST", `/api/walker/services${at}`, {
        token: tokens.first,
        json: { nameFr: "Dev", nameEn: "Dev", durationMinutes: 60, priceCents: 10_000, capacity: 1 },
      })
    ).body.id as string;
    const hooks: Record<string, string> = {};
    for (const label of ["first", "second"]) {
      hooks[label] = (
        await call(addHook, "POST", `/api/walker/webhooks${at}`, {
          token: tokens[label],
          json: { url: `https://hooks.example.com/${label}`, events: ["invoice.paid"] },
        })
      ).body.endpoint.id;
    }
    for (const payer of ["first", "second", "manager"]) {
      const invoice = (
        await call(invoices, "POST", `/api/walker/invoices${at}`, {
          token: tokens.first,
          json: { clientId, language: "fr", issuedOn: "2026-10-21", lines: [{ serviceId, quantity: 1 }] },
        })
      ).body as { id: string; totalCents: number };
      const paid = await call(payInvoice, "POST", `/x${at}`, {
        token: tokens[payer],
        params: { id: invoice.id },
        json: { method: "cash", amountCents: invoice.totalCents },
      });
      expect(paid.body).toMatchObject({ becamePaid: true });
      const told = await query<{ endpoint_id: string }>(
        "SELECT endpoint_id FROM webhook_deliveries WHERE event_id = $1",
        [`invoice-paid:${invoice.id}`],
      );
      expect(told.map((row) => row.endpoint_id).sort(), `paid by the ${payer}`).toEqual(Object.values(hooks).sort());
    }
  });

  it("a suspended owner's endpoints are told nothing, the other owner's still are, and again once the account is restored", async () => {
    const at = `?shopId=${shops.commun}`;
    const clientId = (
      await call(join, "POST", "/api/me/join", {
        token: tokens.client,
        json: {
          shopId: shops.commun,
          fullName: "Client (démo)",
          phone: "514-555-0100",
          language: "fr",
          consentService: true,
        },
      })
    ).body.clientId as string;
    const serviceId = (
      await call(services, "POST", `/api/walker/services${at}`, {
        token: tokens.first,
        json: { nameFr: "Dev", nameEn: "Dev", durationMinutes: 60, priceCents: 10_000, capacity: 1 },
      })
    ).body.id as string;
    for (const label of ["first", "second"]) {
      await call(addHook, "POST", `/api/walker/webhooks${at}`, {
        token: tokens[label],
        json: { url: `https://hooks.example.com/suspended-${label}`, events: ["invoice.paid"] },
      });
    }
    const hooks = await query<{ id: string; owner_id: string }>(
      "SELECT id, owner_id FROM webhook_endpoints WHERE owner_id = ANY($1)",
      [[accounts.first, accounts.second]],
    );
    const hookOf = (owner: string) => hooks.filter((row) => row.owner_id === owner).map((row) => row.id);
    const payNewInvoice = async () => {
      const invoice = (
        await call(invoices, "POST", `/api/walker/invoices${at}`, {
          token: tokens.first,
          json: { clientId, language: "fr", issuedOn: "2026-10-21", lines: [{ serviceId, quantity: 1 }] },
        })
      ).body as { id: string; totalCents: number };
      await call(payInvoice, "POST", `/x${at}`, {
        token: tokens.first,
        params: { id: invoice.id },
        json: { method: "cash", amountCents: invoice.totalCents },
      });
      const told = await query<{ endpoint_id: string }>(
        "SELECT endpoint_id FROM webhook_deliveries WHERE event_id = $1",
        [`invoice-paid:${invoice.id}`],
      );
      return told.map((row) => row.endpoint_id);
    };
    await query("UPDATE accounts SET status = 'SUSPENDED' WHERE id = $1", [accounts.second]);
    try {
      const whileSuspended = await payNewInvoice();
      expect(whileSuspended.sort()).toEqual(hookOf(accounts.first).sort());
      expect(whileSuspended.some((id) => hookOf(accounts.second).includes(id))).toBe(false);
    } finally {
      await query("UPDATE accounts SET status = 'ACTIVE' WHERE id = $1", [accounts.second]);
    }
    const restored = await payNewInvoice();
    expect(restored.sort()).toEqual([...hookOf(accounts.first), ...hookOf(accounts.second)].sort());
  });

  describe("the webhooks of a shop with two owners and a manager who holds an endpoint", () => {
    const people: Record<string, { id: string; token: string }> = {};
    const hooks: Record<string, string> = {};
    let booking = { shopId: "", serviceId: "", zoneId: "", clientId: "" };
    beforeAll(async () => {
      for (const label of ["one", "two", "helper"]) {
        people[label] = await testAccount(`hook-${label}`, stamp);
      }
      const { shopId, service, zone } = await openBookableShop(people.one!.token, "À deux", `a-deux-${stamp}`);
      for (const label of ["two", "helper"]) {
        await query(
          "INSERT INTO memberships (scope_id, account_id, role, created_at) VALUES ($1, $2, 'owner', now())",
          [shopId, people[label]!.id],
        );
      }
      for (const label of ["one", "two", "helper"]) {
        const added = await call(addHook, "POST", `/api/walker/webhooks?shopId=${shopId}`, {
          token: people[label]!.token,
          json: { url: `https://hooks.example.com/${label}`, events: ["booking.created", "invoice.paid"] },
        });
        hooks[label] = added.body.endpoint.id;
      }
      // An owner who became a manager keeps the endpoint they registered.
      await query("UPDATE memberships SET role = 'manager' WHERE scope_id = $1 AND account_id = $2", [
        shopId,
        people.helper!.id,
      ]);
      const joined = await call(join, "POST", "/api/me/join", {
        token: tokens.client,
        json: {
          shopId,
          fullName: "Client (démo)",
          phone: "514-555-0100",
          language: "fr",
          consentService: true,
        },
      });
      expect(joined, JSON.stringify(joined.body)).toMatchObject({ body: { clientId: expect.any(String) } });
      booking = { shopId, serviceId: service, zoneId: zone, clientId: joined.body.clientId };
    });
    /** Books the shop's service in `days` days, at an hour it is open, and answers the endpoints that were told. */
    const bookIn = async (days: number) => {
      const day = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const { clientId, serviceId, zoneId } = booking;
      const booked = await call(book, "POST", "/api/me/bookings", {
        token: tokens.client,
        json: { clientId, serviceId, zoneId, dependantIds: [], startsAt: `${day}T16:00:00.000Z` },
      });
      expect(booked.status, JSON.stringify(booked.body)).toBe(201);
      const told = await query<{ endpoint_id: string }>(
        "SELECT endpoint_id FROM webhook_deliveries WHERE event_id = $1 AND event_type = 'booking.created'",
        [`appointment:${booked.body.appointmentId}`],
      );
      return told.map((row) => row.endpoint_id).sort();
    };

    it("both owners are told of a booking, and the manager is not", async () => {
      expect(await bookIn(2)).toEqual([hooks.one, hooks.two].sort());
    });

    it("one owner who cannot be told stops neither the booking nor the other owner's webhook", async () => {
      await query(
        `ALTER TABLE webhook_deliveries ADD CONSTRAINT one_fails CHECK (endpoint_id <> '${hooks.one}') NOT VALID`,
      );
      try {
        expect(await bookIn(3)).toEqual([hooks.two]);
      } finally {
        await query("ALTER TABLE webhook_deliveries DROP CONSTRAINT one_fails");
      }
    });
  });

  it("the export of a second owner's account names the shop, and a former owner's does not", async () => {
    const exported = async (label: string) =>
      (await call(exportAccount, "GET", "/api/me/account-export", { token: tokens[label] })).body;
    expect(JSON.stringify(await exported("second"))).toContain(shops.commun);
    expect(JSON.stringify(await exported("former"))).not.toContain(shops.commun);
    expect(JSON.stringify(await exported("manager"))).not.toContain(shops.commun);
    expect(JSON.stringify(await exported("stranger"))).not.toContain(shops.commun);
  });

  it.each(["stranger", "manager", "former"])("a %s is refused on the shop and nothing changes", async (label) => {
    const before = await shopRow(shops.commun!);
    const token = tokens[label];
    const params = { id: shops.commun! };
    const tries = [
      call(saveShop, "POST", `/api/walker/shop?shopId=${shops.commun}`, { token, json: page("vol") }),
      call(patchShop, "PATCH", "/x", { token, params, json: { description: "vol", name: "vol" } }),
      call(makeDefault, "POST", "/x", { token, params }),
    ];
    expect((await Promise.all(tries)).map((answer) => answer.status)).toEqual([404, 404, 404]);
    const opened = await call(openShop, "GET", `/api/walker/shop?shopId=${shops.commun}`, { token });
    expect(opened.status).toBe(label === "manager" ? 200 : 404); // a manager works in the shop, and opens it
    expect((await listed(label)).map((shop) => shop.id)).not.toContain(shops.commun);
    expect(await shopRow(shops.commun!)).toEqual(before);
  });

  describe("the shop of a deleted account", () => {
    const asked = async () => (await memberOf(accounts.second!, shops.autre!))!.shop.ownerDetailsRemovedAt;
    const save = async (contact: { publicPhone?: string; publicEmail?: string }) => {
      const path = `/api/walker/shop?shopId=${shops.autre}`;
      const saved = await call(saveShop, "POST", path, {
        token: tokens.second,
        json: { ...page("autre"), ...contact },
      });
      expect(saved.status).toBe(200);
    };

    it("the owner who receives the shop of a deleted account is asked to fill in what was removed", async () => {
      await member(shops.autre!, "second", "owner");
      expect(await asked()).toBeNull();
      const password = "un-mot-de-passe";
      await query("UPDATE accounts SET password_hash = $2 WHERE id = $1", [
        accounts.stranger,
        await hashPassword(password),
      ]);
      const left = await call(deleteAccount, "POST", "/x", { token: tokens.stranger, json: { password } });
      expect(left.status).toBe(200);
      expect(await asked()).toBeInstanceOf(Date);
    });

    it.each([{ publicPhone: "514 555 0143" }, { publicEmail: "bonjour@example.com" }])(
      "the line stays while the page has no contact, and goes with %o",
      async (contact) => {
        await query("UPDATE shops SET owner_details_removed_at = now() WHERE id = $1", [shops.autre]);
        await save({});
        await save({ publicPhone: "", publicEmail: " " });
        expect(await asked()).toBeInstanceOf(Date);
        await save(contact);
        expect(await asked()).toBeNull();
        await save({ publicPhone: "", publicEmail: "" });
        expect(await asked(), "a contact the owner takes off later is their choice").toBeNull();
      },
    );
  });
});
