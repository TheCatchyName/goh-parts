# Decisions

## Gotchas

- None yet.

## Decisions

Append-only: add new dated entries directly above the marker.

- 2026-12-01: One repo, no framework. The first part is our own custom tag, not a wrapped cropping library: a throwaway
  proof passed the same checks both ways, at 1.9 KB gzip against 10.4 KB, and then passed on a phone.
- 2026-12-01: Commits use the hosting account's private (noreply) address, so no personal email enters the history.

- 2026-12-01: Plan answers from the owner. Building still needs an explicit go.
  - **First part:** `<goh-photo-focus>`. Designed first for a site that saves x, y and zoom. It also gives a read-only
    crop box in image pixels.
  - **Sharing:** one self-contained file per part per version, never edited after release. A sync script copies the
    pinned file into a site, with its version and SHA-256. MIT. The licence carries the owner's own name.
  - **Entry bar:** two real sites need it, or one site plus the owner's say-so.
  - **Commits:** the session ID line stays. The noreply address stays.
  - **Validators:** unit tests on every commit; browser checks before a release, in Chrome, WebKit and Firefox.
  - **Site:** parts.gohs.cc, the live test site and the library's home page. It lists the parts, shows this repo's
    README and links to its GitHub page. Supersedes "Doesn't deploy"; nothing is deployed yet.
  - **Styling (a want, mechanism open):** style-agnostic, inherits easily, and sites can pass in their own rules and classes.

- 2026-12-01: Follow-up answers from the owner. Build go given, then held for a final read-back.
  - **Look:** parts ship bare: only what makes them work. Class names can be passed in as settings if a part's HTML is
    in the page. Where that HTML lives is still open.
  - **parts.gohs.cc:** plain look, home page plus one page per part, built from this repo under `site/`, public from the
    start. Prototype rule: deploys without asking, live, no staging, no data. Part and site are built together.
  - **GitHub:** public now. Creating the repo and the first push wait for the read-back.

<!-- END-OF-LOG: append new dated entries directly above this line -->
