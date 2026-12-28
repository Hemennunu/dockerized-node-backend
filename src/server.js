const express = require("express");

const app = express();
const port = Number(process.env.PORT || 3000);
const serviceName = process.env.SERVICE_NAME || "dockerized-node-backend";

app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    service: serviceName,
    message: "Dockerized Node.js API is running",
    endpoints: ["/health", "/api/info"]
  });
});

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "healthy",
    service: serviceName,
    timestamp: new Date().toISOString()
  });
});

app.get("/api/info", (_req, res) => {
  res.json({
    name: serviceName,
    runtime: "Node.js",
    containerized: true,
    purpose: "Demonstrate a small REST API packaged with Docker"
  });
});

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`${serviceName} listening on port ${port}`);
});
