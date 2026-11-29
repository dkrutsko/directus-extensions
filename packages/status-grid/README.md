# directus-extension-status-grid

[![npm](https://img.shields.io/npm/v/directus-extension-status-grid)](https://www.npmjs.com/package/directus-extension-status-grid)
[![license](https://img.shields.io/npm/l/directus-extension-status-grid)](https://opensource.org/licenses/MIT)

A status grid interface for JSON fields in [Directus](https://directus.io): a grid of small shapes, one per entry of the value, each in the colours of its state and at a size of its own. It reads at a glance (the disks of an array, the seats of a room, the days of a year, the checks of a release, the regions of a map), and the same field is also the control: a state is picked as the brush from a wheel which a right click or a long press opens, and a click or a drag paints cells with it. Where the field allows it, a drag also makes a cell larger or smaller.

TODO: screenshots (`docs/images/`), linked by their full URL.

## Installation

Choose one:

- **Marketplace.** In Directus go to Settings, Marketplace, search for `status grid` and install. App-only extensions such as this one are listed under the default `MARKETPLACE_TRUST` setting.
- **npm.** In the project that runs Directus run `npm install directus-extension-status-grid`. Directus discovers extensions listed in the root `package.json` on startup.
- **Local folder.** Run `npm pack directus-extension-status-grid`, unpack the archive into `<EXTENSIONS_PATH>/directus-extension-status-grid` (`EXTENSIONS_PATH` defaults to `./extensions`) with `tar -xzf directus-extension-status-grid-*.tgz --strip-components 1 -C <that folder>`, then restart Directus. The archive holds `package.json` and `dist/`, which is all Directus needs at run time.

## Quick start

1. In Settings, Data Model, create a field of the type JSON and choose **Status Grid**, in the "Other" group.
2. Under **States** add the states a cell can be in: a name (`ok`), a label ("Healthy") and a colour each.
3. Set **Cells of an Empty Field** to the number of cells, say 48.

The field now draws 48 cells in the first state. Click a state in the legend, or click the cells with the right button and pick one from the wheel: it is the brush. A click on a cell now gives it that state, a drag paints every cell it passes, and saving the item stores the cells. To make the field a reading which nobody changes by hand, tick **Readonly** in the field's settings. A flow or a script can write the value as well: [the format](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/docs/format.md) is a list of the names of the states.

```json
{ "version": 1, "data": { "cells": ["ok", "ok", "warn", "ok", "down"] } }
```

## Options

Every option is optional.

| Name | Key | Type | Default | What it does |
|---|---|---|---|---|
| Shape | `shape` | `square`, `rounded`, `circle`, `hexagon`, `flat-hexagon`, `triangle`, `diamond` | `square` | The shape of every cell. Hexagons have a corner at the top and are packed like a honeycomb in rows. Flat hexagons have a flat side at the top and stand in columns, every second one half a row lower. Triangles point up and down in turn, diamonds are squares on a corner. |
| Staggered | `staggered` | on or off | off | For squares, rounded squares and circles: every second row starts half a cell further along. Squares are then laid like bricks, circles packed like a honeycomb. The other shapes have one arrangement. |
| Cell Size | `cellSize` | whole number, 6 to 96 | `20` | The width of one cell in pixels. For a flat hexagon that is from corner to corner. |
| Gap | `gap` | whole number, 0 to 24 | `2` | The space between two neighbours in pixels, the same on every side. |
| Cells per Row | `columns` | whole number | as many as fit | How many cells a row has, **for a value which does not say so itself**: a value which sets `columns` wins, and this option then does nothing. Empty or 0: as many as fit the width, so the rows follow the form. |
| Cells of an Empty Field | `cellCount` | whole number, up to 10,000 | `0` | **Only while the field holds no value** (`null`): it then draws this many cells in the first state, and the first change stores them. With 0 an empty field says "No cells". A field which holds a value draws the cells of the value, however many this option says. |
| States | `states` | list of `{ "name", "label", "color", "pattern", "accent", "angle", "background", "reserved", "minScale", "maxScale" }` | none | The states every item starts with, in the order the selection wheel shows them. `pattern` is `solid`, `split`, `dot`, `stripes`, `checker` or `hollow`; `color` (**Primary Color**) and `accent` (**Secondary Color**) are the two colours of a pattern; with the secondary one empty, a faint tint of the primary takes its place. `background` (**Background**) is behind a cell of the state: it shows around one which is drawn smaller than its place, and through a tint; empty, the field's **Cell Background** is. `angle` (**Angle**) turns a split and stripes: 0 lies flat, 45 rises to the right, 90 stands upright, 135 rises to the left; empty is the angle of the shape, and one the shape does not have is drawn at the nearest it has. `reserved` (**Reserved**, off by default) makes it a state which cannot be painted: it is never offered as the brush. A value can change the states or add its own. |
| Legend | `legend` | on or off | on | Lists the states under the cells, each with the number of cells in it. It shows the brush, and a click on a state picks it. Off: only the brush is shown, while there is one. |
| Tooltip | `tooltip` | on or off | on | A cell shows its tooltip: its text, and its size where sizes say something. Off: no cell shows one, and a drag which resizes shows no size. |
| Size Prefix | `sizePrefix` | text | none | Text before the size of a cell in its tooltip, which is its scale: "Load: " gives "Load: 52%". Joined on as typed, with no space added. |
| Size Suffix | `sizeSuffix` | text | `%` | Text after the size: " GB" gives "52 GB", so type the space. It takes the place of the percent sign, which is only the default while the range is from 0 to 100. |
| Cell Background | `background` | colour | none | The background of every cell: the colour of its place, behind the cell. It shows around a cell that is drawn smaller than its place, and through a see-through one, such as a pattern of one colour. A state and a cell can each name their own. Empty: none, so a smaller cell stands in an empty place. |
| Paint States | `paint` | on or off | on | The states of the cells can be changed: a right click or a long press on the cells opens the wheel of states, where one is picked as the brush, and a click or a drag then paints cells with it. Off: there is no brush and no wheel. |
| Resize Cells | `resize` | on or off | off | The sizes of the cells can be changed: without a brush, a drag from a cell makes it larger or smaller. |
| Sensitivity | `sensitivity` | number above 0 | `1` | For **Resize Cells**: at 1, a drag of 100 pixels covers the whole range. At 0.5 it takes 200 pixels, at 2 it takes 50. |
| Minimum | `min` | number | `0` | The scale of a cell which is drawn as nothing. A cell says its scale in the numbers of this range. |
| Maximum | `max` | number | `100` | The scale of a cell which fills its place. A cell without a scale has this one. |
| Step | `step` | number above 0 | by the range | For **Resize Cells**: the distance between two scales which can be set by hand, counted from the minimum. Empty: the largest power of ten which gives the range at least a hundred steps, at most 1: 0.01 for 0 to 1, 0.1 for 0 to 10, 1 from a range of 100 on. |

A colour is a hex colour or a theme variable such as `var(--theme--success)`, which the text input of the colour picker also takes. Sensitivity and Step are hidden in the form until Resize Cells is on, and Size Prefix and Size Suffix while Tooltip is off. Minimum, Maximum and Step are those of the [Meter](https://github.com/dkrutsko/directus-extensions/tree/main/packages/meter) of this repository, by the same keys and the same rules, so a number is set alike in both. In a row of States, Angle shows for a split and for stripes; it offers 0, 30, 45, 60, 90, 120, 135 and 150 degrees, which are the angles that follow a side or a corner of one of the shapes, and [the format](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/docs/format.md#the-angle-of-a-split-and-of-stripes) says which shape has which. The list is the same for every shape, since a row of States does not know the shape of its field. An angle the shape does not have is drawn at the nearest one it has: 30 in a square is drawn at 45, and 60 in a hexagon at 30. A state's row has two limits for the scale of its cells, **Minimum Scale** and **Maximum Scale**, after Background and Reserved: in the numbers of the field, and within its range.

## Editing

- **States are painted with a brush.** The brush is one of the states. With it, a click gives a cell that state, and a drag gives it to every cell the pointer crosses, the first one included. A cell which has it already stays as it is. The brush belongs to the open form and is never stored. The legend shows it: its entry is framed, and the pointer is a crosshair over the cells.
- **Without a brush a click changes nothing.**
- **The selection wheel picks the brush.** A right click anywhere on the cells or between them opens it where the pointer is, and so does holding the button down for a moment. The states stand around a button with a cross; the label under the wheel names what the pointer is on. A click on a state makes it the brush.
- **A right click puts the brush away:** with a brush it opens nothing. So do Escape while a cell has the focus, a click on the brush in the legend, and the cross in the middle of the wheel. To change one brush for another, hold the button down for the wheel, or use the legend.
- **The wheel behaves like the menu of a right click.** It waits for a click of its own, so the button can be let go after a long press. A click anywhere else closes it and does nothing more, as do Escape, scrolling and leaving the window. A right click or a long press on the cells beside an open wheel opens a new one there.
- **The legend picks the brush too:** a click on a state takes it. Where the **Legend** option is off, only the brush is shown, while there is one.
- **The wheel arranges itself.** Two states stand to the left and the right of the middle, three in a triangle, four in a square, and up to eight share one ring. More are spread over two or more rings with the same number on each, so no ring is left with a single state, and each ring stands in the gaps of the one inside it. No two states overlap, whatever the shape and the size of the cells: a state is drawn at the size of a cell, between 26 and 44 pixels, and a square a little smaller, since it reaches into its corners. A status grid with more than 60 states has no wheel.
- **The wheel offers states, and nothing else.** A cell which is written out with a colour of its own is no state: it is not in the wheel and not in the legend. Neither is a state which is reserved, or one the value's `choices` leave out.
- **Resizing,** where **Resize Cells** is on: without a brush, press on a cell and drag. Up or to the right makes it larger, down or to the left makes it smaller, and Shift makes the drag ten times finer. The size is stored as the cell's `scale`, a number in the range of the field, on its steps. A cell at the minimum is not drawn, but its place still takes the pointer, so it can be dragged back. With a brush the drag paints: put the brush away to resize.
- **A reserved state** is one only a flow or a script gives, such as "failed" where people may only set "ok" and "paused": tick **Reserved** in its row of the States option. The wheel does not offer it, and its entry of the legend is not a button. It is still drawn and counted, and a cell which is in it can be painted over with another state.
- **The tooltip** of a cell appears at once above the cell the pointer is on, with an arrow which points at the cell, and is gone the moment the pointer leaves it. It says the text of the cell: a state's label, unless the cell brings its own. Where sizes say something it adds the size, as in "Healthy · 52%": that is wherever **Resize Cells** is on, and wherever a cell of the value is drawn smaller than its place. **Size Prefix** and **Size Suffix** set the text around the number. A cell with neither a text nor a size has no tooltip.
- **Without Tooltip** there is none at all, not for the keys and not while a cell is resized. What it would say is still what a screen reader is told about the cell.
- **While a drag resizes a cell,** the tooltip says the size alone and follows the drag.
- **A press which does not move changes nothing to look at:** the cell, the pointer and the tooltip stay as they are. Only a drag takes the tooltip away.
- **The keys:** the Tab key reaches the status grid, and the arrow keys, Home and End move between its cells. With a brush, Enter and Space paint the cell. Without one they open the wheel, as Alt with the Down key always does; there the arrow keys go round the states and through the middle, Enter picks and Escape closes. Where cells can be resized, the plus and the minus key change the cell by one step, and Page Up and Page Down by ten.
- **What does not change,** by any of these: an empty place, the state of a cell with `lockState`, and the size of a cell with `lockScale`. The two locks are apart, so a cell can keep its state and still be resized, or the other way round. A cell which is written out with a colour of its own has no state, so the brush leaves it alone, but it can be resized. A state which is reserved, or not among the value's `choices`, is never given: it is not in the wheel.
- **Without Paint States** there is no brush and no wheel, and the legend is only a legend. With **Resize Cells** off as well, the field is a picture with tooltips.
- **A read-only field** takes no click, no press and no key, whatever these options say: tick **Readonly** in the field's settings.

## What a value can say

The value lists the cells, and can do more than name the field's states: bring states of its own, change one of the field's for this item, set the number of cells in a row, leave places empty, lock the state or the size of a cell, give a cell a tooltip, draw a cell smaller than its place and give that place a background, and name the states the brush can be. [docs/format.md](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/docs/format.md) has all of it.

```json
{
	"version": 1,
	"data": {
		"columns": 3,
		"cells": ["ok", { "use": "ok", "scale": 50 }, null, { "use": "down", "tip": "Rack 4, since Tuesday" }, "warn", "ok"]
	}
}
```

## Limits

- 10,000 cells in a status grid, 500 states, 60 states in the wheel.
- On a touch screen a drag over the cells does not scroll the page while there is a brush, or wherever **Resize Cells** is on: the drag paints or resizes. Without a brush, and with resizing off, it scrolls. Touch has not been tested yet.
- A touch screen has no hover, so it shows no tooltips.
- Stripes and a checkerboard run together below a cell size of about 10 pixels, and sooner in a cell which is drawn small.
- Stripes and a checkerboard go on from a cell into its neighbours of the same state, as one pattern over the grid: see [the format](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/docs/format.md#patterns-go-on-from-cell-to-cell). That is for a gap of 0; with a gap the cells do not touch, and each is drawn as it is without one. A striped cell is its own mirror image: its stripes are whole and stand in the middle, with half a gap at each side. With a gap of 0 a hair of the form may show between two cells, where the browser smooths their edges.
- There is no display for layouts yet: in a table the field shows what Directus shows for JSON.

## Compatibility

Built and tested against Directus 11.17.4. The `host` range starts at 11.15.0, but only 11.17.4 has been tested.

## Development

This package lives in the [directus-extensions](https://github.com/dkrutsko/directus-extensions) repository, whose README covers the setup, the test Directus and releasing. After `npm install` in the repository root, run these in this folder:

```bash
npm run dev       # watch build, unminified
npm run check     # vue-tsc, then tsc over the tests
npm test          # vitest
npm run build
npm run validate
```

## License

[MIT](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/LICENSE)
