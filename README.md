# APOKOLIPS

**Ideas become something real.**

Apokolips is a collection of web experiences, tools, experiments, and community projects published through GitHub Pages at [apokolips.xyz](https://apokolips.xyz).

## Repository structure

| Path | Purpose |
| --- | --- |
| `index.html` | Main GitHub Pages entry point; intentionally stays at the root |
| `pages/home/` | Home page |
| `pages/about/` | About and profile pages |
| `pages/projects/` | Project pages, including Nexist, Silent Classroom, and Headshot Pro |
| `pages/community/` | Community gallery and chat |
| `pages/blog/` | Public blog and blog administration page |
| `pages/learning/` | Academic calendar, assignments, notes, and answer sheets |
| `pages/tools/` | Utility pages and editor |
| `pages/experiments/` | Experimental previews |
| `pages/waveforge/` | WaveForge pages |
| `assets/` | Shared images, audio, styles, scripts, and other static assets |
| `apolonia/`, `arduino/`, `healthdiuno/` | Feature-specific application and hardware source |
| `wave-api/`, `cloudflare/`, `neon/`, `supabase/` | Backend and deployment resources |
| `docs/` | Project and repository documentation |
| `.github/` | GitHub workflows and automation |

## URL compatibility

The original root-level HTML URLs are retained as small redirect pages. They forward visitors to the new `pages/` locations while preserving query strings and URL fragments. This keeps existing bookmarks and links working during the organization change.

The actual page documents use a root base URL so existing root-relative assets, manifests, scripts, stylesheets, and service-worker registrations continue to resolve correctly. The sitemap lists the new canonical page URLs. Keep `index.html`, `CNAME`, `robots.txt`, and `sitemap.xml` at the repository root.

## Development

1. Clone the repository.
2. Open `index.html` locally, or run a static development server from the repository root.
3. Keep shared static assets under `assets/`, grouped by feature or media type.
4. Test direct navigation to both new page URLs and their legacy root URLs.
5. Test query-string routes, URL fragments, PWA/service-worker behavior, and mobile layouts before merging.

## Contribution and maintenance

- Put new HTML pages in the matching `pages/<feature>/` directory.
- Avoid adding unrelated files to the repository root.
- When moving a page, update its canonical URL and sitemap entry, and retain a compatibility redirect if the old URL has been published.
- When moving assets, update every HTML, CSS, JavaScript, manifest, and service-worker reference.
- Do not commit credentials, API keys, private configuration, or personal data.
- Check dimensions and compress large images before committing. Prefer WebP or AVIF when the target browsers and deployment workflow support them.
- Moving files into folders changes organization, not Git history size or clone download size. Real clone-size reductions require optimizing/replacing large binaries or cleaning old blobs from Git history. Git LFS is not a drop-in solution for GitHub Pages-served media.

## Deployment

The production site is served by GitHub Pages from this repository. Changes to the published branch may become publicly visible after GitHub Pages completes its deployment.

---

*Maintained by the Apokolips project.*
