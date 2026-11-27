# directus-extension-mosaic

A Directus 11 interface extension, published on npm as `directus-extension-mosaic`. It adds the **Mosaic** interface (`mosaic`) for `json` fields: a cluster of small shapes, one per entry of the value, each in the colours of its state, where a click moves a cell to the next state. **It is a first draft:** nothing is released, so the format and the option keys can still change. Once a version is published they are public API.

The rules which hold for every extension of this repository (independence, bundle hygiene, code style, releasing, the sandbox) are in the root `AGENTS.md`. This file only holds what is specific to this package; `CLAUDE.md` imports it.

## Layout

| Path | What |
|---|---|
| `src/index.ts` | `defineInterface` and the options form. The id `mosaic` is stored in users' schemas: never rename it. |
| `src/mosaic.ts` | The value format: `read` (value and the field's states into what is drawn, or a message), `cycled` (what a click stores), `tally`. Framework-free. |
| `src/layout.ts` | The geometry: `frame` (where each cell stands), `columnsThatFit`, `outline` and `marks` (SVG paths of a cell and of the patterns), `neighbour` (arrow keys). Framework-free. |
| `src/options.ts` | `readOptions`: the options as stored into checked values with defaults. Framework-free. |
| `src/interface.vue` | The component: one SVG, the legend, clicks and keys. |
| `docs/format.md` | The reference of the value format, for whoever writes values. |
| `tests/` | Vitest unit tests of the three framework-free files. |
| `demo/demo.mjs` | The demo of the sandbox: a singleton with every option. |
| `sandbox/` | Browser tests which run against the sandbox Directus of the repository. |

## How it works

- **The value is a list of cells in reading order.** A cell is the name of a shared cell (its state), an object which may `use` one, or `null` for an empty place. The wrapper (`version`, `data`) and `shared` follow the JSON Table of this repository, so the two formats read alike; the code is this package's own.
- **States come from two places and are merged by name:** the field's **States** option (`readStates` turns its rows into shared cells) and the value's `shared`, which wins. The order of the merged list is the cycle, unless the value has a `cycle`.
- **A click stores the whole value** with one cell's name replaced (`cycled`). Everything else is kept as written. A cell without `use`, a locked cell and an empty place are never changed.
- **An empty field** draws `cellCount` cells in the first state without storing anything; the first click stores them.
- **Drawing.** Each distinct look (fill, and for triangles the direction) is one `<g>` in `<defs>`; each cell is a `<use>` of it at its centre. Patterns are drawn over the outline and cut to it by a `clipPath`. Ids are prefixed with `useId()`, so two mosaics on a page do not share them.
- **Geometry.** `size` is the width of a drawn cell and `gap` the distance between the edges of any two neighbours. `lattice` in `layout.ts` derives the steps for each shape from the tiling whose tiles are `gap` apart.
- **Width.** With no column count from the value or the options, a `ResizeObserver` on the root gives the width and `columnsThatFit` the count.
- **Keys.** One cell is in the Tab order (roving `tabindex`); the focus ring is a path in the cell's outline.

## Invariants: do not break

1. **Stored values and option keys are public API from the first release on.** The value format is `docs/format.md`; the option keys are `shape`, `staggered`, `cellSize`, `gap`, `columns`, `cellCount`, `states` (rows of `name`, `label`, `color`, `pattern`, `accent`), `input`, `legend`. Do not name an option `width`, `type`, `length`, `field` or `collection`: the form passes its own values under those names.
2. **A colour is a hex colour or `var(--theme--name)` and nothing else** (`isColor`): the string goes into a style as it is.
3. **A click never loses what a writer wrote:** `cycled` changes one name and keeps the rest of the value.
4. **It is an app-only extension,** so the Marketplace can install it under the default `MARKETPLACE_TRUST`. Don't add API entries casually.

## Known gaps

- Only Directus 11.17.4 has been tested, in Chromium, in the light and the dark theme. Firefox, Safari, touch, a screen reader, a contrast theme of the system and print have not been tried.
- No display for layouts, no picture in the interface picker (`preview`), no screenshots in the README.
- No `encoding: "gzip"` as the JSON Table has, no JSON Schema of the format.
- The tooltip is the browser's own (`<title>`), which appears after a delay.
- Ideas which were left out of the draft: text and icons in large cells; painting by dragging; picking a state from the legend instead of cycling; a maximum height with scrolling; flat-topped hexagons; a colour scale for numbers (a heatmap from values instead of states); row and column labels.
