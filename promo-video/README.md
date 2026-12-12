# Apokolips 15-second promo video

This folder contains an isolated video-production workflow. It does not modify the live website pages, styles, assets, or hosting configuration.

## What it renders

A silent, 1920×1080 (16:9), 30 fps H.264 MP4 using the real live website:

1. The homepage's existing Blue Sun background animation and hero.
2. The actual Three.js 3D project-sphere experience from `My-project.html#gallery`.
3. The existing curated Projects view.
4. An Apokolips-branded closing frame with the slogan **“Ideas become something real.”**

The closing frame also identifies custom websites, web apps, and digital experiences as the service.

## Render locally

Requirements: Node.js 20+, Chromium dependencies, and FFmpeg available on PATH.

```bash
cd promo-video
npm install
npx playwright install --with-deps chromium
npm run render
```

The MP4 is written to `promo-video/output/apokolips-promo-15s.mp4`.

Optional URL overrides:

- `APOKOLIPS_HOME_URL`
- `APOKOLIPS_PROJECTS_URL`

## GitHub Actions

The workflow `.github/workflows/render-apokolips-promo.yml` runs on a pull request or manual dispatch. On success, download the **apokolips-promo-video** workflow artifact. The MP4 is intentionally not committed to the website repository or deployed to GitHub Pages.

The browser captures the site with reduced motion disabled, but all audio is muted and the final MP4 is encoded without an audio stream.
