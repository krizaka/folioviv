import { type ShopStarterId, shopStarters } from "@krizaka/ui/shop";
import { and, asc, eq } from "drizzle-orm";

import type { Db } from "./client";
import { seedDemoCommunity } from "./demo-community";
import { DEMO_MEDIA } from "./demo-media-rule";
import { type MediaInput, saveShopMedia } from "./service-shop";
import { MediaRole, shopMedia, shops } from "./schema";
import { publishedShopPage, publishShopPageDraft, saveShopPageDraft } from "./shop-page-versions";

/**
 * The two demo shops' page (folioviv#403, #404): the photos of the shop-page ADR (generated, in the Krizaka banner style, no faces, on the media CDN under
 * `sites/folioviv/demo/`) and the document each publishes. The other compositions of the trade are offered by the public switch
 * (`demoLooksOf`), not stored. Seeded through the product's own operations; a second run changes nothing it already holds.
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
    starter: "salonCompact",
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
    starter: "petsRoute",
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

const media = (s: Shot, wide = false): MediaInput => ({ ...s, wide });

/** Whether the shop already shows exactly these photos, in this order: writing them again would replace every row. */
async function holdsPhotos(db: Db, shopId: string, demo: DemoPage): Promise<boolean> {
  const held = await db
    .select({
      role: shopMedia.role,
      url: shopMedia.url,
      altFr: shopMedia.altFr,
      altEn: shopMedia.altEn,
      captionFr: shopMedia.captionFr,
      captionEn: shopMedia.captionEn,
      wide: shopMedia.wide,
    })
    .from(shopMedia)
    .where(eq(shopMedia.shopId, shopId))
    .orderBy(asc(shopMedia.position));
  const row = (role: MediaRole, s: Shot, wide: boolean) => ({
    role,
    url: s.url,
    altFr: s.altFr,
    altEn: s.altEn,
    captionFr: s.captionFr ?? null,
    captionEn: s.captionEn ?? null,
    wide,
  });
  const wanted = [row(MediaRole.Cover, demo.cover, true), ...demo.gallery.map((g) => row(MediaRole.Gallery, g, false))];
  return JSON.stringify(held) === JSON.stringify(wanted);
}

/** Puts the demo's photos on the shop, in place of what it held. Answers whether anything changed. */
export async function seedDemoPhotos(db: Db, shopId: string, demo: DemoPage): Promise<boolean> {
  if (await holdsPhotos(db, shopId, demo)) return false;
  await saveShopMedia(db, shopId, { cover: media(demo.cover, true), gallery: demo.gallery.map((g) => media(g)) });
  return true;
}

/** The dog walker's page: her own seed (`seed-walker.ts`) and the job that runs on dev read her photos here. */
export const WALKER_PAGE: DemoPage = DEMO_PAGES.find((d) => d.slug === "pattes-saint-henri")!;

/**
 * The dog walker's photos and place on a database that already holds her shop; null when it does not. Her owner's address is a secret of the deployment,
 * so the shop is known by `showcase`, which only the seeds write: a shop that merely took her address is left as it is.
 */
export async function refreshWalkerPhotos(db: Db): Promise<boolean | null> {
  const [shop] = await db
    .select({ id: shops.id })
    .from(shops)
    .where(and(eq(shops.slug, WALKER_PAGE.slug), eq(shops.showcase, true)));
  if (!shop) return null;
  await seedDemoCommunity(db, shop.id, WALKER_PAGE.slug);
  return seedDemoPhotos(db, shop.id, WALKER_PAGE);
}

/** Puts the demo's photos on the shop and publishes its document once (the same document is never published twice). */
export async function seedDemoPage(
  db: Db,
  shopId: string,
  demo: DemoPage,
): Promise<{ photos: number; published: boolean }> {
  await seedDemoPhotos(db, shopId, demo);
  const target = structuredClone(shopStarters[demo.starter]);
  if (demo.galleryVariant) {
    for (const section of target.sections) {
      if (section.type === "gallery") {
        section.variant = demo.galleryVariant;
      }
    }
  }
  const { page, version } = await publishedShopPage(db, shopId);
  if (version !== null && JSON.stringify(page) === JSON.stringify(target))
    return { photos: demo.gallery.length + 1, published: false };
  await saveShopPageDraft(db, shopId, target, null);
  await publishShopPageDraft(db, shopId, null);
  return { photos: demo.gallery.length + 1, published: true };
}

/** Every demo shop that exists in this database gets its page (a shop that is not there is skipped: the seeds of the others create them). */
export async function seedDemoPages(
  db: Db,
  pages: readonly DemoPage[] = DEMO_PAGES,
): Promise<{ slug: string; photos: number; published: boolean }[]> {
  const out = [];
  for (const demo of pages) {
    const [shop] = await db.select({ id: shops.id }).from(shops).where(eq(shops.slug, demo.slug));
    if (shop) out.push({ slug: demo.slug, ...(await seedDemoPage(db, shop.id, demo)) });
  }
  return out;
}
