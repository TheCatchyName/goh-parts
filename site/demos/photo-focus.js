const $ = (id) => document.getElementById(id), tag = document.querySelector('goh-photo-focus'), KEY = 'photo-focus-demo';
await customElements.whenDefined('goh-photo-focus');

function show() {
  const v = tag.value, at = `${v.x * 100}% ${v.y * 100}%`;
  $('value').textContent = `x ${v.x.toFixed(3)}  y ${v.y.toFixed(3)}  zoom ${v.zoom.toFixed(2)}`;
  for (const img of document.querySelectorAll('.preview img')) {
    if (img.getAttribute('src') !== tag.getAttribute('src')) img.src = tag.getAttribute('src');
    img.style.objectPosition = img.style.transformOrigin = at;
    img.style.scale = v.zoom;
  }
}
let own;
function photo(src, alt) {
  if (own && own !== src) { URL.revokeObjectURL(own); own = undefined; }
  $('message').textContent = '';
  tag.setAttribute('src', src);
  tag.setAttribute('alt', alt);
  show();
}
$('photo').onchange = () => { $('file').value = ''; photo($('photo').value, 'Numbered grid of coloured squares'); };
$('file').onchange = () => { const f = $('file').files[0]; if (f) { const url = URL.createObjectURL(f); photo(url, 'Your photo'); own = url; } };
$('shape').onchange = () => tag.style.setProperty('--goh-photo-focus-aspect', $('shape').value);
$('skin').onchange = () => {
  const soft = $('skin').value === 'soft';
  $('stage').className = $('skin').value === 'loud' ? 'loud' : '';
  for (const [piece, name] of [['frame', 'soft-frame'], ['slider', 'soft-slider'], ['label', 'soft-label']]) {
    if (soft) tag.setAttribute(`${piece}-class`, name); else tag.removeAttribute(`${piece}-class`);
  }
};
$('save').onclick = () => {
  try { localStorage.setItem(KEY, JSON.stringify(tag.value)); $('message').textContent = 'Saved in this browser.'; } catch { $('message').textContent = 'This browser would not save it.'; }
};
$('load').onclick = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    $('message').textContent = saved ? 'Loaded.' : 'Nothing saved yet.';
    if (saved) { tag.value = saved; show(); }
  } catch { $('message').textContent = 'The saved numbers could not be read.'; }
};
tag.addEventListener('photofocus', show);
tag.addEventListener('photoerror', () => { $('message').textContent = 'That photo could not be loaded.'; });
show();
