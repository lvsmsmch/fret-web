import { cookies } from "next/headers";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { genres, page, song, version } from "@/catalog/model";

const cookie = "__Host-fret";
const settings = {
  httpOnly: true,
  secure: true,
  sameSite: "strict",
  path: "/",
  maxAge: 60 * 60 * 24 * 60,
} as const;
const account = () =>
  process.env.FRET_ACCOUNTS === "enabled" && !!process.env.FRET_ORIGIN;
const catalog = () => process.env.FRET_SOURCE === "http";
const client = () => process.env.FRET_GOOGLE_CLIENT_ID || "";
const send = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const login = z.object({
  userLoginInfo: z.object({
    sessionToken: z.string().min(1),
    id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  }),
  userPrivateInfo: z.object({ isGuest: z.literal(false) }),
});
const email = z.email().max(254),
  code = z.string().regex(/^\d{6}$/),
  password = z.string().min(8).max(128),
  id = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
const score = {
  content: z.string().trim().min(1).max(8000),
  tonality: z.string().max(8),
  capo: z.number().int().min(0).max(24),
};
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("login"), email, password }),
  z.object({ action: z.literal("start"), email }),
  z.object({ action: z.literal("verify"), email, code }),
  z.object({ action: z.literal("signup"), email, code, password }),
  z.object({ action: z.literal("forgot"), email }),
  z.object({ action: z.literal("check"), email, code }),
  z.object({ action: z.literal("reset"), email, code, password }),
  z.object({ action: z.literal("google"), credential: z.string().max(8000) }),
  z.object({ action: z.literal("logout") }),
  z.object({
    action: z.literal("list"),
    cursor: z.string().max(512).optional(),
  }),
  z.object({ action: z.literal("favorite"), id, save: z.boolean() }),
  z.object({ action: z.literal("version"), id, ...score }),
  z.object({
    action: z.literal("create"),
    title: z.string().trim().min(1).max(60),
    artist: z.string().trim().max(60),
    category: z.enum(genres),
    visibility: z.union([z.literal(1), z.literal(0)]),
    ...score,
  }),
]);
class ApiFailure extends Error {
  constructor(public status: number) {
    super();
  }
}
async function api(path: string, token?: string, body?: object) {
  const multipart = body instanceof FormData;
  const res = await fetch("https://api.fret.q7apps.online/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body && !multipart ? { "Content-Type": "application/json" } : {}),
    },
    body: multipart ? body : JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok)
    throw new ApiFailure(
      [400, 401, 403, 404, 409, 429].includes(res.status) ? res.status : 502,
    );
  const result = await res.json();
  if (result.status !== 200) throw new ApiFailure(502);
  return result.data;
}
export async function GET() {
  if (!account()) return send({ enabled: false });
  const jar = await cookies();
  const state = { enabled: true, google: client(), catalog: catalog() };
  const token = jar.get(cookie)?.value;
  if (!token) return send({ ...state, signed: false });
  try {
    login.parse(await api("auth/me", token));
    return send({ ...state, signed: true });
  } catch (error) {
    if (error instanceof ApiFailure && error.status === 401) {
      jar.set(cookie, "", { ...settings, maxAge: 0 });
      return send({ ...state, signed: false });
    }
    return send({ error: "Unavailable" }, 502);
  }
}
export async function POST(request: Request) {
  if (!account()) return send({}, 404);
  if (
    request.headers.get("origin") !== process.env.FRET_ORIGIN ||
    request.headers.get("x-fret") !== "1" ||
    request.headers.get("content-type") !== "application/json"
  )
    return send({}, 403);
  const jar = await cookies();
  const token = jar.get(cookie)?.value;
  try {
    const raw = await request.text();
    if (raw.length > 20000) return send({}, 413);
    const parsed = input.safeParse(JSON.parse(raw));
    if (!parsed.success) return send({}, 400);
    const { action, ...rest } = parsed.data;
    const data = parsed.data;
    if (action === "start" || action === "verify") {
      await api("auth/email/signup/" + action, undefined, rest);
      return send({ ok: true });
    }
    if (action === "forgot" || action === "check") {
      await api(
        "auth/email/" +
          (action === "forgot" ? "forgot-password" : "reset/verify"),
        undefined,
        rest,
      );
      return send({ ok: true });
    }
    if (
      data.action === "google" ||
      action === "login" ||
      action === "signup" ||
      data.action === "reset"
    ) {
      let path =
        action === "signup" ? "auth/email/signup/complete" : "auth/email/login";
      let payload: object = rest;
      if (data.action === "reset") {
        await api("auth/email/reset-password", undefined, {
          email: data.email,
          code: data.code,
          newPassword: data.password,
        });
        payload = { email: data.email, password: data.password };
      }
      if (data.action === "google") {
        const audience = client();
        if (!audience) return send({}, 403);
        const ticket = await new OAuth2Client(audience).verifyIdToken({
          audience,
          idToken: data.credential,
        });
        if (!ticket.getPayload()?.email_verified) return send({}, 403);
        path = "auth/google";
        payload = { googleToken: data.credential };
      }
      const result = login.parse(
        await api(path, undefined, {
          ...payload,
          deviceId: crypto.randomUUID(),
        }),
      );
      jar.set(cookie, result.userLoginInfo.sessionToken, settings);
      return send({ ok: true });
    }
    if (!token) return send({}, 401);
    if (action === "logout") {
      try {
        await api("auth/logout", token, {});
      } finally {
        jar.set(cookie, "", { ...settings, maxAge: 0 });
      }
      return send({ ok: true });
    }
    if (!catalog()) return send({}, 403);
    const me = login.parse(await api("auth/me", token));
    if (data.action === "list") {
      const params = new URLSearchParams({ size: "100" });
      if (data.cursor) params.set("cursor", data.cursor);
      return send(
        page.parse(
          await api(
            "users/" + me.userLoginInfo.id + "/liked-songs?" + params,
            token,
          ),
        ),
      );
    }
    if (data.action === "favorite") {
      await api(
        "songs/" + data.id + (data.save ? "/like" : "/unlike"),
        token,
        {},
      );
      return send({ ok: true });
    }
    if (data.action === "version") {
      const result = version.parse(
        await api("songs/" + data.id + "/versions", token, {
          content: data.content,
          capo: data.capo,
          tonality: data.tonality,
        }),
      );
      return send({ id: result.id });
    }
    if (data.action === "create") {
      const form = new FormData();
      for (const [k, v] of Object.entries({
        ...rest,
        description: "",
        tags: "",
      }))
        form.set(k, String(v));
      return send(song.parse(await api("songs", token, form)));
    }
    return send({}, 400);
  } catch (e) {
    const status =
      e instanceof ApiFailure ? e.status : e instanceof SyntaxError ? 400 : 502;
    if (status === 401) jar.set(cookie, "", { ...settings, maxAge: 0 });
    return send({ error: "Request failed" }, status);
  }
}
