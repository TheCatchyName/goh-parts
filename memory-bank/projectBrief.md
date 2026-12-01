# Project brief

A library of small web components that several sites can share. A site takes only the parts it uses.

- **Parts:** `parts/<name>/` holds `src/`, `tests/`, `part.json` (version), `schema.json`, README, changelog, and `releases/`
  once there is one. First part: photo focus and zoom.
- **Scripts:** `build.mjs` (one file per part; `--release` freezes it), `sync.mjs` (a site's pinned copy), `site.mjs` (the
  demo site), `check.mjs` (browser tests).
- **Site:** `site/` becomes parts.gohs.cc, built from the READMEs and parts. Static files only.
- **Out of scope:** saving, uploading, site branding, framework wrappers.
