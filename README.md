# agentic-swe-site

Public documentation and marketing site for [**agentic-swe**](https://github.com/agentic-swe/agentic-swe), built with Vite + React.

- **Live site:** https://agentic-swe.github.io/agentic-swe/
- **Source pack / plugin:** https://github.com/agentic-swe/agentic-swe

## Local development

```bash
npm ci
npm run dev
```

## Checks

`npm test` runs the route, link, claims, and generated-fact tests with no browser and no network. `npm run test:browser` builds the site into a temp dir, serves it on loopback, and drives the installed Google Chrome (or `CHROME_PATH`): an axe scan of every route at mobile, tablet, and desktop widths with no serious or critical violations, keyboard-only navigation, and layout at each width. Requests to any other host are blocked. CI runs both.

## Blog

Posts are markdown files in `src/content/blog/<slug>.md`, registered newest first in `src/blog/posts.js` (slug, title, date, description). The build emits a page for each post, adds it to `sitemap.xml`, and writes the RSS feed to `rss.xml`. Posts pass the same claims check as the rest of the site.

## Publishing

The Pages workflow in [agentic-swe/agentic-swe](https://github.com/agentic-swe/agentic-swe/blob/main/.github/workflows/pages.yml) builds this repository's `main` with `VITE_BASE=/agentic-swe/` and publishes it at https://agentic-swe.github.io/agentic-swe/. It runs on every push to that repository's `main`, on manual dispatch, and on a 30-minute schedule that skips the deploy when this repository's `main` has not changed.

After merging here, publish immediately with:

```bash
gh workflow run pages.yml --repo agentic-swe/agentic-swe
```

This repository's own Pages serves only redirects: every old `https://agentic-swe.github.io/agentic-swe-site/...` URL forwards to the same path under `/agentic-swe/`, keeping the query string and `#hash`.

## License

MIT — same as the core repository.
