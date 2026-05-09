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

## Google Gemini AI

AI routes live under **`/ai`** ([Gemini REST](https://ai.google.dev/)). They expect a JWT like the rest of the protected API. Use Swagger **`/doc`** and the **Authorize** dialog (paste **`accessToken`** from **`POST /auth/login`** only; Swagger sends `Bearer`).

### API key

1. In [Google AI Studio](https://aistudio.google.com/) sign in → **Get API key** → create/copy a key.  
2. Put it in **`.env`** next to **`package.json`** as **`GEMINI_API_KEY=<your key>`**. Do **not** commit **`.env`**; placeholders stay in **`.env.example`**.

### Model

Default **`GEMINI_MODEL`**: **`gemini-2.5-flash`** (**`.env.example`** and app fallback). For RAG embeddings use **`GEMINI_EMBEDDING_MODEL`** (default **`gemini-embedding-001`** in **`.env.example`**; the API uses **`output_dimensionality` 768** to match the Qdrant collection size).

### RAG vector ids (`RAG_CHUNK_POINT_NAMESPACE`)

Qdrant point ids for each article chunk are **UUID v5** values built from the article id, chunk index, and the **namespace UUID** in **`RAG_CHUNK_POINT_NAMESPACE`**. This variable is **required** in **`.env`**: copy the line from **`.env.example`** and replace the **`<00000000-0000-0000-0000-000000000000>`** placeholder with a **valid UUID** (unless you intentionally change indexing). It must be a **valid UUID**; the app validates it at startup. Changing it changes all derived point ids, so do **not** change it for an existing collection unless you plan a **full reindex** or use a **new** **`RAG_VECTOR_COLLECTION`**.

### Setup after clone (AI-related `.env`)

After **`cp .env.example .env`**, fill at least **`GEMINI_API_KEY`**. Names and defaults include **`GEMINI_API_BASE_URL`**, **`GEMINI_MODEL`** (this repo defaults to **`gemini-2.5-flash`**), **`GEMINI_EMBEDDING_MODEL`**, **`AI_RATE_LIMIT_RPM`**, **`AI_CACHE_TTL_SEC`**, and **`RAG_*`** for the RAG layer (including **`RAG_CHUNK_POINT_NAMESPACE`** — see the previous subsection). Configure DB (`DATABASE_URL`) as elsewhere in this README; for **`RAG_VECTOR_DB_URL`**, use **`http://vectordb:6333`** when the Nest app runs inside Compose, or **`http://localhost:<QDRANT_PUBLISH_PORT>`** when the app runs on the host and Qdrant is published from Docker.

Run the stack (e.g. **`npm install`**, Postgres + **`npm run start:dev`** or **`docker compose up --build`**). Open **`http://localhost:4000/doc/`**, authorize, then invoke **`POST /ai/articles/{articleId}/summarize`** (etc.) — use an **`articleId`** from **`GET /article`**.

Example **`curl`** for summarize:

```bash
curl -sS -X POST "http://localhost:4000/ai/articles/$ARTICLE_ID/summarize" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{"maxLength":"short"}'
```

### Known limitations

**Gemini (all `/ai` routes):** **Free-tier quotas** and **latency** depend on Google. **Regional availability** follows Google’s terms. Summarize/translate **cache** and in-process **usage** metrics reset when the Node process restarts.

**RAG (`/ai/rag`):** Chat history is **in-memory** only (limit **`RAG_CONVERSATION_MAX_MESSAGES`**); a process restart clears it. **Indexing time** grows with the number of articles and chunks. Changing **`GEMINI_EMBEDDING_MODEL`**, **`RAG_CHUNK_POINT_NAMESPACE`**, or vector size may require a **full reindex** and/or a new **`RAG_VECTOR_COLLECTION`**. When the API runs **inside Docker Compose**, set **`RAG_VECTOR_DB_URL=http://vectordb:6333`** in **`.env`** (inside the container, **`localhost`** is not the host machine).

## RAG runbook (after clone)

This matches the course RAG assignment: **Gemini** (generate + embeddings) + **Qdrant** in the same Compose file as the app.

1. **`.env`** — copy from **`.env.example`**, set **`GEMINI_API_KEY`**, a real UUID for **`RAG_CHUNK_POINT_NAMESPACE`**, and (for Compose) **`RAG_VECTOR_DB_URL=http://vectordb:6333`**. Adjust **`DATABASE_URL`** for host vs container as in [Environment variables](#environment-variables).

2. **Start stack** — [Docker (Docker Compose)](#docker-docker-compose): `docker-compose up --build`.

3. **Database** — with containers up, for example:

   ```bash
   docker-compose exec app npx prisma migrate deploy
   docker-compose exec app npx prisma db seed
   ```

4. **JWT** — `POST /auth/login` (after seed, e.g. **`seed_admin`** / **`seed_admin_pass`** from **`prisma/seed.ts`**). Copy **`accessToken`**, use **Authorize** in Swagger, or export **`ACCESS_TOKEN`** for **`curl`**.

5. **Build index** then **try RAG** (Swagger tag **`ai-rag`** or **`curl`**):

   ```bash
   curl -sS -X POST "http://localhost:4000/ai/rag/index" \
     -H "Authorization: Bearer $ACCESS_TOKEN" -H "Content-Type: application/json" \
     -H "Accept: application/json" -d '{"onlyPublished":true}'

   curl -sS -X POST "http://localhost:4000/ai/rag/search" \
     -H "Authorization: Bearer $ACCESS_TOKEN" -H "Content-Type: application/json" \
     -H "Accept: application/json" -d '{"query":"Nest","limit":5}'

   curl -sS -X POST "http://localhost:4000/ai/rag/chat" \
     -H "Authorization: Bearer $ACCESS_TOKEN" -H "Content-Type: application/json" \
     -H "Accept: application/json" \
     -d '{"question":"What does the knowledge base say about Nest?"}'
   ```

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

2. Build and start the **API**, **PostgreSQL**, and **Qdrant** (service **`vectordb`**, image **qdrant/qdrant**):

   ```bash
   docker-compose up --build
   ```

   Compose gives Qdrant a **persistent volume**, **healthcheck**, and **`app`** waits for **`db`** and **`vectordb`** to be healthy before starting.

   If **port 5432** on your machine is already used by another PostgreSQL instance, set **`POSTGRES_PUBLISH_PORT`** in `.env` (for example `5433`) so Compose maps that host port to the database container’s **5432**. If **6333** is taken, set **`QDRANT_PUBLISH_PORT`**.

   - API: **http://localhost:4000/** (port **4000** is fixed inside the Compose file for the `app` service).
   - Swagger: **http://localhost:4000/doc/**
   - Qdrant dashboard (host browser): **http://localhost:${QDRANT_PUBLISH_PORT:-6333}/dashboard**

3. Optional **Adminer** (same Compose network as PostgreSQL; only with the `debug` profile):

   ```bash
   docker-compose --profile debug up --build
   ```

   Then open **http://localhost:8080/** (override host port with `ADMINER_PORT` in `.env` if needed). Use server **`db`**, user / password / database from your `POSTGRES_*` variables.

### Published image

Docker Hub: [fantomas88/knowledge-hub](https://hub.docker.com/r/fantomas88/knowledge-hub)
