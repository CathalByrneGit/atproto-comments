# AT Protocol comments for litedown

For **live-only comments**, run the [browser installer](../browser/README.md#installation-command) after staging the released HTML. Skip the export helper below.

## Optional static export

Build a discussion beneath each released article with one R function. The rendered HTML contains the comment text, verified handles when available, times and nested replies. Reading the discussion works with JavaScript disabled. The optional local server adds sign-in, writing, refresh and reporting.

## Try Field Notes

Use Node.js 24, npm, R and litedown 1.0 or later. Run these commands from the **comments checkout**.

```sh
npm ci
Rscript -e 'install.packages("litedown", repos="https://cloud.r-project.org")'
npm run litedown
```

Open the printed file and follow **Listening at low tide**. The build uses synthetic records and requires no account. The litedown theme loads external styles and scripts when viewed. [build.R](build.R) renders the R Markdown files in a temporary directory, copies just two HTML files and calls [comments.R](comments.R). The sample uses its own private state in `.reader/field-notes-state`.

## Connect an existing blog

Keep a checkout of this repository beside your blog and run `npm ci` in it. Live discovery also requires Python 3. Run your usual R build first. Stage **only released public files** in a clean `_site/` directory, then run this from your blog directory.

```r
source("../atproto-comments/examples/litedown/comments.R")
add_comments(
  site = "https://example.org/",
  posts = "posts",
  output = "_site",
  state = "../atproto-comments/.reader/my-blog",
  moderation = "first"
)
```

For example, `_site/posts/coast/index.html` gets the subject `https://example.org/posts/coast/`. A project hosted at `https://example.org/journal/` uses that full URL as its site setting. Keep the final slash. The helper accepts simple path segments made of letters, digits, underscores and hyphens. It leaves the homepage, archive and other pages alone. It replaces its previous discussion and styles on subsequent runs.

- **Release filtering.** Stage after filtering drafts and future releases. The helper rejects future UTC date prefixes like `2999-01-01-draft` in the posts directory. It cannot infer an embargo from a rendered page. Live discovery sends every staged post URL to a public index. Discard a failed build.
- **Collection.** The default is the experimental `io.github.cathalbyrnegit.commentTest`. Pass `collection = "org.example.comment"` for a compatible custom read schema. Use the same collection as your writers. The interactive example is restricted to the trial schema and create-only permission.
- **Moderation.** The first build initializes `open`, `first` or `manual`. Omitting the setting defaults to open. Later builds respect the saved dashboard policy, including closed. First-time approval holds all unapproved authors. Run the dashboard command below, approve a version or author, then rebuild before publishing.
- **Privacy.** Keep state separate for each site. Preserve and back it up privately between builds. It stores held text, the URI ledger, moderation decisions, reports and a local preview manifest. Never add it to Git or a public artifact. Losing it can lose blocks and approvals.
- **Appearance.** Edit [assets/comments.css](assets/comments.css) or set the theme variables `--teal`, `--border` and `--bg`. The build embeds the scoped stylesheet in post pages. It supports the standard litedown footer or an explicit closing body tag.

## Preview and moderate

After a live build, run these from the comments checkout in separate terminals. Use the same private state directory as the R call.

```sh
npm run moderate -- --state .reader/my-blog
LITEDOWN_STATE=.reader/my-blog npm run preview
```

Open the local URLs printed by each command. Keep the dashboard link private. The [moderation guide](../../dashboard/README.md) covers optional owner authentication, closing a discussion and undoing decisions. Reload the preview after changing policies. Rebuild static output after approving a held comment.

The preview serves trusted staged HTML, CSS and PNG files on loopback and strips theme scripts. **Publish** writes a real public record to the signed-in account. Use only an authorized test account. See the [interactive preview notes](../README.md#try-the-interactive-replica) for provider requirements and draft recovery. A local report goes to the local dashboard. A static host alone cannot receive reports or run the preview's sign-in and refresh endpoints.

## Publish reviewed HTML on GitHub Pages

For a site with an existing build, publish only the reviewed output directory after the helper succeeds. Avoid copying the repository root. Rebuild whenever the discussion should change.

For a separate static publishing repository, copy the contents of the reviewed output into a fresh `public/` directory there. Copy the [manual workflow template](.github/workflows/pages.yml) to that repository's top-level `.github/workflows/pages.yml`. Select GitHub Actions for Pages, commit the reviewed public files and workflow, and run **Publish reviewed HTML**. The template accepts HTML, CSS and PNG files. It does not run inside this example directory. Public Git history retains older versions of comments even after later moderation.

## Verify the integration

`npm run test:litedown` builds the sample and checks a synthetic site under a project subpath with Chrome. Set `CHROMIUM` to your browser executable if needed. The [blog replica](../README.md#preview-in-the-blog-theme) also uses this R helper. Its internal `replica` mode reads previously saved snapshots. Its temporary test post and release sentinel are excluded from the reusable sample.

### Optional read-only external discussions

After staging native comments, run
```sh
node examples/litedown/external.mjs _site .reader/blog https://example.org discussions.json
```

Use a JSON object keyed by released article paths such as `/posts/example/`. Each value accepts a `document` (publisher-selected Standard.site document AT URI), a `post` (Bluesky announcement object with `uri` and `cid`), or both. Use an empty object for no imports. Only select your own verified mappings. The document URL or announcement link must exactly match the article. The announcement itself stays out of the discussion.

The resulting section is separate from the interactive native thread. Each build reads current public data and applies local moderation, Leaflet document hides, and Bluesky label and thread filters. Pckt uses public records and local moderation. App-specific visibility may differ. The adapter does not import held items into the dashboard. Use the existing hidden URI or blocked DID lists. Up to 50 candidates per document source, 200 Bluesky nodes and 25 handle checks per source are considered. Each article reserves separate discovery budgets of 40 requests each for Leaflet and Pckt and 20 for Bluesky. Each source stops starting requests after 30 seconds. Outages and larger threads can leave results incomplete. No external records are written.
