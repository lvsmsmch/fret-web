const originals = [
  [
    "Riverlight",
    "June Hollow",
    "G",
    "folk",
    "acoustic_session",
    `[G]Down by the [D]old rail crossing
[Em]Somebody [C]left a light
[G]I missed the [D/F#]turn for the [Em]station
[C]And walked the river [D]twice [G]
|
[C]Riverlight, [G]riverlight
[Em]Write my name on the [D]water
[C]Carry it [G/B]out to the [Em]edge of the town where the [D]two silver bridges meet
[C]Then bring it [D]back to [G]me
|
[G]Three little [D]boats at anchor
[Em]Rock to a [C]radio
[G]You whistle a [D/F#]tune from the [Em]window
[C]One only we would [D]know [G]`,
  ],
  [
    "After Midnight",
    "The Satellites",
    "Em",
    "rock",
    "electric_studio",
    `[Em]Blue sparks on the [G]wire
[D]Red shoes on the [Am]stairs
[Em]Your coat on the [G]fire escape
[D]Moving in the [Am]air
|
[C]After midnight [G]everything hums
[D]Even the light in the [Em]hall
[C]I keep the beat with the [G]heel of my boot
[D]You play the radiator [Em]wall`,
  ],
  [
    "Paper Planes",
    "Milo West",
    "C",
    "pop",
    "signin_songbook",
    `[C]I made a fleet of [G]paper planes
[Am]From every letter [F]left
[C]I threw them from the [G]balcony
[Am]The wind took care of the [F]rest
|
[F]One for the [G]rooftop
[C]One for the [Am]sea
[F]One took a [G]corner
And [C]flew right back to me`,
  ],
  [
    "Slow Motion",
    "Ivy North",
    "Am",
    "indie",
    "pro_craft",
    `[Am]Shutters [C]open one by [G]one
[F]Coffee on the [Am]stove
[C]A city bus goes [G]rolling by
[F]Inside a drop of [Am]gold
|
[C]Slow motion [Em]morning
[F]Nothing to [G]prove
[C]Wait for the [Em]minute hand
[F]To make the first [G]move [Am]`,
  ],
  [
    "Северный ветер",
    "Линия моря",
    "Bm",
    "rock",
    "instrument_collection",
    `[Bm]Снова на [G]пирсе темно
[D]Пахнет до[A]ждём и смолой
[Bm]Старый бук[G]сир за окном
[D]Тянет рас[A]свет за собой
|
[G]Северный [D]ветер, верни мне мой [A]голос
[Bm]Город на [G]берегу ждёт
[D]Там, где за [A]дымом кончаются [Bm]рельсы и [G]слышно, как дышит река
[D]Мой кораб[A]лик плывёт [Bm]`,
  ],
  [
    "Fensterplatz",
    "Theo Berg",
    "D",
    "folk",
    "acoustic_session",
    `[D]Hinter den [A]Gärten am [Bm]Gleis
[G]Steht noch dein [D]Rad
[D]Auf dem Ge[A]päckträger [Bm]glänzt
[G]Ein gelbes [A]Blatt
|
[G]Ich halte den [D]Fensterplatz [A]frei
[Bm]Bis zum [G]Meer
[D]Jeder Bahn[A]hof zieht [Bm]leise vorbei
[G]Nur deiner nicht [D]mehr`,
  ],
  [
    "Coastline",
    "June Hollow",
    "A",
    "indie",
    "signin_songbook",
    `[A]There is a [E]road I know
[F#m]Drawn with a [D]piece of chalk
[A]It winds a[E]round the bay
[F#m]As far as [D]we can walk
|
[A]Give me the [D]coastline
[E]Give me the [A]rain
[F#m]Draw it once [D]more when the [E]tide comes [A]in`,
  ],
  [
    "Radio Summer",
    "The Satellites",
    "E",
    "pop",
    "electric_studio",
    `[E]All of the [A]songs on the [B]radio
[E]Sound like a [A]Saturday [B]night
[C#m]Two little [B]knobs made of [A]ivory
[E]One for the [B]volume and [A]one for the [B]light
|
[A]Turn up the [E]summer
[B]Turn down the [C#m]sun
[A]Out on the [E]veranda
[B]Side two has be[E]gun`,
  ],
];
const secondVerses = [
  "",
  `[Em]A van rolls past the [G]corner
[D]Loaded up with [Am]bread
[Em]We trade our last two [G]quarters
[D]For a loaf and go to [Am]bed`,
  `[C]I found it by the [G]garden gate
[Am]A little bent and [F]blue
[C]I opened up the [G]folded wing
[Am]And there it was, your [F]news`,
  `[Am]Steam curls [C]up above the [G]cup
[F]Footsteps on the [Am]floor
[C]We watch the shadow [G]of a bird
[F]Slide beneath the [Am]door`,
  `[Bm]Белый ме[G]лок на доске
[D]Номер при[A]чала и час
[Bm]Чай осты[G]вает в руке
[D]Берег у[A]ходит от нас`,
  `[D]Mitten im [A]Tunnel wird [Bm]still
[G]Dein altes [D]Lied
[D]Bis sich der [A]Himmel im [Bm]Glas
[G]Wieder ver[A]zieht`,
  `[A]We took a [E]stone each way
[F#m]One black and [D]one bright green
[A]And left them [E]on the sand
[F#m]A little [D]space between`,
  `[E]Someone is [A]calling from [B]Mexico
[E]Asking to [A]hear it a[B]gain
[C#m]Down in the [B]yard by the [A]lemon tree
[E]We start to [B]dance in the [A]warm summer [B]rain`,
];
export const examples = originals.map(
  ([title, artist, tonality, category, art, sheet], i) => {
    const [verse, chorus, second] = sheet.split("\n|\n");
    const content = [
      "{c: Verse 1}",
      verse,
      "{c: Chorus}",
      chorus,
      "{c: Verse 2}",
      second || secondVerses[i],
      "{c: Chorus}",
      chorus,
    ].join("\n");
    return {
      id: String(i + 1),
      title,
      artist,
      tonality,
      category,
      art,
      content,
      capo: 0,
    };
  },
);
