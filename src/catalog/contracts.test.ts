import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as status, POST } from "../app/api/account/route";
import { GET } from "../app/api/songs/route";
const jar = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("server-only", () => ({}));
const origin = "https://example.test";
const upstream = vi.fn();
function post(body: object, from = origin) {
  return POST(
    new Request(origin + "/api/account", {
      method: "POST",
      headers: {
        origin: from,
        "content-type": "application/json",
        "x-fret": "1",
      },
      body: JSON.stringify(body),
    }),
  );
}
const reply = (data: unknown) => Response.json({ status: 200, data });
beforeEach(() => {
  vi.stubEnv("FRET_SOURCE", "http");
  vi.stubEnv("FRET_ACCOUNTS", "enabled");
  vi.stubEnv("FRET_ORIGIN", origin);
  vi.stubGlobal("fetch", upstream);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
test("untrusted origins, invalid payloads and anonymous writes fail locally", async () => {
  expect(
    (await post({ action: "logout" }, "https://cross.example")).status,
  ).toBe(403);
  expect(
    (await post({ action: "favorite", id: "../auth", save: true })).status,
  ).toBe(400);
  expect((await post({ action: "favorite", id: "A", save: true })).status).toBe(
    401,
  );
  expect(upstream).not.toHaveBeenCalled();
});
test("an upstream failure never establishes a session", async () => {
  upstream.mockResolvedValue(new Response(null, { status: 429 }));
  const result = await post({
    action: "login",
    email: "test@example.test",
    password: "test fixture",
  });
  expect(result.status).toBe(429);
  expect(jar.set).not.toHaveBeenCalled();
});
test("session tokens stay in the secure cookie and out of JSON", async () => {
  const token = crypto.randomUUID();
  upstream.mockResolvedValue(
    reply({
      userLoginInfo: { sessionToken: token, id: "A" },
      userPrivateInfo: { isGuest: false },
    }),
  );
  const result = await post({
    action: "login",
    email: "test@example.test",
    password: "test fixture",
  });
  expect(jar.set).toHaveBeenCalledWith("__Host-fret", token, {
    secure: true,
    sameSite: "strict",
    httpOnly: true,
    path: "/",
    maxAge: 5184000,
  });
  expect(await result.text()).not.toContain(token);
});
test("no search fallback, private text or forwarded visitor headers", async () => {
  const request = new Request(origin + "/api/songs?q=abc&cursor=2", {
    headers: { "X-Client-Ip": "untrusted", "X-Web-Key": "untrusted" },
  });
  upstream.mockResolvedValueOnce(new Response(null, { status: 429 }));
  expect((await GET(request)).status).toBe(429);
  const [url, opts] = upstream.mock.calls[0]!;
  expect(new URL(url).pathname).toBe("/public/songs/search");
  expect(new URL(url).searchParams.get("cursor")).toBe("2");
  expect(opts.headers).toBeUndefined();
  upstream.mockResolvedValueOnce(
    reply({
      songs: [{ id: "A", title: "Private", visibility: 1, category: "rock" }],
    }),
  );
  expect((await GET(request)).status).toBe(502);
});
test("audited mobile favorite maps to the authenticated like route", async () => {
  const token = crypto.randomUUID();
  jar.get.mockReturnValue({ value: token });
  upstream
    .mockResolvedValueOnce(
      reply({
        userLoginInfo: { sessionToken: token, id: "A" },
        userPrivateInfo: { isGuest: false },
      }),
    )
    .mockResolvedValueOnce(reply(null));
  expect(
    (await post({ action: "favorite", id: "xyz", save: true })).status,
  ).toBe(200);
  expect(upstream.mock.calls[1][0]).toMatch(/songs\/xyz\/like$/);
  expect(upstream.mock.calls[1][1].headers.Authorization).toBe(
    "Bearer " + token,
  );
});
test("an expired session is cleared without returning the token", async () => {
  jar.get.mockReturnValue({ value: crypto.randomUUID() });
  upstream.mockResolvedValueOnce(new Response(null, { status: 401 }));
  const r = await status();
  expect(await r.json()).toMatchObject({ signed: false });
  expect(jar.set).toHaveBeenCalledWith(
    "__Host-fret",
    "",
    expect.objectContaining({ maxAge: 0 }),
  );
});
test("local charts never reach account writes", async () => {
  vi.stubEnv("FRET_SOURCE", "local");
  jar.get.mockReturnValue({ value: "fixture" });
  expect(
    (await post({ action: "favorite", id: "demo", save: true })).status,
  ).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
});
test("live charts include versions, exclude account data and keep the rate key private", async () => {
  const secret = crypto.randomUUID();
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("WEB_BFF_KEY", secret);
  const ip = "192.0.2.3";
  const request = new Request(origin + "/api/songs?id=abc", {
    headers: { "x-vercel-forwarded-for": ip, "x-client-ip": "spoof" },
  });
  upstream
    .mockResolvedValueOnce(
      reply({
        id: "abc",
        artist: "Example",
        title: "Test",
        visibility: 0,
        category: "pop",
        author: { id: "internal" },
      }),
    )
    .mockResolvedValueOnce(reply({ versions: [{ id: "def", capo: 1 }] }))
    .mockResolvedValueOnce(
      Response.json([{ name: "Example", slug: "example" }]),
    );
  const r = await GET(request);
  expect(r.status).toBe(200);
  const body = await r.json();
  expect(body).toMatchObject({
    song: { portrait: "example" },
    versions: [{ id: "def", capo: 1 }],
  });
  expect(body.song.author).toBeUndefined();
  expect(JSON.stringify(body)).not.toContain(secret);
  const headers = upstream.mock.calls[0][1].headers;
  expect(headers["X-Client-Ip"]).toMatch(/^[a-f0-9]{64}$/);
  expect(headers["X-Web-Key"]).toBe(secret);
  expect(upstream.mock.calls[2][1].headers).toBeUndefined();
});
test("a password reset signs in with the new password only after the code is accepted", async () => {
  const token = crypto.randomUUID();
  const reset = {
    action: "reset",
    email: "test@example.test",
    code: "123456",
    password: "test fixture",
  };
  upstream.mockResolvedValueOnce(new Response(null, { status: 400 }));
  expect((await post(reset)).status).toBe(400);
  expect(upstream).toHaveBeenCalledTimes(1);
  expect(jar.set).not.toHaveBeenCalled();
  upstream.mockResolvedValueOnce(reply(null)).mockResolvedValueOnce(
    reply({
      userLoginInfo: { sessionToken: token, id: "A" },
      userPrivateInfo: { isGuest: false },
    }),
  );
  expect((await post(reset)).status).toBe(200);
  expect(upstream.mock.calls[1][0]).toMatch(/auth\/email\/reset-password$/);
  expect(JSON.parse(upstream.mock.calls[1][1].body)).toEqual({
    email: reset.email,
    code: reset.code,
    newPassword: reset.password,
  });
  expect(upstream.mock.calls[2][0]).toMatch(/auth\/email\/login$/);
  expect(jar.set.mock.calls[0][1]).toBe(token);
});
