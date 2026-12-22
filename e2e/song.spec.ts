import { test, expect } from "@playwright/test";
declare global {
  interface Window {
    meter: () => number;
    starts: number[];
    stops: number;
  }
}
test("search, transpose, measure actual audio, change shape, scroll and reset", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const original = AudioBufferSourceNode.prototype.start,
      halt = AudioBufferSourceNode.prototype.stop;
    let analyser: AnalyserNode;
    window.starts = [];
    window.stops = 0;
    AudioBufferSourceNode.prototype.start = function (at = 0, ...rest) {
      if (!analyser) {
        analyser = this.context.createAnalyser();
        analyser.fftSize = 4096;
        analyser.connect(this.context.destination);
        window.meter = () => {
          const samples = new Float32Array(analyser.fftSize);
          analyser.getFloatTimeDomainData(samples);
          return Math.max(...samples.map(Math.abs));
        };
      }
      this.disconnect();
      this.connect(analyser);
      window.starts.push(at);
      original.call(this, at, ...rest);
    };
    AudioBufferSourceNode.prototype.stop = function () {
      window.stops++;
      halt.call(this);
    };
  });
  await page.goto("/");
  const search = page.getByRole("textbox");
  await search.fill("June Hollow");
  await expect(page.locator(".track-row")).toHaveCount(2);
  await search.fill("Riverlight");
  await page.locator("button.track").first().click();
  await expect(page.locator(".song-heading h1")).toHaveText("Riverlight");
  await expect(page.getByLabel("Reset key")).toHaveCount(0);
  await page.getByLabel("Key +").click();
  await page.locator(".beat button").first().click();
  await expect(page.locator(".details h2")).toHaveText("G#");
  await page.getByLabel("Reset key").click();
  await page.locator(".beat button").first().click();
  expect(await page.evaluate(() => window.starts.length)).toBe(0);
  await page.getByLabel("Play chord").click();
  await expect
    .poll(() => page.evaluate(() => window.meter?.()))
    .toBeGreaterThan(0.001);
  const times = await page.evaluate(() => window.starts);
  expect(times).toHaveLength(6);
  expect(times[1] - times[0]).toBeCloseTo(0.024, 3);
  await page.getByLabel("Close", { exact: true }).click();
  await expect(page.locator(".chord-popup")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.meter())).toBe(0);
  expect(await page.evaluate(() => window.stops)).toBeGreaterThanOrEqual(6);
  await page.locator(".beat button").first().click();
  const diagram = page.locator(".diagram"),
    original = await diagram.getAttribute("aria-label");
  await page.getByLabel("Next").click();
  await expect(diagram).not.toHaveAttribute("aria-label", original!);
  const alternate = await diagram.getAttribute("aria-label");
  await page.locator(".beat button").first().click();
  await expect(diagram).toHaveAttribute("aria-label", alternate!);
  await page.getByLabel("Text size +").click();
  await page.getByLabel("Speed").selectOption("3");
  const autoScroll = page.locator(".scroll-control button");
  await expect(autoScroll.locator(".lucide-play")).toBeVisible();
  await page.getByText("Auto-scroll").click();
  await expect(autoScroll.locator(".lucide-pause")).toBeVisible();
  const paper = page.locator(".paper");
  await expect
    .poll(() => paper.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(10);
  await page.getByText("Pause").click();
  await expect(autoScroll.locator(".lucide-play")).toBeVisible();
  const top = await paper.evaluate((el) => el.scrollTop);
  await page.waitForTimeout(140);
  expect(await paper.evaluate((el) => el.scrollTop)).toBe(top);
  await page.getByLabel("Switch theme").click();
  await page.getByLabel("Language").selectOption("de");
  await page.getByLabel("Zurück", { exact: true }).first().click();
  await page.getByLabel("Sprache").selectOption("ru");
  await search.fill("Линия моря");
  await page.locator("button.track").first().click();
  await expect(page.locator(".song-heading")).toContainText("Северный ветер");
  await expect(paper).toContainText("пирсе");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 400, 850]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(() => paper.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBeLessThan(2);
    expect(
      await page.locator(".beat:has(button)").evaluateAll((els) =>
        els.every((el) => {
          const button = el.querySelector("button")!.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(el.lastChild!);
          const glyph = range.getBoundingClientRect();
          return (
            Math.abs(glyph.left - button.left) < 2 && glyph.top > button.top
          );
        }),
      ),
    ).toBe(true);
  }
  expect(errors).toEqual([]);
});
test("guest API validates pages, handles missing songs and never sets a session", async ({
  request,
}) => {
  const response = await request.get("/api/songs?size=2");
  expect(response.headers()["set-cookie"]).toBeUndefined();
  expect((await response.json()).nextCursor).toBe("2");
  for (const [query, status] of [
    ["id=missing", 404],
    ["q=X&cursor=21", 400],
    ["size=51", 400],
    ["artist=June%20Hollow&cursor=0", 200],
  ] as const)
    expect((await request.get("/api/songs?" + query)).status()).toBe(status);
  expect(await (await request.get("/api/account")).json()).toEqual({
    enabled: false,
  });
  expect(
    (
      await request.post("/api/account", { data: { action: "login" } })
    ).status(),
  ).toBe(404);
});
test("featured portraits, crop, alternate capo score, back navigation and unavailable songs", async ({
  page,
}) => {
  await page.goto("/");
  const first = page.locator(".cover").first();
  await expect(first).toContainText("Ed Sheeran");
  const check = async () => {
    const style = await first.evaluate((e) => {
      const css = getComputedStyle(e);
      return [css.backgroundImage, css.borderWidth, css.backgroundSize];
    });
    expect(style[0]).toContain("linear-gradient");
    expect(style[0]).toContain("/artists/");
    expect(style[1]).toBe("0px");
    expect(style[2]).toBe("cover");
  };
  await check();
  const list = await page.locator("button.track").allTextContents();
  await page.getByLabel("Next").click();
  await expect(first).toContainText("Taylor Swift");
  await check();
  expect(await page.locator("button.track").allTextContents()).toEqual(list);
  await first.click();
  await expect(page.locator(".song-heading h1")).toHaveText("Silent Night");
  await expect(page.locator(".sheet button")).toHaveCount(32);
  const chordSize = () =>
    page
      .locator(".sheet button")
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const size = await chordSize();
  await page.getByLabel("Text size +").click();
  expect(await chordSize()).toBeGreaterThan(size);
  await page.getByLabel("Version").selectOption("1");
  await expect(page.locator(".by")).toContainText("Capo 2");
  await expect(page.locator(".sheet button").first()).toHaveText("F");
  await page.goBack();
  await expect(first).toContainText("Taylor Swift");
  await page.goto("/?song=missing");
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Song unavailable",
  );
  await page.getByLabel("Back", { exact: true }).click();
  await expect(first).toBeVisible();
});
test("open the artist from the chart, select a song and retrace both steps", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".cover").first().click();
  const link = page.locator(".song-heading .artist-link");
  const artist = await link.innerText();
  await link.click();
  await expect(page.locator(".song-heading h1")).toHaveText(artist);
  await page.locator("button.track").first().click();
  await expect(link).toHaveText(artist);
  await page.getByLabel("Back", { exact: true }).click();
  await expect(page.locator(".song-heading h1")).toHaveText(artist);
  await page.goBack();
  await expect(link).toHaveText(artist);
});
