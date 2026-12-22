/**
 * scripts/serve-test-fixture.mjs
 * Lightweight zero-dependency static file server for Playwright browser tests.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const port = Number(process.env.PORT || 4173);
const dir = path.resolve(process.argv[2] || 'tests/fixtures/webawesome-book/_build/html');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

const rootDir = fs.realpathSync(dir);
const rootPrefix = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;

function resolveContainedPath(rawUrl) {
  let reqPath;
  try {
    reqPath = decodeURIComponent((rawUrl || '/').split('?')[0]);
  } catch {
    return { status: 400 };
  }
  if (reqPath.includes('\0')) {
    return { status: 400 };
  }
  const relative = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const candidate = path.resolve(rootDir, relative);
  if (candidate !== rootDir && !candidate.startsWith(rootPrefix)) {
    return { status: 403 };
  }
  let realPath;
  try {
    realPath = fs.realpathSync(candidate);
  } catch {
    return { status: 404 };
  }
  if (realPath !== rootDir && !realPath.startsWith(rootPrefix)) {
    return { status: 403 };
  }
  let stat = fs.statSync(realPath);
  if (stat.isDirectory()) {
    const indexCandidate = path.resolve(realPath, 'index.html');
    if (!indexCandidate.startsWith(rootPrefix)) {
      return { status: 403 };
    }
    try {
      realPath = fs.realpathSync(indexCandidate);
    } catch {
      return { status: 404 };
    }
    if (!realPath.startsWith(rootPrefix)) {
      return { status: 403 };
    }
    stat = fs.statSync(realPath);
    if (stat.isDirectory()) {
      return { status: 404 };
    }
  }
  return { status: 200, filePath: realPath };
}

const server = http.createServer((req, res) => {
  const resolved = resolveContainedPath(req.url);
  if (resolved.status !== 200) {
    const messages = { 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found' };
    res.writeHead(resolved.status, { 'Content-Type': 'text/plain' });
    res.end(messages[resolved.status] || 'Error');
    return;
  }

  const { filePath } = resolved;
  let fd;
  let stat;
  try {
    fd = fs.openSync(filePath, 'r');
    stat = fs.fstatSync(fd);
    if (stat.isDirectory()) {
      fs.closeSync(fd);
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }
  } catch {
    if (fd !== undefined) fs.closeSync(fd);
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath);
  const contentType = MIME[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match) {
      fs.closeSync(fd);
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    let start = match[1] ? Number(match[1]) : 0;
    let end = match[2] ? Number(match[2]) : stat.size - 1;
    if (!match[1] && match[2]) {
      start = Math.max(0, stat.size - Number(match[2]));
      end = stat.size - 1;
    }
    if (start >= stat.size || end >= stat.size || start > end) {
      fs.closeSync(fd);
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Content-Length': end - start + 1,
    });
    fs.createReadStream(null, { fd, start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Content-Length': stat.size,
  });
  fs.createReadStream(null, { fd }).pipe(res);
});

server.listen(port, () => {
  console.log(`Serving ${dir} on http://localhost:${port}`);
});
