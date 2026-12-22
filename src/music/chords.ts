import voicings from "./voicings.json";
export const names = "C C# D D# E F F# G G# A A# B".split(" ");
const mod = (n: number) => ((n % 12) + 12) % 12;
function pitch(s: string) {
  if (s[0] === "H") return 11; // German and Russian sheets write B as H.
  return mod(names.indexOf(s[0]) + (s[1] === "#" ? 1 : s[1] === "b" ? -1 : 0));
}
const chord =
  /^([A-G][b#]?|H)((?:mmaj|mM|min|maj|m|M|dim|aug|\+|°)?(?:2|4|5|69|6|7|9|11|13)?(?:sus[24]?|add(?:2|4|6|9|11|13)|maj7|maj9|no3|no5)*(?:[#b+-](?:5|9|11|13))*)(?:\/([A-G][b#]?|H))?$/;
// "No chord": the guitar rests here.
const rest = /^N\.?\s?C\.?$/i;
const mark = (token: string) => chord.test(token) || rest.test(token);
export function transpose(s: string, n: number) {
  const m = s.match(chord);
  if (!m || n % 12 === 0) return s;
  const move = (note: string) => names[mod(pitch(note) + n)];
  return move(m[1]) + m[2] + (m[3] ? "/" + move(m[3]) : "");
}
const tabString = (line: string) =>
  /^(?:[a-g][#b]?\s?)?[|:]/i.test(line.trim()) &&
  (line.match(/-/g)?.length || 0) >= 4;
const chordRow = (line: string) =>
  !!line.trim() &&
  line
    .trim()
    .split(/\s+/)
    .every((t) => chord.test(t.replace(/^\[|\]$/g, "")));
export function blocks(raw: string, steps = 0) {
  const rows = normalize(raw);
  const out: (string | { tab: string })[] = [];
  for (let i = 0; i < rows.length; i++) {
    const line = rows[i];
    const strings = tabString(line);
    if (
      !strings &&
      (!rows[i + 1] || !tabString(rows[i + 1]) || !chordRow(line))
    ) {
      out.push(line);
      continue;
    }
    const older = out.at(-1);
    const text = strings
      ? line
      : line.replace(/[\[\]]/g, "").replace(/\S+/g, (x) => transpose(x, steps));
    if (older && typeof older === "object") older.tab += "\n" + text;
    else out.push({ tab: text });
  }
  return out;
}
export function normalize(raw: string) {
  const rows = raw
    .replace(/^[ \t]*N\.\s?C\.?[ \t]*$/gim, "[N.C.]")
    .replace(/\[ch\]\s*(.*?)\s*\[\/ch\]/gi, "[$1]")
    .replace(/\[\/?tab\]/gi, "")
    .replace(/\t/g, "    ")
    .split(/\r\n?|\n/);
  return rows
    .map((line, i) => {
      const next = rows[i + 1];
      if (
        !next?.trim() ||
        tabString(next) ||
        /^\(.{1,24}\)$/.test(next.trim()) ||
        /[[{]|:$/.test(next) ||
        !line.includes("[") ||
        [...line.matchAll(/\[([^\]]+)\]/g)].some((m) => !mark(m[1].trim())) ||
        line.replace(/\[[^\]]+\]/g, "").trim()
      )
        return line;
      const marks = [...line.matchAll(/\[([^\]]+)\]/g)];
      let result = "",
        from = 0;
      marks.forEach((m, j) => {
        // Brackets are not part of the original column count.
        let at = Math.max(from, m.index - 2 * j);
        const limit = marks[j + 1]
          ? Math.max(at, marks[j + 1].index - 2 * (j + 1))
          : next.length;
        // Keep the original space when a chord sits between words.
        while (at < limit && /\s/.test(next[at] ?? "")) at++;
        result += next.slice(from, at) + (at >= next.length ? " " : "") + m[0];
        from = Math.min(at, next.length);
      });
      result += next.slice(from);
      rows[i + 1] = "";
      return result;
    })
    .filter((s) => s.trim());
}
export type Beat = { name: string; text: string; rest?: boolean };
export function parse(line: string, steps = 0) {
  const heading = line.trim().match(/^\[([^\]]+)\]$/);
  if (heading && !mark(heading[1].trim()))
    return { label: heading[1], words: [] as Beat[][] };
  const label = line
    .trim()
    .match(
      /^\{\s*(?:section|c|comment|soh)\s*:\s*(.*?)\}|^(.{1,24}):$|^\((.{1,24})\)$/i,
    );
  if (label)
    return { label: label.slice(1).find(Boolean) || "", words: [] as Beat[][] };
  // Keep each mark and its syllable in the same inline box during reflow.
  const words = line
    .trim()
    // A chord written between two words is played on the second one.
    .replace(
      /(^|\S|\s)\[([^\]]+)\]\s+(?![x×]\s?\d|\(?\d+\s?[x×])(?=[^\s[])/g,
      (part, before, token) =>
        mark(token.trim())
          ? before + (/\S/.test(before) ? " " : "") + "[" + token + "]"
          : part,
    )
    .split(/\s+/)
    .map((word) => {
      const parts = word.split(/\[([^\]]+)\]/);
      const spans: Beat[] = [{ text: parts[0], name: "" }];
      for (let i = 1; i < parts.length; i += 2) {
        const token = parts[i].trim();
        spans.push(
          chord.test(token)
            ? { name: transpose(token, steps), text: parts[i + 1] }
            : rest.test(token)
              ? { name: "", text: parts[i + 1], rest: true }
              : { name: "", text: token + parts[i + 1] },
        );
      }
      return spans;
    });
  return { label: "", words };
}
// Absolute fret numbers for standard tuning, low E first. -1 means muted.
const open: Record<string, number[]> = {
  C: [-1, 3, 2, 0, 1, 0],
  D: [-1, -1, 0, 2, 3, 2],
  E: [0, 2, 2, 1, 0, 0],
  G: [3, 2, 0, 0, 0, 3],
  A: [-1, 0, 2, 2, 2, 0],
  Am: [-1, 0, 2, 2, 1, 0],
  Dm: [-1, -1, 0, 2, 3, 1],
  Em: [0, 2, 2, 0, 0, 0],
  C7: [-1, 3, 2, 3, 1, 0],
  D7: [-1, -1, 0, 2, 1, 2],
  G7: [3, 2, 0, 0, 0, 1],
  B7: [-1, 2, 1, 2, 0, 2],
  Dm7: [-1, -1, 0, 2, 1, 1],
  Cmaj7: [-1, 3, 2, 0, 0, 0],
  Dmaj7: [-1, -1, 0, 2, 2, 2],
  Fmaj7: [-1, -1, 3, 2, 1, 0],
  Gmaj7: [3, 2, 0, 0, 0, 2],
  "G/B": [-1, 2, 0, 0, 0, 3],
  "D/F#": [2, 0, 0, 2, 3, 2],
};
// Verified absolute fret positions from the mobile app's chords-db data.
// See public/chords-db-LICENSE.txt. Resolve enharmonic names only for lookup.
const library: Record<string, number[][]> = voicings;
function quality(value: string) {
  return value
    .replace(/^min/, "m")
    .replace(/^M/, "maj")
    .replace(/^maj$/, "")
    .replace(/^°/, "dim")
    .replace(/^mM/, "mmaj")
    .replace(/^\+5?/, "aug")
    .replace(/-(?=5|9|11|13)/g, "b")
    .replace(/\+(?=5|9|11|13)/g, "#")
    .replace(/^#5$/, "aug")
    .replace(/^([79])#5$/, "aug$1")
    .replace(/^(m?)add6$/, "$16")
    .replace(/^(m?)add2$/, "$1add9")
    .replace(/^2$/, "sus2")
    .replace(/^4$/, "sus4")
    .replace(/^7sus$/, "7sus4")
    .replace(/^mb5$/, "dim");
}
export function shapes(name: string) {
  const match = name.match(chord);
  if (!match) return [];
  const root = pitch(match[1]);
  const suffix = quality(match[2]);
  const bass = match[3] ? pitch(match[3]) : undefined;
  const key =
    names[root] +
    suffix +
    (bass === undefined || bass === root ? "" : "/" + names[bass]);
  const known = library[key];
  if (known) {
    // Beginners meet the open shape first.
    const first = open[key];
    return first
      ? [first, ...known.filter((v) => v.join() !== first.join())]
      : known;
  }
  if (!["", "m", "7", "m7", "maj7"].includes(suffix)) return [];
  const minor = suffix === "m" || suffix === "m7";
  const seventh = suffix === "maj7" ? 1 : suffix.includes("7") ? 0 : 2;
  const e = mod(root - 4),
    a = mod(root - 9);
  const forms: number[][] = [];
  if (bass !== undefined && bass !== root) {
    if (minor || seventh !== 2 || mod(bass - root) !== 4)
      return open[key] ? [open[key]] : [];
    const f = mod(root - 7);
    forms.push([-1, f + 2, f, f, f, f + 3]);
  } else {
    forms.push(
      [e, e + 2, e + seventh, e + (minor ? 0 : 1), e, e],
      [-1, a, a + 2, a + seventh, a + (minor ? 1 : 2), a],
    );
    forms.sort((x, y) => Math.max(...x) - Math.max(...y));
  }
  if (open[key]) forms.unshift(open[key]);
  return forms.filter(
    (v, i) => forms.findIndex((w) => w.join() === v.join()) === i,
  );
}
/** An unlisted slash chord is still playable without its bass note. */
export function voicing(name: string) {
  const exact = shapes(name);
  const root = name.split("/")[0];
  return exact.length || root === name
    ? { name, forms: exact }
    : { name: root, forms: shapes(root) };
}
export const midi = (shape: number[], capo = 0) =>
  shape.flatMap((f, i) =>
    f < 0 ? [] : [[40, 45, 50, 55, 59, 64][i] + f + capo],
  );
export const notes = (shape: number[], root: string) =>
  [...new Set(midi(shape).map((n) => n % 12))]
    .sort((a, b) => mod(a - pitch(root)) - mod(b - pitch(root)))
    .map((n) => names[n]);
