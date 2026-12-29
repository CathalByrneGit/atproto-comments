# Stage 3 — Read discussions from a static site build

This Node API returns moderated comments in a common format. It does not publish or edit records. Supply a canonical article URL, current native rows, verified handles and optional publisher-selected references. Leave external references out for a native-only article.

```js
import {readDiscussion} from './src/interop/index.mjs'
import {renderDiscussion} from './src/interop/discussion.mjs'
import {moderation} from './src/moderation.mjs'

const {items,status}=readDiscussion({
  subject, native, handles, document, post,
  rules:moderation('.reader/blog')
})
const html=renderDiscussion(items)
```

- `native` contains current, verified native records. `handles` maps DIDs to verified handles. Both default to empty.
- `document` is the article's Standard.site AT URI. The document must resolve to the exact article URL. `post` contains the URI and CID of a Bluesky announcement with a matching link. Only supply bindings you control or have verified.
- Each item has a source, URI, CID, parent URI or null, depth, verified handle or null, UTC timestamp and plain text. Roots sort by time and URI. Descendants stay with their parent. A Bluesky announcement acts as an invisible anchor. Its direct replies appear at depth zero.
- Keep the raw items private. The HTML renderer escapes text and excludes repository identifiers. Passing all rows to the renderer is suitable for a read-only page. The litedown adapter renders external rows separately to preserve native sign-in and replies.
- The status map uses collection names. An unavailable source failed its initial lookup or binding check. Partial means a candidate lookup failed or a known limit was reached. An OK result does not guarantee index completeness. An omitted collection had no requested binding.
- Each document source has a 40-request discovery budget, Bluesky has 20, and each stops starting discovery requests after 30 seconds. Handle checks have additional timeouts. Pckt uses public records and site rules. The reader cannot guarantee identical visibility to every third-party app.

Run `npm test` with Chrome. For optional anonymous reads, use `node research/interop/smoke.mjs` or add `--pckt`. These sample changing public discussions and print aggregate results only. They never add a sample to the blog.
