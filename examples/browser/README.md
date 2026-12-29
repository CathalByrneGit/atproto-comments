# Live comments on a static site

The widget fetches public comments from the browser and supports create-only OAuth. No comment text or author list is embedded in the site build. The preview commands work on an isolated copy. The preview server accepts GET requests for files only. No application server handles a comment or a login.

## Live installation

Jump to the [installation command](#installation-command) for a clean site. A private state directory can start empty. The default policy is open. A non-open policy leaves comments disabled and includes no cached comments. The installer requires a dedicated HTTPS origin, a head element and a footer or closing body tag. Only deploy the staged output. Never deploy the private state directory.

## Try it locally

Use Node 24, `npm ci` and a staged copy of the blog with the matching private state directory. From this checkout run

```sh
npm run browser:preview -- ../website/_site ../website/.reader/blog
```

Open the printed loopback address. The local test article starts with zero saved comments. A verified comment appearing there demonstrates live discovery. Follow **Browse the local blog** to try ordinary articles. The preview requires the site's Open policy.

**Publishing writes a real public record.** A read test needs no sign-in. Use only a permitted test account. To test sign-in alone, check the displayed issuer, grant only the trial create permission, verify the displayed handle and sign out. Never paste callback URLs or tokens into chat. Reply and publish controls are active, even in this local copy.

## What happens

- Each JavaScript-enabled visit checks the same-origin policy file and asks Microcosm about the canonical post URL. A button repeats the check. The browser also checks known and just-created records directly, including before the index catches up. This is not a continuous subscription.
- Readers contact the index, identity services and author servers directly. Those services learn the visitor's IP address. The public requests omit cookies and referrers. The handle resolver is Bluesky's public API. The default allowlist includes plc.directory, Eurosky and Bluesky's hosted PDSs. Other hosts require explicit configuration and browser-compatible CORS. An unknown author cannot direct the browser to arbitrary hosts.
- The reader bounds the number of records, response sizes, concurrency and time. It checks the DID document, handle mapping, URI, CID format, collection, exact subject, reply references and content constraints. This is server-based verification, not a repository signature proof.
- New comments and replies render after a direct public read. If verification fails the UI reports that status. The article works without JavaScript. The comments require it. Partial failures can omit unsupported authors. Confirmed deletions and hidden parents remove the matching branch.
- The public policy file contains SHA-256 fingerprints of exclusions. These are checkable against known identifiers. Treat them as public. Run the installer again after changing moderation decisions. No approval queue or private report endpoint runs on Pages. The reporting link directs readers to the contact information.
- The browser retains session keys and tokens via the OAuth SDK. Per-tab storage contains draft text, reply references and recent record URIs. Sign out before leaving a shared device.

## Reading and replying

Anonymous visits load the reader first. The OAuth module is requested when starting sign-in, processing a callback or restoring an account. Publish all generated JavaScript files together, including the hashed chunks. Selecting **Reply** moves one shared editor directly below that comment. Cancel returns it to the bottom. Drafts are stored per parent in the current tab.

Before a write, the widget stores the exact submission and a client-generated record key in session storage. If the result is uncertain it checks that key on the account server, including after reload in the same tab. A matching record confirms publication. Only an explicit record-not-found response offers **Retry same submission**. That button rechecks the key before sending the same record again. A conflict or unavailable server keeps the retry disabled. Closing the tab or clearing browser data can remove this protection. Check your account manually before posting the same comment from another tab or device.

The reader scans at most four index pages and schedules up to 200 candidates in rounds across account DIDs. Known records and a just-submitted URI participate in this limit. A large number of accounts, a slow provider or a comment outside the scanned pages can still cause omissions.

## Add the widget during a Pages build

### Installation command

Install the locked dependencies including dev dependencies. Start with released pages at `posts/<slug>/index.html`. The installer creates the empty comment area and stylesheet on each post. Skip the R comment helper and external reader. Then run the following command using absolute paths and the same private state. Only deploy the resulting staged site.

```sh
node examples/browser/install.mjs /path/to/_site /path/to/private-state https://example.org /path/to/theme-scripts.json
```

This targets a dedicated root HTTPS site with the trial collection. Each canonical article URL becomes an OAuth redirect. The installer writes the widget, metadata and public policy, then includes the widget only on Open discussions. Start from a clean staging tree for each deployment. Keep generated artifacts and state separate. Include a privacy and reporting contact page at `/privacy.html`. Review the disclosure of live requests, public exclusion fingerprints and browser storage before enabling it.

The optional theme file maps each external script source to a two-element array containing a pinned HTTPS URL and its SHA-384 subresource integrity value. With that file present, unknown scripts fail the build and trusted generator inline scripts get CSP hashes. Only build trusted source documents. Omitting the file strips theme scripts for the isolated preview. All pages and other projects sharing the OAuth origin must be trusted.

## Verification and release limits

`npm run test:browser` runs synthetic HTTPS tests in Chromium. `npm run test:browser:live` requires the existing blog replica and its authorized public trial record. It rejects every request except GET. Set `CHROMIUM` to the browser executable if needed.

`npm run browser:build` creates a separate ignored HTTPS candidate with a client metadata document and a canonical redirect URI per post. The local preview uses loopback OAuth instead. The production blog completed Eurosky sign-in, a public comment and a reply. New hosts should verify their own metadata, redirects and sign-in before enabling writes. The widget only refreshes native comments. External threads are read-only build output.
