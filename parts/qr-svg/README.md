# QR SVG

`qrSvg()` draws a QR code as an SVG string. One file with the QR library bundled in, so no outside code runs: for a
Cloudflare Worker, Node 18+ or a browser. Copy the file into your project. Its types come beside it
(`qr-svg-x.y.z.d.ts`); the sync script copies both.

```js
import { qrSvg, hexColor, contrastOnWhite } from './qr-svg-x.y.z.js';

// A Worker route: /qr.svg?data=...&color=213469&logo=1
const color = hexColor(url.searchParams.get('color') ?? '44546a');   // null if it is not 6 hex digits
if (!color) return new Response('Bad request.', { status: 400 });
let svg;
try { svg = qrSvg(url.searchParams.get('data') ?? '', { color, logo: url.searchParams.get('logo') === '1' }); }
catch { return new Response('Bad request.', { status: 400 }); }
return new Response(svg, { headers: { 'content-type': 'image/svg+xml', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } });
```

## What it does

- **`qrSvg(text, { color, logo, ecc })`** returns the SVG, sized in modules (a `viewBox`, no width), so CSS sizes it.
  Dark modules are one `<path>` on a white square.
- **Text** is 1 to 1200 characters (`QR_MAX_CHARS`), sent as UTF-8 with no ECI header: phones read it as UTF-8, a
  few old readers may not. Text that is all upper-case letters, digits and ` $%*+-./:` uses the QR alphanumeric mode, a much less dense code: upper-case short links scan smaller.
- **`color`** is 6 hex digits, with or without `#`. Default `#44546a`.
- **`logo: true`** leaves a centred square hole of whole modules, with one white module of border, about 22% of the
  width, and an empty `<image id="qr-logo">` inside it. Set its `href` to your image. From QR version 7 (45 modules,
  over 74 bytes of text, or 108 upper-case characters) there is no hole, because an alignment pattern sits at the centre; check for `#qr-logo`
  and tell the visitor.
- **`ecc`** is the error-correction level: `L`, `M`, `Q` or `H` (about 7, 15, 25 and 30% of modules recoverable).
  Left out, it is `Q`. A higher level makes a denser code.
- **It throws** a RangeError on empty or over-long text or text too long for a QR code, and a TypeError on a bad
  colour or level. Error messages never repeat what was passed in.
- **`eccFloor({ logo })`** is the lowest safe level: `M` without a logo, `H` with one. Snap a level picker to it. A
  lower level is still drawn if asked: tell the person to scan it to test before printing. Pass `logo: true` only when
  a hole was drawn (the SVG has `#qr-logo`): long text gets none.
- **`qrPng(svg, size)`** (browser only) turns a `qrSvg()` SVG, as the string or the element's `outerHTML`, into a PNG
  Blob, `size` pixels square, with crisp module edges. A logo must be set as a `data:` URL, as an SVG drawn as an image
  loads nothing else; any other `href` is a TypeError. Under a strict CSP (no `data:` in `img-src`), keep a normal URL
  on the page and put the `data:` URL only into the string you pass to `qrPng`. If the device cannot make a canvas that big it throws a RangeError: say "too big for this device,
  use the SVG". iPhone Safari stops at about 16.7 million pixels, so 4096 square works there and 8192 does not.
  Importing the file outside a browser is fine; calling `qrPng` there throws.
- **`hexColor(value)`** returns `#rrggbb` (lower case) for 6 hex digits with or without `#`, and `null` for anything
  else. Use it on a `?color=` URL parameter, so a bad value is never echoed into a page.
- **`contrastOnWhite(value)`** returns the WCAG contrast ratio of a colour on white, from 1 to 21, or `null` if it is
  not a colour code. Below 3, warn: light codes scan poorly.

## Why it draws what it draws

- **Quiet zone of 4 modules**, as the QR spec asks, so phone cameras lock on fast.
- **Error correction Q by default.** `eccFloor` asks for H with a logo: safety first. The hole then uses at most 55%
  of the budget at the versions it appears in (3 to 6), against 67% for Q and 92% for M at version 3, so more is left
  for smudges and glare. This is measured in the tests. H makes a denser code, and the hole goes from version 7: at H
  that is over 58 bytes of text (84 upper-case characters). For fewer dots, shorten the link.
- **With a logo, version 3 at least** (29 modules). On versions 1 and 2 the hole would use 83-91% of the error
  correction, so one smudge could stop a scan. Without a logo, short links stay as small as they can.
- **Whole-module, odd-sized hole**, so it centres exactly and no module is half covered.

## Good to know

- **Import it, don't inline it.** Sending `qrPng` to the page with `toString()` breaks if your bundler renames or
  wraps functions: Wrangler's esbuild `keepNames` wraps its inner helper in `__name()`, which the page does not have.
  Serve the file and import it, or define `var __name = (f) => f` on the page.
- **Types:** the sync script copies `qr-svg-x.y.z.d.ts` beside the file and replaces it each time: don't edit it.
- The colour panel, the logo picker and any branding stay in your site. The part only draws.
- The SVG carries none of the text, so a page can put it in with `innerHTML`.
- The SVG's colour is written in lower case.
- **Size:** about 28 KB minified, 11 KB gzip, nearly all of it the bundled
  [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 by Kazuhiko Arase (MIT). Its licence
  notice is kept in the file. "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
- **Tested:** unit tests (including the built file on its own), and the demo above in Chrome, WebKit and Firefox.
  1.2.1 was also tried in a real site on an iPhone: PNG at 4096 saved, 8192 gave the too-big error, and codes with and
  without a logo scanned.
