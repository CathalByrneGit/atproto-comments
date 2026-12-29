# Phase 2 — Finding discussions across apps

On 29 December 2026 we found both Leaflet comments and Pckt notes by looking up **the AT URI of a Standard.site document**. The blog currently uses a canonical HTTPS URL. Keep that existing discussion and add a document mapping only where the publisher can verify it. No change to public writing permissions is needed for this research.

## Live read test

Run `node research/interop/probe.mjs` from the repository after `npm ci`. This contacts public services and author servers via anonymous GETs. It prints aggregate counts only. There is a 100-request budget, a 256 KiB response limit and a 6.5 second subprocess timeout per request. A missing discovery for either source sets a failing exit status.

| Collection | Records listed | Standard.site subjects | Document reads | Exact backlinks | Same-document parents | Publication reads | Interrupted samples |
|---|---:|---:|---:|---:|---:|---:|---:|
| pub.leaflet.comment | 30 | 19 | 2 | 2 | 1 | 1 | 2 |
| blog.pckt.mini.post | 20 | 5 | 1 | 1 | 1 | 1 | 1 |

We took the first three repositories from the relay for each collection and up to ten records from each. We followed **one** matching record per repository where available, preferring replies. We reread its URI and CID from the author's server, fetched the subject document, then searched the first 100 [Constellation backlinks](https://github.com/at-microcosm/microcosm-rs/blob/main/lexicons/blue.microcosm/links/getBacklinks.json) using the collection plus `:subject`. A match required the exact original URI. We then checked parent, publication and Bluesky references where present. An interrupted sample includes any failed step and retains earlier successes. No failure reason was recorded. These small, changing samples establish feasibility only. They cannot measure coverage, latency or deletion behaviour.

Neither sample yielded a confirmed Bluesky thread. A separate check scanned up to five documents per repository from the first ten relay entries for site.standard.document, stopping at the first match. Across 14 documents examined, two had a bskyPostRef and one matched the URI and CID returned by getPostThread (one read error). A matching root does not establish a complete or moderated reply tree.

## What connects the records

- [Standard.site documents](https://standard.site/docs/lexicons/document) can reference a publication record or use an HTTPS site directly. For a publication, [verify the binding](https://standard.site/docs/verification) using the well-known endpoint and the article's document link. Check that the resolved URL is the intended article. We read publication records but did not verify ownership of the sampled sites.
- [Leaflet comments](https://github.com/hyperlink-academy/leaflet/blob/main/lexicons/pub/leaflet/comment.json) identify a parent by URI only. Preserve onPage for subpages. Some live subjects were older pub.leaflet.document records. The [indexer](https://github.com/hyperlink-academy/leaflet/blob/main/appview/index.ts#L452-L482) validates records and writes them against a document, with account filtering upstream. The [document foreign key](https://github.com/hyperlink-academy/leaflet/blob/main/supabase/migrations/20250809164020_add_comments_table.sql) requires an indexed document. The [profile constraint was dropped](https://github.com/hyperlink-academy/leaflet/blob/main/supabase/migrations/20260528000000_drop_comments_profile_fkey.sql). This does not guarantee a third-party write will appear in Leaflet.
- Pckt's published blog.pckt.block.noteEmbed identifies notes as mini posts. The blog.pckt.mini.post schema has optional subject and publication fields. Replies use strong references to root and parent. We saw replies without a subject, so subject discovery alone can miss descendants. Never infer article membership from the publication alone.
- For Bluesky, prefer an explicitly linked, verified root. Treat [thread results](https://github.com/bluesky-social/atproto/blob/main/packages/bsky/src/handlers/getPostThread.ts) as a bounded view. Review hidden replies, labels and signed-out visibility before displaying anything.
- We checked the [Standard.site repository](https://tangled.org/standard.site/lexicons) and [DNS-designated schema publishers](https://atproto.com/guides/publishing-lexicons). None of the eight Standard.site or 39 Pckt schema names contained “comment”. We found no confirmed shared comment specification or public timetable. An unpublished proposal could still exist.

Next, test a read-only adapter against fixtures for missing parents, changed CIDs, missing subjects, duplicate roots and blocked authors. Keep source-specific moderation and the blog's own rules. No cross-app posts were made and no external discussions have been imported into the blog.

## Reply discovery follow-up

Run `node research/interop/records.test.mjs` offline to check the record reader. Run `node research/interop/replies.mjs` for live reads under the same network limits as the document probe. Add `--articles` to prioritise direct Standard.site subjects, filling spare slots with other replies. Each run takes up to two replies per repository from the first three repositories and checks the first page of parent backlinks. The samples can overlap.

| Run | Backlink source | Checked | Exact URI matches | Matches lacking a subject | Readable document via parent or root |
|---|---|---:|---:|---:|---:|
| Default | blog.pckt.mini.post:reply.parent.uri | 4 | 4 | 4 | 0 |
| Default | pub.leaflet.comment:reply.parent | 4 | 4 | 0 | 2 |
| Article priority | blog.pckt.mini.post:reply.parent.uri | 4 | 4 | 2 | 1 |
| Article priority | pub.leaflet.comment:reply.parent | 4 | 4 | 0 | 2 |

The default Leaflet run had three errors before we separated the counters. In the article-priority run, two Leaflet reference checks failed before the index lookup. Each source also had one failure checking a root or document after a match. The counts include only completed index checks. A backlink match alone is insufficient to display a reply.

For Pckt we compared the parent and root CIDs against current records. For Leaflet we looked up the immediate parent by URI. The final column counts readable Standard.site documents referenced by those roots or parents. We did not walk every intermediate ancestor or prove that any subjectless Pckt reply belongs to an article. A reader should bound that traversal, reject cycles and conflicting document references, and apply moderation at each step.

## Offline discussion preview

From the repository root, run `node research/interop/demo.mjs` and open `.reader/interop/index.html`. Run `node research/interop/discussion.test.mjs` for the offline tests. The demo reads the usual moderation files from `.reader/interop/` and uses fictional records. It makes no requests and has no publishing controls.

The prototype takes the article URL, an optional publisher-verified document URI, an optional Bluesky announcement URI and CID, a public thread view, current records and a verified DID-to-handle map. The caller must supply a set of externally visible record versions (URI plus # plus CID) after checking source moderation. Without that set only native comments appear. Never populate it automatically from backlinks. The fixture supplies those decisions for illustration.

The preview uses the existing site policy, blocked authors and hidden URIs across sources. It omits the announcement, labelled Bluesky posts, hidden replies and Leaflet subpage comments. Pckt parents and roots must match current versions. Leaflet parents bind by URI only. Missing or excluded parents suppress descendants. Threads retain their source, use the native text limits and stop at eight reply levels. Input limits are 600 repository rows and 200 Bluesky reply nodes. Only plain text is rendered.

This is a renderer experiment. It does not retrieve live records, verify publication ownership, compute source visibility, sync deletions or feed the moderation dashboard. The public probes above are separate. A production adapter still needs those checks and a way to report incomplete discovery.

## Stage 3 — Live reader checks

The [reusable reader](../../src/interop/README.md) separates source lookup, normalized rows and HTML output. The build adapter now uses independent source budgets. A failed lookup omits that source, and a missing candidate can leave a partial thread. An empty result is inconclusive.

On 29 December 2026 the public smoke tests returned one eligible Leaflet comment and nine Pckt rows including seven replies. Leaflet supplies `plaintext`. The original synthetic fixture used `text`, which concealed a reader bug. The corrected fixture and reader use the published field. Run `node research/interop/smoke.mjs` and repeat with `--pckt` to sample each. Counts can change.

`node research/interop/bluesky.mjs` checks the announcement against the document URL. Two announcements passed the URI and CID checks but failed the exact article-link test in a sample limited to one announcement per publisher. Other lookups failed. The reader retained the exact-match rule. With `--direct` the probe takes the announcement's own link as the target instead, without fetching the linked website. One root matched, with no eligible replies. This confirms the public API response handling only. The Bluesky response wraps the post in a thread object. Rendering eligible Bluesky replies is covered by fixtures and still needs live confirmation.
