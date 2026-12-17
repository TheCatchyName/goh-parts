import { qrSvg, qrPng, hexColor, contrastOnWhite, eccFloor } from '/qr-svg.js';
const $ = (id) => document.getElementById(id), LEVELS = 'LMQH';
const asked = hexColor(new URLSearchParams(location.search).get('color')); // a bad value is ignored, never shown
if (asked) $('color').value = asked;
let svg = '';

function draw() {
  const color = $('color').value, text = $('text').value, logo = $('logo').checked, ecc = $('ecc').value;
  const notes = [];
  if (contrastOnWhite(color) < 3) notes.push('That colour is too light to scan reliably. Pick a darker one.');
  try {
    svg = qrSvg(text, { color, logo, ecc });
    $('code').innerHTML = svg; // our own SVG; the text is never echoed into it
    const img = $('code').querySelector('#qr-logo');
    // The floor follows the hole actually drawn: long text gets none.
    if (LEVELS.indexOf(ecc) < LEVELS.indexOf(eccFloor({ logo: !!img }))) notes.push('Below the safe level: please scan to test before printing.');
    if (img) img.setAttribute('href', '/favicon.svg');
    else if (logo) notes.push('This text is too long for a logo in the middle, so the code has none.');
    $('code').setAttribute('aria-label', `QR code for ${text.length > 80 ? `${text.slice(0, 80)}…` : text}`);
  } catch {
    svg = '';
    $('code').textContent = '';
    $('code').setAttribute('aria-label', 'No QR code');
    notes.splice(0, notes.length, text ? 'Too long for a QR code.' : 'Type some text.');
  }
  $('message').textContent = notes.join(' ');
}
// The PNG's logo must be a data: URL: the page's own icon, redrawn as one.
async function logoData() {
  const img = new Image(), c = document.createElement('canvas');
  img.src = '/favicon.svg';
  await img.decode();
  c.width = c.height = 256;
  c.getContext('2d').drawImage(img, 0, 0, 256, 256);
  return c.toDataURL();
}
$('ecc').addEventListener('change', draw);
$('logo').addEventListener('change', () => { $('ecc').value = eccFloor({ logo: $('logo').checked }); draw(); });
for (const id of ['text', 'color']) $(id).addEventListener('input', draw);
$('png').addEventListener('click', async () => {
  if (!svg) return;
  $('saved').textContent = 'Drawing…';
  try {
    const blob = await qrPng(svg.replace('<image id="qr-logo"', `<image id="qr-logo" href="${await logoData()}"`), Number($('size').value));
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'qr-code.png' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    $('saved').textContent = `PNG ready, ${Math.round(blob.size / 1024)} KB.`;
  } catch (e) {
    $('saved').textContent = e instanceof RangeError ? 'Too big for this device. Pick a smaller size, or use the SVG.' : 'Could not make the PNG.';
  }
});
draw();
