"use client";
import { memo, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { artistPhoto } from "@/catalog/art";
import type { Song } from "@/catalog/model";
import { genreName, type Labels, type Lang } from "./copy";
import { chordNames } from "./Reader";

const monogram = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "♪";

export function Photo({ song, large }: { song: Song; large?: boolean }) {
  const photo = artistPhoto(song.artist, song.portrait);
  return (
    <i
      aria-hidden="true"
      className={"photo" + (large ? " large" : "")}
      style={
        photo && {
          backgroundImage: photo.url,
          backgroundPosition: "center " + photo.y + "%",
        }
      }
    >
      {!photo && monogram(song.artist)}
    </i>
  );
}

/** One card per artist, in the order the songs arrive. */
export function Artists({
  songs,
  t,
  open,
}: {
  songs: Song[];
  t: Labels;
  open: (artist: string) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const artists = [
    ...new Map(
      songs
        .filter((s) => artistPhoto(s.artist, s.portrait))
        .map((s) => [s.artist, s] as const)
        .reverse(),
    ).values(),
  ].reverse();
  if (artists.length < 3) return null;
  const move = (direction: number) =>
    strip.current?.scrollBy({
      left: direction * strip.current.clientWidth * 0.8,
      behavior: "smooth",
    });
  return (
    <section className="artists">
      <div className="between">
        <h2>{t.artists}</h2>
        <div className="arrows">
          <button aria-label={t.prev} onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label={t.next} onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="strip" ref={strip}>
        {artists.map((s) => {
          const photo = artistPhoto(s.artist, s.portrait)!;
          return (
            <button
              key={s.artist}
              className="cover"
              style={{
                backgroundImage: photo.url,
                backgroundPosition: "center " + photo.y + "%",
              }}
              onClick={() => open(s.artist)}
            >
              <span>{s.artist}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const Row = memo(function Row({
  song,
  lang,
  t,
  open,
  openArtist,
}: {
  song: Song;
  lang: Lang;
  t: Labels;
  open: (song: Song) => void;
  openArtist?: (artist: string) => void;
}) {
  const names = chordNames(song.content);
  return (
    <li className="row track-row">
      <button className="track" onClick={() => open(song)}>
        <Photo song={song} />
        <span>
          {song.title}
          <small>{song.artist}</small>
        </span>
      </button>
      {openArtist &&
        (song.artist ? (
          <button
            className="artist-link"
            onClick={() => openArtist(song.artist)}
          >
            {song.artist}
          </button>
        ) : (
          <span />
        ))}
      <span className="category">
        {song.category !== "other" && genreName(song.category, lang)}
      </span>
      <b title={t.key}>{song.tonality}</b>
      <span className="chordlist">
        {names.slice(0, 5).map((c) => (
          <em key={c}>{c}</em>
        ))}
        {names.length > 5 && <small>+{names.length - 5}</small>}
      </span>
    </li>
  );
});

export function SongTable({
  songs,
  stale,
  ...rest
}: {
  songs: Song[];
  stale?: boolean;
  lang: Lang;
  t: Labels;
  open: (song: Song) => void;
  openArtist?: (artist: string) => void;
}) {
  const { t, openArtist } = rest;
  return (
    <div
      className={"table" + (openArtist ? "" : " solo")}
      data-stale={stale || undefined}
    >
      <div className="row headings" aria-hidden="true">
        <span>{t.song}</span>
        {openArtist && <span>{t.artist}</span>}
        <span className="category">{t.genre}</span>
        <span>{t.key}</span>
        <span className="chordlist">{t.chords}</span>
      </div>
      <ul>
        {songs.map((s) => (
          <Row key={s.id} song={s} {...rest} />
        ))}
      </ul>
    </div>
  );
}

export function Placeholder({
  label,
  rows = 9,
}: {
  label: string;
  rows?: number;
}) {
  return (
    <div className="table placeholder" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div className="row" key={i}>
          <span className="track">
            <i className="photo" />
            <span style={{ width: 34 + ((i * 17) % 30) + "%" }} />
          </span>
        </div>
      ))}
    </div>
  );
}
