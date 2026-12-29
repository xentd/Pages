/* Serves the site itself, so the pages and the server share one address and the sign-in cookie never leaves it. */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { config } from './config.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};
const PUBLIC = 'https://xentd.github.io/Pages/vanta/'; // the address written into index.html
const files = new Map();
/** Only these are ever served. The server's own code, the tests and the data folder aren't on the list. */
function add(path) {
  const full = join(config.site, path);
  if (statSync(full).isDirectory()) return readdirSync(full).forEach(f => add(join(path, f)));
  const type = TYPES[extname(path)];
  if (!type) return;
  const url = '/' + relative('.', path).replaceAll('\\', '/');
  // the demo's on-device money has no place on the real thing, so it can't be fetched from here at all
  if (url === '/js/backend/local.js') return;
  let body = readFileSync(full);
  if (url === '/js/config.js')
    body = Buffer.from(
      "// Written by the server: this copy of Vanta has accounts and a database.\nexport const API = '/api/';\nexport const HOME = '';\n",
    );
  if (url === '/index.html') {
    // the on-device stand-in is never used here, and shared links should point at this copy
    let page = body.toString().replace(/ *<link rel="modulepreload" href="js\/backend\/local.js"[^\n]*\n/, '');
    if (config.url) page = page.replaceAll(PUBLIC, config.url);
    body = Buffer.from(page);
  }
  const text = /text|svg|manifest/.test(type);
  files.set(url, { type, body, text, tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 22)}"` });
}
['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'fonts', 'img', 'js', 'sfx', 'vid'].forEach(add);

export function serve(req, res, path, head) {
  const f = files.get(path === '/' ? '/index.html' : path);
  if (!f) return false;
  Object.assign(head, {
    'content-type': f.type,
    etag: f.tag,
    'cache-control': f.text ? 'no-cache' : 'public, max-age=86400',
    vary: 'accept-encoding',
  });
  if (req.headers['if-none-match'] === f.tag) {
    res.writeHead(304, head);
    return (res.end(), true);
  }
  let body = f.body;
  const ok = req.headers['accept-encoding'] || '';
  if (f.text && /\bbr\b/.test(ok)) {
    f.br ||= brotliCompressSync(f.body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } });
    [body, head['content-encoding']] = [f.br, 'br'];
  } else if (f.text && /\bgzip\b/.test(ok)) {
    f.gz ||= gzipSync(f.body);
    [body, head['content-encoding']] = [f.gz, 'gzip'];
  }
  // Safari asks for sounds and films in parts, from the start or counted back from the end
  const m = !head['content-encoding'] && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    const last = body.length - 1;
    const a = m[1] ? +m[1] : Math.max(0, body.length - +m[2]);
    const b = m[1] && m[2] ? Math.min(+m[2], last) : last;
    if (a > b) {
      res.writeHead(416, { ...head, 'content-range': `bytes */${body.length}` });
      return (res.end(), true);
    }
    res.writeHead(206, { ...head, 'content-range': `bytes ${a}-${b}/${body.length}`, 'content-length': b - a + 1 });
    return (res.end(req.method === 'HEAD' ? undefined : body.subarray(a, b + 1)), true);
  }
  res.writeHead(200, { ...head, 'accept-ranges': 'bytes', 'content-length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
