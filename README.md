# Knowledge Hub

REST API for the Knowledge Hub platform (Nest.js, in-memory storage for this assignment).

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
