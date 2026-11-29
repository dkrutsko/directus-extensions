# directus-extension-status-grid

A Directus 11 interface extension, published on npm as `directus-extension-status-grid`. It adds the **Status Grid** interface (`status-grid`) for `json` fields: a grid of small shapes, one per entry of the value, each in the colours of its state and at a size of its own, where a state is picked as the brush and painted onto cells, and a drag resizes a cell. **It is a draft:** nothing is released, so the format and the option keys can still change. Once a version is published they are public API.

The rules which hold for every extension of this repository (independence, bundle hygiene, code style, releasing, the sandbox) are in the root `AGENTS.md`. This file only holds what is specific to this package; `CLAUDE.md` imports it.

## Layout

| Path | What |
|---|---|
| `src/index.ts` | `defineInterface` and the options form. The id `status-grid` is stored in users' schemas: never rename it after a release. |
| `src/grid.ts` | The value format: `read` (value and the field's states into what is drawn, or a message), `assigned` (what the brush stores), `scaled` and `dragged` (what a resize stores, and how far a drag takes it), `tally`. Framework-free. |
| `src/layout.ts` | The geometry: `frame` (where each cell stands), `columnsThatFit`, `reach`, `outline` and `marks` (SVG paths of a cell and of the patterns), `neighbour` (arrow keys), `wheel` (where the choices of the selection wheel stand). Framework-free. |
| `src/options.ts` | `readOptions`: the options as stored into checked values with defaults. Framework-free. |
| `src/interface.vue` | The component: one SVG, the legend, the brush and its selection wheel, the tooltip, and the pointer and the keys. |
| `docs/format.md` | The reference of the value format, for whoever writes values. |
| `tests/` | Vitest unit tests of the three framework-free files. |
| `demo/demo.mjs` | The demo of the sandbox: a singleton with every option. |
| `sandbox/` | Browser tests which run against the sandbox Directus of the repository. |

## How it works

- **The value is a list of cells in reading order.** A cell is the name of a shared cell (its state), an object which may `use` one, or `null` for an empty place. The wrapper (`version`, `data`) and `shared` follow the JSON Table of this repository, so the two formats read alike; the code is this package's own.
- **States come from two places and are merged by name:** the field's **States** option (`readStates` turns its rows into shared cells) and the value's `shared`, which wins. The merged list, in its order, is what the brush can be, unless the value has `choices`.
- **Every change by hand stores the whole value** with one cell changed, and keeps everything else as written (`writable` in `grid.ts` is the shared start of both writers). `assigned` gives a cell a state by name: only a cell with `use`, never a locked one, and only one of the choices. `scaled` gives a cell a scale: any cell but a locked one and an empty place, in hundredths, and it drops a scale which is the one the cell would have anyway.
- **A click without a brush changes nothing.** An earlier draft stepped a cell to its next state on a click (`cycled`, and `cycle` in the value); that was removed before any release, and `cycle` became `choices`.
- **The brush** (`picked`, and `brush` for the one which counts) is component state: one of the choices, never stored, gone with the form. With it a click paints (`act`), and a drag paints each cell on the way (`paintTo`, `dab`), the first cell included, onto a working copy of the value, since the form hands a new value back later than the pointer moves. The option `paint` turns the brush and the wheel off (`picks`).
- **The selection wheel picks the brush and changes no cell.** It opens at the pointer on a right click or a press held for 400 ms anywhere on the frame of the cells, and at the focused cell on Alt with Down or, without a brush, on Enter and Space (`openAt`). `wheel()` in `layout.ts` says where each choice stands; the button in the middle (`HUB`) puts the brush away. With a brush, a right click puts it away and opens nothing (`onMenu`), and so does Escape on a cell; the long press still opens the wheel. It is teleported to `body` under a veil and behaves like a context menu: the long press ends when it opens, so the wheel always waits for a click of its own; a click on the veil, Escape, a scroll, a resize or the window losing focus closes it. It is gone the moment a press beside it begins (`onVeilDown` hides it; the veil stays until the click has landed on it), and a wheel which opens is always a new element (`open.id` is its key), so the opening animation plays every time. The legend is a second picker (buttons, `aria-pressed`), and shows only the brush where the option `legend` is off.
- **Resizing,** with the option `resize` on (`sizes`): a press on a cell without a brush is in the mode `size`. Once the pointer has left the place it came down on (`SLOP`), every movement up or to the right adds to the scale and every one down or to the left takes from it (`resizeBy`, `dragged`): 100 pixels (`DRAG_LENGTH`) are the whole way at a sensitivity of 1, ten times finer with Shift. The scale is kept unrounded on the press and written in hundredths. With a brush the press is in the mode `paint`, so the two never meet. The plus and the minus key change the focused cell by `SCALE_STEP`.
- **The tooltip** is the component's own (`tip`, `showTip`, `hideTip`), not a `<title>`. It shows for the cell under a mouse or a pen, or the cell the keys have focused, only where the cell has a `tip`; it is teleported to `body` and placed from the drawing's box and the cell's place (`placeOf`), above the cell or below it near the top of the window, and nudged back in at the sides. `tip.id` is its key, so the animation (a short fade upwards) plays for every tooltip. A press, a scroll, an open wheel and the pointer leaving the frame take it away.
- **The pointer** is followed by pointer events with capture on the frame; the `click` event is left to what has no pointer. A press which ends on the cell it began on is a click.
- **A read-only field** (`disabled`, `nonEditable`) takes no press and no key, whatever the options say (`unlocked`). With `paint` and `resize` both off the field is a picture as well, with tooltips.
- **An empty field** draws `cellCount` cells in the first state without storing anything; the first change stores them.
- **Drawing.** Each distinct look (fill, and for triangles the direction) is one `<g>` in `<defs>`; a cell at its full size is a `<use>` of it at its centre. A cell with a scale below 1 is two elements: a `<use>` of the transparent outline of its place (`-h0`, `-h1` in `<defs>`), which carries the index, the role and the focus and is what the pointer meets, and after it a `<use class="sg-look">` of the look, scaled around the centre, which takes no pointer. The hover style reaches the look through the sibling selector, so keep the two adjacent. Patterns are drawn over the outline and cut to it by a `clipPath`; `marks` in `layout.ts` gives them the directions of the shape (`LEAN`): a split from corner to corner, stripes along a side with a stripe on that side. Ids are prefixed with `useId()`, so two status grids on a page do not share them.
- **Geometry.** `size` is the width of a drawn cell and `gap` the distance between the edges of any two neighbours. `lattice` in `layout.ts` derives the steps for each shape from the tiling whose tiles are `gap` apart: `shift` moves every second row along, and `drop` moves every second column down, which only the flat hexagon uses. A flat hexagon is `size` from corner to corner, so it is smaller than the pointed one at the same size.
- **Width.** With no column count from the value or the options, a `ResizeObserver` on the root gives the width and `columnsThatFit` the count.
- **Keys.** One cell is in the Tab order (roving `tabindex`); the focus ring is a path in the cell's outline.

## Invariants: do not break

1. **Stored values and option keys are public API from the first release on.** The value format is `docs/format.md`; the option keys are `shape`, `staggered`, `cellSize`, `gap`, `columns`, `cellCount`, `states` (rows of `name`, `label`, `color`, `pattern`, `accent`), `paint`, `legend`, `resize`, `sensitivity`. Do not name an option `width`, `type`, `length`, `field` or `collection`: the form passes its own values under those names.
2. **A colour is a hex colour or `var(--theme--name)` and nothing else** (`isColor`): the string goes into a style as it is.
3. **A change by hand never loses what a writer wrote:** `assigned` and `scaled` change one cell and keep the rest of the value.
4. **It is an app-only extension,** so the Marketplace can install it under the default `MARKETPLACE_TRUST`. Don't add API entries casually.

## Known gaps

- Only Directus 11.17.4 has been tested, in Chromium with a mouse and the keys, in the light and the dark theme. Firefox, Safari, a screen reader, a contrast theme of the system and print have not been tried.
- **Touch has not been tried at all,** and the long press, the paintbrush and the resizing drag are where it matters most. In particular nobody has checked that letting a finger go after a long press does not click the button in the middle of the wheel, which lies under it; with a mouse it does not. What is written for it: the browser's own menu is kept away on a long press (`onMenu`), and the frame takes touches for itself (`touch-action: none`) while there is a brush and wherever cells can be resized, so a finger which drags over it does not scroll the page. A finger has no hover, so it sees no tooltip.
- A resizing drag cannot be undone with Escape, as the Meter's can, and it does not lock the pointer.
- The States option has no column for a scale: a state gets one only in the value's `shared`.
- No display for layouts, no picture in the interface picker (`preview`), no screenshots in the README.
- No `encoding: "gzip"` as the JSON Table has, no JSON Schema of the format.
- Ideas which were left out of the draft: text and icons in large cells; rearranging cells by dragging (thought through and dropped: where a cell stands is what it is); a maximum height with scrolling; a colour scale for numbers (a heatmap from values instead of states); row and column labels.
