const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { loadConfig } = require("../src/config");
const { createApp } = require("../src/app");

function startTestServer(configOverrides = {}, options = {}) {
  const config = loadConfig({
    LOG_LEVEL: "silent",
    SERVICE_NAME: "test-backend",
    NODE_ENV: "test",
    APP_VERSION: "1.0.0",
    ...configOverrides
  });
  const app = createApp(config, options);

  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`
      });
    });
  });
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe("loadConfig", () => {
  it("throws when PORT is invalid", () => {
    assert.throws(() => loadConfig({ PORT: "not-a-port" }), /Invalid PORT/);
    assert.throws(() => loadConfig({ PORT: "70000" }), /Invalid PORT/);
    assert.throws(() => loadConfig({ PORT: "0" }), /Invalid PORT/);
  });

  it("throws when SHUTDOWN_TIMEOUT_MS is invalid", () => {
    assert.throws(() => loadConfig({ SHUTDOWN_TIMEOUT_MS: "-5" }), /Invalid SHUTDOWN_TIMEOUT_MS/);
  });
});

describe("API endpoints", () => {
  let server;
  let baseUrl;
  let readyState;

  beforeEach(async () => {
    readyState = true;
    const started = await startTestServer(
      { API_KEY: "super-secret-test-key" },
      { isReady: () => readyState }
    );
    server = started.server;
    baseUrl = started.baseUrl;
  });

  afterEach(async () => {
    await closeServer(server);
  });

  it("GET / returns service overview and security headers", async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-powered-by"), null);

    const body = await res.json();
    assert.equal(body.service, "test-backend");
    assert.equal(body.version, "1.0.0");
    assert.equal(body.message, "Dockerized Node.js API is running");
    assert.ok(Array.isArray(body.endpoints));
    assert.ok(body.endpoints.includes("/health"));
    assert.ok(body.endpoints.includes("/ready"));
    assert.ok(body.endpoints.includes("/api/info"));
    assert.ok(body.endpoints.includes("/api/protected"));
  });

  it("GET /health returns 200 with healthy status", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.status, "healthy");
    assert.equal(body.service, "test-backend");
    assert.equal(typeof body.uptimeSeconds, "number");
    assert.equal(typeof body.timestamp, "string");
  });

  it("GET /ready reflects readiness state", async () => {
    const readyRes = await fetch(`${baseUrl}/ready`);
    assert.equal(readyRes.status, 200);
    const readyBody = await readyRes.json();
    assert.equal(readyBody.status, "ready");

    readyState = false;
    const notReadyRes = await fetch(`${baseUrl}/ready`);
    assert.equal(notReadyRes.status, 503);
    const notReadyBody = await notReadyRes.json();
    assert.equal(notReadyBody.status, "not_ready");
    assert.equal(notReadyBody.reason, "shutting_down");
  });

  it("GET /api/info preserves existing fields and does not leak API_KEY", async () => {
    const res = await fetch(`${baseUrl}/api/info`);
    assert.equal(res.status, 200);

    const text = await res.text();
    assert.equal(text.includes("super-secret-test-key"), false);

    const body = JSON.parse(text);
    assert.equal(body.name, "test-backend");
    assert.equal(body.runtime, "Node.js");
    assert.equal(body.containerized, true);
    assert.equal(typeof body.purpose, "string");
    assert.equal(typeof body.hostname, "string");
    assert.equal(body.secretConfigured, true);
  });

  it("GET /api/protected validates x-api-key header", async () => {
    const missingRes = await fetch(`${baseUrl}/api/protected`);
    assert.equal(missingRes.status, 401);

    const wrongRes = await fetch(`${baseUrl}/api/protected`, {
      headers: { "x-api-key": "wrong-key" }
    });
    assert.equal(wrongRes.status, 401);

    const okRes = await fetch(`${baseUrl}/api/protected`, {
      headers: { "x-api-key": "super-secret-test-key" }
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.status, "authorized");
  });

  it("GET /does-not-exist returns 404 JSON", async () => {
    const res = await fetch(`${baseUrl}/does-not-exist`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.deepEqual(body, { error: "Route not found" });
  });

  it("POST / with malformed JSON returns 400 JSON", async () => {
    const res = await fetch(`${baseUrl}/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad json"
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.deepEqual(body, { error: "Invalid JSON payload" });
  });
});

describe("API protected endpoint without secret configured", () => {
  it("returns 503 when API_KEY is unset", async () => {
    const { server, baseUrl } = await startTestServer({ API_KEY: "" });
    try {
      const res = await fetch(`${baseUrl}/api/protected`);
      assert.equal(res.status, 503);
      const body = await res.json();
      assert.equal(body.error, "API key authentication is not configured");
    } finally {
      await closeServer(server);
    }
  });
});
