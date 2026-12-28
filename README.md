# atproto-comments

An experiment in adding comments to static blogs. Readers write public comments to their own AT Protocol accounts. The blog chooses which comments to display. No Bluesky post or announcement is required.

**Prototype only.** The demo signs in through a browser OAuth client and offers a separate publish button. It lists backlink candidates. The offline renderer and moderation tests are separate from that page. A real authenticated write and a production GitHub Pages callback remain unverified.

## Run locally

Use Node 24, npm and Python 3. From the repository root run

```sh
npm ci
npm start
```

On Windows, run `npm ci`, then `npm run build`, then `py -3 start.py` or double-click `Start-Windows.cmd`. The launcher serves only the HTML and bundled JS at a temporary 127.0.0.1 address. Keep the terminal open through sign-out. Stop with Ctrl+C.

Use a test handle hosted on Eurosky. The local launcher restricts outbound requests to known services. Only enter credentials on the provider’s HTTPS page. The development client may appear as localhost. Check that the only repository permission is create on `io.github.cathalbyrnegit.commentTest`. This trial name is not a DNS-published schema.

**Signing in does not publish.** The publish button creates a real public record which this client cannot edit or delete. The sample subject is a test URL. Checking backlinks shares it and your IP with Microcosm. Use harmless text and inspect the repository before retrying an uncertain submission.

## Verify the prototype

```sh
npx playwright-core install chromium
npm test
```

Alternatively set `CHROMIUM` to an installed executable. The automated test intercepts the OAuth and PDS requests locally. Run `python3 discover.py` separately to check a public bookmark through Constellation and its author’s PDS.

- [Test instructions and optional reference PDS check](TESTING.txt)
- [Research, limitations and staged plan](Research.md)
- [Local Codex handoff](AGENTS.md)
- [Trial schema](comment.json) and [example HTTPS client metadata](oauth-client-metadata.json)

The metadata assumes the example blog's root domain. A project site hosted below a repository path needs its own client and callback URLs. This repository does not deploy anything.
