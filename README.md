# Dockerized Node.js Backend

A small REST API packaged as a Docker image and run with Docker Compose. This is a beginner-friendly portfolio project demonstrating containerization, service configuration, port mapping, and a health check.

## Requirements

- Docker Engine
- Docker Compose plugin

## Run

```bash
docker compose up --build -d
```

Check the service:

```bash
docker compose ps
docker compose logs -f api
```

## Test endpoints

- `http://localhost:3000/` — service overview
- `http://localhost:3000/health` — health endpoint
- `http://localhost:3000/api/info` — API metadata

Example:

```bash
curl http://localhost:3000/health
```

Stop the service:

```bash
docker compose down
```

## What this project demonstrates

- Building a Node.js REST API with Express
- Writing a Dockerfile to package an application
- Running a service with Docker Compose
- Mapping a container port to the host
- Configuring a service through environment variables
- Defining a container health check
- Running the container as a non-root user

## Next improvements

- Add automated tests
- Add request validation
- Add a database service
- Deploy to a Kubernetes development cluster

## Author

Nuhamin Arega
