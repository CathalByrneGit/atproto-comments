# Phase 4 — One article, offline

Run `node examples/standard/preview.mjs ../website 2026-11-29-housing_addendum_zoning` after staging the blog with comments. The command prints a local HTML filename in a new ignored directory under `.reader/`. It requires a quoted litedown title, dated post directory and matching staged comment URL.

The preview uses the article's title, canonical path and publication date. It assumes midnight UTC because the front matter only supplies a date. It leaves out article text. It creates a draft publication, document and discussion mapping, plus a local copy of the [Standard.site verification files](https://standard.site/docs/verification). The document points to the publication and the simulated Leaflet records point to the document. The test deliberately returns the child before its parent.

All identities and keys are fixtures. Never upload this directory. The tool has no OAuth or write path. It leaves the real site, native URL thread, OAuth metadata and comment permissions unchanged.

A public pilot needs the owner's choice of account and article, approval to create public records, and a check for existing records and domain claims. Use real record URIs for the well-known response, page link and discussion mapping. Verify both public bindings and document indexing before testing any public comment. A locally rendered thread does not establish that another app will display a third-party write.
