# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Backend
```bash
cd backend && node server.js   # port 4000
```

### Frontend dev server
```bash
cd frontend/storyvis
# PowerShell:
$env:NODE_OPTIONS="--openssl-legacy-provider"; npx ng serve   # port 4200
# or: npm run start
```

### Frontend production build
```bash
cd frontend/storyvis
NODE_OPTIONS=--openssl-legacy-provider npx ng build --configuration=production
```

### Run tests
```bash
cd frontend/storyvis
npm test -- --include="**/provenance-graph-nodes.spec.ts" --watch=false
```

### Build workspace libs (required when dist/ missing)
```bash
cd frontend/provenance-core && npm run build
cd frontend/provenance-tree-visualization-grouping && npm run build
cd frontend/slide-deck-visualization && npm run build
```

### Install dependencies
```bash
cd frontend && yarn install   # workspace — do NOT npm install in subfolders
cd backend && npm install
```

## Architecture

### Backend (`backend/`)
Express.js + port 4000. No auth layer at all — the `users/` module was removed. All routes open. Single `.env` at repo root.

Storage: flat JSON files under `backend/data/` (one file per collection), via `_helpers/fileStore.js` — no database server to install or run. Each service (`provenance.service.js`, `story.service.js`, etc.) is a thin wrapper around `fileStore.{create,getAll,getById,deleteById}`.

Route modules: `provGraphs/`, `provGraphsStudy/`, `stories/`, `storiesStudy/`, `textReports/`, `textReportsStudy/`, `ai/ai.controller.js` (Ollama proxy, `OLLAMA_MODEL` env var, default `llama3.2`). The `*Study` variants are live — `menu-bar.component.ts`'s `saveSession()` POSTs to all three on every "Save session" click; don't assume they're unused just because the frontend doesn't expose a read/list UI for them.

### Frontend (`frontend/`)
Yarn workspace. Main app: `storyvis/` (Angular 10). Local libs: `provenance-core`, `provenance-tree-visualization-grouping`, `slide-deck-visualization`.

**Routing**: Single route `/` → lazy-loads `ExplorationModule`. All `**` redirect to `/`.

**Session identity**: No login. `SessionService` generates UUID in `localStorage` (`storyvis_session_id`). Used as `IDcreator` for all data ops.

**Node.js / build quirks**: Node v17+ needs `NODE_OPTIONS=--openssl-legacy-provider`. TypeScript pinned `~4.0.3`. Local libs must be built before Angular app.

### Key service wiring
- `ProvenanceVisualizationComponent` registers itself on `provenance.tree` in `ngOnInit` — service calls `this.tree.rewire(traverser)` on graph reset.
- `ProvenanceSlidesComponent` assigns `provenance.deck` + `provenance.slideDeck` + `storyVisBridge.slideDeck` after constructing deck.
- `ProvenanceService.init()` sets `storyVisBridge.provenance = this` — lib calls Angular service methods via bridge (no window globals).
- `SessionStateService` — dataset/slice/W-L reactive bus between canvas and AI service.
- `BookmarkService` + `ReflectionService` — localStorage persisted (`storyvis_bookmarks`, `storyvis_reflections`).
- `graphReset$` is a `ReplaySubject<void>(1)` — late subscribers receive last emission immediately.

### storyVisBridge (lib ↔ Angular)
`frontend/provenance-tree-visualization-grouping/src/bridge.ts` — typed module singleton.
- `bridge.provenance` = `ProvenanceService` instance (set in `init()`)
- `bridge.slideDeck` = `SlideDeckVisualization` instance (set in `ProvenanceSlidesComponent._initDeck()`)
- Used by lib to call `generation/fission/splitting/transferring/merging/copying/saveGraph/saveStory` and `slideDeck.onAdd/onDelete`
- **No window globals anywhere in app or lib.**

### Frontend app structure (`frontend/storyvis/src/app/`)
```
pages/tool/exploration/   — only active page; bottomHeight persisted to localStorage
components/
  brainvis-canvas/        — WebGL 4-panel viewer (AMI.js); undoStep/redoStep via traverser
  menu-bar/               — compact 44px toolbar; dark mat-menu; keyboard shortcuts dialog
  provenance-visualization/ — D3 tree; rewire() on graph reset; nodeAdded CD trigger
  provenance-slides/      — story deck; ViewChild DOM; no window globals
  ai-assistant-panel/     — Ollama chat; session context from SessionStateService
  bookmark-panel/         — dark-themed side panel; navigateTo() works
  reflection-panel/       — dark-themed; Ctrl+Enter to save
  keyboard-shortcuts-dialog/ — inline dialog; ? key shortcut
  confirm-dialog/         — generic confirm/cancel dialog (ConfirmDialogData)
shared/_services/
  session-state.service.ts — dataset/slice/W-L reactive bus
  bookmark.service.ts     — localStorage persisted
  reflection.service.ts   — localStorage persisted
```

## Feature Status
- **Auth**: Fully removed (no `users/` module, no login/register pages, no guard/interceptor). UUID sessions. — ✅
- **Storage**: MongoDB removed entirely; flat JSON files via `_helpers/fileStore.js`. — ✅
- **Provenance tree / undo-redo**: Was silently broken from cold load — `ComparisonComponent` (always instantiated, even with comparison mode off) and `BrainvisCanvasComponent` both wrote to one shared `Settings._canvas` slot, so primary-canvas events dispatched to an object nobody listened on. Fixed by having each component reclaim `_canvas = this` at the top of its own `ngOnInit`. — ✅
- **Undo/Redo**: Ctrl+Z/Ctrl+Y now actually wired (were advertised in the shortcuts dialog but never handled); success/failure now checked against `graph.current.id`, not the traverser's return value (which is `undefined` on success too). — ✅
- **Reflections**: Ctrl+Enter submit now wired on the textarea (was missing; `AnnotationDialogComponent` had it, `QuickReflectionDialogComponent` didn't). — ✅
- **Story deck**: Proper service wiring; setDeck() re-registers handlers; annotation persistence fixed. Alt+Click "add frame" used to add every frame *twice* — `AMIRenderer.onAltClick` (per-renderer) and `BrainvisCanvasComponent.onHostClick` (host-level, gated on `datacomicsOpen`) both called `slideDeck.onAdd()` for the same click since it bubbles from one to the other; the per-renderer call is now a no-op and the host listener's panel-id selector was widened to also cover multiplePlanes sub-views so it's the only path. Verified live: each capture now yields exactly one slide, matching the tree 1:1, and slide→node navigation round-trips correctly. — ✅
- **SPA refactor**: All window globals removed; lib↔Angular via `storyVisBridge` singleton. — ✅
- **AI assistant**: session context (dataset/slices/W-L/currentNode/nodeCount/slideCount). — ✅
- **Bookmarks + Reflections**: Material dialogs; localStorage persisted; navigateTo() works. — ✅
- **Load UI**: Save/load graphs+stories in more-menu. "Load Saved Analysis" used to pass the list-row (missing `serializedGraph`, excluded for payload size) straight to `loadGraph()`, always failing to parse — `menu-bar.component.ts`'s `loadGraph()` now fetches the full document by id first. — ✅
- **UI consistency pass**: Removed duplicated panel headers (Bookmarks/Reflections/AI Assistant each repeated the icon+title already shown by the shared panel header). Unified stray accent colors (purple panel chrome, muddy edit-input borders, plain `orange` W/L sliders) onto the one gold accent; added CSS custom properties in `styles.css` for future consistency. — ✅
- **Dataset switch warning**: ConfirmDialog before reset; selector reverts on cancel. — ✅
- **Local dataset upload**: "Upload file…" entry in the Dataset dropdown loads a NIfTI/DICOM file straight from the user's disk via `URL.createObjectURL()` — client-side only, no backend persistence (by design). — ✅
- **Provenance registry**: Correct action names; getFunctionByName error-safe; acceptActions race fixed; registryComparison populated. — ✅
- **Tests**: Karma + ChromeHeadless; 12 provenance graph node tests pass. — ✅
- **Build**: Zero errors/warnings. Production exit 0. — ✅

## Local Dev Notes
- No database to start — `backend/data/*.json` is created on first write.
- `.env` for local: `CORS_ORIGIN=http://localhost:4200` (see `.env.example` for the full list).
- Node 22+ required for the backend — earlier backend crashed on boot under Node 26 due to an old `jsonwebtoken` transitive dep; that's gone now that auth is removed.

## Next Steps
1. Re-verify the AI assistant panel and dataset-switch flow live in-browser end to end (Story Deck is now verified; these weren't re-checked this session).
2. Test comparison mode end-to-end now that the `_canvas` ownership bug is fixed — verify copyNodes/transferring work.
3. Extend the UI consistency pass to the remaining dialogs (confirm/bookmark-label/annotation) and the Story Deck's own styling.
4. Consider lazy-loading AMI.js / Three.js (reduce 2.8MB bundle).
