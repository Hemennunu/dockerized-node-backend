# Dockerized Node.js Backend (Kubernetes Ready)

A beginner-friendly, production-minded Node.js REST API upgraded from a Docker Compose setup into a Kubernetes deployment project. It keeps the application minimal (Express as the only runtime dependency) while demonstrating core cloud-native practices: hardened containers, externalized configuration, secret handling, health/readiness probes, graceful shutdown, and Kubernetes orchestration.

## Architecture

```mermaid
flowchart LR
  Client["Client / curl"] -->|"port-forward :8080 -> :80"| Service["Service: node-backend\n(ClusterIP :80 -> :3000)"]
  subgraph NS["Namespace: node-backend"]
    Service --> Pod1["Pod 1: api\n(node:22-alpine, non-root)"]
    Service --> Pod2["Pod 2: api\n(node:22-alpine, non-root)"]
    CM["ConfigMap:\nnode-backend-config"] -.->|"envFrom"| Pod1
    CM -.->|"envFrom"| Pod2
    Sec["Secret:\nnode-backend-secret"] -.->|"envFrom (optional)"| Pod1
    Sec -.->|"envFrom (optional)"| Pod2
  end
```

## Project Structure

```text
dockerized-node-backend/
├── src/
│   ├── config.js            # Environment variable parsing & validation
│   ├── app.js               # Express app, routes, security headers, logging & error handling
│   └── server.js            # HTTP server entrypoint & SIGTERM/SIGINT graceful shutdown
├── test/
│   └── app.test.js          # Built-in node:test suite (zero extra dependencies)
├── k8s/
│   ├── namespace.yaml       # Dedicated node-backend namespace
│   ├── configmap.yaml       # Non-sensitive runtime configuration
│   ├── secret.example.yaml  # Placeholder Secret template (never commit real secrets)
│   ├── deployment.yaml      # 2-replica Deployment with probes, limits & securityContext
│   └── service.yaml         # ClusterIP Service exposing port 80 -> container port 3000
├── Dockerfile               # Lightweight node:22-alpine image, non-root user, PID 1 Node
├── compose.yaml             # Hardened local Docker Compose setup
├── .dockerignore
├── .env.example
├── .gitignore
├── package.json
└── package-lock.json
```

## API Endpoints

| Method | Path | Purpose | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Service overview and available endpoints | `200` |
| `GET` | `/health` | Liveness probe: uptime, version, environment, timestamp | `200` |
| `GET` | `/ready` | Readiness probe: flips to `503` during graceful shutdown | `200`, `503` |
| `GET` | `/api/info` | Runtime metadata (`hostname` identifies the serving Pod, `secretConfigured` boolean) | `200` |
| `GET` | `/api/protected` | Demonstrates reading a Secret via `x-api-key` using timing-safe comparison | `200`, `401`, `503` |

Unknown routes return JSON `404`, and malformed JSON payloads return JSON `400`.

## Environment Variables

| Variable | Default | Required | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | `3000` | No | TCP port the server listens on (`1`-`65535`) |
| `NODE_ENV` | `development` | No | Runtime environment (`production` in Docker/K8s) |
| `SERVICE_NAME` | `dockerized-node-backend` | No | Name reported in API responses and logs |
| `APP_VERSION` | `1.0.0` | No | Version reported by `/`, `/health`, and `/api/info` |
| `LOG_LEVEL` | `info` | No | Set to `silent` to suppress structured JSON request logs |
| `SHUTDOWN_TIMEOUT_MS` | `10000` | No | Grace period before forcing exit on shutdown |
| `API_KEY` | `""` | No | Secret key for `/api/protected` (returns `503` if unset) |

## Run Locally

Requires Node.js `>=20` (tested on Node `22`).

```bash
npm install
npm test
npm start
```

Test the endpoints:

```bash
curl http://localhost:3000/
curl http://localhost:3000/health
curl http://localhost:3000/ready
curl http://localhost:3000/api/info
```

## Run with Docker & Docker Compose

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f api
```

Stop and remove containers:

```bash
docker compose down
```

To build the image directly (also used for local Kubernetes deployments):

```bash
docker build -t dockerized-node-backend:1.0.0 .
```

## Deploy to Kubernetes

### Prerequisites

- `kubectl` configured against a local cluster (Docker Desktop Kubernetes, `kind`, or `minikube`).
- The image `dockerized-node-backend:1.0.0` built locally and available to the cluster:
  - **Docker Desktop:** `docker build -t dockerized-node-backend:1.0.0 .` (shared automatically with the cluster).
  - **kind:** `kind load docker-image dockerized-node-backend:1.0.0`
  - **minikube:** `minikube image load dockerized-node-backend:1.0.0`

### 1. Apply the manifests

> **Note:** `k8s/secret.example.yaml` contains a placeholder value for learning/testing only. For real credentials, never commit them—either copy it to `k8s/secret.yaml` (gitignored) or create the Secret directly with `kubectl create secret generic`.

```bash
# Apply namespace first, or apply the whole directory (includes example secret)
kubectl apply -f k8s/
```

Or create the Secret imperatively instead of applying the example file:

```bash
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml
kubectl create secret generic node-backend-secret \
  --namespace node-backend \
  --from-literal=API_KEY="your-local-api-key"
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
```

### 2. Verify rollout, pods, and probes

```bash
kubectl rollout status deployment/node-backend -n node-backend
kubectl get all -n node-backend
kubectl describe pod -n node-backend -l app.kubernetes.io/name=node-backend
kubectl logs -n node-backend -l app.kubernetes.io/name=node-backend --tail=20
```

### 3. Access the Service and test load balancing

Because the Service type is `ClusterIP`, forward a local port to it:

```bash
kubectl port-forward -n node-backend service/node-backend 8080:80
```

In a second terminal:

```bash
curl http://localhost:8080/health
curl http://localhost:8080/ready
# Notice the hostname changes as requests are routed across the 2 Pods
curl http://localhost:8080/api/info
# Replace with the API_KEY value you configured
curl -H "x-api-key: REPLACE_WITH_YOUR_API_KEY" http://localhost:8080/api/protected
```

### 4. Dry-run manifests (requires cluster connectivity)

```bash
kubectl apply --dry-run=client -f k8s/
```

### 5. Clean up

```bash
kubectl delete namespace node-backend
```

## Cloud-Native Concepts Demonstrated

- **Lightweight, hardened container image:** `node:22-alpine`, reproducible `npm ci --omit=dev`, non-root `USER node`, `readOnlyRootFilesystem`, dropped Linux capabilities, `RuntimeDefault` seccomp profile.
- **PID 1 signal handling & zero-downtime rollouts:** `CMD ["node", "src/server.js"]` receives `SIGTERM` directly, flips `/ready` to `503` so Kubernetes stops routing traffic, drains in-flight requests, and pairs with `RollingUpdate` (`maxUnavailable: 0`).
- **Separation of config & secrets:** Non-sensitive config in `ConfigMap`, sensitive values in `Secret` (with safe placeholder example and gitignored `k8s/secret.yaml`), timing-safe secret validation.
- **Health vs. readiness probes:** `/health` for `livenessProbe` and `/ready` for `readinessProbe`.
- **Observability & testing:** Structured JSON logs to `stdout`/`stderr` and automated tests using Node's built-in test runner (`node --test`).
- **Resource governance:** Explicit CPU and memory `requests`/`limits` and dedicated `Namespace`.

## Author

Nuhamin Arega
