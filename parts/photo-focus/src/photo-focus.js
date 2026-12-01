import * as m from './math.js';

const AXES = [['x', 'Left to right'], ['y', 'Top to bottom'], ['zoom', 'Zoom']];
const CLASSES = ['frame', 'image', 'label', 'text', 'slider', 'output'];
const number = (v, fallback) => (v !== null && v.trim() !== '' && Number.isFinite(+v) ? +v : fallback);
const points = (map) => {
  const a = [...map.values()], n = a.length, sum = (i) => a.reduce((t, p) => t + p[i], 0) / n;
  return { x: sum(0), y: sum(1), gap: n > 1 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) : 0 };
};

// Inline and !important: the photo's geometry must survive any site's img rules. Looks stay in the sheet below.
const pin = (el, styles) => { for (const k in styles) el.style.setProperty(k, styles[k], 'important'); };
const PIN_IMAGE = { position: 'absolute', display: 'block', right: 'auto', bottom: 'auto', 'max-width': 'none', 'max-height': 'none', 'min-width': '0', 'min-height': '0',
  margin: '0', padding: '0', border: '0', 'box-sizing': 'border-box', 'object-fit': 'fill', transform: 'none', translate: 'none', scale: 'none', rotate: 'none', transition: 'none', zoom: '1', 'offset-path': 'none', 'user-select': 'none', '-webkit-user-select': 'none' };
const PIN_FRAME = { display: 'block', position: 'relative', overflow: 'hidden', 'user-select': 'none', '-webkit-user-select': 'none' };

const TAG = 'goh-photo-focus';
const sheets = new WeakMap(); // one per document: a sheet can't be shared with an iframe
function addSheet(root) {
  const doc = root.ownerDocument ?? root;
  let sheet = sheets.get(doc);
  if (!sheet && doc.defaultView) {
    sheet = new doc.defaultView.CSSStyleSheet();
    sheets.set(doc, sheet);
    // A layer, so any unlayered site rule wins.
    sheet.replaceSync(`@layer goh-parts{:where(${TAG}){display:block}:where(${TAG}[hidden]){display:none}
:where(.goh-photo-focus-frame){aspect-ratio:var(--goh-photo-focus-aspect,1);cursor:move}
:where(${TAG}[disabled] .goh-photo-focus-frame){cursor:default}
:where(fieldset:disabled .goh-photo-focus-frame){--goh-photo-focus-touch:auto}
:where(.goh-photo-focus-label){display:flex;flex-wrap:wrap;align-items:center;gap:.5em;min-height:44px}
:where(.goh-photo-focus-text){flex:0 0 7em}:where(.goh-photo-focus-slider){flex:1 1 8em;min-width:0}:where(.goh-photo-focus-output){flex:0 0 3em}
:where(.goh-photo-focus-slider:focus-visible){outline:2px solid;outline-offset:2px}}`);
  }
  if (sheet && root.adoptedStyleSheets && !root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}

/** Pick a photo's focus and zoom. Fires "photofocus" when someone changes it, "photoerror" if the photo can't load. */
export class GohPhotoFocus extends HTMLElement {
  static observedAttributes = ['src', 'alt', 'x', 'y', 'zoom', 'max-zoom', 'disabled', ...AXES.map(([k]) => `label-${k}`), ...CLASSES.map((c) => `${c}-class`)];
  #state = { x: 0.5, y: 0.5, zoom: 1 };
  #max = 4;
  #zoom = 1; // as asked for, before max-zoom: the two attributes can come in either order
  #el = null;
  #pointers = new Map();
  #resize = null;
  #refocus = null;

  get value() { return { ...this.#state }; }
  set value(v) { this.#set(v); }
  /** The visible part of the photo in its own pixels, or null until it has loaded. */
  get crop() { return this.#el?.ready ? m.crop(this.#state, this.#size()) : null; }

  connectedCallback() {
    if (Object.hasOwn(this, 'value')) { const v = this.value; delete this.value; this.value = v; } // set before this script loaded
    if (!this.#el) this.#build();
    if (this.#el.frame.parentNode !== this) this.replaceChildren(this.#el.frame, ...this.#el.labels); // also drops a cloned copy's dead markup
    addSheet(this.getRootNode());
    this.#resize ??= new ResizeObserver(() => this.#draw());
    this.#resize.observe(this.#el.frame);
    this.#sync();
  }
  disconnectedCallback() { this.#resize?.disconnect(); this.#pointers.clear(); }

  attributeChangedCallback(name, old, v) {
    if (old === v && name !== 'src') return;
    if (name === 'zoom' || name === 'x' || name === 'y') this.#set({ [name]: number(v, name === 'zoom' ? 1 : 0.5) });
    else if (name === 'max-zoom') { this.#max = Math.max(1, number(v, 4)); this.#set({ zoom: this.#zoom }); }
    else if (this.#el) this.#attribute(name);
  }

  #build() {
    const make = (tag, name) => { const e = document.createElement(tag); e.className = `goh-photo-focus-${name}`; return e; };
    const frame = make('div', 'frame'), labels = [], axes = {};
    pin(frame, PIN_FRAME);
    for (const [key] of AXES) {
      const label = make('label', 'label'), text = make('span', 'text'), slider = make('input', 'slider'), output = make('span', 'output');
      slider.type = 'range';
      slider.step = 1;
      output.setAttribute('aria-hidden', 'true'); // the slider's own value text says it
      this.#undoOnScroll(slider, key);
      slider.addEventListener('input', () => { if (this.#el.ready) this.#set({ [key]: slider.value / 100 }, true); });
      // The sliders are ours: the site gets "photofocus", not stray form events.
      for (const t of ['input', 'change']) slider.addEventListener(t, (e) => e.stopPropagation());
      label.append(text, slider, output);
      labels.push(label);
      axes[key] = { text, slider, output };
    }
    this.#el = { frame, image: null, labels, axes, ready: false };
    this.#load();
    this.#gestures(frame);
    for (const name of this.constructor.observedAttributes) if (name !== 'src') this.#attribute(name);
  }

  #attribute(name) {
    const { frame, labels, axes } = this.#el, v = this.getAttribute(name), each = Object.values(axes);
    if (name === 'src') {
      this.#load();
    } else if (name === 'alt') this.#el.image.alt = v ?? '';
    else if (name === 'disabled') { this.#pointers.clear(); this.#enable(); }
    else if (name.endsWith('-class')) {
      const part = name.slice(0, -6), all = { frame: [frame], image: [this.#el.image], label: labels }[part] ?? each.map((a) => a[part]);
      for (const e of all) e.className = `goh-photo-focus-${part} ${v ?? ''}`.trim();
    } else if (name.startsWith('label-')) { const key = name.slice(6); axes[key].text.textContent = v ?? AXES.find(([k]) => k === key)[1]; }
  }

  // A new img for every photo, so a late load of the last one can never count as this one's.
  #load() {
    const el = this.#el, focused = el.labels.find((l) => l.contains(this.getRootNode().activeElement))?.querySelector('input') ?? this.#refocus, image = document.createElement('img'), src = this.getAttribute('src'), current = () => el.image === image;
    this.#pointers.clear();
    el.image = image;
    el.ready = false;
    pin(image, { ...PIN_IMAGE, left: '0', top: '0', width: '100%', height: '100%' });
    image.draggable = false;
    image.alt = this.getAttribute('alt') ?? '';
    image.className = `goh-photo-focus-image ${this.getAttribute('image-class') ?? ''}`.trim();
    el.frame.replaceChildren(image);
    this.#enable();
    this.#refocus = src ? focused : null; // turning a slider off takes its focus: give it back when the photo is ready
    if (!src) return;
    image.style.opacity = '0'; // not stretched while it loads, and its alt text still reads
    image.addEventListener('load', () => { if (current()) { el.ready = true; image.style.opacity = ''; this.#enable(); this.#draw(); } });
    image.addEventListener('error', () => { if (current()) { this.#refocus = null; image.style.opacity = ''; this.#emit('photoerror'); } });
    image.src = src;
  }
  // Only a photo that can be dragged may hold a touch; any other lets the page scroll. Nobody changes a photo they can't see.
  #enable() {
    const { frame, axes, ready } = this.#el, on = ready && !this.hasAttribute('disabled');
    pin(frame, { 'touch-action': on ? 'var(--goh-photo-focus-touch, none)' : 'auto' });
    for (const { slider } of Object.values(axes)) slider.disabled = !on;
    if (!ready) return;
    const active = this.ownerDocument.activeElement;
    if (on && this.#refocus && this.ownerDocument.hasFocus() && (!active || active === this.ownerDocument.body)) this.#refocus.focus({ preventScroll: true });
    this.#refocus = null;
  }

  // A slider jumps when touched, before the browser knows the touch is a scroll. Cancelled without moving sideways: put it back.
  #undoOnScroll(slider, key) {
    let from = null;
    slider.addEventListener('pointerdown', (e) => { from ??= { id: e.pointerId, x: e.clientX, y: e.clientY, value: this.#state[key], zoom: this.#zoom, image: this.#el.image, sideways: false }; });
    slider.addEventListener('input', () => { if (from) from.set = Math.min(slider.value / 100, key === 'zoom' ? this.#max : 1); });
    slider.addEventListener('pointermove', (e) => { if (from?.id === e.pointerId) from.sideways = Math.abs(e.clientX - from.x) > Math.abs(e.clientY - from.y); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) slider.addEventListener(t, (e) => {
      if (from?.id !== e.pointerId) return;
      const was = from;
      from = null;
      // Not if it was turned off, has a new photo, or the site has set a value since.
      if (t !== 'pointercancel' || was.sideways || slider.disabled || was.image !== this.#el.image || was.set !== this.#state[key]) return;
      this.#set({ [key]: was.value }, true, was.zoom);
    });
  }

  #size() {
    const { frame, image } = this.#el;
    return { W: frame.clientWidth, H: frame.clientHeight, nw: image.naturalWidth, nh: image.naturalHeight };
  }
  #set(next, byUser = false, held) {
    const was = this.#state;
    if (!byUser && Number.isFinite(next?.zoom)) this.#zoom = next.zoom;
    this.#state = m.merge(was, next, this.#max);
    const changed = ['x', 'y', 'zoom'].some((k) => was[k] !== this.#state[k]);
    if (byUser && changed) this.#zoom = held ?? this.#state.zoom; // what they see is what they chose
    this.#sync();
    if (byUser && changed) this.#emit('photofocus', this.value);
  }
  #emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true })); }

  #sync() {
    if (!this.#el) return;
    for (const [key, { slider, output }] of Object.entries(this.#el.axes)) {
      slider.min = key === 'zoom' ? 100 : 0;
      slider.max = key === 'zoom' ? Math.ceil(+(this.#max * 100).toFixed(6)) : 100; // 2.3 * 100 is 229.99…
      slider.defaultValue = this.#state[key] * 100; // so a form reset doesn't move it
      slider.value = this.#state[key] * 100;
      output.textContent = `${Math.round(this.#state[key] * 100)}%`;
      slider.setAttribute('aria-valuetext', output.textContent);
    }
    this.#draw();
  }
  #draw() {
    if (!this.#el?.ready) return;
    const b = m.box(this.#state, this.#size());
    if (b) pin(this.#el.image, { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` });
  }

  // Screen pixels to frame pixels, allowing for borders and for a site that scales the page.
  #point(clientX, clientY) {
    const f = this.#el.frame, r = f.getBoundingClientRect(), kx = f.offsetWidth / r.width || 1, ky = f.offsetHeight / r.height || 1;
    return [(clientX - r.left) * kx - f.clientLeft, (clientY - r.top) * ky - f.clientTop];
  }
  get #usable() { return this.#el.ready && !this.#el.axes.zoom.slider.matches(':disabled') && m.box(this.#state, this.#size()); }

  #gestures(frame) {
    const at = (e) => this.#point(e.clientX, e.clientY);
    frame.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.#pointers.size > 1 || !this.#usable) return;
      frame.setPointerCapture(e.pointerId);
      this.#pointers.set(e.pointerId, at(e));
    });
    frame.addEventListener('pointermove', (e) => {
      if (!this.#pointers.has(e.pointerId) || !this.#usable) return;
      if (!(e.buttons & 1)) return void this.#pointers.delete(e.pointerId); // the release happened where we couldn't see it
      const was = points(this.#pointers);
      this.#pointers.set(e.pointerId, at(e));
      const now = points(this.#pointers), size = this.#size();
      let s = m.move(this.#state, size, now.x - was.x, now.y - was.y);
      if (was.gap && now.gap) s = m.zoomAt(s, size, now.gap / was.gap, now.x, now.y, this.#max);
      this.#set(s, true);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) frame.addEventListener(t, (e) => this.#pointers.delete(e.pointerId));
    frame.addEventListener('wheel', (e) => { // a plain wheel still scrolls the page; a trackpad pinch arrives as Ctrl + wheel
      if (!(e.ctrlKey || e.metaKey) || !this.#usable) return;
      e.preventDefault();
      this.#set(m.zoomAt(this.#state, this.#size(), Math.exp(-e.deltaY * (e.deltaMode ? 33 : 1) * 0.002), ...at(e), this.#max), true);
    }, { passive: false });
  }
}

if (!customElements.get(TAG)) customElements.define(TAG, GohPhotoFocus);
