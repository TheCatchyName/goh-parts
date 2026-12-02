// node scripts/site.mjs: builds parts.gohs.cc into site/dist from the READMEs and the parts, so it can't go stale.
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import { ROOT, buildPart, parts } from './build.mjs';

const GITHUB = 'https://github.com/TheCatchyName/goh-parts', SITE = 'https://parts.gohs.cc';
const OUT = path.join(ROOT, 'site/dist'), SRC = path.join(ROOT, 'site/src');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const all = parts();

// README links work on GitHub; on the site a part's README is its page and every other file is on GitHub.
function render(file) {
  const dir = path.posix.dirname(file);
  return marked.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')).replace(/href="(?!https?:|#)([^"]+)"/g, (_, href) => {
    const target = path.posix.join(dir, href), page = /^parts\/([a-z0-9-]+)\/README\.md$/.exec(target);
    if (!fs.existsSync(path.join(ROOT, target))) throw new Error(`${file} links to ${href}, which is not there`);
    return `href="${page ? `/${page[1]}/` : `${GITHUB}/blob/main/${target}`}"`;
  }).replace(/src="site\/src\/([^"]+)"/g, (_, name) => {
    if (!fs.existsSync(path.join(SRC, name))) throw new Error(`${file} shows ${name}, which is not there`);
    return `src="/${name}"`;
  }).replace(/<table>/g, '<div class="scroll" tabindex="0" role="region" aria-label="Table"><table>').replace(/<\/table>/g, '</table></div>');
}
const page = (title, summary, url, body, scripts = '') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(summary)}"><link rel="canonical" href="${SITE}${url}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(summary)}"><meta property="og:url" content="${SITE}${url}"><meta property="og:image" content="${SITE}/banner.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="goh-parts"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/site.css">${scripts}</head>
<body><header><nav aria-label="Main"><a href="/">goh-parts</a> <a href="${GITHUB}">GitHub</a></nav></header><main>
${body}
</main></body></html>
`;

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true });
const list = all.map((p) => `<li><a href="/${p.name}/">${esc(p.title)}</a> <small>${p.version}</small><br>${esc(p.summary)}</li>`).join('\n');
fs.writeFileSync(path.join(OUT, 'index.html'), page('goh-parts', 'Small, self-contained web components.', '/', `${render('README.md')}<h2>Parts</h2><ul class="parts">${list}</ul>`));
fs.writeFileSync(path.join(OUT, '404.html'), page('Not found · goh-parts', 'That page is not here.', '/404', '<h1>Not found</h1><p>That page is not here. <a href="/">See all the parts</a>.</p>'));
for (const p of all) {
  const dir = path.join(OUT, p.name), demoFile = path.join(ROOT, 'site/demos', `${p.name}.html`), demo = fs.existsSync(demoFile) ? fs.readFileSync(demoFile, 'utf8') : null; // a server-side part has no demo
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${p.name}.js`), await buildPart(p));
  if (demo !== null) fs.cpSync(path.join(ROOT, 'site/demos', `${p.name}.js`), path.join(dir, 'demo.js'));
  fs.writeFileSync(path.join(dir, 'index.html'), page(`${p.title} · goh-parts`, p.summary, `/${p.name}/`, render(`parts/${p.name}/README.md`).replace(/<\/h1>/, () => `</h1>\n${demo ?? ''}`),
    demo === null ? '' : `<script type="module" src="/${p.name}.js"></script><script type="module" src="demo.js"></script>`));
}
for (const [name, W, H] of [['wide', 1200, 800], ['tall', 600, 1000]]) {
  let s = '';
  for (let y = 0; y < H; y += 100) for (let x = 0; x < W; x += 100) s += `<rect x="${x}" y="${y}" width="100" height="100" fill="hsl(${(x / W) * 300 | 0} 55% ${28 + (y / H) * 30 | 0}%)" stroke="#fff"/><text x="${x + 28}" y="${y + 60}" font-size="28" fill="#fff">${x / 100},${y / 100}</text>`;
  fs.writeFileSync(path.join(OUT, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="sans-serif">${s}</svg>`);
}
console.log('site/dist built,', all.length, 'part(s)');
