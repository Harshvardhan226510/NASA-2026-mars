# Pyxis Explorer

This is the public Mars atlas. The mission website and desktop renderer remain separate. Explorer uses the same terrain, imagery, sky and tile handlers through a generated staging folder. Its initial globe uses Canvas 2D. Only the optional terrain view needs WebGL.

## Local use

From this directory run `npm ci`, then `npm run dev`. Use `npm test` for the projection, imagery, traverse and TARS checks. Run `npm run build` for the Vite client. The production app also requires the two functions in `api/`.

## Data

`prepare.mjs` stages the shared modules from `../web` and verifies the asset digests in `assets.json`. For standalone deployments, include the generated atlas directory and source files. The builder downloads only the listed assets from a pinned public revision. To change the asset baseline, review the upstream data and credits, update the revision and regenerate the manifest with `node prepare.mjs --manifest`.

The overview is colourized Viking imagery. CTX and regional HiRISE have partial coverage and use Viking tint. Earth comparison and Mars through time are available under See all. Historical entries use present-day photography. The recorded rover traverse is a snapshot. The sky is illustrative, with the Sun positioned by the shared Mars24 calculations.

## TARS

POST JSON to `/api/tars` with a `question` string of at most 420 characters. The guide ranks a small curated collection of NASA passages and retrieves named locations from the USGS catalogue. With a server-side `GROQ_API_KEY` it uses Groq chat completions. Set `GROQ_MODEL` to override the default. Never expose a key through Vite. Redeploy after changing environment variables. Without a key, on model failure or when citations are missing, the route returns archive mode. Citation numbers are range checked and each source links to its publisher. The small per-instance throttle is best effort. Configure a project-wide spending limit before promoting a paid model widely.

## Deployment

Use a dedicated Vercel project. With a Git connection, set the root to `apps/explorer`, allow access to files outside it and include the shared web app in the checkout. For standalone uploads run the staging step first, include `atlas/`, and exclude secrets, node_modules, public and dist. The Vite preset builds the app and Vercel provides its API routes. Avoid reusing the mission deployment.
