import { expect, test } from "vitest";
import {
  normalize,
  parse,
  transpose,
  notes,
  shapes,
  midi,
  names,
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
