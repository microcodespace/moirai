# MOIRAI — The living map of technology

MOIRAI is a free, open-source, local-first interactive technology atlas built with Next.js, TypeScript, Tailwind CSS, and React Flow.

It opens directly into a navigable 2D graph showing how hardware, operating systems, software, AI, databases, networking, cloud infrastructure, and robotics connect through explicit, typed relationships.

> **Scope note:** The bundled catalog (`data/catalog.json`, version `2026.1`) is a curated starting set of **68 documented technologies** and **112 typed relationships**. It is intentionally non-exhaustive and requires no paid API, database server, account, or API key.

## Features

- **Interactive 2D atlas (default):** Pan, zoom, fit-to-view, minimap, and relationship label toggles built with `@xyflow/react`.
- **Lazy-loaded 3D Spatial view:** Switch between **Atlas** and **Spatial** (`V`) to explore the same 68 technologies and 112 relationships arranged across eight labeled 3D domain regions stacked by conceptual layer. Built with native Three.js, dynamically loaded only when opened, with WebGL failure fallback and distance-based label density.
- **Typed relationship model:** Edges use explicit relationship types (`implements`, `executes_on`, `transforms_into`, `abstracts`, `enables`, `uses`, `communicates_via`, `orchestrates`, `stores_with`, `controls`) with distinct line dash patterns and explanations.
- **Neighbor focus:** Selecting a node highlights immediate incoming and outgoing neighbors and dims unrelated nodes.
- **Focused exploration mode:** Press `E` or click **Focus** to isolate the selected technology and its immediate relationships, expand or collapse neighbors one node at a time, inspect explanations and source links inline, and return to the full atlas with your exact viewport preserved.
- **Zoom-responsive detail & clear edges:** Node cards simplify at overview zoom and reveal aliases and link counts when zoomed in; reciprocal parallel edges separate symmetrically with distinct dash patterns, directional markers, and hover/click explanations.
- **Domain filtering without losing selection:** Toggle or solo any of the 8 domains while keeping the inspector state intact.
- **Global alias-aware search:** Press `/` or `Ctrl+K` (`Cmd+K`) to search by name, alias, ID, or summary; respects active domain filters and reports hidden matches.
- **Shortest-path explorer:** Pick a start and target node (via inspector buttons, sidebar dropdowns, or `Shift+Click`) to trace the shortest directed or undirected path with step-by-step explanations and clear no-path feedback.
- **Local-first preferences:** Stores only UI preferences and the last selected node in browser `localStorage`, with one-click reset.
- **Independent camera & viewport state:** Switching between Atlas and Spatial preserves selection, domain filters, active path, focus expansion state, and each view's own camera/viewport.
- **Renderer-agnostic graph core:** Validation, filtering, pathfinding, focus logic, and both 2D/3D layouts live under `lib/graph/`, decoupled from React Flow and Three.js.

## Project structure

- `app/` — Next.js App Router entry, global theme, and layout
- `components/map/` — React Flow 2D canvas, custom node cards, domain bands, and typed edges
- `components/spatial/` — Lazy-loaded Three.js 3D Spatial canvas, error boundary, and WebGL fallback
- `components/inspector/` — Right-hand node details, path steps, and authoritative sources
- `components/search/` — Keyboard-accessible global search combobox
- `components/sidebar/` — Domain filters, pathfinder selectors, and collapsible node list
- `data/catalog.json` — Versioned static catalog of technologies and relationships
- `lib/graph/` — Typed schema, validator, domain filter, BFS pathfinder, focus state, 2D/3D layout engines, spatial helpers, and preferences helper
- `scripts/validate-catalog.ts` — CLI validator for checking catalog changes
- `tests/` — Automated unit tests using the built-in Node test runner (`node:test`)

## Setup & commands

Requires Node.js 20+ (Node 22+ recommended). No environment variables are required to run MOIRAI.

```bash
# Install dependencies
npm install

# Run the development server (http://localhost:3000)
npm run dev

# Validate the static catalog schema
npm run validate:catalog

# Run unit tests (catalog validation, layout, spatial, focus, filtering, search, pathfinding)
npm test

# Lint the codebase
npm run lint

# Build for production
npm run build

# Start production server
npm start
```

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `/` or `Ctrl/Cmd + K` | Focus global search |
| `Arrow Up / Down` & `Enter` | Navigate and select search results |
| `Shift + Click` | Set target node for shortest path |
| `V` | Switch between 2D Atlas and 3D Spatial views |
| `E` | Toggle focused exploration mode |
| `F` | Fit visible graph (Atlas) or frame selected node (Spatial) |
| `R` | Reset view/camera and restore all domains |
| `Esc` | Close modal, drawer, or clear path/selection |
| `?` | Open help and relationship legend |

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines on adding documented technology nodes, typed relationships, and authoritative sources.

## License & Attribution

Original MOIRAI source code is released under the [MIT License](./LICENSE). See [NOTICE.md](./NOTICE.md) for third-party dependency licenses and font attributions.
