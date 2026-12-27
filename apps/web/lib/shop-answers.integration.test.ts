import { randomBytes } from "node:crypto";

import { publicShop } from "@folioviv/db";
import { accounts } from "@folioviv/db/schema";
import { SAINT_HENRI_EMAILS, seedSaintHenri } from "@folioviv/db/seed-walker";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { nextFreeTimeOf } from "@/lib/closing-call-read";
import { db, migrate, pool } from "@/lib/db";
import { buildStorefront } from "@/lib/storefront";
import { seedDemoShopsAlone } from "@/lib/test-demo-shops";

/** The three answers of the four demo shops, from their seeds and the real availability (CI's PostgreSQL; locally DATABASE_IT=1 DATABASE_URL=…). */
const enabled = process.env.DATABASE_IT === "1" && !!process.env.DATABASE_URL;
const NOW = new Date("2026-11-18T15:00:00Z"); // a Wednesday, 10:00 in Montréal

describe.runIf(enabled)("what the demo shops answer on their first screen (krizaka-internal#8249)", () => {
  beforeAll(async () => {
    await migrate();
    await seedDemoShopsAlone();
    await db()
      .insert(accounts)
      .values(SAINT_HENRI_EMAILS.map((email) => ({ email, passwordHash: "x" })))
      .onConflictDoNothing();
    await seedSaintHenri(db(), randomBytes(32), NOW);
  });
  afterAll(async () => {
    await pool().end();
  });

  it.each([
    [
      "pattes-saint-henri",
      "Saint-Henri, Griffintown, Pointe-Saint-Charles",
      "Dès 18 $ | 20 à 60 min",
      "Aujourd'hui 13 h",
    ],
    ["cedre-ciseaux", "Saint-Henri, Montréal", "Dès 25 $ | 20 min à 3 h", "Aujourd'hui 12 h"],
    ["encre-vive", "Mile End, Montréal", "Dès 180 $ | 20 min à 4 h · un service gratuit", "Demain 10 h"],
    ["ferland-conseil", "Mile End, Montréal", "Dès 150 $ | 20 min à 3 h · un service gratuit", "Demain 10 h"],
  ])("%s says where, how much and when", async (slug, where, price, when) => {
    const page = (await publicShop(db(), slug))!;
    const nextTime = await nextFreeTimeOf({ page, locale: "fr", now: NOW });
    const { answers } = buildStorefront({ page, locale: "fr", now: NOW, nextTime });
    const plain = answers.map((a) =>
      [a.value, a.details]
        .filter(Boolean)
        .join(" | ")
        .replace(/[\u00a0\u202f]/g, " "),
    );
    expect(plain).toEqual([where, price, `${when} | Prochaine disponibilité`]);
  });
});
