/** A still of the home, cut from one of our films and kept in `public/home/` at a few widths, in AVIF and in WebP. */
export interface HomePicture {
  name: string;
  widths: readonly number[];
  /** The size of the largest file: the box the browser keeps before the picture comes. */
  width: number;
  height: number;
  /** What a browser that reads neither `srcset` nor AVIF asks for. */
  fallback: string;
}

const file = (name: string, width: number, format: "avif" | "webp") => `/home/${name}-${width}.${format}`;

const picture = (name: string, widths: readonly number[], height: number): HomePicture => ({
  name,
  widths,
  width: widths.at(-1)!,
  height,
  fallback: file(name, widths.at(-1)!, "webp"),
});

/** Théo on guard: the film « Presque. » at 16.7 s. */
export const HERO_PHOTO = picture("theo-en-garde", [540, 810, 1080], 1350);
/** Théo and Sam in front of the full gym: the film « Presque. » at 32.05 s. */
export const STUDY_PHOTO = picture("salle-pleine", [540, 900], 933);

/** The `srcset` of a picture in one format. */
export const candidates = (of: HomePicture, format: "avif" | "webp"): string =>
  of.widths.map((width) => `${file(of.name, width, format)} ${width}w`).join(", ");
