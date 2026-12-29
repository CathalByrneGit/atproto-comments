# Examples and test clients

Run commands from the repository root. Start with `npm ci`. The [offline example](basic/) needs only Node 24. Run `npm run demo` to generate a complete sample article with a nested reply. The projects below cover separate parts of the live workflow.

## Choose a discussion source

- Use the [browser widget](browser/README.md) for native sign-in, comments, replies and refresh on page load.
- Use the [read-only adapter](litedown/README.md#optional-read-only-external-discussions) to include an existing linked discussion when building the site.
- Try the [Standard.site preview](standard/README.md) for an offline publication and article example. It uses synthetic identities and never writes to the network.

## Read the existing public comment

With Node 24, Python 3 and the locked dependencies installed, run `npm run reader` from the repository root. Open `.reader/public/index.html` directly in a browser. No sign-in or new write is needed. The static page makes no network requests. Rebuild to refresh it.

The builder sends the test URL in `examples/oauth/subject.json` to Constellation, resolves account identities through plc.directory or a did:web document and reads each record from the author’s own public HTTPS server. The builder checks up to four pages of 100 links, selects up to 200 new candidates across authors and revisits known URIs even if discovery fails. Check the printed incomplete flag before relying on a build.

- Keep `.reader/state.json` between builds. It contains the private URI ledger and last verified records. Losing it also loses recovery during an index outage.
- Add one exact DID per line to `.reader/blocklist.txt` or one exact AT URI per line to `.reader/hidden.txt`, then rebuild. Both files are created on first use. These rules affect local output only.
- Only `.reader/public/` contains reader output. It includes a versioned JSON snapshot alongside the HTML. Both contain public account identifiers and text. The entire `.reader/` directory is ignored by Git.
- A failed read can retain a visibly cached comment for up to seven days since verification. Expiry is evaluated at build time. Confirmed deletions and invalid or moved comments disappear on rebuild. Previously generated files cannot update themselves.

## Start a litedown integration

Follow the [R helper and sample site guide](litedown/README.md) for a standalone example. The replica below exercises the helper on a specific blog checkout.

## Try live browser discovery

The [browser widget](browser/README.md) fetches public records on page load and uses a static file host. It is separate from the server-assisted preview below.

## Preview in the blog theme

Run the reader first. Use a trusted blog revision because the R build executes code. The replica uses Python 3, Git, tar, R with the blog's package set, and litedown 1.0 or later. This machine used R 4.6.2 and litedown 1.1.2 in `.reader/R`. The theme loads jsDelivr assets and Google Fonts.

```sh
# Once per fresh workspace
git clone --depth 1 --branch main --no-checkout https://github.com/CathalByrneGit/cathalbyrnegit.github.io.git .reader/upstream
# Refresh the isolated remote tracking branch before each new experiment
git -C .reader/upstream fetch --depth 1 origin main
npm run replica
CHROMIUM=/usr/bin/google-chrome npm run test:replica
```

Open `.reader/site/posts/comment-test/index.html`. The builder prints the exact revision used. To use a different local checkout's committed HEAD, run `npm run replica -- /path/to/checkout`. This builds in a temporary directory, stages selected HTML, CSS and post images, and inserts discussions after litedown finishes rewriting assets. Each post uses its own saved snapshot when available. Posts without one show an empty discussion. Rebuild after refreshing the reader or changing moderation files. Never publish this preview or serve the entire `.reader` directory.

## Try the interactive replica

After building the reader and replica, run `npm run preview` and open the printed loopback URL. The interactive controls require the local server. The saved HTML still works without JavaScript. Only the staged site and local composer bundle are served. The preview removes the theme’s external scripts from the OAuth origin and keeps its stylesheets.

- Enter a full AT Protocol handle and select **Find my provider**. The replica uses DNS TXT or HTTPS to resolve the handle, verifies it against the identity document and discovers the account’s data and login servers. Check the displayed login host before continuing. Only sign in with an authorized account. The separate `npm start` OAuth diagnostic remains Eurosky-specific.
- This prototype supports public HTTPS origins on port 443, domain-only did:web identities and did:plc. It rejects redirects during discovery. Providers need compatible browser OAuth, CORS, the exact create scope and support for the trial collection. Index coverage is separate from authentication.
- Select **Check for new comments** to run anonymous discovery for the current post. This shares its canonical URL with Microcosm. A local Node process reuses the bounded reader and private moderation files. Each post has a separate ledger. This refresh mechanism requires a local process and cannot run as-is on GitHub Pages.
- A verified handle and the authored time appear above each comment. Account DIDs remain in public record references and page source. Failed handle verification displays “Unverified account”.
- Select **Reply** to choose a parent before or after signing in. The draft and selected parent stay in this tab across OAuth. Cancel to switch back to the top-level draft. The original trial page blocks repeat top-level test writes for accounts with existing trial records.
- **Publish reply publicly** creates a real public record. The widget cannot edit or delete it. Check the post, parent and account before submitting. If the result is uncertain, reconcile through your account tools before another attempt. The earlier live test is complete and requires no further write.
- Replies carry the same post subject and an optional parent URI and CID. Only replies to the exact visible parent version appear. The prototype displays up to eight reply levels. An edit, deletion or moderation of a parent can hide a whole branch.

## Run the OAuth demo locally

Use Node 24, npm and Python 3. From the repository root run

```sh
npm ci
npm start
```

On Windows, run `npm ci`, then `npm run build`, then `py -3 examples/oauth/start.py` or double-click `examples/oauth/Start-Windows.cmd`. The launcher serves only the HTML and bundled JS at a temporary 127.0.0.1 address. Keep the terminal open through sign-out. Stop with Ctrl+C.

Use a test handle hosted on Eurosky. The local launcher restricts outbound requests to known services. Only enter credentials on the provider’s HTTPS page. The development client may appear as localhost. Check that the only repository permission is create on `io.github.cathalbyrnegit.commentTest`. This trial name is not a DNS-published schema.

**Signing in does not publish.** The publish button creates a real public record which this client cannot edit or delete. The sample subject is a test URL. Checking backlinks shares it and your IP with Microcosm. Use harmless text and inspect the repository before retrying an uncertain submission.

## Verify the prototype

```sh
npx playwright-core install chromium
npm test
```

The offline suite simulates denied consent, scope mismatches, expired sessions and draft recovery. To exercise the standalone demo over actual local TLS on Linux, run `npm run test:https` with OpenSSL and NSS certutil available. The test uses an isolated temporary Chrome profile and certificate database. Only the local client and callback use real HTTPS. The provider and repository are simulated.

Alternatively set `CHROMIUM` to an installed executable. The automated test intercepts the OAuth and PDS requests locally. Run `python3 research/discover.py` separately to check a public bookmark through Constellation and its author’s PDS.

## HTTPS staging

`npm run build:staging` generates a sign-in-only test under `.reader/staging/`. It targets the original project's Pages URL. For a different deployment, change the origin and project prefix in [the builder](staging/build-staging.mjs), [the script path](staging/staging.html) and [the verification script](staging/check-staging.mjs) together. See [the test instructions](../research/TESTING.txt). Publish only an explicitly reviewed staging build.
