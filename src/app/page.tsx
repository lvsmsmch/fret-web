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
    [artist, setArtist] = useState(""),
    [id, open] = useState(""),
    [detail, show] = useState<Detail>(),
    [error, fail] = useState(0),
    [loading, load] = useState(true),
    [attempt, retry] = useState(0),
    [variant, version] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<number | null>(null);
  const suppress = useRef(false);
  const t = copy[lang];
  useEffect(() => {
    function sync() {
      more("");
      const params = new URLSearchParams(location.search);
      open(params.get("song") || "");
      setArtist(params.get("artist") || "");
      list((old) => ({ songs: [], live: old.live }));
      fail(0);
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
            id
              ? { id }
              : artist
                ? { artist, cursor }
                : { q: query.trim(), category: genre, sort, cursor },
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
  }, [query, id, artist, genre, sort, attempt, cursor]);
  function back() {
    if (history.state?.fret) history.back();
    else navigate();
  }
  function navigate(song = "", performer = "") {
    if (!song && !performer && !id && !artist) return;
    history.pushState(
      { fret: true },
      "",
      song
        ? "/?song=" + encodeURIComponent(song)
        : performer
          ? "/?artist=" + encodeURIComponent(performer)
          : "/",
    );
    show(undefined);
    version(0);
    open(song);
    setArtist(performer);
    list((old) => ({ songs: [], live: old.live }));
    fail(0);
    load(true);
    more("");
    window.scrollTo(0, 0);
  }
  function reset(q = "") {
    if (q !== query || genre) {
      list((old) => ({ songs: [], live: old.live }));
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
    !artist && !query && !genre && sort === "popular" && portraits.length >= 3;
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
              if (id || artist) navigate();
            }}
          >
            <i />
            Fret
          </button>
          {!id && !artist && (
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
              {query && (
                <button aria-label={t.clear} onClick={() => reset()}>
                  <X />
                </button>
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
        {(id || artist) && (
          <div className="between crumb">
            <div className="song-heading">
              <button aria-label={t.back} title={t.back} onClick={back}>
                <ArrowLeft />
              </button>
              {artist ? (
                <>
                  <i style={art(page.songs[0] || ({ artist } as Song))} />
                  <h1>{artist}</h1>
                </>
              ) : (
                detail && (
                  <div>
                    <h1>{detail.song.title}</h1>
                    {detail.song.artist && (
                      <button
                        className="artist-link"
                        onClick={() => navigate("", detail.song.artist)}
                      >
                        {detail.song.artist}
                      </button>
                    )}
                  </div>
                )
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
              compact
            />
          )
        ) : (
          <>
            {featured && (
              <section className="featured">
                <h1>{t.featured}</h1>
                <div className="stage">
                  <button
                    className="slide prev"
                    aria-label={t.prev}
                    onClick={() =>
                      slide((start + portraits.length - 1) % portraits.length)
                    }
                  >
                    <ChevronLeft />
                  </button>
                  <div
                    className="features"
                    key={start}
                    onTouchStart={(e) => {
                      drag.current = e.touches[0].clientX;
                      suppress.current = false;
                    }}
                    onTouchEnd={(e) => {
                      if (drag.current === null) return;
                      const dx = e.changedTouches[0].clientX - drag.current;
                      drag.current = null;
                      if (Math.abs(dx) > 45) {
                        suppress.current = true;
                        slide(
                          (start + (dx < 0 ? 1 : -1) + portraits.length) %
                            portraits.length,
                        );
                        setTimeout(() => {
                          suppress.current = false;
                        }, 260);
                      }
                    }}
                  >
                    {cards.map((s) => {
                      return (
                        <button
                          key={s.id}
                          className="cover"
                          style={art(s, true)}
                          onClick={() => {
                            if (!suppress.current) navigate(s.id);
                          }}
                        >
                          <strong>{s.title}</strong>
                          <span>{s.artist}</span>
                          <i>
                            <ArrowUpRight />
                          </i>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    className="slide next"
                    aria-label={t.next}
                    onClick={() => slide((start + 1) % portraits.length)}
                  >
                    <ChevronRight />
                  </button>
                </div>
                <div className="position">
                  <i
                    style={{
                      width: 100 / portraits.length + "%",
                      transform:
                        "translateX(" + (start % portraits.length) * 100 + "%)",
                    }}
                  />
                </div>
              </section>
            )}
            <div className="between filters">
              <h2>{t.all}</h2>
              <div>
                {!query && !artist && (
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
                  <div className="row track-row" key={s.id}>
                    <button className="track" onClick={() => navigate(s.id)}>
                      <i aria-hidden="true" style={art(s)}>
                        {!artistPhoto(s.artist, s.portrait) &&
                          monogram(s.artist)}
                      </i>
                      <span>
                        {s.title}
                        <small>{s.artist}</small>
                      </span>
                    </button>
                    {artist || !s.artist ? (
                      <span>{s.artist}</span>
                    ) : (
                      <button
                        className="artist-link"
                        onClick={() => navigate("", s.artist)}
                      >
                        {s.artist}
                      </button>
                    )}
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
                  </div>
                ))}
              </div>
            ) : (
              !loading && (
                <div className="notice">
                  {t.empty}
                  <button onClick={() => (artist ? back() : reset())}>
                    {artist ? t.back : t.clear}
                  </button>
                </div>
              )
            )}
            {page.nextCursor && !loading && (
              <button
                className="primary more"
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
