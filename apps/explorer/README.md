# Pyxis Explorer

This is the public Solar System atlas. Open `#system` for calculated orbital positions or `#saturn` to visit a world directly. The mission website and desktop renderer remain separate. Explorer uses the same terrain, imagery, sky and tile handlers through a generated staging folder. Its initial globe uses Canvas 2D. Only the optional terrain view needs WebGL.

## Playground

Choose **Play** on a surface map. In **Build a base**, try **Starter base** and switch to 3D to see the enlarged Pyxis models. Use **Rover run** to draw a course and play it back at different speeds. Bases and courses are saved per world in this browser. These are creative scenarios without terrain or mission safety checks.

On Mars, **Mission replay** plays back five archived tracks by distance. It skips gaps between recorded segments. **Quake lab** compares two assumed wave speeds. **Radio reach** uses the geometric horizon on a smooth sphere. **Sundial** uses a separate experiment clock. The place and crater challenges depend on each world's available catalogues.

## Local use

From this directory run `npm ci`, then `npm run dev`. Use `npm test` for the projection, imagery, traverse and TARS checks. Run `npm run build` for the Vite client. The production app also requires the three functions in `api/`.

## Data

`prepare.mjs` stages the shared modules from `../web` and verifies the asset digests in `assets.json`. For standalone deployments, include the generated atlas directory and source files. The builder downloads only the listed assets from a pinned public revision. To change the asset baseline, review the upstream data and credits, update the revision and regenerate the manifest with `node prepare.mjs --manifest`.

The overview is colourized Viking imagery. CTX and regional HiRISE have partial coverage and use Viking tint. Earth comparison and Mars through time are available under See all. Historical entries use present-day photography. The recorded rover traverse is a snapshot. The sky is illustrative, with the Sun positioned by the shared Mars24 calculations.

## Solar System

The 38 destinations in `lib/system.js` include interactive globes and five reference images. Surface coverage varies. Photographs, cloud visualizations and geographic mosaics have different uses. The Earth date selector uses NASA GIBS. The optional 3D terrain renderer and rover track are specific to Mars.

`stage-system.mjs` checks the local `data/system` directory against `system-assets.json` and stages it into `public/system`. Standalone builds retrieve the same asset revision from GitHub. See [map credits](data/system/CREDITS.md). NASA Trek products are keyed in `lib/products.js`. GET `/api/world?id=moon&z=3&x=8&y=4` returns a geographic image tile. The origin is fixed and the level and tile bounds are checked per product.

## Measurements and environmental layers

The 2D and 3D viewers share Map tools. See [science and coverage](SCIENCE.md) for the model epochs, grid resolutions, attribution, wind conventions and the NOAA observation endpoint.

## TARS

POST JSON to `/api/tars` with an optional lowercase `body` identifier and a `question` string of at most 420 characters. The guide ranks a small curated collection of NASA passages and retrieves named locations from the USGS catalogue. With a server-side `GROQ_API_KEY` it uses Groq chat completions. Set `GROQ_MODEL` to override the default. Never expose a key through Vite. Redeploy after changing environment variables. Without a key, on model failure or when citations are missing, the route returns archive mode. Citation numbers are range checked and each source links to its publisher. The small per-instance throttle is best effort. Configure a project-wide spending limit before promoting a paid model widely.

## Deployment

Use a dedicated Vercel project. With a Git connection, set the root to `apps/explorer`, allow access to files outside it and include the shared web app in the checkout. For standalone uploads run the staging step first, include `atlas/`, and exclude secrets, node_modules, public and dist. The Vite preset builds the app and Vercel provides its API routes. Avoid reusing the mission deployment.
