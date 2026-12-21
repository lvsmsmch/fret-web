import { source, Unavailable } from "@/catalog/source";
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const value = (k: string) => query.get(k)?.trim() || "";
  const q = value("q"),
    id = value("id"),
    artist = value("artist"),
    category = value("category"),
    sort = value("sort"),
    size = Number(value("size") || 24),
    cursor = Number(value("cursor") || (artist ? 0 : 1));
  try {
    if (
      q.length > 50 ||
      artist.length > 200 ||
      category.length > 40 ||
      (id && !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) ||
      !Number.isInteger(size) ||
      size < 1 ||
      size > 50 ||
      !Number.isInteger(cursor) ||
      cursor < (artist ? 0 : 1) ||
      cursor > (artist ? 1e6 : q ? 20 : 50)
    )
      throw new Unavailable(400);
    const store = source(request);
    const result = id
      ? await store.detail(id)
      : query.has("ideas")
        ? await store.ideas(value("lang"))
        : await store.list({ q, artist, category, sort, size, cursor });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return Response.json(
      { error: "Unavailable" },
      { status: e instanceof Unavailable ? e.status : 502 },
    );
  }
}
