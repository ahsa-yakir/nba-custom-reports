const http = require('http');
const app = require('../../src/server');
const db = require('../../src/config/database');

/**
 * Starts the Express app on an ephemeral localhost port (0) and returns
 * a lightweight native-fetch request helper plus cleanup function.
 */
async function createTestServer() {
  const server = http.createServer(app);

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(method, path, { body, token, headers = {} } = {}) {
    const reqHeaders = { ...headers };
    if (body !== undefined) {
      reqHeaders['Content-Type'] = 'application/json';
    }
    if (token) {
      reqHeaders.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const contentType = response.headers.get('content-type') || '';
    const parsedBody = contentType.includes('application/json')
      ? await response.json()
      : await response.text();

    return {
      status: response.status,
      ok: response.ok,
      headers: response.headers,
      body: parsedBody
    };
  }

  async function close() {
    await new Promise((resolve) => {
      if (server.listening) {
        server.close(() => resolve());
      } else {
        resolve();
      }
    });

    if (db && db.pool && !db.pool.ended) {
      await db.pool.end();
    }
  }

  return { server, baseUrl, request, close, db };
}

module.exports = { createTestServer };
