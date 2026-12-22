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
  await expect(page.locator(".crumb h1")).toHaveText("Riverlight");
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
  const diagram = page.locator(".chord-popup .diagram"),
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
  await page.getByLabel("Auto-scroll").click();
  await expect(autoScroll.locator(".lucide-pause")).toBeVisible();
  const paper = page.locator(".paper");
  await expect
    .poll(() => paper.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(10);
  await page.getByLabel("Pause").click();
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
  await expect(page.locator(".crumb")).toContainText("Северный ветер");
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
test("artists, alternate capo score, back navigation and unavailable songs", async ({
  page,
}) => {
  await page.goto("/");
  const cover = page.locator(".cover");
  await expect(cover.first()).toContainText("Ed Sheeran");
  expect(
    await cover.first().evaluate((e) => getComputedStyle(e).backgroundImage),
  ).toContain("/artists/");
  const names = await cover.allTextContents();
  expect(new Set(names).size).toBe(names.length);
  await cover.filter({ hasText: "Taylor Swift" }).click();
  await expect(page.locator(".crumb h1")).toHaveText("Taylor Swift");
  await expect(page).toHaveTitle("Taylor Swift · Fret");
  await page.locator("button.track").first().click();
  await expect(page.locator(".crumb h1")).toHaveText("Silent Night");
  await expect(page).toHaveTitle("Silent Night · Taylor Swift · Fret");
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
  await expect(page.locator(".sheet button").first()).toHaveText("F");
  await page.goBack();
  await expect(page.locator(".crumb h1")).toHaveText("Taylor Swift");
  await page.goto("/?song=missing");
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "This song is unavailable",
  );
  await page.getByRole("button", { name: "All songs" }).click();
  await expect(cover.first()).toBeVisible();
});
test("open the artist from the chart, select a song and retrace both steps", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("button.track").first().click();
  const link = page.locator(".crumb .artist-link");
  const artist = await link.innerText();
  await link.click();
  await expect(page.locator(".crumb h1")).toHaveText(artist);
  await page.locator("button.track").first().click();
  await expect(link).toHaveText(artist);
  await page.getByLabel("Back", { exact: true }).click();
  await expect(page.locator(".crumb h1")).toHaveText(artist);
  await page.goBack();
  await expect(link).toHaveText(artist);
});
test("search, filters, scroll position and preferences survive navigation", async ({
  page,
}) => {
  await page.goto("/?q=june");
  const rows = page.locator(".track-row");
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole("textbox")).toHaveValue("june");
  await page.getByLabel("Clear search").click();
  await expect(page).toHaveURL(/\/$/);
  const total = await rows.count().then(async () => {
    await expect.poll(() => rows.count()).toBeGreaterThan(8);
    return rows.count();
  });
  await page.evaluate(() => scrollTo(0, 420));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300);
  const y = await page.evaluate(() => scrollY);
  let requests = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/songs?") && !r.url().includes("id=")) requests++;
  });
  await rows.nth(7).locator(".track").click();
  await expect(page.locator(".sheet")).toBeVisible();
  await page.goBack();
  await expect(rows).toHaveCount(total);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(y, -1);
  expect(requests).toBe(0);
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(page).toHaveURL(/sort=new/);
  await page.getByRole("button", { name: "Folk" }).click();
  await expect(page).toHaveURL(/genre=folk/);
  await page.getByLabel("Switch theme").click();
  await page.getByLabel("Language").selectOption("ru");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await expect(page.getByRole("button", { name: "Фолк" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
test("reset a password, keep a song and find it among saved songs", async ({
  page,
}) => {
  const songs = [
    {
      id: "kept",
      title: "Kept song",
      artist: "Someone",
      category: "rock",
      content: "[G]Hello [E7/G#]there",
      capo: 0,
      tonality: "G",
    },
  ];
  let saved: typeof songs = [];
  const actions: string[] = [];
  await page.route("**/api/account", async (route) => {
    const body = route.request().postDataJSON();
    if (!body)
      return route.fulfill({
        json: { enabled: true, catalog: true, signed: false },
      });
    actions.push(body.action);
    if (body.action === "login")
      return route.fulfill({ status: 401, json: {} });
    if (body.action === "check" && body.code !== "123456")
      return route.fulfill({ status: 400, json: {} });
    if (body.action === "favorite") saved = body.save ? songs : [];
    return route.fulfill({
      json: body.action === "list" ? { songs: saved } : { ok: true },
    });
  });
  await page.route("**/api/songs?*", (route) =>
    route.fulfill({
      json: route.request().url().includes("id=kept")
        ? { song: songs[0], versions: [] }
        : { songs, live: true },
    }),
  );
  await page.goto("/?song=kept");
  await page.getByLabel("Save song").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email").fill("me@example.test");
  await dialog.getByLabel("Password").fill("wrong password");
  await dialog.locator("button.primary").click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Wrong email or password.",
  );
  await dialog.getByRole("button", { name: "Forgot password?" }).click();
  await dialog.locator("button.primary").click();
  await expect(dialog).toContainText("me@example.test");
  await dialog.getByRole("textbox").fill("000000");
  await dialog.locator("button.primary").click();
  await expect(dialog.getByRole("alert")).toContainText("That code");
  await dialog.getByRole("textbox").fill("123456");
  await dialog.locator("button.primary").click();
  await dialog.getByLabel("New password").fill("a new password");
  await dialog.locator("button.primary").click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel("Save song").click();
  await expect(page.getByLabel("Remove from saved")).toBeVisible();
  await page.getByLabel("Saved songs").click();
  await expect(page.locator(".track-row")).toHaveCount(1);
  await expect(page).toHaveTitle("Saved songs · Fret");
  await page.locator("button.track").click();
  await page.locator(".beat button").last().click();
  await expect(page.locator(".chord-popup")).toContainText(
    "Without the bass note: E7",
  );
  expect(actions).toEqual([
    "login",
    "forgot",
    "check",
    "check",
    "reset",
    "list",
    "favorite",
  ]);
});
