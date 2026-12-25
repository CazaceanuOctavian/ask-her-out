# Examenul sarmalelor

A one-page quiz in Romanian. Six joke questions fill a pot with sarmale, then come a score, a question,
plans, a calendar and a ticket. Plain HTML, CSS and JavaScript modules: no framework and no build step.
The only library is Matter.js 0.19.0, for the props that fall and can be thrown.

- `public/`: the whole site. Everything in it is published.
- `public/js/content.js`: every string, and the first day the calendar allows.
- `tests/`: the acceptance tests from the specification.

## Run locally

The page uses JavaScript modules, so it needs a web server:

    python3 -m http.server 8000 --directory public

Then open http://localhost:8000/.

## Deploy to Cloudflare Workers

    npx wrangler deploy

The first time, `npx wrangler login` asks for a Cloudflare account. The settings are in `wrangler.jsonc`,
and the response headers in `public/_headers`. The page asks search engines not to index it, but anyone
with the link can open it.

## Test

With the site running locally:

    npm install
    BASE_URL=http://localhost:8000/ CHROME_PATH=/path/to/chromium npm test

The full run takes about eight minutes. To run some tests only: `npm test -- AT-13 AT-14`.
