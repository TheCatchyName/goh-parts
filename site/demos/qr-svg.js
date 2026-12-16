import { qrSvg, hexColor, contrastOnWhite } from '/qr-svg.js';
const $ = (id) => document.getElementById(id);
const asked = hexColor(new URLSearchParams(location.search).get('color')); // a bad value is ignored, never shown
if (asked) $('color').value = asked;

function draw() {
  const color = $('color').value, text = $('text').value;
  let note = contrastOnWhite(color) < 3 ? 'That colour is too light to scan reliably. Pick a darker one.' : '';
  try {
    $('code').innerHTML = qrSvg(text, { color, logo: $('logo').checked }); // our own SVG; the text is never echoed into it
    const img = $('code').querySelector('#qr-logo');
    if (img) img.setAttribute('href', '/favicon.svg');
    else if ($('logo').checked) note ||= 'This text is too long for a logo in the middle, so the code has none.';
    $('code').setAttribute('aria-label', `QR code for ${text.length > 80 ? `${text.slice(0, 80)}…` : text}`);
  } catch {
    $('code').textContent = '';
    $('code').setAttribute('aria-label', 'No QR code');
    note = text ? 'Too long for a QR code.' : 'Type some text.';
  }
  $('message').textContent = note;
}
for (const id of ['text', 'color', 'logo']) $(id).addEventListener('input', draw);
draw();
