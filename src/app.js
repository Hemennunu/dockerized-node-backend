const crypto = require("crypto");
const os = require("os");
const express = require("express");

function isValidApiKey(providedKey, expectedKey) {
  if (typeof providedKey !== "string" || !expectedKey) {
    return false;
  }

  const providedBuffer = Buffer.from(providedKey, "utf8");
  const expectedBuffer = Buffer.from(expectedKey, "utf8");

  if (providedBuffer.byteLength !== expectedBuffer.byteLength) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuffer, expectedBuffer);
}

function writeLog(stream, logLevel, entry) {
  if (logLevel === "silent") {
    return;
  }
  stream.write(`${JSON.stringify({ timestamp: new Date().toISOString(), ...entry })}\n`);
}

function createApp(config, options = {}) {
  const isReady = typeof options.isReady === "function" ? options.isReady : () => true;
  const app = express();

  app.disable("x-powered-by");

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", "default-src 'none'");
    next();
  });

  app.use((req, res, next) => {
    const startTime = process.hrtime.bigint();
    res.on("finish", () => {
      const durationMs = Number(process.hrtime.bigint() - startTime) / 1e6;
      writeLog(process.stdout, config.logLevel, {
        level: "info",
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2))
      });
    });
    next();
  });

  app.use(express.json({ limit: "100kb" }));

  app.get("/", (_req, res) => {
    res.json({
      service: config.serviceName,
      version: config.appVersion,
      message: "Dockerized Node.js API is running",
      endpoints: ["/health", "/ready", "/api/info", "/api/protected"]
    });
  });

  app.get("/health", (_req, res) => {
    res.status(200).json({
      status: "healthy",
      service: config.serviceName,
      version: config.appVersion,
      environment: config.nodeEnv,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString()
    });
  });

  app.get("/ready", (_req, res) => {
    const timestamp = new Date().toISOString();
    if (!isReady()) {
      return res.status(503).json({
        status: "not_ready",
        reason: "shutting_down",
        service: config.serviceName,
        timestamp
      });
    }

    return res.status(200).json({
      status: "ready",
      service: config.serviceName,
      timestamp
    });
  });

  app.get("/api/info", (_req, res) => {
    res.json({
      name: config.serviceName,
      version: config.appVersion,
      runtime: "Node.js",
      nodeVersion: process.version,
      environment: config.nodeEnv,
      hostname: os.hostname(),
      containerized: true,
      secretConfigured: Boolean(config.apiKey),
      purpose: "Demonstrate a small REST API packaged with Docker and Kubernetes"
    });
  });

  app.get("/api/protected", (req, res) => {
    if (!config.apiKey) {
      return res.status(503).json({
        error: "API key authentication is not configured"
      });
    }

    const providedKey = req.get("x-api-key");
    if (!isValidApiKey(providedKey, config.apiKey)) {
      return res.status(401).json({
        error: "Unauthorized: invalid or missing x-api-key header"
      });
    }

    return res.status(200).json({
      status: "authorized",
      service: config.serviceName,
      message: "Successfully authenticated using configured API key"
    });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  app.use((err, req, res, _next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
      return res.status(400).json({ error: "Invalid JSON payload" });
    }

    const statusCode =
      Number.isInteger(err.status) && err.status >= 400 && err.status < 600
        ? err.status
        : 500;

    writeLog(process.stderr, config.logLevel, {
      level: "error",
      method: req.method,
      path: req.originalUrl,
      statusCode,
      message: err.message
    });

    return res.status(statusCode).json({
      error: statusCode >= 500 ? "Internal server error" : err.message
    });
  });

  return app;
}

module.exports = { createApp };
