import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/account/route";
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
