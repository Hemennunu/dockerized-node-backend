const { version: packageVersion } = require("../package.json");

function parsePositiveInt(value, defaultValue, name, { max = Number.MAX_SAFE_INTEGER } = {}) {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }

  const trimmed = String(value).trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid ${name} "${value}": must be an integer between 1 and ${max}`);
  }

  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    throw new Error(`Invalid ${name} "${value}": must be an integer between 1 and ${max}`);
  }

  return parsed;
}

function loadConfig(env = process.env) {
  const port = parsePositiveInt(env.PORT, 3000, "PORT", { max: 65535 });
  const shutdownTimeoutMs = parsePositiveInt(
    env.SHUTDOWN_TIMEOUT_MS,
    10000,
    "SHUTDOWN_TIMEOUT_MS"
  );

  return Object.freeze({
    port,
    shutdownTimeoutMs,
    serviceName: (env.SERVICE_NAME || "dockerized-node-backend").trim() || "dockerized-node-backend",
    nodeEnv: (env.NODE_ENV || "development").trim() || "development",
    appVersion: (env.APP_VERSION || packageVersion || "1.0.0").trim() || "1.0.0",
    logLevel: (env.LOG_LEVEL || "info").trim().toLowerCase() || "info",
    apiKey: (env.API_KEY || "").trim()
  });
}

module.exports = { loadConfig };
