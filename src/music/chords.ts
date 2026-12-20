export const names = "C C# D D# E F F# G G# A A# B".split(" ");
const mod = (n: number) => ((n % 12) + 12) % 12;
function pitch(s: string) {
  return mod(names.indexOf(s[0]) + (s[1] === "#" ? 1 : s[1] === "b" ? -1 : 0));
}
const chord =
  /^([A-G][b#]?)((?:m|min|maj|M|dim|aug|\+|°)?(?:2|4|5|6|7|9|11|13)?(?:sus[24]?|add9|maj7|maj9|no3|no5)*(?:[#b](?:5|9|11|13))*)(?:\/([A-G][b#]?))?$/;
export function transpose(s: string, n: number) {
  const m = s.match(chord);
  if (!m) return s;
  const move = (note: string) => names[mod(pitch(note) + n)];
  return move(m[1]) + m[2] + (m[3] ? "/" + move(m[3]) : "");
}
export function normalize(raw: string) {
  const rows = raw
    .replace(/\[ch\]\s*(.*?)\s*\[\/ch\]/gi, "[$1]")
    .split(/\r\n?|\n/);
  return rows
    .map((line, i) => {
      const next = rows[i + 1];
      if (
        !next?.trim() ||
        /[[{]|:$/.test(next) ||
        !line.includes("[") ||
        line.replace(/\[[^\]]+\]/g, "").trim()
      )
        return line;
      let result = next;
      const marks = [...line.matchAll(/\[([^\]]+)\]/g)];
      for (let j = marks.length - 1; j >= 0; j--) {
        const at = Math.max(0, marks[j].index! - 2 * j);
        result = result.slice(0, at) + marks[j][0] + result.slice(at);
      }
      rows[i + 1] = "";
      return result;
    })
    .filter((s) => s.trim());
}
export function parse(line: string, steps = 0) {
  const label = line.match(
    /^\{\s*(?:section|c|comment|soh)\s*:\s*(.*?)\}|^(.{1,24}):$|^\((.{1,24})\)$/i,
  );
  if (label) return { label: label.slice(1).find(Boolean), words: [] };
  // Keep each mark and its syllable in the same inline box during reflow.
  const words = line
    .trim()
    .replace(/\[([^\]]+)\]\s+(?=[^\s[])/g, "[$1]")
    .split(/\s+/)
    .map((word) => {
      const parts = word.split(/\[([^\]]+)\]/);
      const spans = [{ text: parts[0], name: "" }];
      for (let i = 1; i < parts.length; i += 2) {
        const token = parts[i].trim();
        spans.push(
          chord.test(token)
            ? { name: transpose(token, steps), text: parts[i + 1] }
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
  "G/B": [-1, 2, 0, 0, 0, 3],
  "D/F#": [2, 0, 0, 2, 3, 2],
};
export function shapes(name: string) {
  const m = name.match(chord);
  if (!m || !["", "m", "7", "m7", "maj7"].includes(m[2])) return [];
  const root = pitch(m[1]),
    minor = m[2] === "m" || m[2] === "m7";
  const seventh = m[2] === "maj7" ? 1 : m[2].includes("7") ? 0 : 2;
  const e = mod(root - 4),
    a = mod(root - 9);
  const forms: number[][] = [];
  if (m[3]) {
    if (minor || seventh !== 2 || mod(pitch(m[3]) - root) !== 4)
      return open[name] ? [open[name]] : [];
    const f = mod(root - 7);
    forms.push([-1, f + 2, f, f, f, f + 3]);
  } else {
    forms.push(
      [e, e + 2, e + seventh, e + (minor ? 0 : 1), e, e],
      [-1, a, a + 2, a + seventh, a + (minor ? 1 : 2), a],
    );
    forms.sort((x, y) => Math.max(...x) - Math.max(...y));
  }
  if (open[name]) forms.unshift(open[name]);
  return forms.filter(
    (v, i) => forms.findIndex((w) => w.join() === v.join()) === i,
  );
}
export const midi = (shape: number[], capo = 0) =>
  shape.flatMap((f, i) =>
    f < 0 ? [] : [[40, 45, 50, 55, 59, 64][i] + f + capo],
  );
export const notes = (shape: number[], root: string) =>
  [...new Set(midi(shape).map((n) => n % 12))]
    .sort((a, b) => mod(a - pitch(root)) - mod(b - pitch(root)))
    .map((n) => names[n]);
