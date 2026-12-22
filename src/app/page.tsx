"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  Moon,
  Search,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import { genres, type Detail, type Page, type Song } from "@/catalog/model";
import Account, { type AccountHandle } from "./Account";
import { browserLanguage, copy, genreName, languages, type Lang } from "./copy";
import { setPref, usePref } from "./prefs";
import Reader from "./Reader";
import { Artists, Photo, Placeholder, SongTable } from "./Songs";
import { useSession } from "./useSession";

type View = {
  song: string;
  artist: string;
  saved: boolean;
  q: string;
  genre: string;
  sort: string;
};
const home: View = {
  song: "",
  artist: "",
  saved: false,
  q: "",
  genre: "",
  sort: "popular",
};
function fromAddress(): View {
  const p = new URLSearchParams(location.search);
  const genre = p.get("genre") || "";
  return {
    song: p.get("song") || "",
    artist: p.get("artist") || "",
    saved: p.has("saved"),
    q: (p.get("q") || "").slice(0, 50),
    genre: genres.some((g) => g === genre) ? genre : "",
    sort: p.get("sort") === "new" ? "new" : "popular",
  };
}
function address(v: View) {
  if (v.song) return "/?song=" + encodeURIComponent(v.song);
  if (v.artist) return "/?artist=" + encodeURIComponent(v.artist);
  if (v.saved) return "/?saved";
  const p = new URLSearchParams();
  if (v.q.trim()) p.set("q", v.q);
  if (v.genre) p.set("genre", v.genre);
  if (v.sort === "new") p.set("sort", v.sort);
  return "/" + (p.size ? "?" + p : "");
}

export default function Home() {
  const lang = usePref("lang", "en", browserLanguage) as Lang,
    theme = usePref("theme", "dark");
  const t = copy[lang] ?? copy.en;
  const session = useSession();
  const [view, setView] = useState<View>(),
    [page, setPage] = useState<Page>(),
    [detail, setDetail] = useState<Detail>(),
    [loading, setLoading] = useState(true),
    [error, fail] = useState(0),
    [variant, version] = useState(0),
    [toast, notify] = useState("");
  const input = useRef<HTMLInputElement>(null),
    account = useRef<AccountHandle>(null);
  // Going back should show the same rows at the same height, without a reload.
  const lists = useRef(new Map<string, Page>()),
    charts = useRef(new Map<string, Detail>()),
    heights = useRef(new Map<string, number>()),
    current = useRef(""),
    active = useRef<AbortController | undefined>(undefined),
    typing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    toasting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  async function load(next: View, cursor = "") {
    clearTimeout(typing.current);
    active.current?.abort();
    const key = address(next);
    const abort = new AbortController();
    active.current = abort;
    fail(0);
    if (next.saved) return setLoading(false);
    setLoading(true);
    try {
      const params = new URLSearchParams(
        next.song
          ? { id: next.song }
          : next.artist
            ? { artist: next.artist, cursor }
            : {
                q: next.q.trim(),
                category: next.genre,
                sort: next.sort,
                cursor,
              },
      );
      const res = await fetch("/api/songs?" + params, { signal: abort.signal });
      if (!res.ok) throw res.status;
      const data = await res.json();
      if (abort.signal.aborted) return;
      if (next.song) {
        charts.current.set(next.song, data);
        setDetail(data);
      } else {
        const before = cursor ? lists.current.get(key)?.songs || [] : [];
        const known = new Set(before.map((s) => s.id));
        const merged = {
          ...data,
          songs: [
            ...before,
            ...(data as Page).songs.filter((s) => !known.has(s.id)),
          ],
        };
        lists.current.set(key, merged);
        setPage(merged);
      }
      setLoading(false);
    } catch (e) {
      if (abort.signal.aborted) return;
      fail(typeof e === "number" ? e : 502);
      setLoading(false);
    }
  }
  /** Shows a view from memory when possible and asks the server otherwise. */
  function show(next: View, keep = false) {
    const key = address(next);
    current.current = key;
    setView(next);
    version(0);
    fail(0);
    if (next.song) {
      const known = charts.current.get(next.song);
      setDetail(known);
      if (known) {
        active.current?.abort();
        return setLoading(false);
      }
    } else {
      const known = lists.current.get(key);
      if (known) {
        active.current?.abort();
        clearTimeout(typing.current);
        setPage(known);
        return setLoading(false);
      }
      if (!keep) setPage(undefined);
    }
    void load(next);
  }
  function go(change: Partial<View>) {
    const next = { ...home, ...change };
    if (address(next) !== current.current)
      history.pushState({ fret: true }, "", address(next));
    show(next);
    window.scrollTo(0, 0);
  }
  function refine(change: Partial<View>) {
    const next = {
      ...home,
      ...view,
      ...change,
      song: "",
      artist: "",
      saved: false,
    };
    history.replaceState(history.state, "", address(next));
    show(next, true);
  }
  function find(q: string) {
    const inList = !view?.song && !view?.artist && !view?.saved;
    const next = { ...home, q };
    if (inList) history.replaceState(history.state, "", address(next));
    else history.pushState({ fret: true }, "", address(next));
    // Wait for a pause in typing, but keep the field itself immediate.
    active.current?.abort();
    clearTimeout(typing.current);
    current.current = address(next);
    setView(next);
    fail(0);
    setLoading(true);
    if (!inList) setPage(undefined);
    typing.current = setTimeout(() => show(next, true), q ? 220 : 0);
  }
  function back() {
    if (history.state?.fret) history.back();
    else go({});
  }
  function say(text: string) {
    notify(text);
    clearTimeout(toasting.current);
    toasting.current = setTimeout(() => notify(""), 2600);
  }
  function openSong(song: Song) {
    // A private song of your own exists only in the saved list.
    const partial = view?.saved && !charts.current.has(song.id);
    if (partial) charts.current.set(song.id, { song, versions: [] });
    go({ song: song.id });
    if (partial)
      fetch("/api/songs?id=" + encodeURIComponent(song.id))
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((full: Detail) => {
          charts.current.set(song.id, full);
          if (current.current === address({ ...home, song: song.id }))
            setDetail(full);
        })
        .catch(() => {});
  }
  const latest = useRef({ show });
  useEffect(() => {
    latest.current = { show };
  });
  useEffect(() => {
    history.scrollRestoration = "manual";
    let restore = 0;
    function sync() {
      const next = fromAddress();
      latest.current.show(next);
      const y = heights.current.get(address(next)) || 0;
      cancelAnimationFrame(restore);
      restore = requestAnimationFrame(() =>
        requestAnimationFrame(() => window.scrollTo(0, y)),
      );
    }
    function remember() {
      heights.current.set(current.current, window.scrollY);
    }
    function shortcut(e: KeyboardEvent) {
      const at = document.activeElement?.tagName || "";
      if (
        e.key === "/" &&
        !document.querySelector("dialog[open]") &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(at)
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener("popstate", sync);
    window.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("keydown", shortcut);
    const timer = setTimeout(sync, 0);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(restore);
      window.removeEventListener("popstate", sync);
      window.removeEventListener("scroll", remember);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const song = view?.song ? detail?.song : undefined;
  useEffect(() => {
    const parts = song
      ? [song.title, song.artist]
      : [view?.artist || (view?.saved && t.saved) || view?.q];
    document.title = [...parts, "Fret"].filter(Boolean).join(" · ");
  }, [song, view, t]);

  const signed = !!session.config.signed && !!session.config.catalog;
  const { library } = session;
  const wantsLibrary = signed && (!!view?.song || !!view?.saved);
  const libraryRef = useRef(library);
  useEffect(() => {
    libraryRef.current = library;
  });
  useEffect(() => {
    if (wantsLibrary) libraryRef.current().catch(() => {});
  }, [wantsLibrary]);

  const songs = (view?.saved ? session.saved : page?.songs) || [];
  const marked = !!song && !!session.saved?.some((s) => s.id === song.id);
  const plain = !view?.song && !view?.artist && !view?.saved;
  const waiting = view?.saved
    ? signed && !session.saved
    : loading && !page && !error;
  return (
    <div className={"app" + (view?.song ? " reading" : "")}>
      <header>
        <nav>
          <Link
            className="brand"
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              go({});
            }}
          >
            <i />
            Fret
          </Link>
          <search className="search">
            <Search />
            <input
              ref={input}
              type="text"
              enterKeyHint="search"
              autoComplete="off"
              aria-label={t.search}
              placeholder={t.search}
              maxLength={50}
              value={view?.q || ""}
              onChange={(e) => find(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
            {view?.q ? (
              <button
                aria-label={t.clear}
                onClick={() => {
                  find("");
                  input.current?.focus();
                }}
              >
                <X />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </search>
          <div className="prefs">
            {signed && (
              <button
                className="saved-entry"
                aria-label={t.saved}
                title={t.saved}
                aria-current={view?.saved ? "page" : undefined}
                onClick={() => go({ saved: true })}
              >
                <Bookmark fill={view?.saved ? "currentColor" : "none"} />
              </button>
            )}
            <button
              aria-label={t.theme}
              title={t.theme}
              onClick={() =>
                setPref("theme", theme === "light" ? "dark" : "light")
              }
            >
              {theme === "light" ? <Moon /> : <Sun />}
            </button>
            <select
              aria-label={t.language}
              value={lang}
              onChange={(e) => setPref("lang", e.target.value)}
            >
              {languages.map((l) => (
                <option value={l} key={l}>
                  {l.toUpperCase()}
                </option>
              ))}
            </select>
            {session.config.enabled && (
              <button
                className="account-entry"
                aria-label={session.config.signed ? t.account : t.signIn}
                onClick={() => account.current?.open()}
              >
                <UserRound />
                <span>{session.config.signed ? t.account : t.signIn}</span>
              </button>
            )}
            {session.config.enabled && (
              <Account
                ref={account}
                t={t}
                lang={lang}
                session={session}
                song={song}
                added={(created) => {
                  lists.current.clear();
                  if (created) {
                    charts.current.set(created.id, {
                      song: created,
                      versions: [],
                    });
                    go({ song: created.id });
                  } else if (song) {
                    charts.current.delete(song.id);
                    say(t.published);
                    void load({ ...home, song: song.id });
                  }
                }}
              />
            )}
          </div>
        </nav>
      </header>
      <main>
        {!plain && view && (
          <div className="crumb">
            <button aria-label={t.back} title={t.back} onClick={back}>
              <ArrowLeft />
            </button>
            {view.song ? (
              song && (
                <>
                  <Photo song={song} />
                  <div className="heading">
                    <h1>{song.title}</h1>
                    {song.artist && (
                      <button
                        className="artist-link"
                        onClick={() => go({ artist: song.artist })}
                      >
                        {song.artist}
                      </button>
                    )}
                  </div>
                  {!!detail?.versions.length && (
                    <select
                      aria-label={t.version}
                      value={variant}
                      onChange={(e) => version(+e.target.value)}
                    >
                      {[detail.song, ...detail.versions].map((s, i) => (
                        <option key={i} value={i}>
                          {t.version} {i + 1}
                          {s.tonality ? " · " + s.tonality : ""}
                        </option>
                      ))}
                    </select>
                  )}
                  {session.config.enabled && session.config.catalog && (
                    <button
                      className="save"
                      aria-label={marked ? t.unsave : t.save}
                      title={marked ? t.unsave : t.save}
                      aria-pressed={marked}
                      onClick={() => {
                        if (!signed) return account.current?.open();
                        session.toggle(song).catch(() => say(t.failed));
                      }}
                    >
                      <Bookmark fill={marked ? "currentColor" : "none"} />
                    </button>
                  )}
                </>
              )
            ) : (
              <>
                {view.artist && page?.songs[0] && (
                  <Photo song={page.songs[0]} large />
                )}
                <div className="heading">
                  <h1>{view.artist || t.saved}</h1>
                </div>
              </>
            )}
          </div>
        )}
        {error ? (
          <div className="notice" role="alert">
            <p>
              {error === 404 ? t.missing : error === 429 ? t.limit : t.error}
            </p>
            {error === 404 ? (
              <button className="primary" onClick={() => go({})}>
                {t.home}
              </button>
            ) : (
              <button
                className="primary"
                onClick={() => view && void load(view)}
              >
                {t.retry}
              </button>
            )}
          </div>
        ) : view?.song ? (
          detail ? (
            <Reader
              key={view.song + ":" + variant}
              song={{ ...detail.song, ...detail.versions[variant - 1] }}
              t={t}
            />
          ) : (
            <div
              className="sheet-placeholder"
              role="status"
              aria-label={t.loading}
            >
              {[42, 68, 57, 74, 38, 61, 70, 49].map((w, i) => (
                <i key={i} style={{ width: w + "%" }} />
              ))}
            </div>
          )
        ) : (
          <>
            {plain && !view?.q && view?.sort !== "new" && page && (
              <Artists
                key={view?.genre}
                songs={songs}
                t={t}
                open={(artist) => go({ artist })}
              />
            )}
            {plain && (
              <div className="filters">
                <h2>{view?.q.trim() ? t.results : t.all}</h2>
                {!view?.q.trim() && (
                  <>
                    <div className="segment" role="group" aria-label={t.sort}>
                      {["popular", "new"].map((s) => (
                        <button
                          key={s}
                          aria-pressed={(view?.sort || "popular") === s}
                          onClick={() => refine({ sort: s })}
                        >
                          {s === "new" ? t.new : t.popular}
                        </button>
                      ))}
                    </div>
                    <div className="chips" role="group" aria-label={t.genre}>
                      {["", ...genres].map((g) => (
                        <button
                          key={g}
                          aria-pressed={(view?.genre || "") === g}
                          onClick={() => refine({ genre: g })}
                        >
                          {g ? genreName(g, lang) : t.anyGenre}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            {waiting ? (
              <Placeholder label={t.loading} />
            ) : songs.length ? (
              <SongTable
                songs={songs}
                stale={loading && plain}
                lang={lang}
                t={t}
                open={openSong}
                openArtist={
                  view?.artist ? undefined : (artist) => go({ artist })
                }
              />
            ) : (
              <div className="notice">
                <p>{view?.saved ? t.noSaved : t.empty}</p>
                {view?.saved && <small>{t.noSavedHint}</small>}
                <button className="primary" onClick={() => go({})}>
                  {t.home}
                </button>
              </div>
            )}
            {!view?.saved && page?.nextCursor && (
              <button
                className="more"
                disabled={loading}
                onClick={() => view && void load(view, page.nextCursor!)}
              >
                {loading ? t.loading : t.more}
              </button>
            )}
            <footer>
              <a href="https://play.google.com/store/apps/details?id=com.lvsmsmch.fret">
                {t.android}
              </a>
              <a
                href={
                  page?.live
                    ? "https://fret.q7apps.online/artists/credits/"
                    : "/credits.html"
                }
              >
                {t.credits}
              </a>
              <a href="https://fret.q7apps.online/privacy/">{t.privacy}</a>
              <a href="https://fret.q7apps.online/terms/">{t.terms}</a>
            </footer>
          </>
        )}
      </main>
      <div className="toast" role="status">
        {toast && <p>{toast}</p>}
      </div>
    </div>
  );
}
