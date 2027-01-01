# Live AT Protocol comments for static sites

**Readers can post a comment and see it without waiting for a site rebuild.** The browser discovers comments on page load, on request and after publishing. Each author keeps their records on their AT Protocol account. Your site needs no comment server, database or scheduled comment import.

The live installer ships an empty discussion area, browser scripts, moderation policy and OAuth metadata. It never fetches comments during the build. Reading and posting comments requires JavaScript. The article remains readable without it. Updates are request-based, so readers can click **Check for new comments** to refresh an open tab.

## Install the live widget

Use Node.js 24 and a clean, staged HTTPS site. Put released article pages under `posts/<slug>/index.html`. Run these commands from this checkout.

```sh
npm ci
node examples/browser/install.mjs /path/to/_site /path/to/private-state https://example.org /path/to/theme-scripts.json
```

Deploy the generated site at the same origin. Keep the private state outside the public directory. The [browser setup guide](examples/browser/README.md) covers trusted theme scripts, sign-in permissions and reporting. Review the script allowlist before deploying. Omitting the theme file strips other scripts. No Python or R is required by this installer.

- **Read without signing in.** The browser asks Microcosm for links to the article URL and checks public records on supported account servers. New comments can take time to reach the index. Network outages can leave a discussion incomplete.
- **Sign in to write.** Readers grant create-only permission for the trial collection. Replies reference the exact parent version. The browser verifies the published record before displaying it.
- **Moderate locally.** Under the open policy, use `hidden` record URIs and `blocked` account DIDs in private `moderation.json`. Redeploy to apply changes. The public fingerprints can be tested against known identifiers. Other policies disable the live widget.
- **Explain the requests.** A visit shares the URL with the index and the visitor's IP with services contacted. Provide a reporting contact at `/privacy.html`. The [live blog](https://cathalbyrnegit.github.io/) uses Eurosky and Bluesky-hosted accounts. Other providers need explicit configuration and compatible browser access.

## Project status · 29 December 2026

**Native comments are live on [Noot-Noot](https://cathalbyrnegit.github.io/).** Readers can post and reply using a supported AT Protocol account. No separate social post is required. The blog accepts validated comments immediately and applies the owner's block and hide lists. The live widget displays native URL threads. The experimental external readers are separate.

| Area | Tested | Limits |
| --- | --- | --- |
| [Native widget](examples/browser/README.md) | Live Eurosky sign-in, publish, inline replies, anonymous discovery and sign-out | Create-only trial collection. Browser support depends on configured providers and CORS. |
| [External discussions](src/interop/README.md) | Public Leaflet comments and Pckt replies. One Bluesky announcement matched its own link. | Build-time reads only. Live Bluesky reply rendering remains unconfirmed. |
| [Standard.site pilot](examples/standard/README.md) | Local publication, document, verification files and a simulated Leaflet thread | No public publication, document or cross-app write from the pilot. |
| [Package installation](#optional-outside-discussions) | A tarball installed in a separate Node project with simulated comments | Private package. Public network reads use a Node helper. |

See the [evidence and remaining work](research/README.md) for what each trial established.

## Optional tools for static exports and experiments

The remaining examples generate saved output separately. Skip them for a live-only site.

### Offline sample

With Node.js 24 and npm, run these commands from a checkout.

```sh
npm ci
npm run demo
```

Open the file URL printed by the command. The [example](examples/basic/demo.mjs) runs offline after installation and uses synthetic records. No account, R installation or server is required.

![An article with two sample comments and a nested reply](examples/basic/preview.png)

### R and litedown exports

Run `npm run litedown` with R and litedown installed to build a two-page site with a sample conversation. The [litedown guide](examples/litedown/README.md) shows how to add `add_comments()` to an existing build, review comments, preview replies locally and stage public HTML for GitHub Pages.

### Export a thread at build time

Public reads need only Node.js. A bundled helper process makes each anonymous HTTPS request. It allows a fixed set of hosts and paths, refuses non-public addresses, connects to the checked address, rejects redirects and compressed bodies, and bounds time and bytes. Run the reader at build time for each **published** article.

**From any build tool**, put this marker in your HTML template where the discussion should appear.

```html
<h2>Comments</h2>
<!-- atproto-comments -->
```

Run the following from the checkout, substituting your own public article URL and collection. Write to a separate output file so the input remains intact.

```sh
npm run --silent comments -- https://example.org/posts/first/ \
  --collection org.example.comment \
  --template examples/basic/article.html > article-with-comments.html
```

Omit `--template` to print just the HTML fragment. You can paste it into a template partial or include it from a static site generator. The [example stylesheet](examples/basic/article.html) shows how to style the output with `.atproto-comments`, `.reply` and `.depth-1` through `.depth-3`.

**From Node.js**, install this checkout in your site with `npm install /path/to/atproto-comments`. The package is private on npm. No registry release is required.

```js
import { buildComments, insertComments } from 'atproto-comments'
import { readFileSync, writeFileSync } from 'node:fs'

const { html, snapshot } = buildComments({
  subject: 'https://example.org/posts/first/',
  collection: 'org.example.comment',
  stateDir: '.reader/cache'
})

if (snapshot.incomplete) console.warn('Some comments may be missing')
const page = readFileSync('article.html', 'utf8')
writeFileSync('output.html', insertComments(page, html))
```

### Optional outside discussions

Use the same template marker and `insertComments` function with the [multi-source reader](src/interop/README.md). Provide a publisher-selected Standard.site document AT URI, a Bluesky announcement reference, or both. Leave out either field if you have no matching discussion. No external account or linked article is required for native comments.

```js
import { buildDiscussion } from 'atproto-comments/interop'

const { html, snapshot, status } = buildDiscussion({
  subject: 'https://example.org/posts/first/',
  collection: 'org.example.comment',
  stateDir: '.reader/cache',
  document: process.env.ARTICLE_DOCUMENT
})
```

The snapshot covers native comments. Check `status` for external sources with partial or unavailable results. Only the rendered HTML belongs in the published site. These external reads occur when the site builds. Run `npm run test:package` in the checkout to test a tarball in a temporary consumer project with simulated data. npm may download dependencies.

The example URL and collection are placeholders. An empty discussion is expected until someone publishes a compatible record. To try the existing public trial record, run `npm run reader` and open `.reader/public/index.html`. This contacts external services and creates no public records.

## What connects the comments?

1. A writer creates a [comment record](src/comment.json) in the author's repository. Its subject is the canonical HTTPS article URL. A reply also references its parent by URI and CID.
2. The builder asks [Constellation](https://constellation.microcosm.blue/) for links to that URL. It resolves each author's identity and checks the current record on their personal data server.
3. It filters, deduplicates and escapes the comments, then groups replies under their verified parents. The template marker makes repeated builds safe.

Choose a collection name under your own authority for a new project. The reader accepts collections with the same record shape. The OAuth examples use the trial collection `io.github.cathalbyrnegit.commentTest`. Changing the reader setting alone does not configure a writer. Keep the writer's schema, OAuth metadata and create-only permission in sync.

### Static export moderation and reliability

Try the [owner dashboard](dashboard/README.md) with `npm run moderate:demo`. It opens a private queue of synthetic comments via a one-use local link. Run `npm run moderate` for your own default state directory. Choose open, first-time approval, manual approval or closed. You can hide comments and conversations, block authors and undo decisions. Rebuild to apply changes to static pages. These controls affect your site only.

- **Post identity.** The reader removes queries, fragments and a final `index.html`. Keep trailing slashes consistent. Only send public URLs to the index.
- **Moderation.** Add one account DID per line to `blocklist.txt` or one record URI per line to `hidden.txt` in your state directory. You can also pass `blocked` and `hidden` arrays. A hidden or changed parent hides its reply branch. The reader supports eight reply levels.
- **State.** Keep the private state directory between builds and outside your published tree. The default is `.reader/cache/`. Each URL and collection gets a separate ledger. The builder revisits known records even during index outages. It cannot discover new authors while the index is unavailable.
- **Freshness.** Failed reads may show marked cached comments for up to seven days since verification. A rebuild applies confirmed deletions and expiry. Published HTML stays unchanged between builds. Discovery scans at most four pages of 100 links and selects up to 200 new records, taking turns across authors. The build also revisits the private ledger within a 60-second network budget per discussion.
- **Privacy.** Visitors see verified handles or “Unverified account”. Record references in HTML and JSON can contain public identifiers. Never publish your private ledger, moderation files or entire working directory.

## Explore the repository

- [Reusable reader and CLI](src/) · [Offline example](examples/basic/) · [OAuth and litedown examples](examples/README.md)
- [Research and live test findings](research/README.md) · [Test procedures](research/TESTING.txt) · [Automated tests](tests/)

Run `npm test` with Chromium installed. Use `npx playwright-core install chromium` or set `CHROMIUM` to the browser executable. The regular suite uses synthetic accounts and intercepts external requests. See the [examples guide](examples/README.md) for additional HTTPS and replica tests.

## License

[MIT](LICENSE)
