# Knowledge Hub

REST API for the Knowledge Hub platform (Nest.js, **PostgreSQL** via **Prisma**).

## Prerequisites

- **Git** — [Download & Install Git](https://git-scm.com/downloads).
- **Node.js** **24.10.0 or newer** (LTS recommended) and **npm** — [Node.js download](https://nodejs.org/en/download/). The course requires the 24.x line; check with `node -v`.

## Downloading

**SSH**:

```bash
git clone git@github.com:Andrey-Yurchuk/nodejs-2026q1-knowledge-hub.git
cd nodejs-2026q1-knowledge-hub
```

**HTTPS**:

```bash
git clone https://github.com/Andrey-Yurchuk/nodejs-2026q1-knowledge-hub.git
cd nodejs-2026q1-knowledge-hub
```

## Environment variables

1. Copy `.env.example` to `.env` (same folder as `package.json`). Example:

   ```bash
   cp .env.example .env
   ```

2. By default, **`PORT=4000`** is used. The app and the automated tests expect the same port unless you override `PORT` in `.env` (tests load `dotenv` and connect to `localhost` + `PORT`).

3. Do **not** commit `.env` (it is listed in `.gitignore`). Commit only `.env.example` without secrets.

4. **`DATABASE_URL`** — connection string for Prisma (see `.env.example`). Use host **`localhost`** when the API runs on your machine and PostgreSQL is exposed on a host port; use host **`db`** when the API runs inside Docker Compose.

## Database (Prisma)

1. Ensure PostgreSQL is running (for example `docker compose up -d db`).
2. Apply migrations: `npx prisma migrate deploy` (or `npx prisma migrate dev` while developing).
3. Optional sample data: `npx prisma db seed`.

## Installing dependencies

```bash
npm install
```

## Running the application

```bash
npm start
```

The server listens on **`http://localhost:<PORT>`** (default **4000**).

After startup, open the OpenAPI (Swagger) UI in a browser:

- **http://localhost:4000/doc/**

More about OpenAPI: [swagger.io](https://swagger.io/).

## Using the API

- Send **`Accept: application/json`** for JSON APIs (as in the bundled e2e tests).
- Explore and try requests from **`/doc`** (Swagger UI).

## Testing

End-to-end tests use **Supertest** against a **running** server on the configured port.

1. **Terminal 1** — start the app:

   ```bash
   npm start
   ```

2. **Terminal 2** — run Jest:

   ```bash
   npm run test
   ```

### Other test scripts

Run only one suite (example):

```bash
npm run test -- test/users.e2e.spec.ts
```

With authorization (requires auth implementation; not part of the first assignment’s default run):

```bash
npm run test:auth
npm run test:auth -- test/users.e2e.spec.ts
```

Refresh token tests:

```bash
npm run test:refresh
```

RBAC tests:

```bash
npm run test:rbac
```

### Lint and format

```bash
npm run lint
npm run format
```

### Debugging in VS Code

Press <kbd>F5</kbd> to debug. See [VS Code debugging](https://code.visualstudio.com/docs/editor/debugging).

## Build (production output)

```bash
npm run build
npm run start:prod
```

## Docker (Docker Compose)

1. Copy `.env.example` to `.env` if you have not already (Compose and the app read database-related variables from it).

2. Build and start the API and PostgreSQL:

   ```bash
   docker-compose up --build
   ```

   If **port 5432** on your machine is already used by another PostgreSQL instance, set **`POSTGRES_PUBLISH_PORT`** in `.env` (for example `5433`) so Compose maps that host port to the database container’s **5432**.

   - API: **http://localhost:4000/** (port **4000** is fixed inside the Compose file for the `app` service).
   - Swagger: **http://localhost:4000/doc/**

3. Optional **Adminer** (same Compose network as PostgreSQL; only with the `debug` profile):

   ```bash
   docker-compose --profile debug up --build
   ```

   Then open **http://localhost:8080/** (override host port with `ADMINER_PORT` in `.env` if needed). Use server **`db`**, user / password / database from your `POSTGRES_*` variables.

### Published image

Docker Hub: [fantomas88/knowledge-hub](https://hub.docker.com/r/fantomas88/knowledge-hub)
