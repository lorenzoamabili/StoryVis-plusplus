# StoryVis

Medical imaging user study tool. Angular 10 frontend + Node.js/Express backend.
No user accounts required — all users get full access via anonymous UUID sessions.
Saved data (graphs, stories, text reports) is stored as flat JSON files on the
backend's disk — no database to install or run.

## Quick Start

### 1. Backend
```bash
cd backend
npm install
node server.js   # port 4000
```

### 2. Frontend (dev)
```bash
cd frontend
yarn install   # installs all workspace packages

# Build local libs first (only needed if dist/ is missing)
cd provenance-core && npm run build && cd ..
cd provenance-tree-visualization-grouping && npm run build && cd ..

# Start dev server
cd storyvis
NODE_OPTIONS=--openssl-legacy-provider npx ng serve   # port 4200
```

### 3. Frontend (production build)
```bash
cd frontend/storyvis
NODE_OPTIONS=--openssl-legacy-provider npx ng build --configuration=production
# Output: frontend/storyvis/dist/
```

## Environment

Copy `.env.example` to `.env` at the repo root and fill in values:
```
CORS_ORIGIN=http://localhost:4200
OLLAMA_HOST=http://localhost:11434
OLLAMA_MODEL=llama3.2
PORT=4000
NODE_ENV=development
```
For production, `CORS_ORIGIN` points to the Netlify URL.

## Architecture

- **Frontend**: Single-page Angular app (`/` → exploration tool). No login flow — open access.
- **Backend**: Express.js on port 4000. No auth layer; all routes open.
- **Storage**: Saved graphs/stories/text reports are flat JSON files under `backend/data/` (see `backend/_helpers/fileStore.js`). No database server required.
- **Session identity**: UUID stored in `localStorage` scopes all saved data per browser session.
- **AI assistant**: Proxied to local Ollama instance (`/ai/chat`).

## Production (Docker Compose)
```bash
docker compose up -d
```
See `docker-compose.yml` and `Caddyfile` for reverse-proxy and HTTPS config.

## Cloud Deployment

| Layer | Host | Config |
|-------|------|--------|
| Frontend | Netlify | `netlify.toml` — set `API_URL` + `DEBUG` env vars in Netlify dashboard |
| Backend | Render | `render.yaml` — attach a persistent disk at `backend/data` if saved data should survive redeploys (Render's default filesystem is ephemeral) |

For questions: l.amabili@rug.nl
