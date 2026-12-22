"use client";
import { useEffect, useRef, useState } from "react";
import {
  Play,
  X,
  Pause,
  Minus,
  Plus,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  blocks,
  parse,
  normalize,
  transpose,
  voicing,
  notes,
} from "@/music/chords";
import { play, stop } from "@/music/audio";
import type { Song } from "@/catalog/model";
import type { Labels } from "./copy";
import { setPref, usePref } from "./prefs";

function Diagram({ shape }: { shape: number[] }) {
  const low = Math.min(...shape.filter((f) => f > 0)),
    start = Math.max(...shape) > 4 ? low : 1;
  const x = (i: number) => 30 + i * 26,
    y = (f: number) => 30 + 26 * (f - start + 0.5);
  const bar = shape.map((f, i) => (f === low ? i : -1)).filter((i) => i >= 0);
  return (
    <svg
      viewBox="0 0 190 166"
      role="img"
      aria-label={shape.map((f) => (f < 0 ? "×" : f)).join(" ")}
      className="diagram"
    >
      {start > 1 && (
        <text x="10" y="47">
          {start}
        </text>
      )}
      {[0, 1, 2, 3, 4].map((f) => (
        <path
          key={f}
          d={"M30 " + (30 + 26 * f) + "h130"}
          stroke="currentColor"
          opacity={f || start > 1 ? 0.42 : 1}
          strokeWidth={f || start > 1 ? 1.2 : 4}
        />
      ))}
      {shape.map((f, i) => (
        <g key={i}>
          <path
            d={"M" + x(i) + " 30v104"}
            stroke="currentColor"
            opacity=".62"
            strokeWidth={1.8 - i * 0.15}
          />
          <text x={x(i)} y="156">
            {"EADGBE"[i]}
          </text>
          {f > 0 ? (
            <circle cx={x(i)} cy={y(f)} r="9" fill="var(--blue)" />
          ) : (
            <text x={x(i)} y="20">
              {f === 0 ? "○" : "×"}
            </text>
          )}
        </g>
      ))}
      {!shape.includes(0) &&
        bar.length > 1 &&
        shape.slice(bar[0], bar.at(-1)! + 1).every((f) => f >= low) && (
          <path
            d={"M" + x(bar[0]) + " " + y(low) + " H" + x(bar.at(-1)!)}
            stroke="var(--blue)"
            strokeWidth="17"
            strokeLinecap="round"
          />
        )}
    </svg>
  );
}
export function Sheet({
  content,
  steps = 0,
  chart = false,
  choose,
  selected,
  hover,
  leave,
}: {
  content: string;
  steps?: number;
  chart?: boolean;
  choose?: (name: string, anchor: HTMLButtonElement) => void;
  hover?: (name: string, anchor: HTMLButtonElement) => void;
  leave?: () => void;
  selected?: string;
}) {
  return (
    <div className="sheet">
      {blocks(content, steps).map((line, i) => {
        if (typeof line !== "string")
          return (
            <pre key={i} className="tablature">
              {line.tab}
            </pre>
          );
        const { label, words } = parse(line, steps);
        return label ? (
          <h3 key={i}>{label}</h3>
        ) : (
          <p key={i}>
            {words.map((word, j) => (
              <span className="word" key={j}>
                {word
                  .filter((part) => part.name || part.text || part.rest)
                  .map(({ name, text, rest }, k) => (
                    <span className="beat" key={k}>
                      {rest && <s>N.C.</s>}
                      {name &&
                        (choose ? (
                          <button
                            aria-pressed={name === selected}
                            onPointerEnter={(e) => {
                              if (e.pointerType === "mouse")
                                hover?.(name, e.currentTarget);
                            }}
                            onPointerLeave={leave}
                            onClick={(e) => choose(name, e.currentTarget)}
                          >
                            {name}
                          </button>
                        ) : (
                          <b>{name}</b>
                        ))}
                      {text || (chart ? "" : "\u00a0")}
                    </span>
                  ))}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
export function chordNames(content: string, steps = 0) {
  return [
    ...new Set(
      normalize(content).flatMap((line) =>
        parse(line, steps)
          .words.flat()
          .map((part) => part.name)
          .filter(Boolean),
      ),
    ),
  ];
}
const speeds = [0.5, 0.75, 1, 1.5, 2, 3];
export default function Reader({ song, t }: { song: Song; t: Labels }) {
  const size = Number(usePref("size", "17")) || 17;
  const [steps, setSteps] = useState(0),
    [speed, setSpeed] = useState(1),
    [running, run] = useState(false),
    [name, select] = useState(""),
    [position, place] = useState({ left: 0, top: 0 }),
    [index, setIndex] = useState(0),
    [failed, fail] = useState(false);
  const fingering = voicing(name),
    shape = fingering.forms[index];
  const palette = chordNames(song.content, steps);
  const paper = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLElement>(null);
  const locked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function close() {
    clearTimeout(timer.current);
    locked.current = false;
    select("");
    stop();
  }
  function leave() {
    clearTimeout(timer.current);
    if (!locked.current)
      timer.current = setTimeout(() => {
        if (!locked.current) close();
      }, 220);
  }
  function toggleScroll() {
    const box = paper.current!;
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 1)
      box.scrollTop = 0;
    run(!running);
  }
  const latest = useRef(toggleScroll);
  useEffect(() => {
    latest.current = toggleScroll;
  });
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (
        e.target instanceof Element &&
        !popup.current?.contains(e.target) &&
        !e.target.closest(".beat button")
      )
        close();
    }
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape" && popup.current) {
        e.preventDefault();
        close();
      }
      // Space starts and stops the page while both hands are on the guitar.
      if (
        e.key === " " &&
        !e.repeat &&
        e.target instanceof Element &&
        !e.target.closest("button, a, input, select, textarea, dialog")
      ) {
        e.preventDefault();
        latest.current();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keys);
    window.addEventListener("resize", close);
    return () => {
      clearTimeout(timer.current);
      stop();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keys);
      window.removeEventListener("resize", close);
    };
  }, []);
  useEffect(() => {
    const box = paper.current;
    if (!running || !box) return;
    let last = performance.now(),
      fraction = 0,
      frame = 0;
    const tick = (now: number) => {
      fraction += Math.min(Math.max(now - last, 0), 100) * 0.03 * speed;
      last = now;
      const whole = Math.floor(fraction);
      if (whole) {
        box.scrollTop += whole;
        fraction -= whole;
      }
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 1) run(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, speed]);
  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined,
      done = false;
    // Nobody touches the phone during a song, so keep its screen on.
    navigator.wakeLock
      .request("screen")
      .then((l) => {
        if (done) void l.release();
        else lock = l;
      })
      .catch(() => {});
    return () => {
      done = true;
      void lock?.release();
    };
  }, [running]);
  function sound(s: number[]) {
    fail(false);
    void play(s, song.capo).catch(() => fail(true));
  }
  function choose(n: string, anchor: HTMLButtonElement, pin = true) {
    if (!pin && locked.current) return;
    clearTimeout(timer.current);
    locked.current = pin;
    if (n !== name) {
      stop();
      setIndex(0);
      fail(false);
    }
    const rect = anchor.getBoundingClientRect();
    const h = voicing(n).forms.length ? 246 : 94;
    place({
      left: Math.max(
        8,
        Math.min(innerWidth - 256, rect.left + rect.width / 2 - 124),
      ),
      top: Math.max(
        8,
        rect.bottom + h + 16 > innerHeight && rect.top > h + 10
          ? rect.top - h - 8
          : Math.min(innerHeight - h - 8, rect.bottom + 8),
      ),
    });
    select(n);
    if (pin) run(false);
  }
  function shift(n: number) {
    close();
    setSteps(n);
    setIndex(0);
  }
  const resize = (n: number) => setPref("size", String(n));
  return (
    <div className="reader">
      <div className="tools">
        <div className="cluster">
          <button
            aria-label={t.key + " −"}
            disabled={steps <= -11}
            onClick={() => shift(steps - 1)}
          >
            <Minus />
          </button>
          <button
            className="key"
            aria-label={steps ? t.reset : t.key}
            title={steps ? t.reset : t.key}
            disabled={!steps}
            onClick={() => shift(0)}
          >
            {transpose(song.tonality || palette[0] || "—", steps)}
            {steps !== 0 && <small>{steps > 0 ? "+" + steps : steps}</small>}
          </button>
          <button
            aria-label={t.key + " +"}
            disabled={steps >= 11}
            onClick={() => shift(steps + 1)}
          >
            <Plus />
          </button>
        </div>
        <div className="cluster">
          <button
            aria-label={t.size + " −"}
            disabled={size <= 13}
            onClick={() => resize(size - 2)}
          >
            A−
          </button>
          <button
            aria-label={t.size + " +"}
            disabled={size >= 33}
            onClick={() => resize(size + 2)}
          >
            A+
          </button>
        </div>
        {song.capo > 0 && (
          <span className="by">
            {t.capo} {song.capo}
          </span>
        )}
        <div className="cluster scroll-control">
          <button
            aria-label={running ? t.pause : t.scroll}
            onClick={toggleScroll}
          >
            {running ? (
              <Pause aria-hidden="true" fill="currentColor" />
            ) : (
              <Play aria-hidden="true" fill="currentColor" />
            )}
            <span>{running ? t.pause : t.scroll}</span>
          </button>
          <select
            aria-label={t.speed}
            value={speed}
            onChange={(e) => setSpeed(+e.target.value)}
          >
            {speeds.map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </div>
      </div>
      <div
        className="paper"
        data-score={song.meter ? "chart" : "lyrics"}
        ref={paper}
        tabIndex={0}
        style={{ fontSize: size }}
        onScroll={() => {
          if (name) close();
        }}
        onWheel={() => run(false)}
        onTouchStart={() => run(false)}
      >
        {song.meter && (
          <p className="study">
            {song.meter}. {t.study}
          </p>
        )}
        <Sheet
          content={song.content}
          chart={Boolean(song.meter)}
          steps={steps}
          selected={name}
          choose={choose}
          hover={(n, a) => choose(n, a, false)}
          leave={leave}
        />
      </div>
      {palette.length > 0 && (
        <aside className="palette" aria-label={t.chords}>
          <h2>{t.chords}</h2>
          <div>
            {palette.map((n) => {
              const { forms } = voicing(n);
              return forms.length ? (
                <button key={n} title={t.play} onClick={() => sound(forms[0])}>
                  <b>{n}</b>
                  <Diagram shape={forms[0]} />
                </button>
              ) : (
                <span key={n}>
                  <b>{n}</b>
                  <small>{t.unknown}</small>
                </span>
              );
            })}
          </div>
        </aside>
      )}
      {name && (
        <aside
          className="chord-popup"
          ref={popup}
          style={position}
          onPointerEnter={() => clearTimeout(timer.current)}
          onPointerLeave={leave}
          onPointerDown={() => {
            locked.current = true;
          }}
          aria-label={name}
        >
          <div className="details">
            <h2>{name}</h2>
            {shape && (
              <button
                aria-label={t.play}
                title={t.play}
                className="hear"
                onClick={() => sound(shape)}
              >
                <Play fill="currentColor" />
              </button>
            )}
            <button aria-label={t.close} onClick={close}>
              <X />
            </button>
          </div>
          {shape ? (
            <>
              {fingering.name !== name && (
                <small>
                  {t.simpler} {fingering.name}
                </small>
              )}
              <Diagram shape={shape} />
              <div className="switch">
                <button
                  aria-label={t.prev}
                  disabled={!index}
                  onClick={() => {
                    stop();
                    setIndex(index - 1);
                  }}
                >
                  <ChevronLeft />
                </button>
                <small>
                  {notes(shape, fingering.name)
                    .map((n) => transpose(n, song.capo))
                    .join(" · ")}
                  <br />
                  {index + 1} / {fingering.forms.length}
                </small>
                <button
                  aria-label={t.next}
                  disabled={index >= fingering.forms.length - 1}
                  onClick={() => {
                    stop();
                    setIndex(index + 1);
                  }}
                >
                  <ChevronRight />
                </button>
              </div>
              {failed && <p role="alert">{t.audio}</p>}
            </>
          ) : (
            <p>{t.unknown}</p>
          )}
        </aside>
      )}
    </div>
  );
}
