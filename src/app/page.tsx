"use client";
import { artistPhoto } from "@/catalog/art";
import { genres } from "@/catalog/model";
import Account from "./Account";
import { useEffect, useState, useRef } from "react";
import {
  Search,
  Sun,
  Moon,
  ChevronRight,
  ChevronLeft,
  ArrowLeft,
  Globe2,
  ArrowUpDown,
  SlidersHorizontal,
  X,
  ArrowUpRight,
} from "lucide-react";
import { copy, type Lang } from "./copy";
import Reader, { chordNames } from "./Reader";
import type { Detail, Page, Song } from "@/catalog/model";
const art = (song: Song, cover = false) => {
  const photo = artistPhoto(song.artist, song.portrait);
  if (!photo) return {};
  return {
    backgroundImage:
      (cover
        ? "linear-gradient(180deg,rgba(6,10,16,.12) 18%,rgba(6,10,16,.18) 41%,rgba(5,9,15,.94) 100%),"
        : "") + photo.url,
    backgroundPosition: "center " + photo.y + "%",
  };
};
const monogram = (s: string) =>
  s
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join("") || "♪";

export default function Home() {
  const [lang, setLang] = useState<Lang>("en"),
    [light, theme] = useState(false),
    [query, search] = useState(""),
    [genre, filter] = useState(""),
    [sort, order] = useState("popular"),
    [start, slide] = useState(0),
    [cursor, more] = useState(""),
    [page, list] = useState<Page>({ songs: [] }),
    [id, open] = useState(""),
    [detail, show] = useState<Detail>(),
    [error, fail] = useState(0),
    [loading, load] = useState(true),
    [attempt, retry] = useState(0),
    [variant, version] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const t = copy[lang];
  useEffect(() => {
    function sync() {
      more("");
      open(new URLSearchParams(location.search).get("song") || "");
      show(undefined);
      version(0);
    }
    function shortcut(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !location.search &&
        !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName || "")
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener("popstate", sync);
    window.addEventListener("keydown", shortcut);
    const timer = setTimeout(sync, 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", sync);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(
      async () => {
        load(true);
        fail(0);
        try {
          const params = new URLSearchParams(
            id ? { id } : { q: query.trim(), category: genre, sort, cursor },
          );
          const res = await fetch("/api/songs?" + params, {
            signal: abort.signal,
          });
          if (!res.ok) throw res.status;
          const data = await res.json();
          if (abort.signal.aborted) return;
          if (id) show(data);
          else
            list((p) =>
              cursor ? { ...data, songs: [...p.songs, ...data.songs] } : data,
            );
        } catch (e) {
          if (!abort.signal.aborted) fail(typeof e === "number" ? e : 502);
        } finally {
          if (!abort.signal.aborted) load(false);
        }
      },
      query && !id ? 170 : 0,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, id, genre, sort, attempt, cursor]);
  function navigate(song = "") {
    history.pushState(
      null,
      "",
      song ? "/?song=" + encodeURIComponent(song) : "/",
    );
    show(undefined);
    version(0);
    open(song);
    fail(0);
    load(true);
    more("");
    window.scrollTo(0, 0);
  }
  function reset(q = "") {
    if (q !== query || genre) {
      list({ songs: [] });
      load(true);
    }
    search(q);
    filter("");
    more("");
    slide(0);
  }
  const songs = page.songs;
  const live = page.live === true;
  const portraits = songs.filter((s) => artistPhoto(s.artist, s.portrait));
  const featured =
    !query && !genre && sort === "popular" && portraits.length >= 3;
  const cards = featured
    ? [0, 1, 2].map((n) => portraits[(start + n) % portraits.length])
    : [];
  // Moving the carousel should not reshuffle the catalogue below it.
  const highlights = featured ? portraits.slice(0, 3) : [];
  const inFocus = new Set(highlights.map((s) => s.id));
  return (
    <div className={"app " + (light ? "light" : "")}>
      <header>
        <nav>
          <button
            className="brand"
            onClick={() => {
              reset();
              order("popular");
              if (id) navigate();
            }}
          >
            <i />
            Fret
          </button>
          {!id && (
            <label className="search">
              <Search />
              <input
                ref={input}
                aria-label={t.search}
                placeholder={t.search}
                maxLength={50}
                value={query}
                onChange={(e) => reset(e.target.value)}
              />
              {query ? (
                <button aria-label={t.clear} onClick={() => reset()}>
                  <X />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </label>
          )}
          <div className="prefs">
            <Account
              lang={lang}
              song={detail?.song}
              refresh={() => {
                more("");
                retry((a) => a + 1);
              }}
            />
            <label>
              <Globe2 />
              <select
                aria-label={t.language}
                value={lang}
                onChange={(e) => setLang(e.target.value as Lang)}
              >
                {["en", "de", "ru"].map((l) => (
                  <option value={l} key={l}>
                    {l.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            <button
              aria-label={t.theme}
              title={t.theme}
              onClick={() => theme(!light)}
            >
              {light ? <Moon /> : <Sun />}
            </button>
          </div>
        </nav>
      </header>
      <main>
        {id && (
          <div className="between crumb">
            <button onClick={() => navigate()}>
              <ArrowLeft />
              {t.book}
            </button>
            {!!detail?.versions.length && (
              <select
                aria-label={t.version}
                value={variant}
                onChange={(e) => version(+e.target.value)}
              >
                {[detail.song, ...detail.versions].map((s, i) => (
                  <option key={i} value={i}>
                    {t.version} {i + 1} · {s.tonality}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        {error ? (
          <div className="notice" role="alert">
            {error === 404 ? t.missing : error === 429 ? t.limit : t.error}
            <button className="primary" onClick={() => retry(attempt + 1)}>
              {t.retry}
            </button>
          </div>
        ) : id ? (
          detail && (
            <Reader
              key={id + ":" + variant}
              song={{ ...detail.song, ...detail.versions[variant - 1] }}
              t={t}
            />
          )
        ) : (
          <>
            {featured && (
              <section>
                <div className="between">
                  <h1>{t.featured}</h1>
                  <div className="arrows">
                    <button
                      aria-label={t.prev}
                      onClick={() =>
                        slide((start + portraits.length - 1) % portraits.length)
                      }
                    >
                      <ChevronLeft />
                    </button>
                    <button
                      aria-label={t.next}
                      onClick={() => slide((start + 1) % portraits.length)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                </div>
                <div className="features">
                  {cards.map((s) => {
                    return (
                      <button
                        key={s.id}
                        className="cover"
                        style={art(s, true)}
                        onClick={() => navigate(s.id)}
                      >
                        <span className="tag">{s.category}</span>
                        <strong>{s.title}</strong>
                        <span>{s.artist}</span>
                        <i>
                          <ArrowUpRight />
                        </i>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
            <div className="between filters">
              <h2>{t.all}</h2>
              <div>
                {!query && (
                  <>
                    <label>
                      <SlidersHorizontal />
                      <select
                        aria-label={t.genre}
                        value={genre}
                        onChange={(e) => {
                          filter(e.target.value);
                          more("");
                        }}
                      >
                        <option value="">{t.genre}</option>
                        {(live
                          ? genres
                          : [
                              "indie",
                              "pop",
                              "rock",
                              "folk",
                              "jazz",
                              "country",
                              "blues",
                            ]
                        ).map((g) => (
                          <option value={g} key={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <ArrowUpDown />
                      <select
                        aria-label={t.popular}
                        value={sort}
                        onChange={(e) => {
                          order(e.target.value);
                          more("");
                        }}
                      >
                        <option value="popular">{t.popular}</option>
                        <option value="new">{t.new}</option>
                      </select>
                    </label>
                  </>
                )}
              </div>
            </div>
            {songs.length ? (
              <div className="table">
                <div className="row headings">
                  <span>{t.song}</span>
                  <span>{t.artist}</span>
                  <span>{t.genreLabel}</span>
                  <span>{t.key}</span>
                  <span>{t.chords}</span>
                </div>
                {[
                  ...songs.filter((s) => !inFocus.has(s.id)),
                  ...highlights,
                ].map((s) => (
                  <button
                    className="row"
                    key={s.id}
                    onClick={() => navigate(s.id)}
                  >
                    <span className="track">
                      <i aria-hidden="true" style={art(s)}>
                        {!artistPhoto(s.artist, s.portrait) &&
                          monogram(s.artist)}
                      </i>
                      <span>
                        {s.title}
                        <small>{s.artist}</small>
                      </span>
                    </span>
                    <span>{s.artist}</span>
                    <span className="category">{s.category}</span>
                    <b>{s.tonality || "—"}</b>
                    <span className="chordlist">
                      {chordNames(s.content)
                        .slice(0, 5)
                        .map((c) => (
                          <em key={c}>{c}</em>
                        ))}
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              </div>
            ) : (
              !loading && (
                <div className="notice">
                  {t.empty}
                  <button onClick={() => reset()}>{t.clear}</button>
                </div>
              )
            )}
            {page.nextCursor && !loading && (
              <button
                className="primary"
                onClick={() => more(page.nextCursor!)}
              >
                {t.more}
              </button>
            )}
            {portraits.length > 0 && (
              <footer>
                <a
                  href={
                    live
                      ? "https://fret.q7apps.online/artists/credits/"
                      : "/credits.html"
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t.credits}
                </a>
              </footer>
            )}
          </>
        )}
        {loading && <div role="status">{t.loading}</div>}
      </main>
    </div>
  );
}
