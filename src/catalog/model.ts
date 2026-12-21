import { z } from "zod";
export const genres = [
  "pop",
  "rock",
  "rap",
  "indie",
  "electronic",
  "kpop",
  "metal",
  "punk",
  "postpunk",
  "country",
  "rnb",
  "folk",
  "bard",
  "blues",
  "jazz",
  "classical",
  "other",
] as const;
export const version = z.object({
  id: z.string(),
  tonality: z.string().nullish(),
  capo: z.number().int().min(0).max(24).default(0),
  content: z.string().default(""),
});
export const song = version.extend({
  title: z.string(),
  artist: z.string().default(""),
  category: z.string(),
  meter: z.string().optional(),
  portrait: z
    .string()
    .regex(/^[a-z0-9_-]+$/i)
    .optional(),
});
export const page = z.object({
  songs: z.array(song),
  live: z.boolean().optional(),
  nextCursor: z.string().nullish(),
});
export type Song = z.infer<typeof song>;
export type Page = z.infer<typeof page>;
export type Detail = { song: Song; versions: z.infer<typeof version>[] };
export type Browse = {
  q: string;
  category: string;
  sort: string;
  size: number;
  cursor: number;
  artist: string;
};
export interface Catalog {
  list(params: Browse): Promise<Page>;
  detail(id: string): Promise<Detail>;
  ideas(lang: string): Promise<string[]>;
}
