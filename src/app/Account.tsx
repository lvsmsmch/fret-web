"use client";
import {
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
  type SubmitEvent,
} from "react";
import { ArrowLeft, LogOut, Pencil, Plus, X } from "lucide-react";
import { genres, type Song } from "@/catalog/model";
import { genreName, type Labels, type Lang } from "./copy";
import { Sheet } from "./Reader";
import { Failure, type Session } from "./useSession";

type Mode =
  | "login"
  | "start"
  | "verify"
  | "signup"
  | "forgot"
  | "check"
  | "reset"
  | "menu"
  | "create"
  | "version";
export type AccountHandle = { open: () => void };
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
const previous: Partial<Record<Mode, Mode>> = {
  start: "login",
  verify: "start",
  signup: "start",
  forgot: "login",
  check: "forgot",
  reset: "forgot",
  create: "menu",
  version: "menu",
};

export default function Account({
  ref,
  t,
  lang,
  session,
  song,
  added,
}: {
  ref: Ref<AccountHandle>;
  t: Labels;
  lang: Lang;
  session: Session;
  song?: Song;
  added: (created?: Song) => void;
}) {
  const { config, request } = session;
  const [mode, set] = useState<Mode>("login"),
    [busy, wait] = useState(false),
    [problem, fail] = useState(""),
    [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [content, write] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    google = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    open() {
      change(config.signed ? "menu" : "login");
      dialog.current?.showModal();
    },
  }));
  function change(next: Mode) {
    set(next);
    fail("");
    setCode("");
    write("");
  }
  const close = () => dialog.current?.close();
  function explain(e: unknown) {
    const status = e instanceof Failure ? e.status : 0;
    if (status === 429) return t.tooMany;
    if (status === 409) return t.taken;
    if (status === 400 || status === 401) {
      if (mode === "login") return t.wrongLogin;
      if (mode === "verify" || mode === "check") return t.wrongCode;
      if (mode === "signup" || mode === "reset") return t.passwordHint + ".";
    }
    return t.failed;
  }
  async function run(work: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await work();
    } catch (e) {
      fail(explain(e));
    } finally {
      wait(false);
    }
  }
  async function enter(action: string, data: object) {
    await request(action, data);
    session.signIn();
    close();
  }
  function loadGoogle() {
    const mount = google.current;
    const client_id = config.google;
    if (!mount || !client_id) return;
    const setup = () => {
      if (!mount.isConnected) return;
      const api = (window as Window & { google?: Google }).google?.accounts.id;
      if (!api) return fail(t.failed);
      api.initialize({
        client_id,
        callback: ({ credential }) =>
          void run(() => enter("google", { credential })),
      });
      api.renderButton(mount, { type: "standard", theme: "outline" });
    };
    if ("google" in window) return setup();
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = setup;
    script.onerror = () => fail(t.failed);
    document.head.appendChild(script);
  }
  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") || "");
    void run(async () => {
      switch (mode) {
        case "start":
        case "forgot":
          await request(mode, { email });
          return change(mode === "start" ? "verify" : "check");
        case "verify":
        case "check":
          await request(mode, { email, code });
          fail("");
          return set(mode === "verify" ? "signup" : "reset");
        case "signup":
        case "reset":
          return enter(mode, { email, code, password });
        case "login":
          return enter("login", { email, password });
        case "create":
        case "version": {
          const score = {
            content,
            tonality: String(form.get("tonality") || ""),
            capo: Number(form.get("capo")),
          };
          if (mode === "version") {
            await request("version", { ...score, id: song?.id });
            close();
            return added();
          }
          const created: Song = await request("create", {
            ...score,
            title: form.get("title"),
            artist: form.get("artist"),
            category: form.get("category"),
            visibility: Number(form.get("visibility")),
          });
          close();
          return added(created);
        }
      }
    });
  }
  const title = {
    login: t.signIn,
    start: t.signUp,
    verify: t.signUp,
    signup: t.signUp,
    forgot: t.resetTitle,
    check: t.resetTitle,
    reset: t.resetTitle,
    menu: t.account,
    create: t.addSong,
    version: t.addVersion,
  }[mode];
  const command = {
    login: t.signIn,
    start: t.sendCode,
    verify: t.verify,
    signup: t.signUp,
    forgot: t.sendCode,
    check: t.verify,
    reset: t.resetDone,
    menu: "",
    create: t.publish,
    version: t.publishVersion,
  }[mode];
  const writing = mode === "create" || mode === "version",
    asksCode = mode === "verify" || mode === "check",
    asksPassword = mode === "login" || mode === "signup" || mode === "reset";
  const goBack = previous[mode];
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className={writing ? "wide" : undefined}
      onClose={() => {
        change("login");
        setEmail("");
      }}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === e.currentTarget && !writing) close();
      }}
    >
      <div className="dialog-head">
        {goBack && (
          <button
            aria-label={t.back}
            disabled={busy}
            onClick={() => change(goBack)}
          >
            <ArrowLeft />
          </button>
        )}
        <h2>{title}</h2>
        <button aria-label={t.close} onClick={close}>
          <X />
        </button>
      </div>
      {mode === "menu" ? (
        <div className="menu">
          {config.catalog && (
            <>
              <button onClick={() => change("create")}>
                <Plus />
                {t.addSong}
              </button>
              {song && (
                <button onClick={() => change("version")}>
                  <Pencil />
                  <span>
                    {t.addVersion}
                    <small>{song.title}</small>
                  </span>
                </button>
              )}
            </>
          )}
          <button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await session.signOut();
                close();
              })
            }
          >
            <LogOut />
            {t.signOut}
          </button>
          {problem && <p role="alert">{problem}</p>}
        </div>
      ) : (
        <form key={mode} onSubmit={submit}>
          <fieldset disabled={busy}>
            {!writing && !asksCode && (
              <label>
                {t.email}
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  readOnly={mode === "signup" || mode === "reset"}
                />
              </label>
            )}
            {asksCode && (
              <label>
                <span>
                  {t.inbox} <b>{email}</b>
                </span>
                <input
                  className="code"
                  aria-label={t.code}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  value={code}
                  required
                  placeholder="000000"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
              </label>
            )}
            {asksPassword && (
              <label>
                {mode === "reset" ? t.newPassword : t.password}
                <input
                  type="password"
                  name="password"
                  placeholder={mode === "login" ? undefined : t.passwordHint}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  minLength={mode === "login" ? undefined : 8}
                  required
                />
              </label>
            )}
            {mode === "create" && (
              <>
                <div className="pair">
                  <label>
                    {t.song}
                    <input required name="title" maxLength={60} />
                  </label>
                  <label>
                    {t.artist}
                    <input name="artist" maxLength={60} />
                  </label>
                </div>
                <div className="pair">
                  <label>
                    {t.genre}
                    <select name="category">
                      {genres.map((g) => (
                        <option key={g} value={g}>
                          {genreName(g, lang)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t.visibility}
                    <select name="visibility">
                      <option value="1">{t.private}</option>
                      <option value="0">{t.public}</option>
                    </select>
                  </label>
                </div>
              </>
            )}
            {writing && (
              <>
                <div className="pair">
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
                      max="12"
                      name="capo"
                    />
                  </label>
                </div>
                <label>
                  {t.sheet}
                  <textarea
                    rows={7}
                    value={content}
                    maxLength={8000}
                    required
                    placeholder={t.sheetHint}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
                {content.trim() && (
                  <div className="preview">
                    <small>{t.preview}</small>
                    <Sheet content={content} />
                  </div>
                )}
              </>
            )}
            {problem && <p role="alert">{problem}</p>}
            <button className="primary">{busy ? t.loading : command}</button>
            {mode === "login" && (
              <>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => change("start")}
                >
                  {t.signUp}
                </button>
                {config.google && (
                  <div ref={google}>
                    <button
                      type="button"
                      className="secondary"
                      onClick={loadGoogle}
                    >
                      {t.google}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="link"
                  onClick={() => change("forgot")}
                >
                  {t.forgot}
                </button>
              </>
            )}
          </fieldset>
        </form>
      )}
    </dialog>
  );
}
