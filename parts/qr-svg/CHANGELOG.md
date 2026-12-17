# Changelog

## 1.2.1 (2026-12-17)

- `eccFloor({ logo: true })` is now H, not Q: safety first. The hole uses at most 55% of H's budget. Without a logo it
  stays M. `qrSvg` is unchanged.
- README: import `qrPng`, don't inline it with `toString()`.

## 1.2.0 (2026-12-17)

- `ecc` option (L, M, Q, H; Q if left out, so the SVG is unchanged for existing callers).
- `eccFloor({ logo })`: the lowest safe level, M without a logo and Q with one.
- `qrPng(svg, size)`: a crisp PNG in the browser, with a clear RangeError when the device cannot make it.
- Types beside the release (`qr-svg-1.2.0.d.ts`).

## 1.1.0 (2026-12-16)

- With a logo, codes are version 3 at least, so the hole leaves error correction to spare on short text.
  Without a logo the SVG is unchanged.

## 1.0.0 (2026-12-16)

- First version: `qrSvg()` (the same drawing as gohs.cc, colour now written in lower case), `hexColor()`,
  `contrastOnWhite()`. Bundles qrcode-generator 1.4.4 (MIT).
