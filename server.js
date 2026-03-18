/**
 * Local static server for www.withdiode.com offline archive
 * Serves the Next.js app from the saved static files.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const ROOT = path.join(__dirname, 'www.withdiode.com');
const PORT = 3000;

// MIME type map
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif':  'image/gif',
  '.ico':  'image/x-icon',
  '.svg':  'image/svg+xml',
  '.glb':  'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.woff': 'font/woff',
  '.woff2':'font/woff2',
  '.ttf':  'font/ttf',
  '.otf':  'font/otf',
  '.wasm': 'application/wasm',
  '.txt':  'text/plain',
  '.map':  'application/json',
};

// 1x1 transparent GIF placeholder for missing images
const PLACEHOLDER_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

function getMime(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME[ext] || 'application/octet-stream';
}

function sendFile(res, filePath, extraHeaders) {
  try {
    const stat = fs.statSync(filePath);
    const mime = getMime(filePath);
    const ext = path.extname(filePath).toLowerCase();
    // Don't cache JS so patched files are always served fresh
    const cacheControl = ext === '.js' ? 'no-store' : 'public, max-age=3600';
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stat.size,
      'Cache-Control': cacheControl,
      'Access-Control-Allow-Origin': '*',
      ...(extraHeaders || {}),
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (e) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('404 Not Found: ' + filePath);
  }
}

function sendJson(res, data, status) {
  const body = JSON.stringify(data);
  res.writeHead(status || 200, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  // Always allow CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': '*',
    });
    return res.end();
  }

  const parsed = url.parse(req.url, true);
  let pathname = decodeURIComponent(parsed.pathname);

  console.log(`${req.method} ${pathname}`);

  // ── Stub external API calls ────────────────────────────────────────────────

  // Supabase REST calls → return empty arrays / null user
  if (pathname.startsWith('/rest/v1/') || req.headers.host?.includes('supabase')) {
    return sendJson(res, [], 200);
  }

  // Auth user endpoint → not signed in
  if (pathname === '/api/auth/user') {
    return sendJson(res, { user: null, accessToken: null });
  }

  // Analytics / tracking → silent 200
  if (pathname.startsWith('/v1/') || pathname.startsWith('/api/segment') ||
      pathname.startsWith('/vitals') || pathname.includes('fathom')) {
    res.writeHead(200, { 'Access-Control-Allow-Origin': '*' });
    return res.end('{}');
  }

  // ── Next.js image optimization ─────────────────────────────────────────────
  // /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Farduino-uno.ffb6cf00.png&w=...
  if (pathname === '/_next/image') {
    const imageUrl = parsed.query.url || '';
    // Decode the URL and try to serve the original file from the local tree
    let decodedPath = decodeURIComponent(imageUrl);   // e.g. /_next/static/media/arduino-uno.ffb6cf00.png
    let localPath = path.join(ROOT, decodedPath.replace(/\//g, path.sep));
    if (fs.existsSync(localPath)) {
      return sendFile(res, localPath);
    }
    // Fall back: check saved binary images in _next/ (image-*.html files are WebP)
    // We don't have a URL→filename map so just return the placeholder
    res.writeHead(200, {
      'Content-Type': 'image/gif',
      'Content-Length': PLACEHOLDER_GIF.length,
      'Access-Control-Allow-Origin': '*',
    });
    return res.end(PLACEHOLDER_GIF);
  }

  // ── Draco decoder files (served locally from www.gstatic.com archive) ───────
  if (pathname.startsWith('/draco/')) {
    const DRACO_DIR = path.join(__dirname, 'www.gstatic.com', 'draco', 'versioned', 'decoders', '1.4.3');
    const dracoFile = path.join(DRACO_DIR, path.basename(pathname));
    if (fs.existsSync(dracoFile)) {
      return sendFile(res, dracoFile);
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('404 Draco file not found: ' + pathname);
  }

  // ── Static file serving ────────────────────────────────────────────────────

  // Clean up path
  if (pathname === '/') pathname = '/index.html';

  // Try the path literally first
  let localPath = path.join(ROOT, pathname.replace(/\//g, path.sep));

  // If no file extension and not found, try adding .html (Next.js pages)
  if (!path.extname(localPath) && !fs.existsSync(localPath)) {
    const withHtml = localPath + '.html';
    if (fs.existsSync(withHtml)) {
      localPath = withHtml;
    } else {
      // Try as a directory index
      const indexHtml = path.join(localPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        localPath = indexHtml;
      }
    }
  }

  if (fs.existsSync(localPath) && fs.statSync(localPath).isFile()) {
    return sendFile(res, localPath);
  }

  // 404
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end(`404 Not Found\nLooked for: ${localPath}`);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('\n────────────────────────────────────────────────────');
  console.log(` Diode local server running at:`);
  console.log(` http://localhost:${PORT}/projects/94de4230-b6b7-44a5-a40d-4d7d8f682c8b`);
  console.log('────────────────────────────────────────────────────\n');
});
