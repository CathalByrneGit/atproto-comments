# Local Codex handoff

The owner moved this prototype into a separate repository. Work here. The target blog is CathalByrneGit/cathalbyrnegit.github.io, built with R and litedown. Leave the live blog and its workflow alone unless explicitly asked. No domain purchases, new accounts, hosted services or deployment without approval. Use a branch for subsequent experiments unless directed otherwise.

## Start here

Read README.md and Research.md. Run npm ci and npm test with Chromium installed. Use Python 3 for start.py. Look at git status before editing. The working example uses a flat HTTPS subject with a trailing slash. The research report uses a placeholder name. The actual demo uses io.github.cathalbyrnegit.commentTest. Keep comment.json, metadata and scope checks in sync. The final namespace, threading and announcements remain undecided.

## First live test

1. Start locally with npm start, or follow the Windows instructions. Let the owner use their own browser and type their test handle. Never request a password, token, full callback URL or private key in chat. Keep identifiers, logs and screenshots containing account details out of Git.
2. The previous cloud attempt reached Eurosky's password page. The owner never entered credentials. The redirect contained access_denied and the cloud browser blocked the loopback callback with ERR_BLOCKED_BY_CLIENT. The reason for denial is unknown. Start fresh. Leave browser security enabled.
3. Record the consent wording without personal information. Require atproto plus create only on the trial collection. Never request transition:generic. Verify the signed-in DID belongs to the intended account. Test refresh by reloading and distinguish session restoration from actual token rotation.
4. Only use an authorized test account. The owner planned one public test record. Check for an existing record first. Have the owner publish once with harmless text. Confirm URI, CID, exact subject and text using unauthenticated getRecord. Query getBacklinks with source io.github.cathalbyrnegit.commentTest:subject at 10 seconds, one minute and five minutes. Record latency, sign out, check again anonymously. If a write times out, reconcile before retrying. Use separate owner tools for cleanup. Keep the widget create-only.
5. Update the report with tested, read and assumed findings. Local loopback success still leaves the HTTPS staging test open.

## Current evidence and next build

- Offline browser mocks check PKCE, DPoP header presence, non-extractable IndexedDB private keys, a simulated write and 375px overflow. The fixture renderer tests escaping, deduplication and moderation for PLC DIDs. The reference PDS prepares unknown records when validate is omitted. No live commit was established.
- Public discovery works for an existing bookmark. Anonymous provider probes reached sign-in. Historical probes used a temporary TLS exception without credentials. Never carry that into a live login.
- Build the read path before enabling public sign-in on the site. Add validated static HTML, snapshots, a durable URI ledger and outage tests. Then add optional client refresh. Apply hidden URIs and blocked DIDs on both paths. Reconcile updates and deletions. Never trust author timestamps as a cursor.
- Treat all records as hostile. Render plain text. If adding links, allow only HTTP(S) with rel="nofollow ugc noopener". Verify handles both ways. Harden any dynamic build fetch against private destinations, redirects and DNS rebinding. Bound bytes, time and concurrency. Keep JS dependencies pinned.
- The blog ignores HTML in git and may publish Markdown or tooling by accident. Generate callback HTML at build time. Test released posts only, index.html aliases, no-JS reading, light and inverted styles and 375px on the actual site. Run R with LC_ALL=C.utf8. See Research.md for deployment constraints.
