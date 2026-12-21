# places — build plan

> Working name: **places** (`places.vasilburak.com`, name TBD)
> A personal map of the places I've been and would go back to. Each place has a location, a category and a list of visits. Each visit has a date, a note and photos. I add things from my phone.

## Context for the agent

- **Stack:** Astro (static output) + Mapbox GL JS + Sveltia CMS at `/admin` + Cloudflare Pages. Content is markdown and images in this GitHub repo. Every commit triggers a rebuild and deploy. There is no backend and no database.
- **Quick add from phone:** an iOS Shortcut commits a new visit (and a new place if needed) straight to GitHub through its REST API.
- **Frontend:** vanilla TS inside Astro. Add no UI framework unless it clearly helps.
- **Design reference:** `design/mockup.png`. A floating white panel sits on the left over a muted, light map.
  - **Colours differ from the mockup on purpose:** black, greys and white with one yellow accent for the header and whatever is active. The palette is at the top of `src/styles/global.css`, and the map pins read it too.
  - **List view:** light-blue header ("places i've been and would go back to."), then a search box, then a striped list of places with the visit count on the right (`3×`). The active row is salmon/red.
  - **Detail view:** "← all places", a large title, then `lat, lng • category` in small grey, then visits newest first. Each visit shows a small grey date (`21. 10. 2024`) with the note text inline, and photos.
  - **Map:** green clusters with counts, green dots for single places, a red dot for the selected place. The base style is Mapbox Studio "Monochrome" (light), kept greyscale with its labels. This is deliberate: ignore the beige/green/blue map colours in the mockup.
- **UI copy is lowercase.** Place names are mostly Czech, so search must ignore diacritics (`narodnim` matches `národním`).
- **Rule:** one phase at a time. Each phase must work locally (`npm run dev`) before moving on.

### Content model

Places and visits are separate flat collections. This keeps both the CMS and the iOS Shortcut simple: adding a visit only ever **creates** a file and never edits an existing one.

```
src/content/
  places/
    sauna-na-lodi.md        # frontmatter only
  visits/
    2024-10-21-sauna-na-lodi/
      index.md
      01.jpg
      02.jpg
```

`places/*.md` frontmatter:
```yaml
title: sauna na lodi
location: '{"type":"Point","coordinates":[14.4135,50.0712]}'  # GeoJSON as text, longitude first; what the CMS map field saves
category: sauna          # one of the fixed list
address: ""              # optional
note: ""                 # optional, short description of the place itself
```

`visits/*/index.md` frontmatter and body:
```yaml
place: sauna-na-lodi     # reference to places/<slug>
date: 2024-10-21
photos:
  - ./01.jpg
---
note text in markdown
```

Derived at build time: visit count, last visit date, cover photo (the newest visit's first photo).

---

## Phase 0 — Setup
- [x] Create a GitHub repo (private is fine; Cloudflare Pages can deploy private repos).
- [x] `npm create astro@latest` with the minimal template, TypeScript strict.
- [x] Put the mockup at `design/mockup.png`.
- [x] Create a Mapbox account. Make a dev token now and a URL-restricted prod token later. Read the token from `PUBLIC_MAPBOX_TOKEN` in `.env`.
- [x] In Mapbox Studio, start a new style from Monochrome (light) and tune it to the mockup (beige land, soft green parks, light-blue water, few labels). Save the style URL to `.env`.
- [x] Add `.gitignore` entries: `node_modules`, `dist`, `.env`, `.astro`.

## Phase 1 — Content collections
- [x] Define the `places` and `visits` collections in `src/content.config.ts` with zod schemas matching the model above. Make `place` a `reference('places')` and `photos` an array of `image()`.
- [x] Define the fixed `category` enum: sauna, café, bar, restaurant, bookshop, club, gallery, park, venue, other. Adjust as needed.
- [x] Write 8–10 seed places with real Prague coordinates and 1–3 visits each, some with photos.
- [x] Add a helper `src/lib/places.ts` that returns places joined with their visits, sorted, plus derived fields (count, last visit, cover).
- [x] Make the build fail clearly if a visit references a place that doesn't exist.

## Phase 2 — Data for the map
- [x] Add a static endpoint `src/pages/places.geojson.ts` that emits a FeatureCollection. Each feature's properties are `slug`, `title`, `category`, `count`, `lastVisit`. Keep it small: no notes, no photos.
- [x] Also inline the same data as JSON in the page, so the map draws without an extra request (the way praha.camp does it). Choose one approach and keep it.

## Phase 3 — Map
- [x] Create a layout with a full-screen map and a floating panel (left on desktop, bottom sheet on mobile).
- [x] Initialise Mapbox GL JS in a client script (`<script>` in Astro, bundled).
- [x] Add a GeoJSON source with `cluster: true` and layers for green cluster bubbles with count labels, green dots, and a red dot for the selected place (driven by feature-state or a filter).
- [x] Clicking a cluster zooms in. Clicking a dot selects the place.
- [x] Fit to all places on first load. When a place is preselected via its URL, fly to it instead.

## Phase 4 — Panel and routing
- [x] **List view:** header, search, rows of `title … N×` with stripes and the salmon active row.
- [x] Hovering a row highlights its marker, and hovering a marker shows its name on the map.
- [x] **Detail view:** back link, title, meta line, visits (date + note + photos).
- [x] Generate a static page per place at `src/pages/[slug].astro`, rendered with the detail panel open. This gives shareable URLs and works without JS.
- [x] Inside the app, intercept clicks and switch views client-side with the History API (no full reload, map stays alive). Back/forward must work. Fetch detail HTML from the static page, or embed the detail data; choose one.
- [x] Photos: use Astro `<Image>`/`getImage` for responsive webp (about 400w for thumbs, 1600w for full). Add a simple lightbox without a heavy library.
- [x] **Search:** client-side, ignoring diacritics (`str.normalize('NFD').replace(/\p{Diacritic}/gu, '')`). Match title and category, and filter both the list and the map.
- [x] Category filter (one at a time).
- [x] Centre on the visitor's location if they allow it and a place is within 30 km; otherwise show all places.
- [ ] Optional: sort by A–Z, most visits or last visit.

## Phase 5 — Deploy
- [x] Connect the repo to Cloudflare Pages: build command `npm run build`, output `dist`, env vars `PUBLIC_MAPBOX_TOKEN` and `PUBLIC_MAPBOX_STYLE` (the build fails without them).
- [ ] Add `places.vasilburak.com` as a custom domain in Pages **first**, then add the CNAME to `<project>.pages.dev` at GoDaddy (the other way round gives a 522 error).
- [ ] Create a separate Mapbox prod token restricted to `places.vasilburak.com` and `<project>.pages.dev` (no wildcards; subdomains are included automatically, and the default token can't be restricted).
- [ ] Confirm a commit → build → live loop takes about a minute.

## Phase 6 — Sveltia CMS at /admin
- [x] `public/admin/index.html` loads a fixed version of Sveltia with an integrity hash. `src/pages/admin/config.json.ts` generates its configuration.
- [x] Backend `github`, this repo, branch `main`. Sign in with a personal access token, so no login server is needed.
- [x] Collections `places` (with a map picker) and `visits` (photos next to the entry), matching `src/content.config.ts`.
- [x] Photos are resized to 2000px and converted to WebP on upload, which also drops their GPS data.
- [ ] Create a fine-grained GitHub token for this repo only (contents: read and write) and sign in at `/admin`.
- [ ] Test on the phone: add a place, add a visit with 3 photos from the camera roll, and confirm it appears on the live site.

## Going public
- [x] Take the ABC Areal files out of the repo; `scripts/fetch-fonts.mjs` downloads them during the build.
- [ ] Put the font files in a private repo and set `FONTS_REPO` and `FONTS_TOKEN` in Cloudflare.
- [ ] Remove the font files from the git history, then make the repo public.

## Phase 7 — iOS Shortcut "add visit here"
- [ ] Create a fine-grained GitHub token scoped to **this repo only**, with permission **contents: read & write**. It lives inside the Shortcut, so keep the scope minimal.
- [ ] Shortcut flow:
  1. Get current location.
  2. Fetch `places.geojson` from the live site and offer the nearest ~5 places plus "new place…".
  3. For a new place, ask for title and category, and slugify the title (lowercase, strip diacritics, hyphens).
  4. Ask for a note (dictation works).
  5. Pick photos, resize them to 2000px on the long side, convert to JPEG, and **drop metadata** (so no GPS ends up in public photos).
  6. Create the files through the GitHub contents API: `PUT /repos/{owner}/{repo}/contents/{path}` with base64 content.
- [ ] Problem: each PUT is its own commit, which means several builds. Either accept it (Cloudflare queues builds), or use the Git Data API (blobs → tree → commit → update ref) for one commit. Start simple, improve later.
- [ ] Write the Shortcut steps up in `docs/shortcut.md` so it can be rebuilt.
- [ ] Optional: a "share sheet" variant that takes photos from the Photos app and uses their EXIF location (read before stripping).

## Phase 8 — Polish
- [x] Mobile: full-screen map with filter tags at the top (like praha.camp) and one button for the list and search. Tapping a pin shows a card, which opens the full place. (Replaces the draggable bottom sheet.)
- [ ] Empty, loading and "no results" states.
- [ ] Typography from the mockup (a neutral grotesk), lowercase UI.
- [ ] Keyboard: ↑/↓ in the list, Enter opens, Esc goes back, `/` focuses search.
- [x] Favicon (yellow dot).
- [ ] Meta tags and an OG image per place (cover photo plus title, generated at build time).
- [ ] Accessibility: focus states, list semantics, alt text on photos (default to place and date).
- [ ] Pick the final name.

## Later / ideas
- [ ] Private places (kept out of the build, or in a separate private branch).
- [ ] Import from Google Maps saved places.
- [ ] Stats page: most visited, visits per year.
- [ ] Trips: group visits and draw a route line.
- [ ] RSS of latest visits.
- [ ] If the repo gets heavy from photos, move originals to Cloudflare R2 and keep only references in git.