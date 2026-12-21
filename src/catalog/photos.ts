import "server-only";
import { z } from "zod";
import type { Song } from "./model";

const index = z.array(z.object({ name: z.string(), slug: z.string() }));
let cached: Promise<Map<string, string>> | undefined;
let validUntil = 0;
async function photos() {
  const result = await fetch("https://fret.q7apps.online/artists/index.json", {
    redirect: "error",
    signal: AbortSignal.timeout(2500),
    cache: "no-store",
  });
  if (!result.ok) throw Error("Artist index unavailable");
  const rows = index.parse(await result.json());
  const files = new Map<string, string>();
  for (const { name, slug } of rows) {
    if (/^[a-z0-9_-]+$/i.test(slug)) files.set(name.toLowerCase().trim(), slug);
  }
  return files;
}
// Server-owned artwork is optional. A failed image lookup must not hide a chart.
export async function illustrated(songs: Song[]) {
  if (!songs.length) return songs;
  if (!cached || Date.now() > validUntil) {
    validUntil = Date.now() + 3600000;
    cached = photos().catch(() => {
      validUntil = Date.now() + 60000;
      return new Map<string, string>();
    });
  }
  const files = await cached;
  return songs.map((s) => ({
    ...s,
    portrait: files.get(s.artist.trim().toLowerCase()),
  }));
}
