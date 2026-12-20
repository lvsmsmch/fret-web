// Independent accompaniment studies. Artists identify recordings for listening,
// not authors of the exercises. Titles and image credits are in docs/artists.md.
import type { Song } from "./model";
import { transpose } from "../music/chords";
const repertoire = [
  [
    "parting-glass",
    "The Parting Glass",
    "Ed Sheeran",
    "folk",
    "Em",
    "4/4",
    "Em D G G | Em D Em Em | G G D D | G G D D",
    "G D Em Em | G D Em C | G D Em C | Em D Em Em",
  ],
  [
    "silent-night",
    "Silent Night",
    "Taylor Swift",
    "pop",
    "G",
    "3/4",
    "G G G G | D7 D7 G G | C C G G | C C G G",
    "D7 D7 G Em | G D7 G G | G C G G | G D7 G G",
  ],
  [
    "swing-low",
    "Swing Low, Sweet Chariot",
    "Eric Clapton",
    "blues",
    "A",
    "4/4",
    "A D A A | A A E7 E7 | A D A F#m | A E7 A A",
    "D D A A | E7 E7 A A | A D A F#m | A E7 A A",
  ],
  [
    "risin-sun",
    "House of the Risin’ Sun",
    "Bob Dylan",
    "folk",
    "Am",
    "6/8",
    "Am C D F | Am C E7 E7 | Am C D F | Am E7 Am E7",
    "Am C D F | Am C E7 E7 | Am C D F | Am E7 Am Am",
  ],
  [
    "stranger",
    "Wayfaring Stranger",
    "Johnny Cash",
    "country",
    "Am",
    "4/4",
    "Am Am Am Am | Dm Dm Am Am | Am Am Am Am | Dm E7 Am Am",
    "F F C C | F F E7 E7 | Am Am Am Am | Dm E7 Am Am",
  ],
  [
    "saints",
    "When the Saints Go Marching In",
    "Louis Armstrong",
    "jazz",
    "C",
    "4/4",
    "C C C C | C C G7 G7 | C C7 F F | C G7 C C",
    "C F C C | C Am G7 G7 | C C7 F F | C G7 C C",
  ],
  [
    "black-is-the-color",
    "Black Is the Color",
    "Nina Simone",
    "folk",
    "Dm",
    "4/4",
    "Dm Dm Gm Gm | C C F F | Gm Gm Dm Dm | Gm A7 Dm Dm",
    "F C Dm Dm | Gm Gm A7 A7 | Dm C Gm Gm | Dm A7 Dm Dm",
  ],
];
export const studies: Song[] = repertoire.map(
  ([id, title, artist, category, tonality, meter, a, b]) => ({
    id,
    title,
    artist,
    category,
    tonality,
    meter,
    capo: 0,
    content: [a, b]
      .map(
        (section, i) =>
          "{c: " +
          (i ? "B" : "A") +
          "}\n" +
          section
            .split(" | ")
            .map((row) =>
              row
                .split(" ")
                .map((n) => "[" + n + "]")
                .join(" "),
            )
            .join("\n"),
      )
      .join("\n"),
  }),
);
export function withCapo(song: Song, capo: number) {
  return {
    id: song.id + "-capo",
    capo,
    tonality: transpose(song.tonality || "", -capo),
    content: song.content.replace(
      /\[([^\]]+)\]/g,
      (_, n) => "[" + transpose(n, -capo) + "]",
    ),
  };
}
