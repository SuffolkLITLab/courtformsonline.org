This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

The development command loads the bundled public CA chain needed to validate
the Legal Aid of West Virginia catalog connection, as the production deployment
does. See [the certificate documentation](certificates/README.md) for details.

Use `npm run dev` to preview current source changes, including the Massachusetts
checkup at `/ma/checkup`. `npm start` serves the last static export from `out/`;
new routes and edits will not appear there until `npm run build` succeeds.
If port 3000 is already in use, stop that server or run
`npm run dev -- --port 3001` and open http://localhost:3001 instead.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to load bundled Albert Sans fonts. See [branding notes](docs/branding.md) for font sources and logo details.

## Form Sources Config

The `formSources.config.js` file allows new paths and server sources to be added to courtformsonline. There are two main components to this config file:

### Form source example

`{
  key: 'newServerKey',
  url: 'https://newserver.example.com',
  name: 'New Server Name',
},`

### Path to server config example

`yourPath: {
  path: 'yourPath',
  servers: ['New Server Name', 'Existing Server Name'],
},`

## Sitemap Generation

This project uses Next.js [Metadata Route](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap) to generate `sitemap.xml`.

- **Development**: The sitemap is available at `/sitemap.xml` and is generated dynamically on request.
- **Production (Static Export)**: When running `npm run build`, Next.js automatically generates `sitemap.xml` in the output directory based on the logic in `src/app/sitemap.ts`. No manual scripts are required.

## Tracking 404s on GitHub Pages

Because this site is a static export, there is no server-side 404 log. Instead, the `not-found` page can send client-side events to an external endpoint.

Set this environment variable at build time:

```bash
NEXT_PUBLIC_404_LOG_ENDPOINT=https://your-endpoint.example/log-404
```

When configured, every 404 page view sends a small JSON payload (`pathname`, `referrer`, `timestamp`) to that endpoint. You can store those events (for example in a simple database or spreadsheet pipeline) and review them periodically to add redirects or new landing pages.

## Spanish translations

Next.js builds the state landing pages, form indexes, family emergency page,
and blog under `/es` using the same React components as the English routes.
Shared interface messages and family emergency page copy are keyed by ID in
`src/i18n/en.json` and `src/i18n/es.json`.

To translate a blog post, add an MDX file under `content/blog-es` with the same
relative path as the English post under `content/blog`. The translation inherits
the English post's date and image unless its frontmatter supplies replacements.
For a Spanish image override, place the image alongside the Spanish MDX file and
set `image` to its relative path. Supply Spanish `imageAlt` when the image needs
an additional description.

```bash
python3 scripts/translation-xliff.py export /tmp/messages.es.xlf
python3 scripts/translation-xliff.py import /tmp/messages.es.xlf
```

The export flags changed English strings and includes their old Spanish text as
a reference. Importing a reviewed file checks the English source and placeholders
and records the source in `src/i18n/es.sources.json`. If you edit both catalogs
directly, update the source snapshot for a message once its translation matches
the revised English.

The Spanish directories use Spanish titles and descriptions supplied by form
providers when available. Interview links from those directories pass `lang=es`.
The interview must support the language and use that argument to select it.

## Public interview catalog

The static export generates JSON alongside the form pages. No credentials or
classification service are required. See [llms.txt](public/llms.txt) for
retrieval instructions.

- [Discovery index](https://courtformsonline.org/api/v1/index.json) lists every
  category in `legalTopics` using its first configured code. Every state
  has every category file. The `states` array indicates where a category has
  listings. Empty categories return an empty `resources` array.
- For eviction in Massachusetts, request [Housing](https://courtformsonline.org/api/v1/ma/HO-00-00-00-00.json).
  Use the full five-part topic key in the URL. The [Cloudflare Worker](docs/discovery-worker.md)
  also maps detailed codes to categories once its route is active. The
  response includes the category's `canonical_url`. Check each resource's
  normalized `list_codes`, description and eligibility for relevance.
- To resolve a code locally, check `topics` first, then `aliases`. Replace
  the rightmost nonzero numeric segment with `00` and repeat until a key
  matches. Use an alias's target code. For example, `CO-07-02-01-00` maps
  to Appeals at `CO-07-02-00-00`. Use `fallback_code` for unmapped codes.
  Other topics includes unclassified forms and any listing with at least one
  unmapped LIST code, even when it also appears in another category.
- [All Massachusetts listings](https://courtformsonline.org/api/v1/ma/all.json)
  includes forms without LIST codes. Replace `ma` with any jurisdiction key.
- [Bulk catalog](https://courtformsonline.org/forms.json) contains one resource
  per public landing page. The same interview can serve multiple states.
  Use `url` as the listing key within a snapshot. Title changes can change it.

Each resource includes the jurisdiction, title, description, landing page URL,
provider, LIST codes and reported languages. Optional fields include
`estimated_minutes`, `eligibility` and `documents`. Missing metadata means
unknown. State files flag incomplete provider fetches with `partial`. The
index and bulk catalog list affected states in `partial_states`. Avoid treating
missing listings in those states as deletions.

Run `npm run build` for production exports. The build fetches each provider
once with retries and shares a temporary snapshot across Next.js processes.
This keeps the pages, sitemap and JSON files consistent when a provider is
unavailable. The snapshot stays outside the public export and is removed
after the build. Development requests still use live provider data.
