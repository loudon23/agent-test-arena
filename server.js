const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

// In-memory store for short-lived challenge tokens
const activeTokens = new Map();

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1024 * 64) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, urlPath) {
  const safePath = urlPath === '/' ? '/index.html' : urlPath;
  const resolved = path.normalize(path.join(PUBLIC_DIR, safePath));

  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Internal Server Error');
      }
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      service: 'agent-test-arena',
      timestamp: new Date().toISOString(),
    });
  }

  // Issues a random challenge token after a short delay to test agent async waiting
  if (req.method === 'GET' && pathname === '/api/token') {
    const code = 'AGY-' + crypto.randomBytes(2).toString('hex').toUpperCase();
    const id = crypto.randomUUID();
    activeTokens.set(id, { code, createdAt: Date.now() });

    // Clean up tokens older than 10 minutes
    for (const [key, val] of activeTokens.entries()) {
      if (Date.now() - val.createdAt > 10 * 60 * 1000) {
        activeTokens.delete(key);
      }
    }

    setTimeout(() => {
      sendJson(res, 200, { tokenId: id, code });
    }, 900);
    return;
  }

  if (req.method === 'POST' && pathname === '/api/verify-token') {
    try {
      const body = await readJsonBody(req);
      const record = activeTokens.get(body.tokenId);
      const valid = Boolean(record && record.code === String(body.code || '').trim().toUpperCase());
      if (valid) {
        activeTokens.delete(body.tokenId);
      }
      return sendJson(res, 200, { valid });
    } catch (err) {
      return sendJson(res, 400, { valid: false, error: err.message });
    }
  }

  if (req.method === 'POST' && pathname === '/api/submit-report') {
    try {
      const body = await readJsonBody(req);
      return sendJson(res, 200, {
        verified: true,
        receiptId: 'RCP-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
        receivedAt: new Date().toISOString(),
        completedCount: Number(body.completedCount) || 0,
        elapsedMs: Number(body.elapsedMs) || 0,
      });
    } catch (err) {
      return sendJson(res, 400, { verified: false, error: err.message });
    }
  }

  if (req.method === 'GET') {
    return serveStatic(req, res, pathname);
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method Not Allowed');
});

server.listen(PORT, () => {
  console.log(`Agent Test Arena listening on http://localhost:${PORT}`);
});
