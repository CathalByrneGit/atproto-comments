# Moderate a site

From a repository checkout with Node 24 and `npm ci`, run `npm run moderate:demo`. Open the private link printed in your terminal. Try **Reported**, hide the conversation from a reply, then use **Manage decisions** to restore it. Each demo starts with a new temporary directory and synthetic records. It ignores owner configuration and needs no account.

## Use your own comments

1. Run your usual comment build to populate the private queue. For a new site that needs approval before its first publication, choose the policy before building.
2. Run `npm run moderate` for the default `.reader/cache` or `npm run moderate -- --state .reader` for the litedown example. For a custom integration pass the same directory as `buildComments({stateDir})`. All discussions in that directory share one policy.
3. Open the one-use link locally within ten minutes. Anyone who can access that link on the machine can moderate in file mode. Keep it out of logs and chat. The session lasts 30 minutes. Sign out and stop the process with Ctrl+C. Restart for a new link.
4. Review the queue and **rebuild** with the same private state. Publish only the resulting public HTML and filtered snapshots. A decision does not change already published pages. Refreshing the dashboard rereads local files. Run your reader to discover new comments.

For an additional account check, set the environment variable `ATPROTO_OWNER_DID` to the owner's permanent DID before running the real dashboard. The local link then requires AT Protocol sign-in with that exact account. It requests only `atproto` and keeps OAuth state in memory. This option has been tested with simulated authentication. Do not expose the loopback server through a proxy. Anyone with write access to the state directory can still change its files directly.

## Choose a policy

| Policy | What readers see after a build |
| --- | --- |
| Open (default) | All validated comments that pass the site filters. |
| First-time approval | **Approve author** allows that account's existing and future comments, including edits. **Approve version** allows just that version. |
| Manual approval | Each comment, reply and edit requires its own approval. Switching to this policy also holds previously visible comments without approvals. |
| Closed | The dashboard saves the currently visible versions. New records and edits stay out. Deleted or expired comments can still disappear. The litedown preview disables posting. |

Reopening to Open allows held comments through. Hiding a comment also hides replies below it. **Hide conversation** starts at the top-level comment. **Block author** uses the permanent account identifier across posts, even if the handle changes. Restore or revoke decisions in **Manage decisions**. After rebuilding, hidden records may disappear from the queue until restored and fetched again.

These decisions control your own site. Authors retain their public records and can publish independently. The litedown preview's **Report** button flags a visible version for private review. Reporting never hides it automatically. Static HTML alone cannot receive reports. A production integration needs a receiving service with abuse controls. The local preview keeps up to 1,000 distinct reported versions.

## File-based setup

For manual approval from the first build, create `moderation.json` in a new private state directory with this content.

```json
{"policy":"manual"}
```

The dashboard maintains lists of hidden URIs, blocked and trusted DIDs, and approved versions keyed by URI plus `#` plus CID. Use the dashboard to close discussions so it can populate the frozen version list. An empty frozen list displays nothing. Existing `hidden.txt`, `blocklist.txt` and caller-supplied exclusions remain in effect. Edit those at their source to undo them.

Keep the whole directory private and backed up between builds. It can contain held comment bodies, account identifiers, decisions and `reports.json`. Use a single writer for decisions. Never commit it, publish it as a static asset or write it to a public AT Protocol repository.
