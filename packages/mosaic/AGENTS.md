# directus-extension-mosaic

A Directus 11 interface extension, published on npm as `directus-extension-mosaic`. It adds the **Mosaic** interface (`mosaic`) for `json` fields: a cluster of small shapes, one per entry of the value, each in the colours of its state, where a click moves a cell to the next state. **It is a first draft:** nothing is released, so the format and the option keys can still change. Once a version is published they are public API.

The rules which hold for every extension of this repository (independence, bundle hygiene, code style, releasing, the sandbox) are in the root `AGENTS.md`. This file only holds what is specific to this package; `CLAUDE.md` imports it.

## Layout

| Path | What |
|---|---|
| `src/index.ts` | `defineInterface` and the options form. The id `mosaic` is stored in users' schemas: never rename it. |
| `src/mosaic.ts` | The value format: `read` (value and the field's states into what is drawn, or a message), `assigned` and `cycled` (what a change by hand stores), `tally`. Framework-free. |
| `src/layout.ts` | The geometry: `frame` (where each cell stands), `columnsThatFit`, `outline` and `marks` (SVG paths of a cell and of the patterns), `neighbour` (arrow keys), `wheel` (where the choices of the selection wheel stand). Framework-free. |
| `src/options.ts` | `readOptions`: the options as stored into checked values with defaults. Framework-free. |
| `src/interface.vue` | The component: one SVG, the legend, the brush and its selection wheel, and the pointer and the keys. |
| `docs/format.md` | The reference of the value format, for whoever writes values. |
| `tests/` | Vitest unit tests of the three framework-free files. |
| `demo/demo.mjs` | The demo of the sandbox: a singleton with every option. |
| `sandbox/` | Browser tests which run against the sandbox Directus of the repository. |

## How it works

- **The value is a list of cells in reading order.** A cell is the name of a shared cell (its state), an object which may `use` one, or `null` for an empty place. The wrapper (`version`, `data`) and `shared` follow the JSON Table of this repository, so the two formats read alike; the code is this package's own.
- **States come from two places and are merged by name:** the field's **States** option (`readStates` turns its rows into shared cells) and the value's `shared`, which wins. The order of the merged list is the cycle, unless the value has a `cycle`.
- **Every change by hand stores the whole value** with one cell's name replaced: `assigned` gives a cell a state by name, and `cycled` (a click) calls it with the next of the cycle. Everything else is kept as written. A cell without `use`, a locked cell and an empty place are never changed, and a state outside the cycle is never given.
- **Two modes,** in `interface.vue`. Without a brush a click steps (`cycled`); with one it gives the cell the brush (`assigned`), and never steps. The brush (`picked`, and `brush` for the one which counts) is component state: one of the states of the cycle, never stored, gone with the form.
- **The selection wheel picks the brush and changes no cell.** It opens at the pointer on a right click or a press held for 400 ms anywhere on the frame of the cells (or Alt with Down, at the focused cell), unless the option `wheel` is off, which takes the brush away with it. `wheel()` in `layout.ts` says where each choice stands; the button in the middle (`HUB`) puts the brush away. With a brush, a right click puts it away and opens nothing (`onMenu`), and so does Escape on a cell; the long press still opens the wheel. It is teleported to `body` under a veil and behaves like a context menu: the long press ends when it opens, so the wheel always waits for a click of its own; a click on the veil, Escape, a scroll, a resize or the window losing focus closes it. It is gone the moment a press beside it begins (`onVeilDown` hides it; the veil stays until the click has landed on it), and a wheel which opens is always a new element (`open.id` is its key), so the opening animation plays every time, also for a right click or a long press on the cells beside an open wheel. The legend is a second picker (buttons, `aria-pressed`), and shows only the brush where the option `legend` is off.
- **The pointer** is followed by pointer events with capture on the frame; the `click` event is left to what has no pointer. A press which ends on the cell it began on is a click.
- **Painting,** with the option `paint` on: a press which moves onto another cell paints each cell on the way (`paintTo`, `dab`) with the brush, the first cell included, or without a brush with the state of the cell it began on. It writes onto a working copy of the value, since the form hands a new value back later than the pointer moves.
- **There is no option which makes the field a reading.** A read-only field (`disabled`, `nonEditable`) takes no press and no key; an earlier draft had an option `input` for it, which was removed before any release.
- **An empty field** draws `cellCount` cells in the first state without storing anything; the first click stores them.
- **Drawing.** Each distinct look (fill, and for triangles the direction) is one `<g>` in `<defs>`; each cell is a `<use>` of it at its centre. Patterns are drawn over the outline and cut to it by a `clipPath`; `marks` in `layout.ts` gives them the directions of the shape (`LEAN`): a split from corner to corner, stripes along a side with a stripe on that side (four across a hexagon and a diamond, the outer two on the sides). Ids are prefixed with `useId()`, so two mosaics on a page do not share them.
- **Geometry.** `size` is the width of a drawn cell and `gap` the distance between the edges of any two neighbours. `lattice` in `layout.ts` derives the steps for each shape from the tiling whose tiles are `gap` apart.
- **Width.** With no column count from the value or the options, a `ResizeObserver` on the root gives the width and `columnsThatFit` the count.
- **Keys.** One cell is in the Tab order (roving `tabindex`); the focus ring is a path in the cell's outline.

## Invariants: do not break

1. **Stored values and option keys are public API from the first release on.** The value format is `docs/format.md`; the option keys are `shape`, `staggered`, `cellSize`, `gap`, `columns`, `cellCount`, `states` (rows of `name`, `label`, `color`, `pattern`, `accent`), `wheel`, `paint`, `legend`. Do not name an option `width`, `type`, `length`, `field` or `collection`: the form passes its own values under those names.
2. **A colour is a hex colour or `var(--theme--name)` and nothing else** (`isColor`): the string goes into a style as it is.
3. **A change by hand never loses what a writer wrote:** `assigned` changes one name and keeps the rest of the value.
4. **It is an app-only extension,** so the Marketplace can install it under the default `MARKETPLACE_TRUST`. Don't add API entries casually.

## Known gaps

- Only Directus 11.17.4 has been tested, in Chromium with a mouse and the keys, in the light and the dark theme. Firefox, Safari, a screen reader, a contrast theme of the system and print have not been tried.
- **Touch has not been tried at all,** and the long press and the paintbrush are where it matters most. In particular nobody has checked that letting a finger go after a long press does not click the button in the middle of the wheel, which lies under it; with a mouse it does not. What is written for it: the browser's own menu is kept away on a long press (`onMenu`), and a mosaic which paints takes touches for itself (`touch-action: none`), so a finger which drags over it does not scroll the page.
- No display for layouts, no picture in the interface picker (`preview`), no screenshots in the README.
- No `encoding: "gzip"` as the JSON Table has, no JSON Schema of the format.
- The tooltip is the browser's own (`<title>`), which appears after a delay.
- Ideas which were left out of the draft: text and icons in large cells; rearranging cells by dragging (thought through and dropped: where a cell stands is what it is); a maximum height with scrolling; flat-topped hexagons; a colour scale for numbers (a heatmap from values instead of states); row and column labels.
