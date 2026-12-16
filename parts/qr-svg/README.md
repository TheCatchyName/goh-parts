# QR SVG

`qrSvg()` draws a QR code as an SVG string. One file with the QR library bundled in, so no outside code runs: for a
Cloudflare Worker, Node 18+ or a browser. Copy the file into your project.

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

- **`qrSvg(text, { color, logo })`** returns the SVG, sized in modules (a `viewBox`, no width), so CSS sizes it.
  Dark modules are one `<path>` on a white square.
- **Text** is 1 to 1200 characters (`QR_MAX_CHARS`), sent as UTF-8 with no ECI header: phones read it as UTF-8, a
  few old readers may not. Text that is all upper-case letters, digits and ` $%*+-./:` uses the QR alphanumeric mode, a much less dense code: upper-case short links scan smaller.
- **`color`** is 6 hex digits, with or without `#`. Default `#44546a`.
- **`logo: true`** leaves a centred square hole of whole modules, with one white module of border, about 22% of the
  width, and an empty `<image id="qr-logo">` inside it. Set its `href` to your image. From QR version 7 (45 modules,
  over 74 bytes of text, or 108 upper-case characters) there is no hole, because an alignment pattern sits at the centre; check for `#qr-logo`
  and tell the visitor.
- **It throws** on empty or over-long text, text too long for a QR code, or a bad colour. Error messages never repeat
  what was passed in.
- **`hexColor(value)`** returns `#rrggbb` (lower case) for 6 hex digits with or without `#`, and `null` for anything
  else. Use it on a `?color=` URL parameter, so a bad value is never echoed into a page.
- **`contrastOnWhite(value)`** returns the WCAG contrast ratio of a colour on white, from 1 to 21, or `null` if it is
  not a colour code. Below 3, warn: light codes scan poorly.

## Why it draws what it draws

- **Quiet zone of 4 modules**, as the QR spec asks, so phone cameras lock on fast.
- **Error correction Q** (about 25% of modules recoverable) covers the logo hole. On the smallest codes (versions 1
  and 2, up to 20 bytes of text, or 29 upper-case characters) the hole uses most of that, so test your printed code on a phone.
- **Whole-module, odd-sized hole**, so it centres exactly and no module is half covered.
- No minimum version: short links stay low-density, so they scan small.

## Good to know

- The colour panel, the logo picker and any branding stay in your site. The part only draws.
- The SVG carries none of the text, so a page can put it in with `innerHTML`.
- The SVG's colour is written in lower case.
- **Size:** about 26 KB minified, 10 KB gzip, nearly all of it the bundled
  [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 by Kazuhiko Arase (MIT). Its licence
  notice is kept in the file. "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
- **Tested:** unit tests (including the built file on its own), and the demo above in Chrome, WebKit and Firefox.
