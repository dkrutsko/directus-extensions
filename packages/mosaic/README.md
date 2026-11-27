# directus-extension-mosaic

[![npm](https://img.shields.io/npm/v/directus-extension-mosaic)](https://www.npmjs.com/package/directus-extension-mosaic)
[![license](https://img.shields.io/npm/l/directus-extension-mosaic)](https://opensource.org/licenses/MIT)

A mosaic interface for JSON fields in [Directus](https://directus.io): a cluster of small shapes, one per entry of the value, each in the colours of its state. It reads at a glance (the disks of an array, the seats of a room, the days of a year, the checks of a release), and the same field is also the control: a click moves a cell to the next state, a long press opens every state around the cell to pick from, and a drag can paint.

TODO: screenshots (`docs/images/`), linked by their full URL.

## Installation

Choose one:

- **Marketplace.** In Directus go to Settings, Marketplace, search for `mosaic` and install. App-only extensions such as this one are listed under the default `MARKETPLACE_TRUST` setting.
- **npm.** In the project that runs Directus run `npm install directus-extension-mosaic`. Directus discovers extensions listed in the root `package.json` on startup.
- **Local folder.** Run `npm pack directus-extension-mosaic`, unpack the archive into `<EXTENSIONS_PATH>/directus-extension-mosaic` (`EXTENSIONS_PATH` defaults to `./extensions`) with `tar -xzf directus-extension-mosaic-*.tgz --strip-components 1 -C <that folder>`, then restart Directus. The archive holds `package.json` and `dist/`, which is all Directus needs at run time.

## Quick start

1. In Settings, Data Model, create a field of the type JSON and choose **Mosaic**, in the "Other" group.
2. Under **States** add the states a cell can be in: a name (`ok`), a label ("Healthy") and a colour each. Their order is the order a click steps through them.
3. Set **Cells of an Empty Field** to the number of cells, say 48.

The field now draws 48 cells in the first state. A click on one moves it to the next state, holding it down opens the selection wheel, and saving the item stores the cells. To make the field a reading which nobody changes by hand, tick **Readonly** in the field's settings. A flow or a script can write the value as well: [the format](https://github.com/dkrutsko/directus-extensions/blob/main/packages/mosaic/docs/format.md) is a list of the names of the states.

```json
{ "version": 1, "data": { "cells": ["ok", "ok", "warn", "ok", "down"] } }
```

## Options

Every option is optional.

| Name | Key | Type | Default | What it does |
|---|---|---|---|---|
| Shape | `shape` | `square`, `rounded`, `circle`, `hexagon`, `triangle`, `diamond` | `square` | The shape of every cell. Hexagons are packed like a honeycomb, triangles point up and down in turn, diamonds are squares on a corner. |
| Staggered | `staggered` | on or off | off | For squares, rounded squares and circles: every second row starts half a cell further along. Squares are then laid like bricks, circles packed like a honeycomb. The other shapes have one arrangement. |
| Cell Size | `cellSize` | whole number, 6 to 96 | `20` | The width of one cell in pixels. |
| Gap | `gap` | whole number, 0 to 24 | `2` | The space between two neighbours in pixels, the same on every side. |
| Cells per Row | `columns` | whole number | as many as fit | How many cells a row has. Empty or 0: as many as fit the width, so the rows follow the form. A value which sets `columns` wins. |
| Cells of an Empty Field | `cellCount` | whole number, up to 10,000 | `0` | A field which holds no value draws this many cells in the first state, and the first click stores them. With 0 an empty field says "No cells". |
| States | `states` | list of `{ "name", "label", "color", "pattern", "accent" }` | none | The states every item starts with, in the order a click steps through them. `pattern` is `solid`, `split`, `dot`, `stripes` or `hollow`; `accent` is the second colour of a split, a dot and stripes. A value can change them or add its own. |
| Selection Wheel | `wheel` | on or off | on | A long press on a cell, or a right click, opens the states around it to pick from. Off: a cell only steps through its states. |
| Paint | `paint` | on or off | off | A drag from one cell over others gives them the state of the first. |
| Legend | `legend` | on or off | on | Lists the states under the cells, each with the number of cells in it. |

A colour is a hex colour or a theme variable such as `var(--theme--success)`, which the text input of the colour picker also takes.

## Editing

- **A click** moves a cell to the next state, and from the last back to the first. **Shift with a click** moves it back.
- **A long press** opens the selection wheel: every state stands around the cell, and the label under the wheel names the one the pointer is on. Keep the button down, move onto a state and let go; or let go at once, and click one. A click beside the wheel, or Escape, closes it. **A right click** opens it without the wait.
- **The wheel arranges itself.** Two states stand to the left and the right of the cell, three in a triangle, four in a square, and up to eight share one ring. More are spread over two or more rings with the same number on each, so no ring is left with a single state. A mosaic with one state has no wheel, and neither has one with more than 60.
- **Painting,** where **Paint** is on: press on a cell and drag. Every cell the pointer crosses takes the state of the cell the drag began on. So set one cell with a click or the wheel, then paint with it. The first cell is not changed by the drag.
- **The keys:** the Tab key reaches the mosaic, the arrow keys, Home and End move between its cells, Enter and Space change the cell, with Shift backwards. Alt with the Down key opens the wheel; there the arrow keys move between the states, Enter picks one and Escape closes it.
- **What does not change,** by any of these: a cell which is written out with a colour of its own, a cell which is `locked`, and an empty place. A state which is not in the cycle is never given, and does not paint.
- **A read-only field** takes no click, no press and no key. There is no option of the interface for it: tick **Readonly** in the field's settings.

## What a value can say

The value lists the cells, and can do more than name the field's states: bring states of its own, change one of the field's for this item, set the number of cells in a row, leave places empty, lock cells, give a cell a tooltip, and name the states a click steps through. [docs/format.md](https://github.com/dkrutsko/directus-extensions/blob/main/packages/mosaic/docs/format.md) has all of it.

## Limits

- 10,000 cells in a mosaic, 500 states, 60 states in the wheel.
- On a touch screen a mosaic with **Paint** on does not scroll the page when a finger drags over it: the drag paints.
- Stripes run together below a cell size of about 10 pixels.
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

[MIT](https://github.com/dkrutsko/directus-extensions/blob/main/packages/mosaic/LICENSE)
