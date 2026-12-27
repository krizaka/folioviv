import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { values } from "@krizaka/tokens";
import { ImageResponse } from "next/og";

import { PRODUCT_NAME } from "@/lib/brand";
import { homeWords } from "@/lib/home-page";
import type { Locale } from "@/lib/i18n";

export const dynamic = "force-static";

const SIZE = { width: 1200, height: 630 };
const MARK = 80;

/** « En développement, sur invitation »: the first sentence of the home's state, the one every build says. */
const stage = (locale: Locale) => homeWords(locale).state.closed.split(".", 1)[0];

/** The favicon, which is the mark of @krizaka/ui (`scripts/sync-brand-icons.mjs`). */
async function markSource() {
  const mark = await readFile(join(process.cwd(), "app", "icon.svg"));
  return `url(data:image/svg+xml;base64,${mark.toString("base64")})`;
}

/** The social card, drawn at build: the name, the home's own headline in French then in English, and the state of the access. */
export async function GET() {
  const colour = values.dark;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 32,
        padding: 80,
        lineHeight: 1.2,
        background: colour.surface0,
        color: colour.textPrimary,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24, fontSize: 56 }}>
        <div style={{ width: MARK, height: MARK, backgroundImage: await markSource(), backgroundSize: "100% 100%" }} />
        <div>{PRODUCT_NAME}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 64 }}>
        {homeWords("fr").hero.title.map((sentence) => (
          <div key={sentence}>{sentence}</div>
        ))}
      </div>
      <div style={{ fontSize: 34, color: colour.textSecondary }}>{homeWords("en").hero.title.join(" ")}</div>
      <div
        style={{
          alignSelf: "flex-start",
          padding: "10px 20px",
          border: `3px solid ${colour.borderStrong}`,
          fontSize: 28,
          color: colour.textSecondary,
        }}
      >
        {`${stage("fr")} · ${stage("en")}`}
      </div>
    </div>,
    SIZE,
  );
}
