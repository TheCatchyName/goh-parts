# Decisions

## Gotchas

- Firefox from `playwright-core install` can fail with `spawn UNKNOWN` (side-by-side error) when it was installed from inside a
  packaged Windows app. Copy its folder elsewhere and set `FIREFOX_PATH` to the copy's `firefox.exe`.
- Under the strict CSP, Playwright's `waitForFunction` needs a function, not a string.
- A layer beats an earlier layer whatever the specificity, and an adopted sheet's layer comes last. So the photo's geometry
  is inline and `!important`, and a site with layers must name `goh-parts` first.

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

- 2026-12-01: A part's HTML goes **in the page** (light DOM), so a site's own CSS and classes apply without extra setup.
  React and Tailwind get documented advice, no special code. The owner gave the go to build. Tests named for real sites
  stay out of this repo; the public tests use a made-up theme.
- 2026-12-01: A plain mouse wheel scrolls the page. Ctrl or Cmd with the wheel zooms.

- 2026-12-01: The repo starts **private**, kept ready to go public at any time. Supersedes "public now".
- 2026-12-01: The repo goes **public** with photo-focus 1.0.0, after a scan of the whole history.
- 2026-12-01: From the fresh-eyes review: each photo gets a new `img`, so a late load can't show the wrong one; released
  files are checked against `releases/checksums.json`; `--release` takes one part by name.

- 2026-12-16: qr-svg is a module part like chat-notify, bundling qrcode-generator (MIT, notice kept in the file).
  `qrSvg` checks its own input (text 1 to 1200, colour 6 hex digits) and throws, so a site cannot echo a bad value.
  Colours come out as lower-case `#rrggbb`; otherwise its SVG is byte for byte what gohs.cc drew.

- 2026-12-16: The owner chose: with a logo, qr-svg makes version 3 at least (1.1.0). The blind review measured the
  hole using 83-91% of the error correction at versions 1-2. Without a logo, output still matches gohs.cc.

- 2026-12-17: qr-svg 1.2.0 (owner's answers): an `ecc` option, Q if left out; `eccFloor` (M, or Q with a logo, as
  measured in the tests); a level below the floor is still drawn, and the page warns. `qrPng` lives in the part,
  browser only. A release can carry types: `src/<name>.d.ts` is frozen beside it and synced unpinned.

- 2026-12-17: The owner chose H as the floor with a logo (qr-svg 1.2.1): safety first; people expect the code to
  rearrange around an image, and shorter text gives fewer dots. Pushing and deploying wait for his yes, every time.

<!-- END-OF-LOG: append new dated entries directly above this line -->
