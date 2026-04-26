/**
 * Wrapper cho Playwright MCP - giải quyết vấn đề "Access is only allowed at localhost"
 *
 * Cách hoạt động:
 *  1. Spawn playwright-mcp lắng nghe nội bộ ở 127.0.0.1:INTERNAL_PORT
 *  2. Tạo HTTP proxy server lắng nghe public ở 0.0.0.0:PORT
 *  3. Khi nhận request từ ngoài, rewrite Host header thành "127.0.0.1:INTERNAL_PORT"
 *     trước khi forward → bypass được security check của Playwright MCP
 *  4. Hỗ trợ cả request thường lẫn SSE streaming (giữ kết nối lâu)
 */

const http = require('http');
const { spawn } = require('child_process');

const PUBLIC_PORT   = parseInt(process.env.PORT || '10000', 10);
const INTERNAL_PORT = parseInt(process.env.INTERNAL_PORT || '8931', 10);
const INTERNAL_HOST = '127.0.0.1';

console.log(`[wrapper] Khởi động Playwright MCP tại ${INTERNAL_HOST}:${INTERNAL_PORT}...`);

// 1. Spawn Playwright MCP nội bộ
const mcp = spawn('npx', [
  '@playwright/mcp@latest',
  '--port', String(INTERNAL_PORT),
  '--host', INTERNAL_HOST,
  '--headless',
  '--no-sandbox',
], {
  stdio: 'inherit',
  env: { ...process.env },
});

mcp.on('exit', (code) => {
  console.log(`[wrapper] Playwright MCP exit với code ${code}`);
  process.exit(code || 1);
});

mcp.on('error', (err) => {
  console.error('[wrapper] Lỗi khi spawn Playwright MCP:', err);
  process.exit(1);
});

// 2. Đợi Playwright MCP sẵn sàng
async function waitForMcp() {
  for (let i = 0; i < 60; i++) {
    const ready = await new Promise((resolve) => {
      const req = http.request({
        hostname: INTERNAL_HOST,
        port: INTERNAL_PORT,
        path: '/sse',
        method: 'GET',
        timeout: 1000,
        headers: { host: `${INTERNAL_HOST}:${INTERNAL_PORT}` },
      }, (res) => {
        res.destroy();
        resolve(true);
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => { req.destroy(); resolve(false); });
      req.end();
    });
    if (ready) return;
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error('Playwright MCP không khởi động được sau 60 giây');
}

// 3. Tạo proxy server
function startProxy() {
  const server = http.createServer((req, res) => {
    const headers = { ...req.headers };
    // QUAN TRỌNG: rewrite Host header để bypass localhost-only check
    headers.host = `${INTERNAL_HOST}:${INTERNAL_PORT}`;

    const options = {
      hostname: INTERNAL_HOST,
      port: INTERNAL_PORT,
      path: req.url,
      method: req.method,
      headers,
    };

    const proxyReq = http.request(options, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
      console.error('[wrapper] Proxy error:', err.message);
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain' });
        res.end('Bad gateway: ' + err.message);
      } else {
        res.end();
      }
    });

    // Cleanup khi client disconnect (quan trọng cho SSE)
    req.on('close', () => {
      proxyReq.destroy();
    });

    req.pipe(proxyReq);
  });

  // Hỗ trợ WebSocket upgrade nếu có
  server.on('upgrade', (req, socket, head) => {
    const headers = { ...req.headers };
    headers.host = `${INTERNAL_HOST}:${INTERNAL_PORT}`;

    const proxyReq = http.request({
      hostname: INTERNAL_HOST,
      port: INTERNAL_PORT,
      path: req.url,
      method: req.method,
      headers,
    });

    proxyReq.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r\n` +
        Object.entries(proxyRes.headers)
          .map(([k, v]) => `${k}: ${v}`).join('\r\n') +
        `\r\n\r\n`
      );
      proxySocket.pipe(socket);
      socket.pipe(proxySocket);
    });

    proxyReq.on('error', () => socket.destroy());
    proxyReq.end();
  });

  // Tăng timeout cho SSE (giữ kết nối lâu)
  server.timeout = 0;
  server.keepAliveTimeout = 86400000; // 24h
  server.headersTimeout = 86400000 + 5000;

  server.listen(PUBLIC_PORT, '0.0.0.0', () => {
    console.log(`[wrapper] Proxy listening on 0.0.0.0:${PUBLIC_PORT} -> ${INTERNAL_HOST}:${INTERNAL_PORT}`);
    console.log(`[wrapper] Public endpoint sẵn sàng nhận request từ Internet`);
  });
}

waitForMcp()
  .then(() => {
    console.log('[wrapper] Playwright MCP đã sẵn sàng, khởi động proxy...');
    startProxy();
  })
  .catch((err) => {
    console.error('[wrapper] Khởi động thất bại:', err.message);
    process.exit(1);
  });

// Xử lý tắt sạch
process.on('SIGTERM', () => {
  console.log('[wrapper] Nhận SIGTERM, đang tắt...');
  mcp.kill('SIGTERM');
  setTimeout(() => process.exit(0), 5000);
});
process.on('SIGINT', () => {
  console.log('[wrapper] Nhận SIGINT, đang tắt...');
  mcp.kill('SIGINT');
  setTimeout(() => process.exit(0), 5000);
});
