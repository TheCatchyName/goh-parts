// node scripts/build.mjs [--release <part>]
// Builds each part to one self-contained file in dist/. --release also copies that part to its releases/, once per version.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const parts = () => fs.readdirSync(path.join(ROOT, 'parts')).map((name) => {
  const dir = path.join(ROOT, 'parts', name);
  return { name, dir, ...JSON.parse(fs.readFileSync(path.join(dir, 'part.json'), 'utf8')) };
});
export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** Run as a script, even through a link: the two paths can differ only by links. */
export const isMain = (url) => !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(url));

/** Copies a build (and its types, if any) into releases/ and records its checksum. A version's bytes never change, even if the file is deleted. */
export function release(part, data, dir = path.join(part.dir, 'releases'), types) {
  const file = path.join(dir, `${part.name}-${part.version}.js`);
  const list = path.join(dir, 'checksums.json'), sums = fs.existsSync(list) ? JSON.parse(fs.readFileSync(list, 'utf8')) : {}, sum = sha256(data);
  const known = sums[part.version] ?? (fs.existsSync(file) ? sha256(fs.readFileSync(file)) : sum);
  if (known !== sum) throw new Error(`${part.name} ${part.version} is already released. Raise the version.`);
  fs.mkdirSync(dir, { recursive: true });
  const dts = file.replace(/\.js$/, '.d.ts'), typesKey = `${part.version}.d.ts`, typesSum = types === undefined ? undefined : sha256(types);
  if (types !== undefined && (sums[typesKey] ?? (fs.existsSync(dts) ? sha256(fs.readFileSync(dts)) : typesSum)) !== typesSum) throw new Error(`${part.name} ${part.version} is already released with other types. Raise the version.`);
  if (!fs.existsSync(file)) fs.writeFileSync(file, data, { flag: 'wx' });
  if (types !== undefined && !fs.existsSync(dts)) fs.writeFileSync(dts, types, { flag: 'wx' });
  fs.writeFileSync(list, `${JSON.stringify({ ...sums, [part.version]: sum, ...(typesSum && { [typesKey]: typesSum }) }, null, 2)}\n`);
  return file;
}

// define is undefined so a bundled UMD library takes its CommonJS branch, even on a page with an AMD loader.
export async function buildPart(part) {
  const licence = fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8').replace(/\r\n/g, '\n').trim();
  const out = await build({
    absWorkingDir: ROOT, entryPoints: [path.join(part.dir, 'src', `${part.name}.js`)], bundle: true, minify: true, format: 'esm', target: 'es2022',
    write: false, define: { define: 'undefined' }, banner: { js: `/*! goh-parts ${part.name} ${part.version}\n${licence}\n*/` },
  });
  return Buffer.from(out.outputFiles[0].contents);
}

if (isMain(import.meta.url)) {
  const at = process.argv.indexOf('--release'), wanted = at < 0 ? null : process.argv[at + 1];
  if (at >= 0 && !parts().some((p) => p.name === wanted)) { console.error('use: build.mjs --release <part>'); process.exit(1); }
  fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
  for (const part of parts()) {
    const data = await buildPart(part);
    fs.writeFileSync(path.join(ROOT, 'dist', `${part.name}.js`), data);
    console.log(part.name, part.version, data.length, 'bytes,', zlib.gzipSync(data, { level: 9 }).length, 'gzip');
    const dts = path.join(part.dir, 'src', `${part.name}.d.ts`);
    if (part.name === wanted) console.log('released', path.relative(ROOT, release(part, data, undefined, fs.existsSync(dts) ? fs.readFileSync(dts, 'utf8') : undefined)));
  }
}
