import { randomUUID } from "node:crypto";

import { documentFromLegacy } from "@folioviv/core";
import { publicShop, publishedShopPage } from "@folioviv/db";
import { hashPassword } from "@krizaka/auth";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db, migrate, pool, query } from "@/lib/db";
import { resetRateLimits } from "@/lib/rate-limit";
import { createSession, SESSION_COOKIE } from "@/lib/session";
import { appSettings } from "@/lib/settings";

import { POST as confirmEmail } from "./auth/confirm-email/route";
import { POST as forgotPassword } from "./auth/password/forgot/route";
import { POST as resetPassword } from "./auth/password/reset/route";
import { GET as exportAccount } from "./me/account-export/route";
import { POST as deleteAccount } from "./me/delete/route";
import { POST as changeEmail } from "./me/email/route";
import { POST as changePassword } from "./me/password/route";
import { GET as getProfile, PATCH as patchProfile } from "./me/profile/route";
import { GET as listSessions } from "./me/sessions/route";
import { POST as signOutOthers } from "./me/sessions/sign-out-others/route";
import { apiCall, behindTheOwnerRows, LOCK_TEST, openBookableShop, testShopPage } from "./test-api";
import { PUT as saveDraft } from "./walker/page/draft/route";
import { POST as publishDraft } from "./walker/page/publish/route";
import { POST as saveShop } from "./walker/shop/route";
import { DELETE as removeMember, PATCH as changeRole } from "./walker/team/members/[accountId]/route";
import { PUT as saveWall } from "./walker/wall/route";

/** The account baseline over HTTP, on a real PostgreSQL (CI's service; locally DATABASE_IT=1 DATABASE_URL=…). */
const enabled = process.env.DATABASE_IT === "1" && !!process.env.DATABASE_URL;
const PASSWORD = "correct-horse-battery";
type Handler = (req: Request, ctx: { params: Promise<never> }) => Promise<Response>;
async function call(handler: unknown, method: string, path: string, opts: { cookie?: string; json?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (opts.cookie) headers.cookie = `${SESSION_COOKIE}=${opts.cookie}`;
  if (opts.json !== undefined) headers["content-type"] = "application/json";
  const res = await (handler as Handler)(
    new Request(`http://localhost${path}`, {
      method,
      headers,
      body: opts.json !== undefined ? JSON.stringify(opts.json) : undefined,
    }),
    { params: Promise.resolve({} as never) },
  );
  return {
    status: res.status,
    body: (res.headers.get("content-type") ?? "").includes("json") ? await res.json() : null,
    res,
  };
}

describe.runIf(enabled)("the account baseline over HTTP", () => {
  // Unique across test files run in parallel: two files starting in the same millisecond collided on accounts_email_unique.
  const stamp = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const made: string[] = [];
  const account = async (label: string) => {
    const email = `${label}-${stamp}@folioviv.test`;
    const [row] = await query<{ id: string }>(
      "INSERT INTO accounts (email, password_hash) VALUES ($1, $2) RETURNING id",
      [email, await hashPassword(PASSWORD)],
    );
    made.push(email);
    const first = await createSession(row!.id, { ip: "203.0.113.5", userAgent: "vitest-a" });
    return { id: row!.id, email, token: first.token };
  };
  beforeAll(async () => {
    await migrate();
  });
  beforeEach(() => resetRateLimits());
  afterAll(async () => {
    await query("DELETE FROM accounts WHERE email = ANY($1) OR email LIKE $2", [made, `%-${stamp}@folioviv.test`]);
    await pool().end();
  });

  it("is for signed-in members only", async () => {
    expect((await call(getProfile, "GET", "/api/me/profile")).status).toBe(401);
    expect((await call(listSessions, "GET", "/api/me/sessions")).status).toBe(401);
    expect((await call(deleteAccount, "POST", "/api/me/delete", { json: { password: PASSWORD } })).status).toBe(401);
  });

  it("reads and updates the profile: name, language, theme, avatar", async () => {
    const a = await account("profile");
    expect((await call(getProfile, "GET", "/api/me/profile", { cookie: a.token })).body.profile).toMatchObject({
      email: a.email,
      name: null,
      theme: null,
      emailVerified: false,
    });
    const patched = await call(patchProfile, "PATCH", "/api/me/profile", {
      cookie: a.token,
      json: { name: " Éric  Tremblay ", locale: "en", theme: "dark", avatarSeed: "plain-2" },
    });
    expect(patched.body.profile).toMatchObject({
      name: "Éric Tremblay",
      locale: "en",
      theme: "dark",
      avatarSeed: "plain-2",
    });
    expect(
      (await call(patchProfile, "PATCH", "/api/me/profile", { cookie: a.token, json: { theme: "neon" } })).status,
    ).toBe(400);
  });

  it("changes the e-mail by a link to the new address: queued in the outbox, verified by the link, once", async () => {
    const a = await account("mail");
    const next = `next-${stamp}@folioviv.test`;
    made.push(next);
    expect(
      (
        await call(changeEmail, "POST", "/api/me/email", {
          cookie: a.token,
          json: { newEmail: next, password: "wrong" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await call(changeEmail, "POST", "/api/me/email", {
          cookie: a.token,
          json: { newEmail: next, password: PASSWORD },
        })
      ).status,
    ).toBe(200);
    const [mail] = await query<{ to_email: string; body_text: string; locale: string }>(
      "SELECT to_email, body_text, locale FROM mail_outbox WHERE to_email = $1",
      [next],
    );
    expect(mail).toMatchObject({ to_email: next, locale: "fr" });
    const token = /token=(ae1\.[A-Za-z0-9_-]+)/.exec(decodeURIComponent(mail!.body_text))![1]!;
    expect((await call(getProfile, "GET", "/api/me/profile", { cookie: a.token })).body.profile.pendingEmail).toBe(
      next,
    );
    expect((await call(confirmEmail, "POST", "/api/auth/confirm-email", { json: { token } })).status).toBe(200);
    expect((await call(getProfile, "GET", "/api/me/profile", { cookie: a.token })).body.profile).toMatchObject({
      email: next,
      emailVerified: true,
      pendingEmail: null,
    });
    expect((await call(confirmEmail, "POST", "/api/auth/confirm-email", { json: { token } })).status).toBe(400);
  });

  it("resets a forgotten password by a mailed link whose lifetime is the setting, used once even when two tries race", async () => {
    const a = await account("reset");
    const admin = { id: null, label: "vitest" };
    await appSettings().set(admin, { scope: "global", id: "" }, "auth.passwordResetTtlMinutes", 45, new Date());
    try {
      expect(
        (
          await call(forgotPassword, "POST", "/api/auth/password/forgot", {
            json: { email: `nobody-${stamp}@folioviv.test` },
          })
        ).status,
      ).toBe(202);
      expect(
        (await call(forgotPassword, "POST", "/api/auth/password/forgot", { json: { email: a.email } })).status,
      ).toBe(202);
      const [mail] = await query<{ body_text: string; template: string }>(
        "SELECT body_text, template FROM mail_outbox WHERE to_email = $1 ORDER BY created_at DESC LIMIT 1",
        [a.email],
      );
      expect(mail!.template).toBe("password-reset");
      expect(mail!.body_text).toContain("45 min");
      const [link] = await query<{ minutes: number }>(
        "SELECT round(extract(epoch FROM expires_at - created_at) / 60)::int AS minutes FROM password_resets WHERE account_id = $1 AND used_at IS NULL",
        [a.id],
      );
      expect(link!.minutes).toBe(45);
      const token = /token=(ae1\.[A-Za-z0-9_-]+)/.exec(decodeURIComponent(mail!.body_text))![1]!;
      const tries = await Promise.all(
        [1, 2].map(() =>
          call(resetPassword, "POST", "/api/auth/password/reset", {
            json: { token, password: "a-brand-new-password" },
          }),
        ),
      );
      expect(tries.map((t) => t.status).sort()).toEqual([200, 400]);
      expect((await call(listSessions, "GET", "/api/me/sessions", { cookie: a.token })).status).toBe(401);
    } finally {
      await appSettings().reset(admin, { scope: "global", id: "" }, "auth.passwordResetTtlMinutes", new Date());
    }
  });

  it("lists the sign-ins, signs the others out, and changing the password does the same", async () => {
    const a = await account("sess");
    await createSession(a.id, { ip: "198.51.100.7", userAgent: "vitest-b" });
    const list = (await call(listSessions, "GET", "/api/me/sessions", { cookie: a.token })).body.sessions as {
      current: boolean;
      ip: string;
    }[];
    expect(list).toHaveLength(2);
    expect(list.filter((s) => s.current)).toHaveLength(1);
    expect(JSON.stringify(list)).not.toMatch(/token/i);
    expect(
      (await call(signOutOthers, "POST", "/api/me/sessions/sign-out-others", { cookie: a.token })).body.signedOut,
    ).toBe(1);
    await createSession(a.id, { ip: null, userAgent: null });
    expect(
      (
        await call(changePassword, "POST", "/api/me/password", {
          cookie: a.token,
          json: { current: "wrong", next: "another-long-password" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await call(changePassword, "POST", "/api/me/password", {
          cookie: a.token,
          json: { current: PASSWORD, next: "another-long-password" },
        })
      ).status,
    ).toBe(200);
    expect((await call(listSessions, "GET", "/api/me/sessions", { cookie: a.token })).body.sessions).toHaveLength(1);
  });

  it("exports the member's data (the shops they run too) and deletes the account after the password — the shop's books stay", async () => {
    const a = await account("gone");
    const shop = (
      await call(saveShop, "POST", "/api/walker/shop", {
        cookie: a.token,
        json: { name: "À moi", legalName: "À moi", address: "1 rue Test", slug: `a-moi-${stamp}`, ownerName: "Éric" },
      })
    ).body.shopId as string;
    const out = await call(exportAccount, "GET", "/api/me/account-export", { cookie: a.token });
    expect(out.res.headers.get("content-disposition")).toContain("folioviv-account.json");
    expect(out.body).toMatchObject({
      account: { email: a.email },
      shops: [{ id: shop, name: "À moi" }],
      clientFiles: [],
    });
    expect(JSON.stringify(out.body)).not.toMatch(/password_hash|token_hash/);
    expect(
      (await call(deleteAccount, "POST", "/api/me/delete", { cookie: a.token, json: { password: "nope" } })).status,
    ).toBe(403);
    expect(
      (await call(deleteAccount, "POST", "/api/me/delete", { cookie: a.token, json: { password: PASSWORD } })).status,
    ).toBe(200);
    expect(await query("SELECT 1 FROM accounts WHERE id = $1", [a.id])).toHaveLength(0);
    expect((await call(getProfile, "GET", "/api/me/profile", { cookie: a.token })).status).toBe(401);
    expect(await query("SELECT 1 FROM shops WHERE id = $1 AND owner_id IS NULL", [shop])).toHaveLength(1);
  });

  /** A published shop created by one account, with a second owner; both can sign in and delete their account. */
  const sharedShop = async (tag: string) => {
    const [creator, partner] = [await account(`creator-${tag}`), await account(`partner-${tag}`)];
    await query("UPDATE accounts SET email_verified_at = now() WHERE id = ANY($1)", [[creator.id, partner.id]]);
    const slug = `duo-${tag}-${stamp}`.slice(0, 40).replace(/-$/, "");
    const { shopId } = await openBookableShop(creator.token, `Duo ${tag}`, slug);
    await query("INSERT INTO memberships (scope_id, account_id, role, created_at) VALUES ($1, $2, 'owner', now())", [
      shopId,
      partner.id,
    ]);
    return { creator, partner, shopId, slug };
  };
  const leaveFolioviv = (who: { token: string }) =>
    call(deleteAccount, "POST", "/api/me/delete", { cookie: who.token, json: { password: PASSWORD } });

  it("hands the shop to the remaining owner when its creator deletes their account: still public, one audit line", async () => {
    const { creator, partner, shopId, slug } = await sharedShop("self");
    expect((await leaveFolioviv(creator)).status).toBe(200);
    expect(await publicShop(db(), slug)).toMatchObject({ shop: { id: shopId } });
    expect(await query("SELECT owner_id FROM shops WHERE id = $1", [shopId])).toEqual([{ owner_id: partner.id }]);
    expect(
      await query(
        "SELECT actor_id, actor_label, detail FROM audit_log WHERE action = 'shop.handed_over' AND target_id = $1",
        [shopId],
      ),
    ).toEqual([{ actor_id: null, actor_label: "deleted account", detail: { from: creator.id, to: partner.id } }]);
  });

  const DETAILS = {
    ownerName: "Mathilde",
    bioFr: "Mathilde coupe depuis 2009.",
    bioEn: "Mathilde has cut hair since 2009.",
    publicPhone: "514 555 0142",
    publicEmail: "mathilde@example.com",
  };
  /** An owner saves the page of the shop, as its settings send it: the whole page each time. */
  const savePage = async (token: string, shopId: string, slug: string, details: Partial<typeof DETAILS>) => {
    const saved = await call(saveShop, "POST", `/api/walker/shop?shopId=${shopId}`, {
      cookie: token,
      json: { ...testShopPage("Studio Duo", slug), published: true, ...details },
    });
    expect(saved.status).toBe(200);
  };
  const EMPTY = { bioFr: "", bioEn: "", publicPhone: "", publicEmail: "" };

  /** The composed page of a shop, whose « Story » section says `body`; its title, its lead and the questions speak of the shop. */
  const composedPage = (body: { fr?: string; en?: string }) => {
    const page = documentFromLegacy({ sections: [{ id: "trust", visible: true }], trade: "salon" });
    const story = page.sections.find((section) => section.type === "story");
    Object.assign(story!, {
      settings: { body },
      text: { title: { fr: "Le salon", en: "The salon" }, lead: { fr: "Depuis 2009", en: "Since 2009" } },
    });
    const question = { fr: "Où se garer ?", en: "Where to park?" };
    const answer = { fr: "Dans la rue.", en: "On the street." };
    page.sections.splice(2, 0, {
      key: "s_faq",
      type: "faq",
      variant: "list",
      settings: {},
      blocks: [{ key: "b_1", type: "question", settings: { question, answer } }],
    } as unknown as (typeof page.sections)[number]);
    return page;
  };
  const pageCall = async (handler: unknown, method: string, token: string, shopId: string, json?: unknown) => {
    const answer = await apiCall(handler, method, `/x?shopId=${shopId}`, { token, json });
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
  };
  const STORY = { fr: "Je m'appelle Mathilde, je coupe depuis 2009.", en: "I am Mathilde, cutting since 2009." };
  const card = (signature: string, textFr = "Merci !") => ({
    kind: "note",
    x: 10,
    y: 10,
    rotation: 0,
    z: 1,
    attachment: "pin",
    textFr,
    textEn: "Thank you!",
    signature,
  });

  /** What the page of a shop says about the person who runs it: the settings, a translation, the composed page (archived, published, draft), a signed card. */
  const describedBy = async (token: string, shopId: string, slug: string) => {
    await savePage(token, shopId, slug, DETAILS);
    await query(
      `INSERT INTO shop_translations (shop_id, kind, ref_id, field, locale, text, status, source_hash)
       VALUES ($1, 'shop', $1, 'bio', 'es', 'Mathilde corta desde 2009.', 'auto', 'x'), ($1, 'shop', $1, 'tagline', 'es', 'Barrio', 'auto', 'x')`,
      [shopId],
    );
    for (const publish of [true, true, false]) {
      await pageCall(saveDraft, "PUT", token, shopId, composedPage(STORY));
      if (publish) {
        await pageCall(publishDraft, "POST", token, shopId);
      }
    }
    await pageCall(saveWall, "PUT", token, shopId, { texture: "brick", items: [card("Mathilde")] });
  };
  const PERSON = /mathilde|514 555 0142/i;
  /** What the page publishes, and every version of it the shop keeps: a draft or an old page can be published again. */
  const published = async (shopId: string, slug: string) => ({
    shop: await publicShop(db(), slug),
    page: await publishedShopPage(db(), shopId),
    versions: await query("SELECT status, doc FROM shop_page_versions WHERE shop_id = $1 ORDER BY version", [shopId]),
  });

  it("a shop handed over by a deletion publishes nothing about the person who left: no name, biography, phone or e-mail, in either language", async () => {
    const { creator, shopId, slug } = await sharedShop("page");
    await describedBy(creator.token, shopId, slug);
    const before = await published(shopId, slug);
    for (const part of [before.shop, before.page, ...before.versions]) {
      expect(JSON.stringify(part)).toMatch(PERSON);
    }
    expect((await leaveFolioviv(creator)).status).toBe(200);
    const after = await published(shopId, slug);
    expect(JSON.stringify(after)).not.toMatch(PERSON);
    expect(after.shop!.shop).toMatchObject({
      name: "Studio Duo",
      ownerName: "Studio Duo",
      taglineFr: "Quartier",
      bioFr: null,
      bioEn: null,
      publicPhone: null,
      publicEmail: null,
    });
    expect(JSON.stringify(after.shop!.translations)).toContain("Barrio");
  });

  it("the composed page and the wall of a shop handed over keep every other text: titles, leads, questions, the words of a card", async () => {
    const { creator, shopId, slug } = await sharedShop("kept");
    await describedBy(creator.token, shopId, slug);
    expect((await leaveFolioviv(creator)).status).toBe(200);
    const { shop, page, versions } = await published(shopId, slug);
    expect(page.page).toEqual(composedPage({}));
    expect(versions).toEqual(["archived", "published", "draft"].map((status) => ({ status, doc: composedPage({}) })));
    expect(shop!.community!.wall.items).toMatchObject([{ textFr: "Merci !", textEn: "Thank you!", signature: "" }]);
  });

  it("an owner the page does not go by who deletes their account changes nothing on it", async () => {
    const { creator, partner, shopId, slug } = await sharedShop("stay");
    await describedBy(creator.token, shopId, slug);
    const before = await published(shopId, slug);
    expect((await leaveFolioviv(partner)).status).toBe(200);
    expect(await published(shopId, slug)).toEqual(before);
  });

  it.each(["removed", "made a manager"])(
    "a first owner %s, who deletes their account later, is not on the page any more; the texts of the owner who stays are",
    async (how) => {
      const { creator, partner, shopId, slug } = await sharedShop(how === "removed" ? "ex" : "mgr");
      await describedBy(creator.token, shopId, slug);
      const params = { accountId: creator.id };
      const at = `/x?shopId=${shopId}`;
      const left = await (how === "removed"
        ? apiCall(removeMember, "DELETE", at, { token: partner.token, params })
        : apiCall(changeRole, "PATCH", at, { token: partner.token, params, json: { role: "manager" } }));
      expect(left.status).toBe(200);
      expect(JSON.stringify(await published(shopId, slug)), "a change of role takes nothing off").toMatch(PERSON);
      await savePage(partner.token, shopId, slug, { ...DETAILS, publicPhone: "514 555 0199" });
      await pageCall(saveWall, "PUT", partner.token, shopId, {
        texture: "brick",
        items: [card("Mathilde"), card("Béatrice", "À samedi")],
      });
      // The partner publishes the draft the first owner wrote: the words stay the first owner's.
      await pageCall(publishDraft, "POST", partner.token, shopId);
      expect((await leaveFolioviv(creator)).status).toBe(200);
      const after = await published(shopId, slug);
      expect(JSON.stringify(after)).not.toMatch(PERSON);
      expect(after.shop!.shop).toMatchObject({ bioFr: null, publicPhone: "514 555 0199", publicEmail: null });
      expect(after.shop!.community!.wall.items.map((item) => "signature" in item && item.signature).sort()).toEqual([
        "",
        "Béatrice",
      ]);
    },
  );

  it("a second owner who described themself on the page and deletes their account is not on it any more; the first owner's texts are", async () => {
    const { creator, partner, shopId, slug } = await sharedShop("second");
    const hers = { ownerName: "Béatrice", bioFr: "Béatrice colore.", bioEn: "Béatrice colours." };
    await savePage(creator.token, shopId, slug, { ...DETAILS, ...EMPTY, publicPhone: "514 555 0111" });
    await savePage(partner.token, shopId, slug, { ...EMPTY, ...hers, publicPhone: "514 555 0111" });
    await pageCall(saveDraft, "PUT", partner.token, shopId, composedPage({ fr: "Béatrice, coloriste." }));
    await pageCall(publishDraft, "POST", creator.token, shopId);
    await pageCall(saveWall, "PUT", partner.token, shopId, { texture: "brick", items: [card("Béatrice")] });
    expect((await leaveFolioviv(partner)).status).toBe(200);
    const after = await published(shopId, slug);
    expect(JSON.stringify(after)).not.toMatch(/béatrice/i);
    expect(after.shop!.shop).toMatchObject({ ownerName: "Studio Duo", bioFr: null, publicPhone: "514 555 0111" });
    expect(await query("SELECT owner_id, owner_details_removed_at FROM shops WHERE id = $1", [shopId])).toEqual([
      { owner_id: creator.id, owner_details_removed_at: null },
    ]);
  });

  /** The lines of the audit log that name a person: by the account, the e-mail as the author, or the e-mail in the detail. */
  const auditOf = (who: { id: string; email: string }) =>
    query<{ action: string; actor_label: string; ip: string | null; detail: unknown }>(
      `SELECT action, actor_label, ip, detail FROM audit_log
        WHERE actor_id::text = $1 OR target_id = $1 OR actor_label = $2 OR detail::text LIKE '%' || $2 || '%' ORDER BY id`,
      [who.id, who.email],
    );

  it("an owner who deletes their own account leaves no e-mail and no address in the audit log", async () => {
    const gone = await account("audit");
    await query(
      `INSERT INTO audit_log (actor_id, actor_label, action, detail, ip) VALUES
         ($1, $2, 'auth.signed_in', '{}', '203.0.113.5'), (NULL, 'someone', 'team.invited', $3, NULL)`,
      [gone.id, gone.email, JSON.stringify({ email: gone.email, role: "owner" })],
    );
    expect((await leaveFolioviv(gone)).status).toBe(200);
    const lines = await auditOf(gone);
    expect(JSON.stringify(lines)).not.toContain(gone.email);
    expect(lines).toEqual([
      { action: "auth.signed_in", actor_label: "deleted account", ip: null, detail: {} },
      { action: "account.deleted", actor_label: "deleted account", ip: null, detail: {} },
    ]);
    expect(
      await query("SELECT detail FROM audit_log WHERE actor_label = 'someone' AND detail->>'email' = $1", [gone.email]),
    ).toEqual([]);
  });

  it("a deletion that fails erases nothing, and the log does not say « deleted »", async () => {
    const { creator, shopId, slug } = await sharedShop("fail");
    await describedBy(creator.token, shopId, slug);
    const [file] = await query<{ id: string }>(
      "INSERT INTO clients (shop_id, full_name, email, account_id) VALUES ($1, 'Mathilde', $2, $3) RETURNING id",
      [shopId, creator.email, creator.id],
    );
    const before = await publicShop(db(), slug);
    // A row that still needs the account: the database refuses to delete it, after everything else is done.
    const holds = `holds_${randomUUID().replaceAll("-", "")}`;
    await query(`CREATE TABLE ${holds} (account_id uuid REFERENCES accounts (id))`);
    try {
      await query(`INSERT INTO ${holds} VALUES ($1)`, [creator.id]);
      expect((await leaveFolioviv(creator)).status).toBe(500);
    } finally {
      await query(`DROP TABLE ${holds}`);
    }
    expect(await publicShop(db(), slug)).toEqual(before);
    expect(await query("SELECT full_name, email, account_id FROM clients WHERE id = $1", [file!.id])).toEqual([
      { full_name: "Mathilde", email: creator.email, account_id: creator.id },
    ]);
    expect((await auditOf(creator)).map((line) => line.action)).not.toContain("account.deleted");
    expect((await leaveFolioviv(creator)).status, "and the person can try again").toBe(200);
  });

  it(
    "two owners who delete their account at the same time both go; the shop's books stay, unowned",
    LOCK_TEST,
    async () => {
      const { creator, partner, shopId } = await sharedShop("both");
      const settled = await behindTheOwnerRows(shopId, [() => leaveFolioviv(creator), () => leaveFolioviv(partner)]);
      expect(settled).toMatchObject([{ value: { status: 200 } }, { value: { status: 200 } }]);
      expect(await query("SELECT owner_id FROM shops WHERE id = $1", [shopId])).toEqual([{ owner_id: null }]);
    },
  );
});
