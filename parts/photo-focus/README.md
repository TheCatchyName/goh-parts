# Photo focus and zoom

`<goh-photo-focus>` lets someone choose which part of a photo shows, and how close. They drag, pinch or use three
sliders, and the tag reports three numbers. It never changes or uploads the photo. Saving is up to your site.

```html
<script type="module" src="photo-focus-x.y.z.js"></script>
<goh-photo-focus src="photo.jpg" alt="Two children planting a tree" x="0.5" y="0.3" zoom="1.4"></goh-photo-focus>
```

```js
const tag = document.querySelector('goh-photo-focus');
tag.addEventListener('photofocus', (e) => { latest = e.detail; }); // { x, y, zoom }, on every move: save it later, not here
```

## Show the result

No script needed. The numbers are CSS:

```css
.frame { overflow: hidden; }
.frame img { width: 100%; height: 100%; object-fit: cover;
  object-position: 50% 30%; transform-origin: 50% 30%; scale: 1.4; } /* x, y as percentages, then zoom */
```

## Settings

| Attribute | Default | What it does |
|---|---|---|
| `src`, `alt` | | The photo and its text alternative. A new `src` keeps the numbers: set `value` with it. |
| `x`, `y` | `0.5` | Focus to start with, 0 to 1 |
| `zoom` | `1` | Zoom to start with. 1 just fills the frame. |
| `max-zoom` | `4` | The closest zoom. A saved zoom above it is shown, and reported, at the limit. |
| `disabled` | | Shows the photo but stops changes |
| `label-x`, `label-y`, `label-zoom` | English | Slider labels |
| `frame-class`, `image-class`, `label-class`, `text-class`, `slider-class`, `output-class` | | Your class names, added to each piece |

| Property | What it gives |
|---|---|
| `value` | `{ x, y, zoom }`. Set it too, whole or in part; anything that isn't a number (text too) is ignored. |
| `crop` | The visible part in the photo's own pixels, `{ x, y, width, height }`. Read only, `null` until the photo loads and while the tag is hidden. |

`x`, `y` and `zoom` in the HTML are starting values. Setting one to the text it already has does nothing, so a page that
sets them again as it redraws can't undo someone's change. To reset or load numbers, set `value`. `src`, `alt` and `disabled` are attributes
only: use `setAttribute`.

| Event | When |
|---|---|
| `photofocus` | Someone changed it: it fires all through a drag. `detail` is the value. A touch that turns out to be a scroll fires it again with the old value. Setting it from code fires nothing. |
| `photoerror` | The photo could not load. |

## Saving it safely

- **Save which photo the numbers belong to,** such as its id or hash, with the numbers. If the photo has changed by the time
  you save, refuse: otherwise one photo gets another's focus.
- **The crop is of the photo as shown,** after the rotation a phone stores in it (EXIF). Rotate before you crop on a server.
  It depends on this frame's shape, and has fractions: round it, and keep it inside the photo.
- **The sliders are off until the photo is ready,** and stay off if it can't load.

The exact meaning of the saved numbers is in [schema.json](schema.json).

## Styling

The tag's pieces are in your page, not sealed off, so your fonts, rules and classes apply. Every piece also has a fixed
class: `goh-photo-focus-frame`, `-image`, `-label`, `-text`, `-slider` and `-output`.

- **Frame shape:** `--goh-photo-focus-aspect: 16 / 9`, or an `aspect-ratio` rule on the frame.
- **Our own rules** are few and sit in a CSS layer called `goh-parts`, so any ordinary rule of yours wins. If your own
  CSS is in layers (Tailwind 4 is), put this first in it: `@layer goh-parts, theme, base, components, utilities;`
- **The photo's size and position** are fixed inline, so a theme's usual `img` rules don't break them. Colours, borders on the frame, corners
  and filters are yours. Leave padding off the photo.

## Good to know

- **Tested:** Chrome, Firefox and WebKit (Safari's engine), all on a PC, and by hand on a Pixel 9: scrolling past the sliders,
  dragging and pinching on the demo page (1.0.0-rc.1, same code), and one real form (0.1.0).
  Not tested: a real iPhone, iPad or Mac, and screen readers.
- **Several on one page** have sliders with the same names: give each tag `role="group"` and an `aria-label`.
- **Tall frames:** give the tag a `max-width`, so there is always page left to scroll by on a phone held sideways.
- **Events** bubble but don't leave a shadow root.
- **Keyboard:** Tab to a slider, then the arrow keys. Every slider has a name and says its value.
- **The tag fills itself:** leave it empty in your HTML. Anything put inside it later is not cleaned up.
- **Scrolling:** on a touch screen, dragging on the photo moves the photo, not the page. With a mouse, the wheel scrolls
  the page; Ctrl or Cmd with the wheel zooms.
- **Strict CSP:** works with no `unsafe-inline`.
- **React and other server rendering:** load the script after hydration, for example from an effect. The tag fills
  itself with HTML, and doing that earlier causes a mismatch warning.
- **Browsers:** Chrome and Edge 104, Firefox 101, Safari 16.4 or newer (from browser support tables, not tested that far back).
- **Not handled yet:** right-to-left layouts.
