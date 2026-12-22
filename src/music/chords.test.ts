import { expect, test } from "vitest";
import {
  normalize,
  parse,
  transpose,
  notes,
  shapes,
  midi,
  names,
  voicing,
} from "./chords";
import { pluck } from "./audio";
test("bass and root move together", () => {
  expect(transpose("Bbmaj7/D", -2)).toBe("G#maj7/C");
  expect(transpose("Chorus", 1)).toBe("Chorus");
  expect(parse(normalize("[G]   [D]\nВетер")[0]).words[0].at(-1)).toEqual({
    name: "D",
    text: "р",
  });
  expect(parse("мор[Em]ской [G]", 2).words[1][1]).toEqual({
    name: "A",
    text: "",
  });
});
test("absolute frets, open strings, mutes and barre", () => {
  for (const [name, expected] of [
    ["Em", "E G B"],
    ["C", "C E G"],
    ["Bm", "B D F#"],
  ])
    expect(notes(shapes(name)[0], name).join(" ")).toBe(expected);
  expect(midi(shapes("C")[0])).toEqual([48, 52, 55, 60, 64]);
  for (let i = 0; i < 12; i++) {
    const chord = transpose("G/B", i);
    for (const shape of shapes(chord)) {
      expect(names[midi(shape)[0] % 12]).toBe(chord.split("/")[1]);
      expect(notes(shape, chord)).toEqual(
        notes(shapes(transpose("G", i))[0], chord),
      );
    }
  }
});
test("a pluck has a decaying periodic waveform", () => {
  const s = pluck(69, 44100);
  const energy = (a: number) =>
    s.slice(a, a + 2000).reduce((x, y) => x + y * y, 0);
  expect(energy(1000)).toBeGreaterThan(energy(96000) * 10);
  expect(energy(1000)).toBeGreaterThan(0.001);
});
test("entire practice library can be played in any key", async () => {
  const { examples } = await import("../catalog/examples");
  for (const example of examples)
    for (const row of normalize(example.content))
      for (let shift = 0; shift < 12; shift++) {
        for (const { name } of parse(row, shift).words.flat())
          if (name) expect(shapes(name).length).toBeGreaterThan(0);
      }
});
test("capo study preserves pitch and retains all fingerings", async () => {
  const { examples } = await import("../catalog/examples");
  const { withCapo } = await import("../catalog/standards");
  for (const song of examples) {
    const alt = withCapo(song, 2);
    const list = (text: string) =>
      normalize(text).flatMap((row) =>
        parse(row)
          .words.flat()
          .map((part) => part.name)
          .filter(Boolean),
      );
    expect(list(alt.content).map((chord) => transpose(chord, 2))).toEqual(
      list(song.content),
    );
    expect(
      list(alt.content).every((chord) => shapes(chord).length > 0),
    ).toEqual(true);
  }
});
test("separates tablature, headings and inline chords and preserves flat keys", async () => {
  const { blocks } = await import("./chords");
  expect(transpose("Bb/F", 0)).toBe("Bb/F");
  expect(normalize("[Intro]\nFirst line")).toEqual(["[Intro]", "First line"]);
  expect(blocks("[G]    [C]\ne|---0----|\nB|---1----|")).toEqual([
    { tab: "G    C\ne|---0----|\nB|---1----|" },
  ]);
  expect(parse("[Bridge]").label).toBe("Bridge");
});
test("whitespace survives inline and two-row chord marks", () => {
  for (const raw of [
    "[G]salt[D] and light",
    "[G]   [D]\nsalt and light",
    "[G] salt [D] and light",
  ]) {
    const words = parse(normalize(raw)[0]).words;
    expect(
      words.map((word) => word.map((part) => part.text).join("")).join(" "),
    ).toBe("salt and light");
  }
});
test("mobile voicings have playable fret ranges, matching bass notes and no missing chord tokens", async () => {
  const { default: forms } = await import("./voicings.json");
  for (const [name, positions] of Object.entries(forms)) {
    const expected = name.split("/")[1] || name.match(/^[A-G]#?/)![0];
    expect(
      parse("[" + name + "]")
        .words.flat()
        .at(-1)?.name,
    ).toBe(name);
    expect(shapes(name), name).toEqual(expect.arrayContaining(positions));
    for (const form of positions) {
      expect(form).toHaveLength(6);
      const pressed = form.filter((f) => f > 0);
      expect(Math.max(...pressed) - Math.min(...pressed)).toBeLessThan(4);
      expect(names[Math.min(...midi(form)) % 12]).toBe(expected);
    }
  }
});
test("extended and slash chords retain their intervals under transposition", () => {
  for (const [name, intervals] of [
    ["Cadd9", [0, 2, 4, 7]],
    ["Dsus4", [0, 5, 7]],
    ["Bbm7b5", [0, 3, 6, 10]],
    ["G5", [0, 7]],
    ["Am/G", [0, 3, 7, 10]],
  ] as const) {
    for (let steps = 0; steps < 12; steps++) {
      const n = transpose(name, steps);
      const forms = shapes(n);
      expect(forms.length, n).toBeGreaterThan(0);
      const root = names.indexOf(
        transpose(name.match(/^[A-G]b?/)![0], steps + 12).replace("Bb", "A#"),
      );
      for (const form of forms) {
        const tones = new Set(midi(form).map((p) => (p - root + 12) % 12));
        expect([...tones].every((t) => intervals.some((x) => x === t))).toBe(
          true,
        );
      }
    }
  }
});
test("chords past the end of a lyric stay separate and never nest", () => {
  const [line] = normalize("[Em]      [D]     [G] [A]\nneeds");
  expect(line).toBe("[Em]needs [D] [G] [A]");
  expect(
    parse(line)
      .words.flat()
      .map((beat) => beat.name)
      .filter(Boolean),
  ).toEqual(["Em", "D", "G", "A"]);
  expect(normalize("   [G][A]\nsalt")).toEqual(["sal[G]t [A]"]);
});
test("rests, German B and spelled alterations are read as chords", () => {
  expect(normalize("N.C.\nHello there")).toEqual(["[N.C.]Hello there"]);
  expect(parse("[N.C.]Hello").words[0][1]).toEqual({
    name: "",
    text: "Hello",
    rest: true,
  });
  expect(shapes("Hm")).toEqual(shapes("Bm"));
  expect(transpose("Hm", 1)).toBe("Cm");
  expect(shapes("A7-5")).toEqual(shapes("A7b5"));
  expect(shapes("E+5")).toEqual(shapes("Eaug"));
  expect(shapes("Eadd6")).toEqual(shapes("E6"));
  expect(voicing("E7/G#")).toEqual({ name: "E7", forms: shapes("E7") });
});
test("a chord between two words sits on the second, a repeat mark stays apart", () => {
  const text = (raw: string) =>
    parse(raw).words.map((w) => w.map((b) => b.name + ":" + b.text).join("|"));
  expect(text("He [G]  goes")).toEqual([":He", ":|G:goes"]);
  expect(text("He[G] goes")).toEqual([":He", ":|G:goes"]);
  expect(text("[Em] [F#7] x2")).toEqual([":|Em:", ":|F#7:", ":x2"]);
});
test("open shapes come first and contain the right notes", () => {
  for (const [name, tones] of [
    ["C7", "C E A#"], // The common open C7 leaves out the fifth.
    ["D7", "D F# A C"],
    ["G7", "G B D F"],
    ["B7", "B D# F# A"],
    ["Dm7", "D F A C"],
    ["Cmaj7", "C E G B"],
    ["Dmaj7", "D F# A C#"],
    ["Fmaj7", "F A C E"],
    ["Gmaj7", "G B D F#"],
  ]) {
    expect(Math.max(...shapes(name)[0]), name).toBeLessThan(4);
    expect(notes(shapes(name)[0], name).join(" "), name).toBe(tones);
  }
});
