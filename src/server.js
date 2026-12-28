const { loadConfig } = require("./config");
const { createApp } = require("./app");

const config = loadConfig();
let ready = true;
let shuttingDown = false;

function log(stream, level, message, details = {}) {
  if (config.logLevel === "silent") {
    return;
  }
  stream.write(
    `${JSON.stringify({ timestamp: new Date().toISOString(), level, service: config.serviceName, message, ...details })}\n`
  );
}

const app = createApp(config, { isReady: () => ready });

const server = app.listen(config.port, "0.0.0.0", () => {
  log(process.stdout, "info", "Server started", {
    port: config.port,
    environment: config.nodeEnv,
    version: config.appVersion
  });
});

function shutdown(signal, exitCode = 0) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  ready = false;

  log(process.stdout, "info", "Graceful shutdown initiated", { signal });

  const forceExitTimer = setTimeout(() => {
    log(process.stderr, "error", "Forced shutdown after timeout elapsed", {
      timeoutMs: config.shutdownTimeoutMs
    });
    process.exit(1);
  }, config.shutdownTimeoutMs);
  forceExitTimer.unref();

  server.close((err) => {
    clearTimeout(forceExitTimer);
    if (err) {
      log(process.stderr, "error", "Error while closing server", { error: err.message });
      process.exit(1);
    }
    log(process.stdout, "info", "Server closed cleanly");
    process.exit(exitCode);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM", 0));
process.on("SIGINT", () => shutdown("SIGINT", 0));

process.on("uncaughtException", (err) => {
  log(process.stderr, "error", "Uncaught exception", { error: err.message });
  shutdown("uncaughtException", 1);
});

process.on("unhandledRejection", (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  log(process.stderr, "error", "Unhandled promise rejection", { error: message });
  shutdown("unhandledRejection", 1);
});
