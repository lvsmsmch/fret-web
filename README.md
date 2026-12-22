# Fret Web

Search the [live Fret catalogue](https://web.fret.q7apps.online/) or run the standalone demo locally. The demo includes eight original songs with lyrics and seven accompaniment studies of traditional tunes. Choose an artist to browse their songs. Hover over or select a chord to see its diagram, then use the play icon to hear it. Try **Riverlight**, raise the key by one semitone and play the first chord. Use the arrow controls below the diagram to try another voicing.

![Fret desktop catalogue](docs/discover.png)

## Run locally

Use Node.js 26 and npm. The default demo needs no credentials.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Press `/` to focus the search box. Use Tab to reach a chord and Enter to open its diagram. Press Escape to dismiss it. Focus the score to scroll with the keyboard, and press Space to start or stop auto-scroll.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run e2e
```

Playwright starts the production build on loopback port 3031 in desktop and phone-sized Chromium. Audio assertions inspect the Web Audio signal, strum timing and silence after stopping. They cannot check speakers or perceived tone. Server contract tests use fixtures. For a production preview after building, run `npm start`. The Dockerfile builds the same app with `docker build -t fret-web .` and `docker run --rm -p 127.0.0.1:3000:3000 fret-web`.

## Data flow

```mermaid
flowchart LR
  Browser -->|GET /api/songs| Next[Next.js server]
  Next -->|default| Examples[Original scores]
  Next -->|HTTP mode| Public[Public Fret API]
  Browser -->|opt-in account actions| Account[Next.js account route]
  Account -->|Bearer token| Mobile[Fret account API]
  Browser --> Score[ChordPro subset] --> Synth[Web Audio]
```

The reader attaches chords to lyric fragments, transposes slash bass notes and synthesizes each string with a Karplus–Strong delay line. Shapes use standard tuning, absolute frets and movable patterns plus a subset of [chords-db](https://github.com/tombatossals/chords-db) from Fret for Android ([MIT license](public/chords-db-LICENSE.txt)). These additional voicings were checked for bass note, interval content, fret span and agreement with the source MIDI pitches. Some uncommon chords may have no diagram. Section labels and lyrics retain the source language. Interface languages are English, German and Russian.

## Optional integrations

- Keep `FRET_SOURCE=local` and `FRET_ACCOUNTS=disabled` for the standalone demo. There are no account cookies, remote catalogue reads or user writes in this mode. Pages carry a noindex directive and no song URLs are submitted in a sitemap.
- HTTP mode requires separately deployed public routes and permission to display the material. The server validates public visibility and maps song, search, idea, artist and version responses. It never substitutes examples on failure. Artist covers are resolved through the public Fret artist index by exact name. On Vercel, an optional server-only `WEB_BFF_KEY` shared with Ktor scopes the upstream 120 requests per minute to a daily HMAC of the platform-provided client address. Other environments share a limit by server address.
- Live accounts require `FRET_ACCOUNTS=enabled` and an exact HTTPS `FRET_ORIGIN` without trailing slash. The account menu supports email/password sign-in, email code registration and password reset, plus score submission. Songs are saved from their own page. Saving and submitting also require `FRET_SOURCE=http`. New songs default to private. Versions follow the parent song. A successful upstream login sets a Secure, HttpOnly, SameSite=Strict host-only session cookie. Writes require the configured Origin, JSON and a custom request header.
- Leave `FRET_GOOGLE_CLIENT_ID` unset until the Google web origin and the server's accepted audience match. The Google script loads only on request. The web server validates the ID token and sends it in the request body to the existing auth service. Review that service's Google token validation and logging before activation. Never put secrets in client variables.
- No analytics or advertising SDKs. Review host logs, account notices, the catalogue rights and third-party consent requirements before deploying any live integration.

## Assets

The brand mark comes from the Fret app. [Artist photographs and listening references](docs/artists.md) have individual credits. The chord exercises and original songs were written for this demo. Figtree is served locally via Fontsource (OFL 1.1). Lucide supplies icons. Brand imagery is not licensed for redistribution to third parties.

## Mobile view

<img src="docs/mobile.png" width="320" alt="Fret guitar score and fingering diagram on a narrow screen">
