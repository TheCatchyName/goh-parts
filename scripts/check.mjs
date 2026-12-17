// node scripts/check.mjs [chromium|webkit|firefox]: builds the site, serves it with its real headers and tests it in real browsers.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import * as pw from 'playwright-core';
import './site.mjs';

const OUT = path.resolve(import.meta.dirname, '../site/dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const headers = Object.fromEntries(fs.readFileSync(path.join(OUT, '_headers'), 'utf8').split(/\r?\n/).filter((l) => /^\s+\S+:/.test(l)).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const server = http.createServer((q, w) => {
  let f = new URL(q.url, 'http://x').pathname;
  if (f === '/blank') return w.writeHead(200, { ...headers, 'content-type': 'text/html' }).end('<!doctype html><title>t</title><body></body>');
  if (f.endsWith('/')) f += 'index.html';
  const file = path.join(OUT, f);
  if (!file.startsWith(OUT) || !fs.existsSync(file) || !TYPES[path.extname(file)]) return w.writeHead(404).end();
  w.writeHead(200, { ...headers, 'content-type': TYPES[path.extname(file)] }).end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
let fails = 0, passes = 0;

for (const name of process.argv[2] ? [process.argv[2]] : ['chromium', 'webkit', 'firefox']) {
  const browser = await pw[name].launch(name === 'chromium' ? { channel: 'chrome' } : name === 'firefox' && process.env.FIREFOX_PATH ? { executablePath: process.env.FIREFOX_PATH } : {});
  console.log(name, browser.version());
  const ok = (what, good, note = '') => { if (good) passes++; else { fails++; console.log('  FAIL', what, note); } };
  const near = (a, b, e = 0.6) => Math.abs(a - b) <= e;
  const open = async (url, options = {}) => {
    const context = await browser.newContext({ viewport: { width: 412, height: 915 }, ...options }), p = await context.newPage();
    p.bad = [];
    p.on('pageerror', (e) => p.bad.push(e.message));
    p.on('console', (c) => c.type() === 'error' && p.bad.push(c.text()));
    await p.addInitScript(() => { window.csp = []; addEventListener('securitypolicyviolation', (e) => csp.push(e.violatedDirective)); });
    await p.goto(base + url);
    return p;
  };
  const demo = async (options) => { const p = await open('/photo-focus/', options); await p.waitForFunction(() => document.querySelector('goh-photo-focus').crop); return p; };
  const value = (p) => p.evaluate(() => document.querySelector('goh-photo-focus').value);
  const set = (p, v) => p.evaluate((v) => { document.querySelector('goh-photo-focus').value = v; }, v);
  const rect = (p) => p.evaluate(() => { const f = document.querySelector('.goh-photo-focus-frame'), i = f.querySelector('img').getBoundingClientRect(), r = f.getBoundingClientRect(); return { l: i.left - r.left - f.clientLeft, t: i.top - r.top - f.clientTop, w: i.width, h: i.height, fx: r.left + f.clientLeft, fy: r.top + f.clientTop, W: f.clientWidth, H: f.clientHeight }; });
  const right = async (p, nw, nh) => { const r = await rect(p), v = await value(p), s = Math.max(r.W / nw, r.H / nh) * v.zoom; return near(r.w, nw * s) && near(r.h, nh * s) && near(r.l, (r.W - nw * s) * v.x) && near(r.t, (r.H - nh * s) * v.y); };
  const blank = async (html, css = '') => {
    const p = await open('/blank');
    await p.evaluate(([html, css]) => { if (css) { const s = new CSSStyleSheet(); s.replaceSync(css); document.adoptedStyleSheets = [s]; } document.body.innerHTML = html; }, [html, css]);
    await p.evaluate((u) => import(u), '/photo-focus.js');
    return p;
  };

  let p = await demo();
  // Keyboard only
  await p.focus('#skin');
  const names = [];
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Tab'); names.push(await p.evaluate(() => document.activeElement.className + document.activeElement.labels?.[0]?.textContent)); }
  ok('tab order x, y, zoom', /Left to right.*Top to bottom.*Zoom/.test(names.join(' ')), names.join(' | '));
  for (let i = 0; i < 50; i++) await p.keyboard.press('ArrowRight');
  ok('arrow keys zoom', near((await value(p)).zoom, 1.5, 1e-6), JSON.stringify(await value(p)));
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Home');
  ok('Home goes to the top', (await value(p)).y === 0);
  ok('sliders are named', (await p.getByRole('slider', { name: /^(Left to right|Top to bottom|Zoom)$/ }).count()) === 3);
  ok('sliders say their value', (await p.getByRole('slider', { name: 'Zoom' }).getAttribute('aria-valuetext')) === '150%');
  ok('the photo has its alt text', (await p.getByRole('img', { name: 'Numbered grid of coloured squares' }).count()) === 1);

  // Mouse
  await set(p, { x: 0.5, y: 0.5, zoom: 2 });
  let a = await rect(p); const X = a.fx + a.W / 2, Y = a.fy + a.H / 2;
  await p.mouse.move(X, Y); await p.mouse.down(); await p.mouse.move(X + 40, Y + 30, { steps: 4 }); await p.mouse.up();
  let b = await rect(p);
  ok('drag follows the mouse', near(b.l - a.l, 40, 1) && near(b.t - a.t, 30, 1), `${b.l - a.l} ${b.t - a.t}`);
  ok('crop matches what shows', await p.evaluate(([r]) => { const c = document.querySelector('goh-photo-focus').crop, s = r.w / 1200; return Math.abs(c.x + r.l / s) < 1 && Math.abs(c.width - r.W / s) < 1; }, [b]));
  for (let i = 0; i < 5; i++) { await p.mouse.move(X - 100, Y - 100); await p.mouse.down(); await p.mouse.move(X + 120, Y + 120, { steps: 4 }); await p.mouse.up(); }
  b = await rect(p);
  ok('no gap past the edge', b.l <= 0.5 && b.t <= 0.5 && (await value(p)).x === 0);
  await p.keyboard.down('Control'); await p.mouse.move(X, Y); await p.mouse.wheel(0, -200); await p.waitForTimeout(150); await p.keyboard.up('Control');
  ok('Ctrl + wheel zooms', (await value(p)).zoom > 2);
  const z = (await value(p)).zoom; await p.mouse.wheel(0, 50); await p.waitForTimeout(150);
  ok('a plain wheel leaves it alone', (await value(p)).zoom === z);

  // Save, then load at other frames and photos
  await p.click('#save');
  const saved = await value(p);
  await p.reload(); await p.waitForFunction(() => document.querySelector('goh-photo-focus').crop);
  await p.selectOption('#shape', '2 / 1'); await p.setViewportSize({ width: 360, height: 800 }); await p.click('#load'); await p.waitForTimeout(150);
  ok('save and reload at another size', JSON.stringify(await value(p)) === JSON.stringify(saved) && near((await rect(p)).W / (await rect(p)).H, 2, 0.02));
  ok('drawn right at another size', await right(p, 1200, 800));
  await p.selectOption('#photo', '/tall.svg'); await p.waitForFunction(() => document.querySelector('goh-photo-focus').crop); await p.waitForTimeout(100);
  ok('a new photo keeps the numbers and is drawn right', JSON.stringify(await value(p)) === JSON.stringify(saved) && await right(p, 600, 1000));
  ok('the plain CSS result matches the tag', await p.evaluate(async () => {
    const t = document.querySelector('goh-photo-focus'), box = document.querySelector('.p1'), img = box.querySelector('img'); box.style.width = '300px'; box.style.height = '150px';
    await new Promise((r) => setTimeout(r, 100));
    const f = box.getBoundingClientRect(), r = img.getBoundingClientRect(), v = t.value, s = Math.max(300 / 600, 150 / 1000) * v.zoom;
    const left = r.left - f.left + (r.width - 600 * s) * v.x, top = r.top - f.top + (r.height - 1000 * s) * v.y; // object-fit's overflow is outside the img box
    const tf = document.querySelector('.goh-photo-focus-frame'), ti = tf.querySelector('img').getBoundingClientRect(), k = 300 / tf.clientWidth;
    return Math.abs(left / k - (ti.left - tf.getBoundingClientRect().left)) < 1 && Math.abs(top / k - (ti.top - tf.getBoundingClientRect().top)) < 1;
  }));

  // Styling
  for (const skin of ['loud', 'soft']) { await p.selectOption('#skin', skin); await p.waitForTimeout(150); ok(`${skin}: photo still drawn right`, await right(p, 600, 1000)); }
  ok('passed-in classes apply', await p.evaluate(() => getComputedStyle(document.querySelector('.goh-photo-focus-frame')).borderTopLeftRadius === '24px'));
  await set(p, { x: 0.5, y: 0.5, zoom: 2 });
  a = await rect(p); await p.evaluate(() => document.querySelector('.goh-photo-focus-frame').scrollIntoView()); a = await rect(p);
  await p.mouse.move(a.fx + 50, a.fy + 50); await p.mouse.down(); await p.mouse.move(a.fx + 70, a.fy + 50, { steps: 2 }); await p.mouse.up();
  ok('drag is right with a border on the frame', near((await rect(p)).l - a.l, 20, 1));
  await set(p, { x: 0.5, y: 0.5, zoom: 2 }); await p.evaluate(() => { document.querySelector('.soft-frame').style.borderLeftWidth = '40px'; }); await p.waitForTimeout(100);
  a = await rect(p); const ax = 60; await p.mouse.move(Math.round(a.fx + ax), a.fy + 60); const px = Math.round(a.fx + ax) - a.fx; await p.keyboard.down('Control'); await p.mouse.wheel(0, -200); await p.waitForTimeout(150); await p.keyboard.up('Control'); b = await rect(p);
  ok('wheel zoom holds the point with a thick border', b.w > a.w && near(b.l + ((px - a.l) / a.w) * b.w, px, 1.5), b.l + ((px - a.l) / a.w) * b.w - px);
  ok('no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  ok('no CSP violation', !(await p.evaluate(() => csp.length)) && !p.bad.length, p.bad.join(' | '));
  ok('control: inline style tag is blocked', await p.evaluate(() => new Promise((r) => { const s = document.createElement('style'); s.textContent = 'b{}'; document.head.append(s); setTimeout(() => r(csp.length > 0), 150); })));
  await p.context().close();

  // The tag alone
  p = await blank('<goh-photo-focus src="/wide.svg" x="0.2" y="abc" zoom="9" max-zoom="3" slider-class="site" label-zoom="Agrandir"></goh-photo-focus>', '@layer goh-parts, base, utilities; @layer base{img{max-width:100%;height:auto;display:block}} @layer utilities{.site{opacity:.5}.goh-photo-focus-frame{aspect-ratio:4}} goh-photo-focus{width:200px}');
  await p.waitForFunction(() => document.querySelector('goh-photo-focus').crop); await p.waitForTimeout(100);
  ok('attributes are read and bad ones ignored', JSON.stringify(await value(p)) === '{"x":0.2,"y":0.5,"zoom":3}', JSON.stringify(await value(p)));
  ok('a layered site wins, and its reset does no harm', await right(p, 1200, 800) && await p.evaluate(() => getComputedStyle(document.querySelector('.site')).opacity === '0.5') && near((await rect(p)).W / (await rect(p)).H, 4, 0.02));
  ok('labels can be changed', (await p.getByRole('slider', { name: 'Agrandir' }).count()) === 1);
  ok('code changes fire nothing; people fire photofocus once, and no stray form events', await p.evaluate(async () => {
    const t = document.querySelector('goh-photo-focus'), seen = []; for (const e of ['photofocus', 'input', 'change']) document.body.addEventListener(e, (x) => seen.push(x.type));
    t.value = { x: 0.9 }; const s = t.querySelector('input'); s.value = 10; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
    return seen.join() === 'photofocus';
  }));
  ok('disabled stops it', await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'); t.setAttribute('disabled', ''); return [...t.querySelectorAll('input')].every((i) => i.disabled); }));
  a = await rect(p); await p.mouse.move(a.fx + 20, a.fy + 20); await p.mouse.down(); await p.mouse.move(a.fx + 60, a.fy + 20); await p.mouse.up();
  ok('disabled stops dragging', near((await rect(p)).l, a.l, 0.01));
  ok('moved in the page, it still works', await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'); const d = document.createElement('div'); document.body.prepend(d); d.append(t); return t.querySelectorAll('input').length === 3 && !!t.crop; }));
  ok('a clone has one set of pieces and works', await p.evaluate(async () => { const t = document.querySelector('goh-photo-focus'), c = t.cloneNode(true); document.body.append(c); await new Promise((r) => setTimeout(r, 300)); return c.querySelectorAll('input').length === 3 && !!c.crop; }));
  ok('works inside a shadow root', await p.evaluate(async () => { const h = document.createElement('div'); document.body.append(h); const r = h.attachShadow({ mode: 'open' }); r.innerHTML = '<goh-photo-focus src="/wide.svg"></goh-photo-focus>'; await new Promise((r) => setTimeout(r, 300)); return !!r.firstChild.crop && getComputedStyle(r.querySelector('.goh-photo-focus-label')).display === 'flex'; }));
  ok('a missing photo fires photoerror and hides the old one', await p.evaluate(() => new Promise((r) => { const t = document.querySelector('goh-photo-focus'); t.addEventListener('photoerror', () => r(t.crop === null && t.querySelectorAll('img').length === 1 && t.querySelector('img').getAttribute('src') === '/none.svg')); t.setAttribute('alt', 'None'); t.setAttribute('src', '/none.svg'); setTimeout(() => r(false), 2000); })));
  ok('a photo that fails keeps its alt text', (await p.getByRole('img', { name: 'None' }).count()) === 1);
  ok('hidden hides it', await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'); t.hidden = true; return getComputedStyle(t).display === 'none'; }));
  await p.context().close();

  // From the review
  p = await blank('<form><fieldset><goh-photo-focus src="/wide.svg" zoom="6" max-zoom="8"></goh-photo-focus></fieldset></form>', 'goh-photo-focus{width:200px} img{zoom:2;offset-path:path("M0 0L99 99")} div{display:contents}');
  await p.waitForFunction(() => document.querySelector('goh-photo-focus').crop); await p.waitForTimeout(100);
  ok('zoom above 4 survives whatever order the attributes come in', (await value(p)).zoom === 6, JSON.stringify(await value(p)));
  ok('img zoom, offset-path and frame display rules do no harm', await right(p, 1200, 800));
  ok('form reset leaves the sliders right', await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'); t.value = { x: 0.2, zoom: 2 }; document.querySelector('form').reset(); return [...t.querySelectorAll('input')].map((i) => i.value).join() === '20,50,200'; }));
  const dragBy = async (dx, button = 'left') => { const r = await rect(p); await p.mouse.move(r.fx + 40, r.fy + 40); await p.mouse.down({ button }); await p.mouse.move(r.fx + 40 + dx, r.fy + 40, { steps: 3 }); await p.mouse.up({ button }); return (await rect(p)).l - r.l; };
  ok('only the main button drags', (await dragBy(30, 'right')) === 0);
  ok('a drag carries on outside the frame', near(await (async () => { await set(p, { x: 0.8, y: 0.5, zoom: 4 }); return dragBy(220); })(), 220, 1));
  await p.evaluate(() => { document.querySelector('fieldset').disabled = true; });
  ok('a disabled fieldset stops dragging', (await dragBy(30)) === 0);
  ok('a disabled photo lets a touch scroll', await p.evaluate(() => { document.querySelector('fieldset').disabled = false; const t = document.querySelector('goh-photo-focus'), f = t.querySelector('.goh-photo-focus-frame'), on = getComputedStyle(f).touchAction; t.setAttribute('disabled', ''); const off = getComputedStyle(f).touchAction; t.removeAttribute('disabled'); return on === 'none' && off !== 'none' && getComputedStyle(f).touchAction === 'none'; }));
  a = await rect(p); await p.mouse.move(a.fx + 40, a.fy + 40); await p.mouse.down(); await p.mouse.move(a.fx + 50, a.fy + 40); await p.evaluate(() => document.querySelector('goh-photo-focus').setAttribute('src', '/tall.svg')); await p.mouse.move(a.fx + 90, a.fy + 40); await p.waitForFunction(() => document.querySelector('goh-photo-focus').crop);
  const still = JSON.stringify(await value(p)); await p.mouse.move(a.fx + 92, a.fy + 40); await p.mouse.up();
  ok('a new photo ends the drag', JSON.stringify(await value(p)) === still);
  ok('crop is null the moment the photo changes', await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'); t.setAttribute('src', '/wide.svg'); return t.crop === null; }));
  ok('an abandoned photo never shows', await p.evaluate(async () => {
    const t = document.querySelector('goh-photo-focus'); let bad = 0;
    for (let i = 0; i < 30; i++) { t.setAttribute('src', '/wide.svg'); if (i % 3 === 1) await null; if (i % 3 === 2) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); t.setAttribute('src', '/none.svg'); await new Promise((r) => setTimeout(r, 30)); if (t.crop) bad++; }
    return bad === 0;
  }));
  ok('it can move into an iframe', await p.evaluate(async () => { const f = document.createElement('iframe'); document.body.append(f); const t = document.createElement('goh-photo-focus'); t.setAttribute('src', '/wide.svg'); document.body.append(t); f.contentDocument.body.append(t); await new Promise((r) => setTimeout(r, 300)); return !!t.crop && f.contentWindow.getComputedStyle(t.querySelector('label')).display === 'flex'; }));
  ok('no page errors', !p.bad.filter((m) => !/none\.svg|404|Failed to load/.test(m)).length, p.bad.join(' | '));
  await p.context().close();

  p = await open('/blank');
  ok('a value set before the script loads is kept, and junk is harmless', await p.evaluate(async (u) => {
    const t = document.createElement('goh-photo-focus'); document.body.append(t); t.value = { x: 0.1, y: 0.2, zoom: 1.5 }; await import(u);
    const good = JSON.stringify(t.value) === '{"x":0.1,"y":0.2,"zoom":1.5}' && t.querySelectorAll('input')[2].value === '150'; for (const v of [null, undefined, 5, 'x', { x: 'a' }]) t.value = v;
    return good && t.value.x === 0.1;
  }, '/photo-focus.js'));
  await p.context().close();

  // From the second review
  p = await blank('<fieldset><goh-photo-focus src="/wide.svg" max-zoom="2.3"></goh-photo-focus></fieldset>');
  await p.waitForFunction(() => document.querySelector('goh-photo-focus').crop);
  ok('a fractional max-zoom can be reached by slider', await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'); return [[2.3, '230'], [1.15, '115'], [1.1, '110'], [2.555, '256']].every(([max, top]) => { t.setAttribute('max-zoom', max); const s = t.querySelectorAll('input')[2]; s.value = 999; s.dispatchEvent(new Event('input')); return s.max === top && t.value.zoom === max; }); }));
  ok('a zoom held back by max-zoom does not return once someone has changed it', await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'); t.setAttribute('max-zoom', 2); t.value = { zoom: 4 }; const s = t.querySelector('input'); s.value = 10; s.dispatchEvent(new Event('input')); t.setAttribute('max-zoom', 4); return t.value.zoom === 2; }));
  const swipe = (dx, dy) => p.evaluate(([dx, dy]) => {
    const t = document.querySelector('goh-photo-focus'), s = t.querySelector('input'), seen = []; t.value = { x: 0.5 }; t.addEventListener('photofocus', (e) => seen.push(e.detail.x));
    const fire = (type, clientX, clientY, o) => s.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', clientX, clientY, ...o }));
    fire('pointerdown', 10, 10); s.value = 80; s.dispatchEvent(new Event('input')); fire('pointermove', 10 + dx, 10 + dy); fire('pointercancel', 0, 0); fire('pointercancel', 0, 0);
    return [t.value.x, s.value, ...seen].join();
  }, [dx, dy]);
  ok('a swipe that became a scroll is put back, and the site is told', (await swipe(2, 20)) === '0.5,50,0.8,0.5', await swipe(2, 20));
  ok('a sideways slider drag is kept', (await swipe(20, 2)) === '0.8,80,0.8', await swipe(20, 2));
  const undo = (how) => p.evaluate((how) => {
    const t = document.querySelector('goh-photo-focus'), s = t.querySelector('input'); t.setAttribute('max-zoom', 2); t.value = { x: 0.5, zoom: 4 };
    const fire = (type, pointerId, y = 10) => s.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', clientX: 10, clientY: y }));
    fire('pointerdown', 1); s.value = 80; s.dispatchEvent(new Event('input'));
    if (how === 'second finger') { fire('pointerdown', 2); fire('pointerup', 2); }
    if (how === 'site set it') t.value = { x: 0.2 };
    if (how === 'disabled') t.setAttribute('disabled', '');
    if (how === 'handler') t.addEventListener('photofocus', () => { t.value = { zoom: 3 }; }, { once: true });
    fire('pointermove', 1, 40); fire('pointercancel', 1); t.removeAttribute('disabled'); t.setAttribute('max-zoom', 4);
    return t.value.x + ',' + t.value.zoom;
  }, how);
  for (const [how, want] of [['plain', '0.5,4'], ['second finger', '0.5,4'], ['site set it', '0.2,2'], ['disabled', '0.8,2'], ['handler', '0.5,3']]) { const got = await undo(how); ok('undo after a scroll: ' + how, got === want, got); }
  ok('a gesture that changes nothing keeps a held-back zoom', await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'), f = t.querySelector('.goh-photo-focus-frame'); t.setAttribute('max-zoom', 2); t.value = { x: 0.5, y: 0.5, zoom: 4 }; const r = f.getBoundingClientRect(); f.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, cancelable: true })); t.setAttribute('max-zoom', 4); return t.value.zoom === 4; }));
  ok('a slider does not take focus back after an error', await p.evaluate(async () => { const t = document.querySelector('goh-photo-focus'), s = t.querySelector('input'); s.focus(); const e = new Promise((r) => t.addEventListener('photoerror', r, { once: true })); t.setAttribute('src', '/none.svg'); await e; document.activeElement.blur(); t.setAttribute('src', '/wide.svg'); while (!t.crop) await new Promise((r) => setTimeout(r, 20)); return document.activeElement !== s; }));
  const touchAction = () => p.evaluate(() => getComputedStyle(document.querySelector('.goh-photo-focus-frame')).touchAction);
  ok('a usable photo holds the touch', (await touchAction()) === 'none');
  await p.evaluate(() => { document.querySelector('fieldset').disabled = true; });
  ok('a disabled fieldset lets a touch scroll', (await touchAction()) === 'auto', await touchAction());
  await p.evaluate(() => { document.querySelector('fieldset').disabled = false; });
  const off = () => p.evaluate(() => [...document.querySelectorAll('goh-photo-focus input')].map((i) => i.disabled).join());
  await p.evaluate(() => document.querySelector('goh-photo-focus').setAttribute('src', '/none.svg'));
  ok('sliders are off while a photo loads', (await off()) === 'true,true,true', await off());
  await p.waitForTimeout(150);
  ok('sliders stay off for a broken photo', (await off()) === 'true,true,true');
  ok('a slider that is off says nothing', await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'), v = t.value.x, s = t.querySelector('input'); s.value = 1; s.dispatchEvent(new Event('input')); return t.value.x === v; }));
  await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'); t.setAttribute('disabled', ''); t.setAttribute('src', '/wide.svg'); });
  await p.waitForFunction(() => document.querySelector('goh-photo-focus').crop);
  ok('a load does not undo disabled', (await off()) === 'true,true,true');
  await p.evaluate(() => document.querySelector('goh-photo-focus').removeAttribute('disabled'));
  ok('sliders come on once it can be used', (await off()) === 'false,false,false');
  await p.evaluate(() => document.querySelector('goh-photo-focus').removeAttribute('src'));
  ok('no photo, no sliders', (await off()) === 'true,true,true');
  ok('attributes are starting values: the same text again changes nothing, value resets', await p.evaluate(() => { const t = document.querySelector('goh-photo-focus'); t.setAttribute('x', '0.5'); t.value = { x: 0.8 }; t.setAttribute('x', '0.5'); const kept = t.value.x; t.value = { x: 0.5 }; return kept === 0.8 && t.value.x === 0.5; }));
  ok('a slider keeps the focus through a new photo', await p.evaluate(async () => { const t = document.querySelector('goh-photo-focus'), ready = async () => { while (!t.crop) await new Promise((r) => setTimeout(r, 20)); }; t.setAttribute('src', '/wide.svg'); await ready(); const s = t.querySelector('input'); s.focus(); t.setAttribute('src', '/tall.svg'); await ready(); return document.activeElement === s; }));
  await p.context().close();

  // Touch: real multi-touch is only scriptable in Chrome
  if (name === 'chromium') {
    p = await demo({ hasTouch: true, isMobile: true });
    await p.evaluate(() => document.querySelector('goh-photo-focus').scrollIntoView());
    const cdp = await p.context().newCDPSession(p), touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    const pinch = async (d1, d2, pan = 0) => { const r = await rect(p), x = r.fx + r.W / 2 + 30, y = r.fy + r.H / 2, at = (k) => { const d = d1 + (d2 - d1) * k; return [[x - d + pan * k, y], [x + d + pan * k, y]]; }; await touch('touchStart', ...at(0)); for (let i = 1; i <= 10; i++) await touch('touchMove', ...at(i / 10)); await touch('touchEnd'); await p.waitForTimeout(80); };
    const y0 = await p.evaluate(() => scrollY);
    await set(p, { x: 0.5, y: 0.5, zoom: 1 }); a = await rect(p); await pinch(40, 80); b = await rect(p);
    ok('pinch zooms', near(b.w / a.w, 2, 0.05), b.w / a.w);
    ok('pinch holds its middle', near(b.l + ((a.W / 2 + 30 - a.l) / a.w) * b.w, a.W / 2 + 30, 2));
    await set(p, { x: 0.5, y: 0.5, zoom: 2 }); a = await rect(p); await pinch(60, 60, 50); ok('two fingers pan', near((await rect(p)).l - a.l, 50, 4));
    await touch('touchStart', [a.fx + 50, a.fy + 50], [a.fx + 120, a.fy + 50]); await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    a = await rect(p); await touch('touchStart', [a.fx + 60, a.fy + 60]); await touch('touchMove', [a.fx + 90, a.fy + 60]); await touch('touchEnd'); await p.waitForTimeout(60);
    ok('one finger drags after a cancelled pinch', near((await rect(p)).l - a.l, 30, 1));
    ok('the page did not scroll', (await p.evaluate(() => scrollY)) === y0);
    await pinch(30, 120); await pinch(30, 120); ok('zoom stops at the limit', (await value(p)).zoom === 4);
    await p.context().close();
  }
  if (name === 'chromium') {
    p = await open('/blank', { hasTouch: true, isMobile: true });
    await p.evaluate(() => { const top = document.createElement('div'), end = document.createElement('div'); top.style.height = '300px'; end.style.height = '2000px'; const t = document.createElement('goh-photo-focus'); t.setAttribute('src', '/wide.svg'); document.body.append(top, t, end); });
    await p.evaluate((u) => import(u), '/photo-focus.js'); await p.waitForFunction(() => document.querySelector('goh-photo-focus').crop);
    const cdp = await p.context().newCDPSession(p), r = await p.evaluate(() => { const b = document.querySelector('goh-photo-focus input').getBoundingClientRect(); return { x: b.left + b.width * 0.85, y: b.top + b.height / 2 }; });
    const drag = async (dx, dy) => { await p.evaluate(() => { document.querySelector('goh-photo-focus').value = { x: 0.5 }; }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [r] }); for (let i = 1; i <= 15; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: r.x + (dx * i) / 15, y: r.y + (dy * i) / 15 }] }); await p.waitForTimeout(16); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(150); };
    await drag(-60, 0);
    ok('touch: a slider drag still works', (await value(p)).x !== 0.5 && (await p.evaluate(() => scrollY)) === 0, JSON.stringify(await value(p)));
    await drag(0, -200);
    ok('touch: a scroll starting on a slider scrolls and changes nothing', (await value(p)).x === 0.5 && (await p.evaluate(() => scrollY)) > 50, JSON.stringify(await value(p)) + (await p.evaluate(() => scrollY)));
    await p.context().close();
  }
  // qr-svg demo: the built module drawing in the page
  p = await open('/qr-svg/?color=213469');
  await p.waitForSelector('#code svg path');
  ok('qr: ?color= sets the colour', (await p.getAttribute('#code path', 'fill')) === '#213469');
  await p.check('#logo');
  ok('qr: the logo hole is filled', (await p.waitForFunction(() => document.querySelector('#qr-logo')?.getAttribute('href') === '/favicon.svg')) !== null && await p.evaluate(() => document.querySelector('#qr-logo').getBBox().width > 1));
  await p.locator('#color').evaluate((e) => { e.value = '#ffee00'; e.dispatchEvent(new Event('input')); });
  ok('qr: a light colour is warned about', /too light/.test(await p.textContent('#message')) && (await p.getAttribute('#code path', 'fill')) === '#ffee00');
  ok('qr: a logo snaps the level to Q', (await p.inputValue('#ecc')) === 'Q');
  await p.selectOption('#ecc', 'L');
  ok('qr: below the safe level is drawn, with a warning', /scan to test/.test(await p.textContent('#message')) && (await p.locator('#code path').count()) === 1);
  await p.selectOption('#ecc', 'Q');
  await p.click('#png');
  ok('qr: the demo makes a PNG', (await (await p.waitForFunction(() => /PNG ready|Could not|Too big/.exec(document.querySelector('#saved').textContent)?.[0])).jsonValue()) === 'PNG ready', await p.textContent('#saved'));
  const png = await p.evaluate(async () => {
    const { qrSvg, qrPng } = await import('/qr-svg.js');
    const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const pixels = async (blob) => { const b = await createImageBitmap(blob), c = canvas(b.width, b.height), x = c.getContext('2d'); x.drawImage(b, 0, 0); return { w: b.width, d: x.getImageData(0, 0, b.width, b.height).data }; };
    const plain = await pixels(await qrPng(qrSvg('https://example.com/hello', { color: '213469' }), 1024));
    const seen = new Set();
    for (let i = 0; i < plain.d.length; i += 4) seen.add(plain.d.slice(i, i + 4).join());
    const red = canvas(8, 8), rx = red.getContext('2d'); rx.fillStyle = '#f00'; rx.fillRect(0, 0, 8, 8);
    const href = red.toDataURL();
    const withLogo = await pixels(await qrPng(qrSvg('GOHS.CC/AB12CD', { logo: true }).replace('<image id="qr-logo"', `<image id="qr-logo" href="${href}"`), 740));
    const mid = withLogo.d.slice((370 * 740 + 370) * 4, (370 * 740 + 370) * 4 + 3).join();
    // A panel may pass the element's outerHTML (<rect></rect>, not <rect/>), with the href set there. A template is inert, so nothing loads.
    const t = document.createElement('template');
    t.innerHTML = qrSvg('GOHS.CC/AB12CD', { logo: true, color: '213469' });
    t.content.querySelector('#qr-logo').setAttribute('href', href);
    const outer = await pixels(await qrPng(t.content.firstChild.outerHTML, 1000)), top = new Set(); // 1000 is no multiple of 37 modules, so smoothing would show
    for (let i = 1000 * 110 * 4; i < 1000 * 300 * 4; i += 4) top.add(outer.d.slice(i, i + 4).join());
    const sized = (await pixels(await qrPng(qrSvg('a').replace('<svg ', '<svg width="100" '), 300))).w;
    let big; try { await qrPng(qrSvg('a'), 40000); big = 'made'; } catch (e) { big = e.name; }
    let link; try { await qrPng(qrSvg('a', { logo: true }).replace('<image id="qr-logo"', '<image id="qr-logo" href="/favicon.svg"'), 64); link = 'made'; } catch (e) { link = e.name; }
    return { w: plain.w, colours: [...seen].sort().join(' '), mid, big, link, outer: [...top].sort().join(' '), outerMid: outer.d.slice((500 * 1000 + 500) * 4, (500 * 1000 + 500) * 4 + 3).join(), sized };
  });
  ok('qr: PNG is the size asked, with crisp edges (two colours only)', png.w === 1024 && png.colours === '255,255,255,255 33,52,105,255', JSON.stringify(png));
  ok('qr: PNG shows a data: URL logo', png.mid === '255,0,0', png.mid);
  ok('qr: a PNG too big for the device is a RangeError', png.big === 'RangeError', png.big);
  ok('qr: a logo that is not a data: URL is refused', png.link === 'TypeError', png.link);
  ok('qr: outerHTML gives the same crisp PNG, logo included', png.outer === '255,255,255,255 33,52,105,255' && png.outerMid === '255,0,0', JSON.stringify(png));
  ok('qr: an SVG that already has a width still converts', png.sized === 300, png.sized);
  ok('qr: no CSP violation or error',!(await p.evaluate(() => csp.length)) && !p.bad.length, p.bad.join(' | '));
  await p.context().close();
  p = await open('/qr-svg/?color=%22%3E%3Cb%3Ex');
  await p.waitForSelector('#code svg path');
  ok('qr: a bad ?color= is ignored, not echoed', (await p.getAttribute('#code path', 'fill')) === '#44546a' && !(await p.content()).includes('<b>x'));
  await p.context().close();

  p = await open('/'); ok('home lists the part and links to GitHub', (await p.locator('.parts a[href="/photo-focus/"]').count()) === 1 && (await p.locator('a[href="https://github.com/TheCatchyName/goh-parts"]').count()) > 0);
  ok('the banner shows and the share image is 1200x630', await p.evaluate(async () => { const b = document.querySelector('main img'); await b.decode(); const og = document.querySelector('meta[property="og:image"]').content, i = new Image(); i.src = new URL(og).pathname; await i.decode(); return b.naturalWidth === 1200 && i.naturalWidth === 1200 && i.naturalHeight === 630 && og.startsWith('https://parts.gohs.cc/'); }));
  ok('the icons are there', await p.evaluate(async () => (await Promise.all([...document.querySelectorAll('link[rel*=icon]')].map((l) => new Promise((r) => { const i = new Image(); i.onload = () => r(true); i.onerror = () => r(false); i.src = l.href; })))).join() === 'true,true,true'));
  for (const w of [360, 768, 1280]) { await p.setViewportSize({ width: w, height: 800 }); ok(`home fits ${w}px`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
  fs.mkdirSync(path.resolve(OUT, '../../dist'), { recursive: true });
  if (name === 'chromium') { await p.screenshot({ path: path.resolve(OUT, '../../dist/home.png'), scale: 'css' }); await p.setViewportSize({ width: 412, height: 1100 }); await p.goto(`${base}/photo-focus/`); await p.waitForTimeout(400); await p.screenshot({ path: path.resolve(OUT, '../../dist/part.png'), scale: 'css' }); }
  await browser.close();
}
server.close();
console.log(`${passes} pass, ${fails} fail`);
process.exitCode = fails ? 1 : 0;
