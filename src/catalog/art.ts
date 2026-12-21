// Only exact name matches are eligible. Position the eyes above the title.
const portraits: Record<string, [string, number]> = {
  "ed sheeran": ["ed-sheeran", 34],
  "taylor swift": ["taylor-swift", 18],
  "eric clapton": ["eric-clapton", 5],
  "bob dylan": ["bob-dylan", 8],
  "nina simone": ["nina-simone", 23],
  "johnny cash": ["johnny-cash", 30],
  "louis armstrong": ["louis-armstrong", 24],
};
export function artistPhoto(artist: string, slug?: string) {
  const key = artist.trim().toLowerCase();
  if (!Object.hasOwn(portraits, key)) {
    if (!slug || !/^[a-z0-9_-]+$/i.test(slug)) return;
    return {
      url: 'url("https://fret.q7apps.online/artists/' + slug + '.jpg")',
      y: 27,
    };
  }
  const [file, y] = portraits[key];
  return { url: 'url("/artists/' + file + '.jpg")', y };
}
