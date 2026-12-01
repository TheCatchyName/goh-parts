// node scripts/build.mjs [--release]
// Builds each part to one self-contained file in dist/. --release also copies it to the part's releases/, once per version.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const parts = () => fs.readdirSync(path.join(ROOT, 'parts')).map((name) => {
  const dir = path.join(ROOT, 'parts', name);
  return { name, dir, ...JSON.parse(fs.readFileSync(path.join(dir, 'part.json'), 'utf8')) };
});
export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** Copies a build into releases/. A released file is never replaced by different bytes. */
export function release(part, data, dir = path.join(part.dir, 'releases')) {
  const file = path.join(dir, `${part.name}-${part.version}.js`);
  if (fs.existsSync(file)) {
    if (sha256(fs.readFileSync(file)) !== sha256(data)) throw new Error(`${part.name} ${part.version} is already released. Raise the version.`);
    return file;
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, data, { flag: 'wx' });
  return file;
}

export async function buildPart(part) {
  const licence = fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8').replace(/\r\n/g, '\n').trim();
  const out = await build({
    absWorkingDir: ROOT, entryPoints: [path.join(part.dir, 'src', `${part.name}.js`)], bundle: true, minify: true, format: 'esm', target: 'es2022',
    write: false, banner: { js: `/*! goh-parts ${part.name} ${part.version}\n${licence}\n*/` },
  });
  return Buffer.from(out.outputFiles[0].contents);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
  for (const part of parts()) {
    const data = await buildPart(part);
    fs.writeFileSync(path.join(ROOT, 'dist', `${part.name}.js`), data);
    console.log(part.name, part.version, data.length, 'bytes,', zlib.gzipSync(data, { level: 9 }).length, 'gzip');
    if (process.argv.includes('--release')) console.log('released', path.relative(ROOT, release(part, data)));
  }
}
