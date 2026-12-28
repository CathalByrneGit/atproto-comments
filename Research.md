# Comments on Cathal’s static blog

**Yes, with conditions.** GitHub Pages can serve the page, the sign-in callback and a prebuilt discussion. Readers’ personal data servers (PDSs) store comments. A public index finds them. No owner-operated server or Bluesky post is required. **Build the read path now. Hold public writing until one authorized account completes the full round trip on the intended HTTPS origin.**

The main trade-off is discovery. A static copy can preserve what the blog has seen. It cannot find a previously unknown author while its only index is down. Moderation controls what appears here, not what someone can publish elsewhere.

I chose flat comments, a trailing slash and an optional “Check for new comments” button. No announcement post is needed. The namespace and the sample post are placeholders. The report uses com.example.blog.comment for illustration. The runnable demo now uses io.github.cathalbyrnegit.commentTest for the local Eurosky experiment. The prototype is separate from the site. No account, domain, service, workflow change, deployment or public write was made.

## What the tests establish

**Tested** means an observation or executable check, within the limits stated. **Read** means documentation or implementation source. **Assumed** marks a design choice, estimate or outstanding check. The [test instructions](TESTING.txt) distinguish local fixtures from live calls.

### 1 · Does a plain web URL get indexed?

**Tested live, existing record.** [This query](https://constellation.microcosm.blue/xrpc/blue.microcosm.links.getBacklinks?subject=https%3A%2F%2Fatproto.com%2F&source=community.lexicon.bookmarks.bookmark%3Asubject) returned five candidates. [The author’s PDS](https://inkcap.us-east.host.bsky.network/xrpc/com.atproto.repo.getRecord?repo=did:plc:7gm5ejhut7kia2kzglqfew5b&collection=community.lexicon.bookmarks.bookmark&rkey=3mukckkmwhu2u) returned a record with this exact pair.

```json
{"$type":"community.lexicon.bookmarks.bookmark","subject":"https://atproto.com/"}
```

[discover.py](discover.py) also checked the [DID document](https://plc.directory/did:plc:7gm5ejhut7kia2kzglqfew5b), author filter, pagination and record URI. The response has DID, collection and record key, so fetch the actual text separately.

**Read / assumed for the new collection.** [Constellation](https://constellation.microcosm.blue/) recursively indexes links. Use `source=com.example.blog.comment:subject`, with no leading dot or `.uri`. Pass both parameters through URLSearchParams once. The existing bookmark is a positive control. A fresh blog record, its indexing delay and removal remain untested. The prototype’s local test record never entered the public firehose.

### 2 · Can Pages handle OAuth and writing?

**Tested in Chromium with simulated endpoints.** The pinned [browser client](https://www.npmjs.com/package/@atproto/oauth-client-browser/v/0.6.2) loaded the proposed metadata at an intercepted Pages origin. It pushed the authorization request (PAR), followed a simulated provider redirect to `/oauth/`, exchanged the code with the matching PKCE verifier, resolved the returned DID, and sent a DPoP-bound [createRecord](https://docs.bsky.app/docs/api/com-atproto-repo-create-record) request for the signed-in DID. The test checks headers, not server-side proof verification. No secret or token proxy in the app. [Test source](test.mjs) · [OAuth patterns](https://atproto.com/guides/oauth-patterns)

**Tested locally.** [Reference PDS 0.7.3](https://unpkg.com/@atproto/pds@0.7.3/dist/repo/prepare.js) prepared a TID and CID with validation status `unknown`. Explicit `validate:true` failed for this unknown schema. Omit the flag and validate locally on every read and write. Preparation alone does not commit a record.

**Assumed until staged.** A real Pages metadata fetch, completed consent, token exchange and authenticated write remain open. The live probes used the [loopback exception](https://atproto.com/specs/oauth). Production requires publicly fetchable HTTPS JSON, the exact registered redirect, WebCrypto, usable browser storage and CORS on all relevant endpoints. Keep fragment response mode and clear callback parameters. Use the SDK’s state, issuer and DID checks. Bind a random return token to a known post in tab storage. Never navigate to an arbitrary return URL.

### 3 · Does least privilege work?

**Tested, up to login.** Both [bsky.social](https://bsky.social/.well-known/oauth-authorization-server) and [pds.mozzius.dev](https://pds.mozzius.dev/.well-known/oauth-authorization-server), a separate PDS endpoint, returned PAR 400 then 201 on the library’s retry, followed by authorization HTTP 200 and “Please authenticate to continue”. Both requests carried DPoP and the exact scope below. Neither advertised granular strings in its static scope list. [Observations](provider-observations.txt) · [Probe](probe.mjs). The browser initially rejected the workspace proxy certificate. Only these anonymous probes used a temporary TLS exception. Repeat with ordinary certificate validation before release. I did not verify who operates the second host.

```
atproto repo:com.example.blog.comment?action=create
```

**Tested locally / read.** The official scope matcher allowed create on this collection and rejected update, delete and create on a Bluesky post. The [PDS handler](https://unpkg.com/@atproto/pds@0.7.3/dist/api/com/atproto/repo/createRecord.js) checks the authenticated DID and create permission. [Permission syntax](https://atproto.com/specs/permission) · [Request guide](https://atproto.com/guides/permission-requests).

**Assumed.** Expect a technical collection name and create permission. The [served consent UI code](https://bsky.social/@atproto/oauth-provider/~assets/scope-description-CveP7-p6.js) separates create, update and delete. The actual approval wording and granted token were not observed. A published permission set can add readable wording later. On refusal, missing scope or broader grant, keep reading available, disable writing, preserve the draft and offer sign-out. Never retry with `transition:generic`. Create-only covers any subject in that collection. It cannot restrict writes to this blog or let the widget edit or delete them.

### 4 · How long does sign-in last?

**Read.** The [OAuth profile](https://atproto.com/specs/oauth) recommends under 30 minutes per access token and up to two weeks for both the overall untrusted public session and individual refresh tokens. [Provider constants](https://unpkg.com/@atproto/oauth-provider@0.31.0/dist/oauth-constants.js) include two weeks for both and a separate 60-minute token maximum. Neither is a measured hosted lifetime. Revocation, cleared storage and device policies can end access sooner. The library refreshes on demand. When that fails, keep the draft in this tab, explain that sign-in expired and ask for another explicit submit. On an uncertain write, reconcile first. Production should allocate a TID once per submission and check that URI before retrying.

### 5 · Can scripts steal the key?

**Tested.** Chromium’s IndexedDB session contained a private CryptoKey with `extractable=false`. [Storage code](https://unpkg.com/@atproto/oauth-client-browser@0.6.2/dist/browser-oauth-database.js). This prevents normal raw export. A same-origin script can still use the key to sign, read drafts or tokens, and post as the reader. Other Pages projects under the same hostname share that origin. Audit them too. Bundle locally, pin the lockfile, avoid analytics, and test a restrictive meta CSP early in the head. Prefer a small dedicated composer page without litedown scripts. Limit script sources to self and audited hashes, forbid objects and base changes, and use no-referrer. Dynamic PDS origins make a tight connection allowlist harder. Separate paths do not isolate storage.

### 6 · What happens to changed or deleted comments?

**Read / assumed design.** Use [AT URIs](https://atproto.com/specs/at-uri-scheme) of the form `at://DID/collection/rkey` as identity and CID as version. Merge known and discovered URIs, deduplicate, then resolve the current [DID](https://atproto.com/specs/did) and fetch [getRecord](https://docs.bsky.app/docs/api/com-atproto-repo-get-record) without pinning an old CID. Check returned URI, type, key, exact allowed subject, limits and moderation. Never use author-supplied time as a cursor. Page until cursor ends or budget expires. Revisit old URIs even when the index no longer lists them.

On changed CID replace the old body after validation. Remove moved, invalid, hidden or blocked entries. Suppress on confirmed RecordNotFound from the current authoritative PDS or account takedown. Keep a tombstone against stale results and require a fresh authoritative read to restore. Timeout, generic 404, 429 and index absence alone are inconclusive. Mark stale, retry later and expire unverified cached text after a stated period, initially seven days. Browser refresh should reconcile displayed records too. A static page can show yesterday’s version until rebuilt.

### 7 · Can the index be relied on?

**Tested.** The GET with the Pages Origin returned `Access-Control-Allow-Origin: *`, as did the sampled PLC and PDS reads. Limit 2 yielded a cursor and a different second page. **Read.** [API documentation](https://constellation.microcosm.blue/) gives default 16, maximum 100 per page. These are page sizes. I found no verified requests-per-minute allowance, historical uptime percentage or SLA. The server reported 699 days indexed, which measures coverage, not availability. Backfill can be incomplete. The operator asks for project and contact in User-Agent as a courtesy. Supply those in CI. Browsers control that header. Use a plain credential-free GET on demand, cache results and ask the operator before significant traffic. No special browser arrangement was confirmed. [Constellation’s own licence](https://github.com/at-microcosm/microcosm-rs/blob/main/constellation/LICENSE) is AGPLv3. Calling the API needs no fork.

**Assumed alternatives.** Known DIDs can be rescanned with [listRecords](https://docs.bsky.app/docs/api/com-atproto-repo-list-records). That misses new authors. For sustained gaps, run one small subscriber to [Jetstream v2](https://bsky.network/docs/jetstream) with `collections=<NSID>&kinds=commit`, persist URI, subject, CID and inclusive cursor atomically in SQLite, replay idempotently and reconcile accounts and deletions. Treat events as leads and confirm at the PDS. Live tail is public. [Historical replay and snapshots](https://bsky.network/docs/jetstream-replay) require an API key on HTTP calls. Keep it off Pages. A scheduled poll needs replay coverage. A short-lived live connection misses events. A full Constellation mirror is excessive for one blog.

### 8 · Reuse another type?

**Read.** [Leaflet’s actual schema](https://tangled.org/leaflet.pub/leaflet/raw/66f9d44120048c2d2df64b29de562909d1308e97/lexicons/pub/leaflet/comment.json) requires an AT-URI subject, plaintext and creation time. It offers replies and facets. It becomes attractive if every article has its own AT record and other clients understand that record. A plain HTTPS subject fails its schema. [Standard.site](https://standard.site/) supplies publication and document records. I found no directly suitable URL comment type there or in the [Lexicon Community catalogue](https://lexicon.community/lexicons/). This was a targeted search.

**Recommendation.** Keep the [own flat type](comment.json). A typed URI still needs an exact HTTPS allowlist in application code. If threading proves useful, add an optional parent strong reference, check the parent’s subject and CID, bound depth and handle missing parents. Reuse the widget by configuring its namespace and field mapping. Separate blog types mean separate permissions and less interoperability.

[atproto-wc](https://atproto-wc.iammatthias.com/components/comments/) demonstrates read-side backlink traversal. [Svebcomponents](https://github.com/svebcomponents/atproto/blob/main/packages/service-core/README.md) uses a bridge and requests Bluesky post creation plus like and repost operations. [Svelte ATProto OAuth](https://tangled.org/flo-bit.dev/svelte-atproto-oauth) explicitly offers a static browser entry point. [Datasette](https://github.com/datasette/datasette-auth-atproto) is a useful identity checklist but requests sign-in only. [MacKuba](https://mackuba.eu/2026/07/13/social-comments/) imports social replies and [Hervé](https://herve.bzh/comments-on-atproto/) describes the discovery problem. None of these examples establishes this whole flow.

### 9 · Does the owner need a domain?

**Read.** [NSIDs](https://atproto.com/specs/nsid) use a reversed hostname plus a name, at least three ASCII segments, at most 317 characters. Authority up to 253 characters, labels 1–63, letters, digits and interior hyphens, first segment cannot begin with a digit. Use a lowercase authority and a 1–63 character alphanumeric name starting with a letter. `io.github.cathalbyrnegit.comment` is plausible syntax. Control of Pages files gives no ability to set the required TXT record under github.io.

For [resolvable publication](https://atproto.com/specs/lexicon), arrange a domain or delegated subdomain with DNS control. For the placeholder, publish TXT `_lexicon.blog.example.com` with `did=<publisher DID>`. In that repository create `com.atproto.lexicon.schema` keyed by `com.example.blog.comment`, using the schema document with the schema record’s `$type`. Verify DNS and fetch the schema back. Keep the domain renewed. Hosting a JSON file alone does not publish the authority. The schema domain can differ from the blog domain. Choose before public writes, since renaming splits discovery and consent.

**Post identity decision.** Build `https://cathalbyrnegit.github.io/posts/YYYY-MM-DD-slug/` from the directory of each released post. Map both index.html and slash page visits to that literal, without query or fragment. Keep a versioned per-post map if a slug or domain changes. Continue writing the original subject for old posts. Query any historical aliases and deduplicate by URI. Update client ID and redirect URLs on an origin move and expect fresh login.

### 10 · How do comments survive an outage?

**Read / assumed design.** The [workflow](https://github.com/CathalByrneGit/cathalbyrnegit.github.io/blob/main/.github/workflows/deploy.yml) has read-only contents access. Start with a manually reviewed, source-controlled list of known URIs per post. CI can emit a proposed updated list for the owner to commit. That is the durable discovery backup. It does not duplicate bodies in permanent git history.

Also publish a sanitized, versioned JSON snapshot alongside each released page. At the next build fetch the previous snapshot from the fixed live Pages URL before querying the index. Validate it as untrusted input. Apply current moderation before emitting HTML **and** JSON. Use last successful verification time, never extend it on failure. If both live reads fail, render the last valid bounded snapshot with its timestamp or a temporary unavailable message. Never replace good state with an empty result from a failed scan. Retain dated [Actions artifacts](https://docs.github.com/en/actions/using-workflows/storing-workflow-data-as-artifacts) for recovery within retention, with manual download if needed. [Actions caches](https://docs.github.com/en/actions/using-workflows/caching-dependencies-to-speed-up-workflows) can be evicted. Neither is the permanent ledger. Pages replacement can lose snapshot history, so test recovery from the URI list. A URI cannot recover content deleted by its author.

### 11 · What can go wrong?

**Tested locally.** [The small renderer](render.mjs) escaped markup, collapsed duplicates, rejected the wrong subject and respected both moderation lists. It is a fixture renderer for PLC DIDs, not a general identity resolver. **Assumed production controls** follow.

- Anyone can publish spam without the widget. Apply DID blocks and URI hides before fetching and again before rendering. Keep lists as trimmed exact values in comments/blocklist.txt and comments/hidden.txt. A hide follows edits. A new key or DID evades it. Start with review of first-time authors, a per-author display cap and a switch to disable fresh results. Consider publishing hashes of moderation keys to avoid a browsable public blocklist. Hashes are guessable. A browser filter can always be bypassed.
- Enforce TID, type, 1–1,000 graphemes, 4,096 UTF-8 bytes, nonblank text, valid dates and an exact published subject. Limit future timestamps, sort by first verified observation and use URI to break ties. Escape for HTML or use textContent. No remote images, HTML, Markdown or automatic links. If links come later, parse absolute HTTP(S) only and set `rel="nofollow ugc noopener"`.
- Show an isolated DID by default. Display a [handle](https://atproto.com/specs/handle) only after resolving it to the same DID and checking that DID’s alsoKnownAs in reverse. Keep the DID visible, isolate bidirectional text and wrap long words. Never grant moderation by display name.
- For CI requests derived from identity data, use a hardened outbound client. Require HTTPS on 443, no credentials or redirects, check all A/AAAA answers against nonpublic ranges including mapped IPv6, pin the vetted address for connection with hostname TLS verification and check the peer. Cover did:web too. Reject on uncertainty. Start with 64 KiB decoded per record, 256 KiB per index page, 5 seconds per request, four concurrent requests, two pages per post and a 60-second overall budget. Bound decompression and JSON nesting. Back off on 429/5xx, honor Retry-After, continue from checkpoints and show incomplete results honestly. The supplied network check uses fixed hosts only.
- Browser JavaScript cannot reliably check DNS or pin IPs. For fresh results use approved CORS-capable hosts or a reviewed public resolver, omit credentials and referrers, avoid arbitrary service URLs, and leave unsupported hosts to the hardened build. Never expose a moderation secret in the client. A compromised PDS can misstate contents. Direct PDS reads do not independently verify signed repo history.

### 12 · What should readers be told?

**Assumed product notice, to adapt to actual retention and providers.** Put this above sign-in and the refresh control. Link the host’s privacy policy and provide a working owner contact before launch.

> Reading the saved discussion loads files from GitHub Pages. Checking for new comments sends your IP address and the article URL to Microcosm. Identity services and readers’ account servers may also see your IP and which records you request. Signing in contacts your provider and may contact plc.directory and bsky.social. This browser stores sign-in data and keeps an unfinished draft in this tab.
>
> Publishing puts your text, account identifier, article URL and time in your public AT Protocol repository. Anyone can copy or index them. This site displays a cached copy. We can hide comments here or block an author here. To remove the original, delete the record using your account tools. Updates may take until the next successful build. Copies elsewhere may remain. Sign out on shared devices.

Explain the seven-day stale limit, actual artifact retention, visible identifiers in any public ledger and how to request removal. The plain read path must load no third-party widget, avatar or index call before a reader opts in. The demo initializes the client on load. Defer that initialization in production.

## Build in this order

1. **Protect publishing.** Work in a site branch first. Review [build.R](https://github.com/CathalByrneGit/cathalbyrnegit.github.io/blob/main/build.R), [site config](https://github.com/CathalByrneGit/cathalbyrnegit.github.io/blob/main/_litedown.yml) and [litedown NEWS](https://github.com/yihui/litedown/blob/main/NEWS.md). Pin the tested R packages. Use `LC_ALL=C.utf8 Rscript build.R`. Use css/js options supported by that version. Keep tooling outside the copied tree or explicitly exclude it. The Markdown pattern can build research notes and rsync can publish source, node_modules and private drafts. Do not copy this report into the site.
2. **Ship a fixture read path first.** After fuse_site and asset rewrites, replace a marked region in released post HTML only. Re-run safely even on unchanged pages. Derive keys from directories without extending the single-line frontmatter parser. Apply both moderation files. Test logged out with JS off, slash and index links, euro signs, dark inversion, long words and 375px. Inspect the final _site tree for future posts, JSON leaks and accidental pages.
3. **Add live discovery to the build.** Start with reviewed URIs, implement the hardened fetcher, snapshots and bounded reconciliation above. Test edit, delete, DID migration, outage, spam and moderation between builds. Keep daily 06:30 UTC, push and manual rebuilds. For urgent hides trigger a rebuild. Remove hidden text from all current outputs. Then add optional browser refresh with identical validation and moderation.
4. **Gate publishing.** Choose the real authority, publish the schema, and generate callback HTML after the build since git ignores HTML. Serve the [metadata](oauth-client-metadata.json) as JSON. Bundle with npm ci and esbuild from the lockfile. Test authorized staging on both providers, including mobile Safari, refused scope, expired session, sign-out, duplicate submit and deletion. Show pending after a write until verified. Do not enable public writing before a real record returns through the index and reaches the next static build.
5. **Extract only after a second use.** Keep the subject mapping, renderer, fetcher and OAuth adapter separate. Move them to a standalone package if another site needs them. Keep owner policy and theme local.

## Cost and upkeep

**Assumed.** Budget $0 incremental monthly infrastructure for a small existing public Pages site within current quotas, using public endpoints without a paid SLA. Domain registration, if needed, is separate. The owner maintains DNS, metadata, lockfiles, R versions, the URI backup, moderation and outage checks. Review provider changes and test sign-in after SDK upgrades. A filtered Jetstream consumer adds a continuously running process, disk, patching, backups and monitoring. [DigitalOcean’s example prices](https://www.digitalocean.com/pricing/droplets) are $4/month for 512 MiB or $6 for 1 GiB before extras. This is a starting estimate, not a capacity test or quote for archival replay.

**Remaining verification.** No production Pages deployment, actual site R build, phone hardware test, authenticated provider grant, public test comment, index latency measurement or outage history. The 375px check covers horizontal overflow in the isolated demo with normal and inverted styles, not the live blog theme.
