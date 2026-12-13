# APOKOLIPS

**Ideas become something real.**

Apokolips is a collection of web experiences, tools, experiments, and community projects published through GitHub Pages at [apokolips.xyz](https://apokolips.xyz).

## Repository overview

This repository contains the public Apokolips website and the supporting source for its individual projects.

| Path | Purpose |
| --- | --- |
| `index.html` | Main website entry point |
| `assets/` | Shared media and static assets |
| `apolonia/` | Apolonia AI application |
| `arduino/` | Arduino-related source and resources |
| `healthdiuno/` | Healthdiuno project resources |
| `silent-classroom-simulation/` | Silent Classroom simulator |
| `wave-api/` | WaveForge API implementation |
| `blog-app/`, `community-app/` | Application source |
| `cloudflare/`, `neon/`, `supabase/` | Backend and deployment resources |
| `docs/` | Project and repository documentation |
| `.github/` | GitHub workflows and repository automation |

## Main website pages

The website currently keeps several HTML entry points at the repository root. This is intentional for compatibility with existing GitHub Pages URLs, bookmarks, internal links, and search indexing. Avoid moving or renaming these pages until their inbound links, asset paths, canonical URLs, and sitemap entries have been updated together.

Common entry points include:

- `index.html` — home
- `Home.html` and `info.html` — home and information pages
- `My-project.html` and `project.gallery.html` — project directory and gallery
- `blog.html` and `Apokolips.Blog.html` — blog pages
- `wave.html` — WaveForge
- `headshot-pro.html` — Headshot Pro
- `healthdiuno.html` — Healthdiuno
- `silent-classroom-*.html` — Silent Classroom pages

## Development

1. Clone the repository.
2. Open `index.html` locally, or run a static development server from the repository root.
3. Keep paths relative to the repository root where the current pages expect them.
4. Test all affected pages and mobile layouts before merging changes.

The repository uses GitHub Pages for its public website. Preserve the root `CNAME`, `index.html`, `robots.txt`, and `sitemap.xml` unless a deployment change explicitly requires otherwise.

## Contribution and maintenance guidelines

- Keep each feature's application source together in its existing feature directory.
- Put shared images, fonts, audio, icons, and other static files under `assets/`, grouped by purpose.
- Avoid adding unrelated files to the repository root.
- Do not commit credentials, API keys, private configuration, or personal data.
- When moving a file, update every reference to it, including HTML, CSS, JavaScript, manifests, service workers, and XML.
- Check image dimensions and compress large media before committing. Moving a file into another folder does **not** reduce Git history or clone size.
- For large binary assets, consider optimized formats or external object storage. Use Git LFS only if the hosting and deployment workflow supports it.

## Deployment

The production site is served by GitHub Pages from this repository. Changes to the published branch may become publicly visible after GitHub Pages finishes its deployment.

---

*Maintained by the Apokolips project.*
