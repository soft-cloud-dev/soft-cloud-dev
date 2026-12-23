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

function sendError(res, status) {
  const messages = { 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found' };
  res.writeHead(status, { 'Content-Type': 'text/plain' });
  res.end(messages[status] || 'Error');
}

const server = http.createServer((req, res) => {
  let reqPath;
  try {
    reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    sendError(res, 400);
    return;
  }
  if (reqPath.includes('\0')) {
    sendError(res, 400);
    return;
  }

  const relative = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const candidate = path.resolve(rootDir, relative);
  if (!candidate.startsWith(rootPrefix)) {
    sendError(res, 403);
    return;
  }

  let filePath;
  try {
    filePath = fs.realpathSync(candidate);
  } catch {
    sendError(res, 404);
    return;
  }
  if (!filePath.startsWith(rootPrefix)) {
    sendError(res, 403);
    return;
  }

  let fd;
  let stat;
  try {
    fd = fs.openSync(filePath, 'r');
    stat = fs.fstatSync(fd);
    if (stat.isDirectory()) {
      fs.closeSync(fd);
      fd = undefined;
      const indexCandidate = path.resolve(filePath, 'index.html');
      if (!indexCandidate.startsWith(rootPrefix)) {
        sendError(res, 403);
        return;
      }
      filePath = fs.realpathSync(indexCandidate);
      if (!filePath.startsWith(rootPrefix)) {
        sendError(res, 403);
        return;
      }
      fd = fs.openSync(filePath, 'r');
      stat = fs.fstatSync(fd);
      if (stat.isDirectory()) {
        fs.closeSync(fd);
        sendError(res, 404);
        return;
      }
    }
  } catch {
    if (fd !== undefined) fs.closeSync(fd);
    sendError(res, 404);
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
    'Cache-Control': 'public, max-age=3600',
    'Content-Length': stat.size,
  });
  fs.createReadStream(null, { fd }).pipe(res);
});

server.listen(port, () => {
  console.log(`Serving ${dir} on http://localhost:${port}`);
});
