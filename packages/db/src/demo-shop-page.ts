import { type ShopStarterId, shopStarters } from "@krizaka/ui/shop";
import { and, eq, inArray } from "drizzle-orm";

import type { Db } from "./client";
import { type CommunityChanges, seedDemoCommunity } from "./demo-community";
import { DEMO_MEDIA, isBorrowedMedia, isDemoMedia } from "./demo-media-rule";
import type { MediaInput } from "./service-shop";
import { MediaRole, shopMedia, shops } from "./schema";
import { publishedShopPage, publishShopPageDraft, saveShopPageDraft } from "./shop-page-versions";

/**
 * The two demo shops' page (folioviv#403, #404): the photos of the shop-page ADR (generated, in the Krizaka banner style, no faces, on the media CDN under
 * `sites/folioviv/demo/`) and the document each publishes. Seeded through the product's own operations; a second run changes nothing it already holds.
 */
/** The CDN address of a demo photo: `<name>.<10 hex of its SHA-256>.webp`, a URL that never changes content. */
const photo = (name: string, hash: string) => `${DEMO_MEDIA}/${name}.${hash}.webp`;

type Shot = Pick<MediaInput, "url" | "altFr" | "altEn" | "captionFr" | "captionEn">;

export interface DemoPage {
  /** The shop's address (the demo's slug). */
  slug: string;
  starter: ShopStarterId;
  cover: Shot;
  gallery: Shot[];
  /** The gallery composition this demo shows instead of its starter's (folioviv#481: the salon shows the mosaic, so the dev seed and the deployed demo draw it). */
  galleryVariant?: "mosaic";
}

export const DEMO_PAGES: readonly DemoPage[] = [
  {
    slug: "cedre-ciseaux",
    starter: "baseStudio",
    galleryVariant: "mosaic",
    cover: {
      url: photo("salon-cover", "dfc17581a8"),
      altFr: "Le salon, vu de la porte : trois fauteuils devant de grands miroirs",
      altEn: "The salon seen from the door: three chairs in front of big mirrors",
    },
    gallery: [
      {
        url: photo("salon-chair", "4df3bb0234"),
        altFr: "Un fauteuil de coiffure devant le miroir",
        altEn: "A hairdressing chair in front of the mirror",
        captionFr: "Le fauteuil",
        captionEn: "The chair",
      },
      {
        url: photo("salon-tools", "81031c1f8d"),
        altFr: "Ciseaux et peigne sur le comptoir en bois",
        altEn: "Scissors and a comb on the wooden counter",
        captionFr: "Ciseaux et peigne",
        captionEn: "Scissors and comb",
      },
      {
        url: photo("salon-colour", "042945a98b"),
        altFr: "Un bol de couleur et son pinceau",
        altEn: "A colour bowl and its brush",
        captionFr: "La couleur",
        captionEn: "Colour",
      },
      {
        url: photo("salon-mirror", "db7697793d"),
        altFr: "Le grand miroir du salon, sa lumière du matin",
        altEn: "The salon's big mirror in the morning light",
      },
      { url: photo("salon-basin", "1533cb757b"), altFr: "Le bac à shampoing", altEn: "The shampoo basin" },
      {
        url: photo("salon-towels", "6022ec9cf7"),
        altFr: "Des serviettes chaudes, pliées",
        altEn: "Warm towels, folded",
        captionFr: "Serviettes chaudes",
        captionEn: "Hot towels",
      },
      {
        url: photo("salon-brushes", "f621d129e4"),
        altFr: "Des brosses rangées au mur",
        altEn: "Brushes hung on the wall",
      },
      { url: photo("salon-shelf", "9827f05cf8"), altFr: "L'étagère des produits", altEn: "The product shelf" },
      {
        url: photo("salon-station", "eb6e99b10a"),
        altFr: "Un poste de travail prêt pour la première cliente",
        altEn: "A work station ready for the first client",
      },
    ],
  },
  {
    slug: "pattes-saint-henri",
    starter: "baseAtHome",
    cover: {
      url: photo("pets-cover", "18173bdfbf"),
      altFr: "Un chien en laisse, de dos, au bord du canal",
      altEn: "A dog on a leash, seen from behind, by the canal",
    },
    gallery: [
      {
        url: photo("pets-canal", "e710e6cd0d"),
        altFr: "Deux chiens couchés dans l'herbe près du canal",
        altEn: "Two dogs lying in the grass by the canal",
        captionFr: "Le canal",
        captionEn: "The canal",
      },
      {
        url: photo("pets-leash", "f6f96137c9"),
        altFr: "Des laisses accrochées près de la porte, une gamelle d'eau dessous",
        altEn: "Leashes hanging by the door above a water bowl",
        captionFr: "Les laisses",
        captionEn: "The leashes",
      },
      {
        url: photo("pets-ball", "61b264c8bf"),
        altFr: "Un chien saute pour attraper une balle au parc",
        altEn: "A dog jumping for a ball in the park",
      },
      {
        url: photo("pets-door", "0dec425388"),
        altFr: "Un chien assis devant une porte rouge",
        altEn: "A dog sitting by a red front door",
      },
      {
        url: photo("pets-leaves", "6b5b489f89"),
        altFr: "Un petit chien court dans les feuilles d'automne",
        altEn: "A small dog running through autumn leaves",
      },
      {
        url: photo("pets-snow", "02ca68ac48"),
        altFr: "Un chien en manteau rouge marche dans une rue enneigée",
        altEn: "A dog in a red coat walking down a snowy street",
        captionFr: "Dans la neige",
        captionEn: "In the snow",
      },
      {
        url: photo("pets-stairs", "a0de15a260"),
        altFr: "Un chien assis dans un escalier extérieur",
        altEn: "A dog sitting on outdoor stairs",
      },
    ],
  },
];

type HeldPhoto = typeof shopMedia.$inferSelect;

const addressesOf = (m: HeldPhoto) => [m.url, m.webmUrl, m.mp4Url].filter((url) => url !== null);
const isBorrowed = (m: HeldPhoto) => addressesOf(m).some(isBorrowedMedia);
/** A photo a seed put there: the demo's, or a borrowed one an older seed left. Any other photo is the owner's. */
const isSeeded = (m: HeldPhoto) => isBorrowed(m) || addressesOf(m).every(isDemoMedia);

/**
 * Puts the demo's photos on a shop that holds none, or that holds a borrowed one. Answers whether anything changed. Only the rows a
 * seed wrote are deleted: the owner's cover and gallery stay as they are, and the demo's fill only the part she left empty.
 */
export async function seedDemoPhotos(db: Db, shopId: string, demo: DemoPage): Promise<boolean> {
  const held = await db.select().from(shopMedia).where(eq(shopMedia.shopId, shopId));
  if (held.length > 0 && !held.some(isBorrowed)) return false;
  const seeded = held.filter(isSeeded).map((m) => m.id);
  const owned = new Set(held.filter((m) => !isSeeded(m)).map((m) => m.role));
  const wanted = [
    { ...demo.cover, role: MediaRole.Cover, wide: true },
    ...demo.gallery.map((shot) => ({ ...shot, role: MediaRole.Gallery, wide: false })),
  ].map((shot, position) => ({ ...shot, shopId, position }));
  const missing = wanted.filter((shot) => !owned.has(shot.role));
  await db.transaction(async (tx) => {
    await tx.delete(shopMedia).where(and(eq(shopMedia.shopId, shopId), inArray(shopMedia.id, seeded)));
    if (missing.length > 0) await tx.insert(shopMedia).values(missing);
  });
  return true;
}

/** The dog walker's page: her own seed (`seed-walker.ts`) and the job that runs on dev read her photos here. */
export const WALKER_PAGE: DemoPage = DEMO_PAGES.find((d) => d.slug === "pattes-saint-henri")!;

/**
 * The dog walker's photos, place and page on a database that already holds her shop; null when it does not. Her owner's address is a secret of the deployment,
 * so the shop is known by `showcase`, which only the seeds write: a shop that merely took her address is left as it is.
 */
export async function refreshWalkerShop(
  db: Db,
): Promise<{ replaced: boolean; published: boolean; community: CommunityChanges } | null> {
  const [shop] = await db
    .select({ id: shops.id })
    .from(shops)
    .where(and(eq(shops.slug, WALKER_PAGE.slug), eq(shops.showcase, true)));
  if (!shop) return null;
  const community = await seedDemoCommunity(db, shop.id, WALKER_PAGE.slug);
  const replaced = await seedDemoPhotos(db, shop.id, WALKER_PAGE);
  return { replaced, published: await publishDemoDocument(db, shop.id, WALKER_PAGE), community };
}

/** Publishes the demo's document, once: the same document is never published twice. Answers whether it did. */
async function publishDemoDocument(db: Db, shopId: string, demo: DemoPage): Promise<boolean> {
  const target = structuredClone(shopStarters[demo.starter]);
  if (demo.galleryVariant) {
    for (const section of target.sections) {
      if (section.type === "gallery") {
        section.variant = demo.galleryVariant;
      }
    }
  }
  const { page, version } = await publishedShopPage(db, shopId);
  if (version !== null && JSON.stringify(page) === JSON.stringify(target)) {
    return false;
  }
  await saveShopPageDraft(db, shopId, target, null);
  await publishShopPageDraft(db, shopId, null);
  return true;
}

/** Puts the demo's photos on the shop and publishes its document. */
export async function seedDemoPage(
  db: Db,
  shopId: string,
  demo: DemoPage,
): Promise<{ photos: number; published: boolean }> {
  await seedDemoPhotos(db, shopId, demo);
  return { photos: demo.gallery.length + 1, published: await publishDemoDocument(db, shopId, demo) };
}

/** Every demo shop that exists in this database gets its page (a shop that is not there is skipped: the seeds of the others create them). */
export async function seedDemoPages(
  db: Db,
  pages: readonly DemoPage[] = DEMO_PAGES,
): Promise<{ slug: string; photos: number; published: boolean }[]> {
  const out = [];
  for (const demo of pages) {
    const [shop] = await db
      .select({ id: shops.id })
      .from(shops)
      .where(and(eq(shops.slug, demo.slug), eq(shops.showcase, true)));
    if (shop) out.push({ slug: demo.slug, ...(await seedDemoPage(db, shop.id, demo)) });
  }
  return out;
}
