import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { illustrated } from "./photos";
import { withCapo } from "./standards";
import { z } from "zod";
import { examples } from "./examples";
import { page, song, version, type Catalog } from "./model";
export class Unavailable extends Error {
  constructor(public status: number) {
    super();
  }
}
const local: Catalog = {
  async list({ q, artist, category, sort, size, cursor }) {
    const songs = examples.filter(
      (s) =>
        (!artist || s.artist === artist) &&
        (!category || s.category === category) &&
        [s.title, s.artist].some((t) =>
          t
            .toLowerCase()
            .replaceAll("’", "'")
            .includes(q.toLowerCase().replaceAll("’", "'")),
        ),
    );
    if (sort === "new") songs.reverse();
    const offset = artist ? cursor : (cursor - 1) * size;
    return {
      songs: songs.slice(offset, offset + size),
      nextCursor:
        offset + size < songs.length
          ? String(artist ? offset + size : cursor + 1)
          : null,
    };
  },
  async detail(id) {
    const found = examples.find((s) => s.id === id);
    if (!found) throw new Unavailable(404);
    return { song: found, versions: [withCapo(found, 2)] };
  },
  async ideas() {
    return examples.slice(0, 3).map((s) => s.title);
  },
};
const visible = song
  .extend({ visibility: z.literal(0) })
  .transform((s) =>
    song.parse({ ...s, meter: undefined, portrait: undefined }),
  );
function quotaHeaders(request?: Request) {
  const key = process.env.WEB_BFF_KEY;
  if (process.env.VERCEL !== "1" || !key || key.length < 32) return undefined;
  const ip = request?.headers.get("x-vercel-forwarded-for");
  if (!ip || !isIP(ip)) return undefined;
  const bucket = createHmac("sha256", key)
    .update(new Date().toISOString().slice(0, 10) + "|" + ip)
    .digest("hex");
  return { "X-Web-Key": key, "X-Client-Ip": bucket };
}

export function source(request?: Request): Catalog {
  if (!process.env.FRET_SOURCE || process.env.FRET_SOURCE === "local")
    return local;
  if (process.env.FRET_SOURCE !== "http") throw new Unavailable(503);
  async function get<T>(path: string, validator: z.ZodType<T>) {
    const response = await fetch(
      "https://api.fret.q7apps.online/public/" + path,
      {
        cache: "no-store",
        redirect: "error",
        headers: quotaHeaders(request),
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!response.ok)
      throw new Unavailable(
        [400, 404, 429].includes(response.status) ? response.status : 502,
      );
    return validator.parse((await response.json()).data);
  }
  return {
    async list({ artist, q, category, sort, size, cursor }) {
      const params = new URLSearchParams({
        size: String(size),
        cursor: String(cursor),
      });
      const path = artist ? "artists/songs" : q ? "songs/search" : "songs";
      if (artist) params.set("name", artist);
      else if (q) params.set("q", q);
      else {
        params.set("sort", sort);
        if (category) params.set("category", category);
      }
      const data = await get(
        path + "?" + params,
        page.extend({ songs: z.array(visible) }),
      );
      if (!artist && cursor >= (q ? 20 : 50)) data.nextCursor = null;
      return { ...data, live: true, songs: await illustrated(data.songs) };
    },
    async detail(id) {
      const path = "songs/" + encodeURIComponent(id);
      const [s, v] = await Promise.all([
        get(path, visible),
        get(
          path + "/versions",
          z.object({ versions: z.array(version).default([]) }),
        ),
      ]);
      return { song: (await illustrated([s]))[0], versions: v.versions };
    },
    async ideas(lang) {
      return (
        await get(
          "songs/search/ideas?lang=" + encodeURIComponent(lang),
          z.object({ suggestions: z.array(z.string()) }),
        )
      ).suggestions;
    },
  };
}
