# places

A personal map of places I've been and would go back to. Each place has a location, a category and a list of visits with a date, a note and photos.

Live at [places-vasilburak.pages.dev](https://places-vasilburak.pages.dev).

Built with [Astro](https://astro.build) and [Mapbox GL JS](https://docs.mapbox.com/mapbox-gl-js/), without a UI framework. The content is Markdown in this repo, edited with [Sveltia CMS](https://sveltiacms.app).

## Run it

You need the Node version in `.nvmrc` and a free Mapbox account.

```sh
nvm install
npm install
cp .env.example .env   # then fill in the two PUBLIC_MAPBOX_ values
npm run dev
```

| Variable | What it is |
| --- | --- |
| `PUBLIC_MAPBOX_TOKEN` | Mapbox **public** token (`pk.…`). It ends up in the browser, so restrict the live one to your domain. |
| `PUBLIC_MAPBOX_STYLE` | Style URL (`mapbox://styles/…`) |
| `FONTS_REPO`, `FONTS_TOKEN` | Optional, see [Font](#font) |

`npm run build` writes the site to `dist/`. Any static host works; this one is on Cloudflare Pages and rebuilds on every push to `main`.

## Add places and visits

Open `/admin` on the live site and sign in with a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) limited to this repo, with **Contents: read and write**. Saving makes a commit, which rebuilds the site. Photos are shrunk, and their GPS data removed, before they are uploaded.

On a phone, `/add` is quicker. It lists the nearest places, takes a note and photos, and saves them as one commit. Paste the same kind of token once; it is kept in that browser. Add the page to the home screen to open it like an app.

Or add the files by hand:

```
src/content/places/dok.md
src/content/visits/2024-10-21-dok/index.md
src/content/visits/2024-10-21-dok/01.jpg
```

```yaml
# places/dok.md
title: dok
location: '{"type":"Point","coordinates":[15.04813,50.75981]}' # longitude first
category: café # one of src/lib/categories.ts
address: Nákladní 431, Liberec
note: ''
```

```yaml
# visits/2024-10-21-dok/index.md, with the note as text below the front matter
place: dok # file name of the place
date: 2024-10-21
photos:
  - ./01.jpg
```

Photos added by hand keep their original metadata in this repo, so remove the GPS data first.

## Font

The site uses ABC Areal by [Dinamo](https://abcdinamo.com), which is free to use, but its licence doesn't allow putting it in public repositories, so it is not included. Without it, the site falls back to Helvetica or Arial. To use it, [download it](https://abcdinamo.com/free/areal) and put `ABCAreal-Regular.woff2`, `ABCAreal-RegularItalic.woff2` and `ABCAreal-Bold.woff2` in `public/fonts/`, which git ignores.

For builds on a server, put the files in the root of a private GitHub repo and set `FONTS_REPO` (`owner/name`) and `FONTS_TOKEN` (a token that can only read that repo).
