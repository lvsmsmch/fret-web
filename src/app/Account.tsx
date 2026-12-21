"use client";
import { useEffect, useRef, useState } from "react";
import { UserRound, X, Bookmark, Plus } from "lucide-react";
import type { Lang } from "./copy";
import { copy } from "./copy";
import { genres, type Song, type Page } from "@/catalog/model";
import Reader, { Sheet } from "./Reader";
const text = {
  en: [
    "Account",
    "Sign in",
    "Create account",
    "Email",
    "Password",
    "Send code",
    "Email code",
    "Verify",
    "Sign out",
    "Saved songs",
    "Add song",
    "Add version",
    "Save song",
    "Remove from saved",
    "Private",
    "Public",
    "Preview",
    "Save",
    "Saved",
    "Something went wrong. Check your details and retry.",
    "No saved songs",
    "Chord sheet",
    "Publish version",
    "At least 8 characters",
    "Check your inbox",
  ],
  de: [
    "Konto",
    "Anmelden",
    "Registrieren",
    "E-Mail",
    "Passwort",
    "Code senden",
    "E-Mail-Code",
    "Prüfen",
    "Abmelden",
    "Gespeichert",
    "Song hinzufügen",
    "Version hinzufügen",
    "Song merken",
    "Entfernen",
    "Privat",
    "Öffentlich",
    "Vorschau",
    "Speichern",
    "Gespeichert",
    "Fehler. Bitte Angaben prüfen und erneut versuchen.",
    "Keine gespeicherten Songs",
    "Text mit Akkorden",
    "Version veröffentlichen",
    "Mindestens 8 Zeichen",
    "Postfach prüfen",
  ],
  ru: [
    "Аккаунт",
    "Войти",
    "Регистрация",
    "Email",
    "Пароль",
    "Отправить код",
    "Код из письма",
    "Проверить",
    "Выйти",
    "Избранное",
    "Добавить песню",
    "Добавить вариант",
    "В избранное",
    "Убрать из избранного",
    "Приватная",
    "Публичная",
    "Предпросмотр",
    "Сохранить",
    "Сохранено",
    "Проверьте данные и повторите попытку.",
    "Пока нет избранных песен",
    "Текст с аккордами",
    "Опубликовать вариант",
    "Не менее 8 символов",
    "Проверьте почту",
  ],
};
type Mode =
  | "login"
  | "start"
  | "verify"
  | "signup"
  | "list"
  | "create"
  | "version"
  | "read";
type Config = {
  catalog: boolean;
  enabled: boolean;
  signed: boolean;
  google?: string;
};
type Google = {
  accounts: {
    id: {
      initialize: (options: {
        client_id: string;
        callback: (data: { credential: string }) => void;
      }) => void;
      renderButton: (el: HTMLElement, options: object) => void;
    };
  };
};
export default function Account({
  lang,
  song,
  refresh,
}: {
  lang: Lang;
  song?: Song;
  refresh: () => void;
}) {
  const t = copy[lang],
    l = text[lang];
  const [config, configure] = useState<Config>(),
    [mode, set] = useState<Mode>("login"),
    [busy, wait] = useState(false),
    [error, fail] = useState(false),
    [message, notify] = useState(""),
    [email, mail] = useState(""),
    [code, verify] = useState(""),
    [saved, update] = useState<Song[]>([]),
    [loaded, ready] = useState(false),
    [content, write] = useState(""),
    [reading, read] = useState<Song>();
  const dialog = useRef<HTMLDialogElement>(null),
    google = useRef<HTMLDivElement>(null);
  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then(configure)
      .catch(() => fail(true));
  }, []);
  async function request(action: string, data: object = {}) {
    const res = await fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Fret": "1" },
      body: JSON.stringify({ action, ...data }),
    });
    if (res.status === 401) {
      configure((c) => c && { ...c, signed: false });
      set("login");
      update([]);
    }
    if (!res.ok) throw Error();
    return res.json();
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail(false);
    notify("");
    try {
      await fn();
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  async function library() {
    set("list");
    ready(false);
    if (!config?.catalog) {
      update([]);
      ready(true);
      return;
    }
    let cursor: string | undefined;
    const all: Song[] = [];
    do {
      const result: Page = await request("list", { cursor });
      all.push(...result.songs);
      if (result.nextCursor && cursor === result.nextCursor) throw Error();
      cursor = result.nextCursor || undefined;
    } while (cursor);
    update(all);
    ready(true);
  }
  async function login(action: string, data: object) {
    await request(action, data);
    configure((c) => c && { ...c, signed: true });
    verify("");
    mail("");
    await library();
  }
  function googleLogin() {
    const mount = google.current;
    if (!mount || !config?.google) return;
    const client_id = config.google;
    const setup = () => {
      if (!mount.isConnected) return;
      const api = (window as Window & { google?: Google }).google?.accounts.id;
      if (!api) {
        fail(true);
        return;
      }
      api.initialize({
        client_id,
        callback: ({ credential }) =>
          void run(() => login("google", { credential })),
      });
      api.renderButton(mount, { type: "standard", theme: "outline" });
    };
    if ("google" in window) {
      setup();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = setup;
    script.onerror = () => fail(true);
    document.head.appendChild(script);
  }
  function change(m: Mode) {
    set(m);
    fail(false);
    notify("");
    write("");
  }
  if (!config?.enabled) return null;
  const isSaved = saved.some((x) => x.id === song?.id);
  const title = {
    login: 1,
    start: 2,
    verify: 6,
    signup: 2,
    list: config.catalog ? 9 : 0,
    create: 10,
    version: 11,
    read: 9,
  }[mode];
  return (
    <>
      <button
        className="account-entry"
        title={config.signed ? l[0] : l[1]}
        aria-label={config.signed ? l[0] : l[1]}
        onClick={() => {
          dialog.current?.showModal();
          change("login");
          if (config.signed) void run(library);
        }}
      >
        <UserRound />
        <span>{config.signed ? l[0] : l[1]}</span>
      </button>
      <dialog
        ref={dialog}
        onClose={() => {
          read(undefined);
          set("login");
          mail("");
          verify("");
          write("");
        }}
      >
        <div className="between">
          {["start", "verify", "signup"].includes(mode) && (
            <button
              className="go-back"
              disabled={busy}
              onClick={() => {
                verify("");
                change(
                  mode === "signup"
                    ? "verify"
                    : mode === "verify"
                      ? "start"
                      : "login",
                );
              }}
              aria-label={t.back}
            >
              ←
            </button>
          )}
          <h2>{l[title]}</h2>
          <button aria-label={t.close} onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        {error && <p role="alert">{l[19]}</p>}
        {message && <p role="status">{message}</p>}
        {busy && <p>{t.loading}</p>}
        <fieldset disabled={busy}>
          {mode === "list" ? (
            <>
              {config.catalog && (
                <button onClick={() => change("create")}>
                  <Plus />
                  {l[10]}
                </button>
              )}
              {config.catalog && song && loaded && (
                <>
                  <button
                    onClick={() =>
                      void run(async () => {
                        await request("favorite", {
                          id: song.id,
                          save: !isSaved,
                        });
                        await library();
                      })
                    }
                  >
                    <Bookmark />
                    {l[isSaved ? 13 : 12]}
                  </button>
                  <button onClick={() => change("version")}>{l[11]}</button>
                </>
              )}
              {!loaded && !busy && (
                <button onClick={() => void run(library)}>{t.retry}</button>
              )}
              {!config.catalog && (
                <p>
                  {
                    {
                      en: "Signed in to Fret",
                      ru: "Вы вошли в Fret",
                      de: "Bei Fret angemeldet",
                    }[lang]
                  }
                </p>
              )}
              {config.catalog && loaded && !saved.length && <p>{l[20]}</p>}
              {saved.map((s) => (
                <div key={s.id} className="between">
                  <button
                    onClick={() => {
                      read(s);
                      change("read");
                    }}
                  >
                    {s.title} · {s.artist}
                  </button>
                  <button
                    title={l[13]}
                    onClick={() =>
                      void run(async () => {
                        await request("favorite", { id: s.id, save: false });
                        await library();
                      })
                    }
                  >
                    <X />
                  </button>
                </div>
              ))}
              <button
                onClick={() =>
                  void run(async () => {
                    await request("logout");
                    configure({ ...config, signed: false });
                    update([]);
                    dialog.current?.close();
                  })
                }
              >
                {l[8]}
              </button>
            </>
          ) : mode === "read" && reading ? (
            <>
              <button
                onClick={() => {
                  read(undefined);
                  change("list");
                }}
              >
                {t.back}
              </button>
              <Reader song={reading} t={t} />
            </>
          ) : mode === "create" || mode === "version" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = Object.fromEntries(new FormData(e.currentTarget));
                void run(async () => {
                  const common = {
                    content,
                    tonality: data.tonality,
                    capo: Number(data.capo),
                  };
                  if (mode === "create")
                    await request("create", {
                      ...data,
                      ...common,
                      visibility: Number(data.visibility),
                    });
                  else await request("version", { ...common, id: song?.id });
                  notify(l[18]);
                  write("");
                  set("list");
                  refresh();
                });
              }}
            >
              {mode === "create" && (
                <>
                  <input
                    aria-label={t.song}
                    required
                    name="title"
                    placeholder={t.song}
                    maxLength={60}
                  />
                  <input
                    aria-label={t.artist}
                    name="artist"
                    placeholder={t.artist}
                    maxLength={60}
                  />
                  <select aria-label={t.genre} name="category">
                    {genres.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                  <select name="visibility" aria-label={l[14] + " / " + l[15]}>
                    <option value="1">{l[14]}</option>
                    <option value="0">{l[15]}</option>
                  </select>
                </>
              )}
              <label>
                {t.key}
                <input
                  name="tonality"
                  maxLength={8}
                  placeholder="Am"
                  pattern="[A-G][#b]?m?"
                />
              </label>
              <label>
                {t.capo}
                <input
                  type="number"
                  defaultValue="0"
                  min="0"
                  max="24"
                  name="capo"
                />
              </label>
              <textarea
                aria-label={l[21]}
                rows={5}
                value={content}
                maxLength={8000}
                required
                placeholder="[Am] … [G] …"
                onChange={(e) => write(e.target.value)}
              />
              <h3>{l[16]}</h3>
              <Sheet content={content} />
              <button className="primary" disabled={!content.trim()}>
                {l[mode === "version" ? 22 : 17]}
              </button>
              <button type="button" onClick={() => change("list")}>
                {t.back}
              </button>
            </form>
          ) : (
            <form
              key={mode}
              onSubmit={(e) => {
                e.preventDefault();
                const pwd = new FormData(e.currentTarget).get("password");
                void run(async () => {
                  if (mode === "start") {
                    await request(mode, { email });
                    set("verify");
                    notify(l[24]);
                  } else if (mode === "verify") {
                    await request(mode, { email, code });
                    set("signup");
                  } else
                    await login(mode, {
                      email,
                      password: pwd,
                      ...(mode === "signup" ? { code } : {}),
                    });
                });
              }}
            >
              <label>
                {l[3]}
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => mail(e.target.value)}
                  required
                  readOnly={mode === "signup" || mode === "verify"}
                />
              </label>
              {mode === "verify" && (
                <input
                  aria-label={l[6]}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  required
                  pattern="[0-9]{6}"
                  onChange={(e) => verify(e.target.value)}
                />
              )}
              {(mode === "login" || mode === "signup") && (
                <label>
                  {l[4]}
                  <input
                    type="password"
                    name="password"
                    placeholder={l[23]}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    minLength={8}
                    required
                  />
                </label>
              )}
              <button className="primary">
                {
                  l[
                    mode === "start"
                      ? 5
                      : mode === "verify"
                        ? 7
                        : mode === "signup"
                          ? 2
                          : 1
                  ]
                }
              </button>
              {mode === "login" && (
                <button type="button" onClick={() => change("start")}>
                  {l[2]}
                </button>
              )}
              <a
                href="https://fret.q7apps.online/privacy/"
                target="_blank"
                rel="noopener noreferrer"
              >
                {
                  {
                    en: "Privacy",
                    de: "Datenschutz",
                    ru: "Конфиденциальность",
                  }[lang]
                }
              </a>
              {config.google && mode === "login" && (
                <div ref={google}>
                  <button type="button" onClick={googleLogin}>
                    Google
                  </button>
                </div>
              )}
            </form>
          )}
        </fieldset>
      </dialog>
    </>
  );
}
