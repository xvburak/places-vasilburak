# places

A personal map of places I've been and would go back to. Each place has a location, one or more categories and a list of visits with a date, a note and up to three photos.

Live at [places.vasilburak.com](https://places.vasilburak.com).

Built with [Astro](https://astro.build) and [Mapbox GL JS](https://docs.mapbox.com/mapbox-gl-js/), without a UI framework. The content is Markdown in this repo, edited with [Sveltia CMS](https://sveltiacms.app).

Keyboard: `/` searches, `↑` `↓` walk through the list, `Enter` opens a place and `Esc` goes back.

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

`npm run build` writes the site to `dist/`. Any static host works; this one is on Cloudflare Pages and rebuilds on every push to `main`.

## Add places and visits

Open `/admin` on the live site and sign in with a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) limited to this repo, with **Contents: read and write**. Saving makes a commit, which rebuilds the site. Photos are shrunk, and their GPS data removed, before they are uploaded.

The site's name, intro, meta description and meta image are under **Site texts**, stored in `src/content/site/site.yaml`.

Categories are edited there too, or added straight from the place form. A category shows up in the filter once a place uses it.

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
categories: # file names from src/content/categories, the main one first
  - cafe
  - to-work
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
