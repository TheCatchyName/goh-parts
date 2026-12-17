// Draws a QR code as an SVG string, with no outside code at runtime: for a Cloudflare Worker, Node or a browser.
/*! qrcode-generator 1.4.4, bundled. Copyright (c) 2009 Kazuhiko Arase. URL: http://www.d-project.com/
Licensed under the MIT license: Permission is hereby granted, free of charge, to any person obtaining a copy of this
software and associated documentation files (the "Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the
Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The
above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED
TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT
OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
The word 'QR Code' is registered trademark of DENSO WAVE INCORPORATED. */
import qrcode from 'qrcode-generator';

qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

export const QR_MAX_CHARS = 1200;
export const QR_DEFAULT_COLOR = '#44546a';
const QUIET = 4; // modules of white border: the QR spec's quiet zone, so phones lock on fast
const ALNUM = /^[0-9A-Z $%*+\-./:]*$/;
const LEVELS = ['L', 'M', 'Q', 'H'];

/** A colour code of 6 hex digits, with or without "#", as "#rrggbb". Anything else gives null, so a bad value is never echoed. */
export function hexColor(value) {
  const m = typeof value === 'string' && /^#?([0-9a-fA-F]{6})$/.exec(value);
  return m ? `#${m[1].toLowerCase()}` : null;
}

/** WCAG contrast ratio of a colour against white (1 to 21), or null if it is not a colour code. Below 3 scans poorly. */
export function contrastOnWhite(value) {
  const hex = hexColor(value);
  if (!hex) return null;
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/**
 * The lowest error-correction level that is safe: M without a logo; Q with one, as the hole would use up to 92% of M's
 * budget (version 3) but at most 67% of Q's. qrSvg still draws a lower level if asked: the page warns.
 */
export function eccFloor({ logo = false } = {}) {
  return logo ? 'Q' : 'M';
}

/**
 * SVG of `text`, sized in modules (CSS scales it). With `logo`, a centred hole of whole modules (one white module of
 * border included) is left empty, plus an empty `<image id="qr-logo">` the page fills. No hole from version 7, where an
 * alignment pattern sits at the centre. Throws on empty text, over QR_MAX_CHARS, too long for a QR code, a bad colour or a bad `ecc`
 * (L, M, Q or H; Q if left out).
 */
export function qrSvg(text, { color = QR_DEFAULT_COLOR, logo = false, ecc = 'Q' } = {}) {
  if (typeof text !== 'string' || !text || text.length > QR_MAX_CHARS) throw new RangeError(`qr-svg: text must be 1 to ${QR_MAX_CHARS} characters`);
  const fill = hexColor(color);
  if (!fill) throw new TypeError('qr-svg: color must be 6 hex digits');
  if (!LEVELS.includes(ecc)) throw new TypeError('qr-svg: ecc must be L, M, Q or H');
  const make = (version) => {
    const code = qrcode(version, ecc);
    // An all-uppercase payload (short links) fits alphanumeric mode: a much less dense code.
    code.addData(text, ALNUM.test(text) ? 'Alphanumeric' : 'Byte');
    code.make();
    return code;
  };
  let qr;
  // With a logo, version 3 at least: at versions 1-2 the hole would use 83-91% of the error correction.
  try { qr = logo ? make(3) : null; } catch { /* longer than version 3 holds: size it as usual */ }
  try { qr ??= make(0); } catch { throw new RangeError('qr-svg: text too long for a QR code'); } // the library throws a bare string
  const n = qr.getModuleCount(); // always odd
  const withLogo = !!logo && n < 45;
  let lo = 0, hi = -1;
  if (withLogo) {
    const m = Math.round(n * 0.22) | 1; // odd, like n, so the hole centres exactly
    lo = (n - m) / 2; hi = (n + m) / 2 - 1;
  }
  const inHole = (r, c) => r >= lo && r <= hi && c >= lo && c <= hi;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n;) {
      if (!qr.isDark(r, c) || inHole(r, c)) { c++; continue; }
      const start = c;
      while (c < n && qr.isDark(r, c) && !inHole(r, c)) c++;
      d += `M${start + QUIET} ${r + QUIET}h${c - start}v1h-${c - start}z`;
    }
  }
  const w = n + QUIET * 2;
  const img = withLogo ? `<image id="qr-logo" x="${lo + QUIET + 1}" y="${lo + QUIET + 1}" width="${hi - lo - 1}" height="${hi - lo - 1}" preserveAspectRatio="xMidYMid meet"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${w}" shape-rendering="crispEdges"><rect width="${w}" height="${w}" fill="#fff"/><path fill="${fill}" d="${d}"/>${img}</svg>`;
}

/**
 * Browser only: a PNG Blob of a qrSvg() SVG (the string, or the element's outerHTML), `size` pixels square, with crisp
 * module edges. A logo's href must be a data: URL: an SVG drawn as an image loads nothing else. Throws a RangeError if
 * this device cannot make a canvas that big (iPhone Safari stops at about 16.7 million pixels, so 4096 square), a
 * TypeError for anything but a qrSvg() SVG or a logo that is not a data: URL, and an Error outside a browser.
 */
export async function qrPng(svg, size) {
  if (typeof document === 'undefined') throw new Error('qr-svg: qrPng needs a browser');
  if (!Number.isInteger(size) || size < 1) throw new RangeError('qr-svg: size must be a whole number of pixels');
  const root = new DOMParser().parseFromString(String(svg), 'image/svg+xml').documentElement;
  const w = root.localName === 'svg' ? Number(/^0 0 (\d+) \1$/.exec(root.getAttribute('viewBox') ?? '')?.[1]) : 0;
  if (!w) throw new TypeError('qr-svg: not a qrSvg() SVG');
  const image = root.querySelector('image'), logo = image?.getAttribute('href');
  if (logo && !logo.startsWith('data:')) throw new TypeError('qr-svg: the logo must be a data: URL');
  // One layer of the SVG as an image, with a width and height, or Firefox will not draw it on a canvas.
  const layer = async (keep, px) => {
    const copy = root.cloneNode(true);
    for (const el of [...copy.children]) if (!keep.includes(el.localName)) el.remove();
    copy.setAttribute('width', px); copy.setAttribute('height', px);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' })), img = new Image();
    img.src = url;
    try { await img.decode(); } finally { URL.revokeObjectURL(url); }
    return img;
  };
  const modules = document.createElement('canvas'), canvas = document.createElement('canvas');
  let blob = null;
  try {
    // Modules at one pixel each, then scaled up unsmoothed: browsers smooth a scaled SVG whatever it asks.
    modules.width = modules.height = w;
    modules.getContext('2d').drawImage(await layer(['rect', 'path'], w), 0, 0);
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(modules, 0, 0, size, size);
    if (logo) ctx.drawImage(await layer(['image'], size), 0, 0, size, size);
    // A canvas over the device's limit can fail without a word: the white corner then reads back empty.
    if (ctx.getImageData(0, 0, 1, 1).data[3] === 255) blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  } catch { /* no context, out of memory, or a layer too big to draw */ } finally {
    modules.width = modules.height = canvas.width = canvas.height = 0; // iOS counts canvas memory until it is freed
  }
  if (!blob) throw new RangeError(`qr-svg: ${size} pixels is too big for this device`);
  return blob;
}
