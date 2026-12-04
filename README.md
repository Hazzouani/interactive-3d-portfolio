# Interactive 3D Portfolio

The portfolio of **Hicham Azzouani**, a student in software development. The site is a 3D figure of Hicham standing in a white studio. Each of its six body parts opens one section of the portfolio.

**Live:** https://hicham-azzouani.vercel.app

| Body part | Section |
|-----------|---------|
| Brain | About me |
| Torso | Foundation and development |
| Left arm | Tools and skills |
| Right arm | Projects and creativity |
| Left leg | Back-end development |
| Right leg | Front-end development |

## Features

- **Loading screen:** a hexagon head draws itself while the figure downloads; the progress is real. Visitors choose sound on or off, then press Enter.
- **Exploring:**
  - Click or tap a part to open its section; the part slides out from the body.
  - Drag to turn the figure and scroll or pinch to zoom; there is a serial plate on the back of the torso that you can read up close.
  - The figure turns slowly on its own and breathes while idle.
- **Explode view:** the button or the `E` key pulls all six parts apart, each with a labelled callout.
- **Brain:** the glass panels of the head open and a detailed brain comes out.
- **Projects:** a 3D object slides out for each project. Every project has a detail view with screenshots and, where a public repository exists, a GitHub link.
- **Keyboard:**
  - `1`–`6` open a part, `E` toggles the explode view, `Esc` goes back one level, and `←` / `→` move to the previous or next part.
  - Every control can be reached with `Tab`.
- **Sound:** optional mechanical clicks and slides, made in code with the Web Audio API (no audio files).
- **Works on every device:**
  - The layout is responsive; on phones the panel becomes a bottom sheet.
  - Slower devices automatically get a lighter quality level.
  - The site respects `prefers-reduced-motion`.
- **2D version:** the same content as a normal page. It appears when the browser has no WebGL or the model fails to load. When loading is slow, visitors can choose it with "View 2D version".
- **Shareable:** every section and project has its own link (for example `#right-arm/tidehaven`). The page title, description and link preview come from the content files.

## Technology stack

| Part | Choice |
|------|--------|
| Language | Plain JavaScript (ES modules) with JSDoc types on exported functions |
| 3D | [three.js](https://threejs.org) 0.187 |
| Build tool and dev server | [Vite](https://vite.dev) 8 |
| Tests | [Vitest](https://vitest.dev) 5 |
| Fonts | Inter, Source Serif 4 and DM Mono, self-hosted with [Fontsource](https://fontsource.org) |
| 3D models | Made in Blender, exported as glTF (`.glb`), compressed with Meshopt via [glTF Transform](https://gltf-transform.dev) |
| Hosting | [Vercel](https://vercel.com) |

There is no UI framework and no back end: the site is static.

## Installation

Requires **Node.js 22.12 or newer**.

```bash
git clone https://github.com/Hazzouani/interactive-3d-portfolio.git
cd interactive-3d-portfolio
npm ci
```

## Development

```bash
npm run dev
```

This starts the dev server on http://localhost:5173.

```bash
npm test
```

This runs the unit tests once.

**Test switches** for the URL:
- `?quality=low` or `?quality=high` work everywhere.
- These work only in the dev server:
  - `?webgl=off`: show the 2D version.
  - `?model=missing`: simulate a failed model load.
  - `?delay=<ms>`: simulate a slow load.
  - `?motion=reduce`: act as if the visitor asked for reduced motion.
  - `?loadtime=<ms>`: how long the head takes to draw.

## Build

```bash
npm run build
```

This writes the production site to `dist/`.

```bash
npm run preview
```

This serves `dist/` locally to check it.

The build uses relative paths (`base: './'`), so it works on any static host and under any path.

## Deployment

The site is hosted on Vercel, connected to this repository. **Every push to `main` deploys the live site automatically**, usually within a minute. Vercel detects Vite and uses its defaults:
- Build command: `npm run build`.
- Output folder: `dist`.
- Node version: taken from `engines` in `package.json`.

`vercel.json` caches the fingerprinted files in `assets/` for a year. Everything else is checked again on each visit, so a new deploy shows up straight away.

The site's full address is set in one place: `url` in `src/content/data/site.json`. The link-preview tags and the canonical link use it, so moving to a custom domain means changing that value.

## Project structure

```
├── index.html              the one page; head tags are added at build time
├── vite.config.js          build settings, head-tag plugin, model sizes
├── vercel.json             caching for the hashed assets
├── models-src/             raw Blender exports (input for `npm run compress`, not deployed)
├── public/
│   ├── models/             compressed .glb files the site loads
│   ├── images/projects/    project screenshots (WebP)
│   ├── favicon.svg, favicon-32.png, apple-touch-icon.png, social-preview.png, robots.txt
├── scripts/
│   ├── html-meta.js        writes the title, description and link-preview tags from the content
│   ├── compress-models.mjs models-src → public/models (Meshopt + WebP textures)
│   └── make-icons.mjs      PNG icons from favicon.svg
├── src/
│   ├── main.js             entry: loading, scene, interaction, panel
│   ├── content/            ALL text and data: data/*.json and locales/en.json
│   ├── app/                state, router (hash links), keyboard shortcuts
│   ├── scene/              renderer, camera and controls, studio, quality levels, shadows, idle motion
│   ├── model/              model loading, materials, the six parts
│   ├── interaction/        picking, explode view, callouts, brain hatch, project objects
│   ├── animation/          tweens and easing
│   ├── audio/              sound effects (Web Audio API)
│   ├── ui/                 loading screen, panel, project and skill views, navigation, 2D version
│   ├── styles/             design tokens and CSS
│   └── utils/              URL switches, WebGL check
├── tests/                  Vitest unit tests
└── CREDITS.md              third-party 3D models and their licenses
```

Two rules keep the code easy to change:
- **Content stays separate from code.** No text is written in HTML, JavaScript or CSS. Everything visible comes from `src/content/`, so a second language only needs a new locale file.
- **UI stays separate from 3D.** The panel and the scene talk through the app state, not to each other directly.

## Asset requirements

**3D models**, made in Blender:

| File | Contents |
|------|----------|
| `body.glb` | The figure. Six named part nodes: `brain`, `torso`, `leftArm`, `rightArm`, `leftLeg`, `rightLeg`. The site uses them as pivots, so their origins matter. |
| `brain-detail.glb` | The detailed brain for the Brain section. |
| `project-objects.glb` | One object per visible project. |

To update a model:
1. Export the `.glb` to `models-src/`.
2. Run `npm run compress`. It writes the compressed file to `public/models/` and keeps every node exactly where it was.
3. Commit both files.

**Project screenshots:**
- WebP, about 1600 px wide, in `public/images/projects/`.
- Listed under `images` in `src/content/data/projects.json`.
- Alt text in `locales/en.json`.

**Link preview image:** `public/social-preview.png`, 1200 × 630.

**Icons:** edit `public/favicon.svg`, then run `npm run icons`.

**Third-party models:** must have a license that allows use with credit. Credit them in `CREDITS.md` and in `credits` in `site.json`; the site then shows the credit in the matching section.

## Future improvements

- A Dutch version of the site.
- A custom domain instead of the vercel.app address.
- A downloadable CV.
- Possibly moving the code to TypeScript.
- Screenshots for the remaining projects, and more projects as they are made.

## Credits

The 3D brain and the four project objects are made by others and used under CC BY 4.0. See [CREDITS.md](CREDITS.md). Everything else is made by Hicham Azzouani.
