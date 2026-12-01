# directus-extension-status-grid

[![npm](https://img.shields.io/npm/v/directus-extension-status-grid)](https://www.npmjs.com/package/directus-extension-status-grid)
[![license](https://img.shields.io/npm/l/directus-extension-status-grid)](https://opensource.org/licenses/MIT)

A status grid interface for JSON fields in [Directus](https://directus.io): a grid of small shapes, one per entry of the value, each in the colours of its state and at a size of its own. It reads at a glance (the disks of an array, the seats of a room, the days of a year, the checks of a release, the regions of a map), and the same field is also the control: a state is picked as the brush from a wheel which a right click or a long press opens, and a click or a drag paints cells with it. Where the field allows it, a drag also makes a cell larger or smaller.

![An item form with a stock input and six status grids: disks as squares in green, striped amber and red with a legend that counts them; seats as circles in a honeycomb, free, taken and on hold; nodes as hexagons, some striped and some split in two colours; a load as rounded squares of different sizes on a grey background; release checks as triangles; and the deploys of 26 weeks as small squares in four shades of one colour](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/status-grid/docs/images/form-light.png)

## Installation

Choose one:

- **Marketplace.** In Directus go to Settings, Marketplace, search for `status-grid` and install. App-only extensions such as this one are listed under the default `MARKETPLACE_TRUST` setting.
- **npm.** In the project that runs Directus run `npm install directus-extension-status-grid`. Directus discovers extensions listed in the root `package.json` on startup.
- **Local folder.** Run `npm pack directus-extension-status-grid`, unpack the archive into `<EXTENSIONS_PATH>/directus-extension-status-grid` (`EXTENSIONS_PATH` defaults to `./extensions`) with `tar -xzf directus-extension-status-grid-*.tgz --strip-components 1 -C <that folder>`, then restart Directus. The archive holds `package.json` and `dist/`, which is all Directus needs at run time.

Restart Directus after an install by npm or into a folder, and reload the Data Studio, which fetches extensions once when it starts. Under Settings, Extensions the package shows as **directus-extension-status-grid**.

## Quick start

1. In Settings, Data Model, create a field of the type JSON and choose **Status Grid**, in the "Other" group.
2. Under **States** add the states a cell can be in, each with a name, a label and a colour: say `ok` ("Healthy"), `warn` ("Degraded") and `down` ("Down").
3. Set **Cells of an Empty Field** to the number of cells, say 48.

The field now draws 48 cells in the first state. Click a state in the legend, or click the cells with the right button and pick one from the wheel: it is the brush. A click on a cell now gives it that state, a drag paints every cell it passes, and saving the item stores the cells. To make the field a reading which nobody changes by hand, tick **Readonly** in the field's settings. A flow or a script can write the value as well: [the format](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/docs/format.md) is a list of the names of the states, here of the three above. A name which is no state of the field or of the value is refused, and the field then shows a notice in place of the cells.

```json
{ "cells": ["ok", "ok", "warn", "ok", "down"] }
```

## Options

Every option is optional.

| Name | Key | Type | Default | What it does |
|---|---|---|---|---|
| Shape | `shape` | `square`, `rounded`, `circle`, `hexagon`, `flat-hexagon`, `triangle`, `diamond` | `square` | The shape of every cell. Hexagons have a corner at the top and are packed like a honeycomb in rows. Flat hexagons have a flat side at the top and stand in columns, every second one half a row lower. Triangles point up and down in turn, diamonds are squares on a corner. |
| Staggered | `staggered` | on or off | off | For squares, rounded squares and circles: every second row starts half a cell further along. Squares are then laid like bricks, circles packed like a honeycomb. The other shapes have one arrangement, and the form hides the option for them. |
| Cell Size | `cellSize` | whole number, 6 to 96 | `20` | The width of one cell in pixels. For a flat hexagon that is from corner to corner. |
| Gap | `gap` | whole number, 0 to 24 | `2` | The space between two neighbours in pixels, the same on every side. |
| Cells per Row | `columns` | whole number, up to 1,000 | as many as fit | How many cells a row has, **for a value which does not say so itself**: a value which sets `columns` wins, and this option then does nothing. Empty or 0: as many as fit the width, so the rows follow the form. |
| Cells of an Empty Field | `cellCount` | whole number, up to 10,000 | `0` | **Only while the field holds no value** (`null`): it then draws this many cells in the first state, and the first change stores them. With 0, or without a state under States to draw them in, an empty field says "No cells". A field which holds a value draws the cells of the value, however many this option says. |
| States | `states` | list of rows | none | The states every item starts with, in the order the selection wheel shows them. Each row is one state: a name, a label, its colours and pattern, and what its cells start with. [A row of States](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/README.md#a-row-of-states) lists what a row holds. A value can change any part of a state, or add its own. |
| Legend | `legend` | on or off | on | Lists the states under the cells, each with the number of cells in it: every state the brush can be, every state a cell is in, and every reserved one. It shows the brush, and a click on a state picks it. Off: only the brush is shown, while there is one. A field with more than 60 states to pick from lists them whatever this says, since its legend is then the one place to pick a brush. |
| Tooltip | `tooltip` | on or off | on | A cell shows its tooltip: its text, and its size where sizes say something. Off: no cell shows one, and a drag which resizes shows no size. |
| Prefix | `prefix` | text | none | Text before the size of a cell in its tooltip, which is its scale: "Load: " gives "Load: 52%". Joined on as typed, with no space added. A screen reader is told the size with both texts, also where **Tooltip** is off: the two are hidden in the form then, and keep what they hold. |
| Suffix | `suffix` | text | `%` | Text after the size: " GB" gives "52 GB", so type the space. It takes the place of the percent sign, which is only the default while the range is from 0 to 100. Empty or only spaces is the default again, so on that range a size always has the sign or a text after it. |
| Cell Background | `background` | colour | none | The background of every cell: the colour of its place, behind the cell. It shows around a cell that is drawn smaller than its place, and through a see-through one, such as a pattern of one colour. A state and a cell can each name their own. Empty: none, so a smaller cell stands in an empty place. |
| Paint States | `paint` | on or off | on | The states of the cells can be changed: a right click or a long press on the cells opens the wheel of states, where one is picked as the brush, and a click or a drag then paints cells with it. Off: there is no brush and no wheel. |
| Resize Cells | `resize` | on or off | off | The sizes of the cells can be changed: without a brush, a drag from a cell makes it larger or smaller. |
| Sensitivity | `sensitivity` | number above 0 | `1` | For **Resize Cells**: at 1, a drag of 100 pixels covers the whole range. At 0.5 it takes 200 pixels, at 2 it takes 50. |
| Minimum Value | `min` | number | `0` | The scale of a cell which is drawn as nothing. A cell says its scale in the numbers of this range. A minimum above the maximum is read as the two swapped. |
| Maximum Value | `max` | number | `100` | The scale of a cell which fills its place. A cell without a scale has this one. |
| Step | `step` | number above 0 | by the range | For **Resize Cells**: the distance between two scales which can be set by hand, counted from the minimum. Empty: the largest power of ten which gives the range at least a hundred steps, at most 1: 0.01 for 0 to 1, 0.1 for 0 to 10, 1 from a range of 100 on. A step which is set and is no number above 0 is 1. |

A colour is a hex colour or a theme variable such as `var(--theme--success)`, which the text input of the colour picker also takes. Sensitivity and Step are hidden in the form until Resize Cells is on, and Prefix and Suffix while Tooltip is off. Minimum Value, Maximum Value, Step, Sensitivity, Prefix and Suffix have the keys they have in the [Meter](https://github.com/dkrutsko/directus-extensions/tree/main/packages/meter) of this repository, and a number is set alike in both: a number, or the text of a plain decimal one, with the same range where a minimum is above its maximum, and the step of a Meter on a Float field where none is set. Four things differ. The Suffix of a Meter has no default, where this one has the percent sign. Sensitivity counts over 100 pixels here, and over one length of the meter there. A size is written as a plain number, `1250.5`, where a Meter writes it as the user's language does. And a size outside the range is shown at the end of the range, where a Meter prints the number as it is stored.

### A row of States

A row can say everything a value can say of a state, in the order of the form:

| Name | Key | What it does |
|---|---|---|
| Name | `name` | What the cells of a value say, taken without the spaces around it. A row without a name, or with the name of a row before it, is left out. |
| Label | `label` | What the legend, the wheel and the tooltip call the state. A row without one is called by the label of the state it is based on, or else by its name. |
| Primary Color | `color` | The colour of the state. A row without one the picker can read has the colour of the state it is based on, or else a quiet grey of the theme, and its pattern, its secondary colour and its angle then say nothing. |
| Secondary Color | `accent` | The other colour of a pattern. Empty: a faint tint of the primary one. |
| Pattern | `pattern` | `solid`, `split`, `dot`, `stripes`, `checker` or `hollow`. |
| Angle | `angle` | Turns a split and stripes, and shows in the form for those two: 0 lies flat, 45 rises to the right, 90 stands upright, 135 rises to the left. It offers 0, 30, 45, 60, 90, 120, 135 and 150 degrees, the angles which follow a side or a corner of one of the shapes; [the format](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/docs/format.md#the-angle-of-a-split-and-of-stripes) says which shape has which. The list is the same for every shape, since a row does not know the shape of its field, and an angle the shape does not have is drawn at the nearest it has: 30 in a square at 45, and 60 in a hexagon at 30. Empty: the angle of the shape. |
| Background | `background` | Behind a cell of the state: it shows around one which is drawn smaller than its place, and through a tint. Empty: the field's **Cell Background**. |
| Reserved | `reserved` | A state which cannot be painted: it is never offered as the brush. |
| Minimum Scale, Maximum Scale | `minScale`, `maxScale` | The limits of the scale of its cells, in the numbers of the field and within its range. |
| Scale | `scale` | The size of a cell of the state which sets none. |
| Based On | `use` | The name of another row to start from. The row then says only what differs. Rows which are based on each other in a circle are based on nothing. |
| Lock State, Lock Size | `lockState`, `lockScale` | Keep the brush and a drag from its cells. |
| Link | `link` | An address which a click on a cell of the state opens. |
| Link Collection, Link Item | `linkCollection`, `linkId` | Or an item, which opens in a drawer. It counts where a row has both an item and an address. |

The three toggles (Reserved, Lock State, Lock Size) say something only where they are on: off, they leave what the state the row is based on says.

![Eight fields, one for each shape and one for circles in a honeycomb, each with three rows of cells in seven looks: solid, stripes of two colours, stripes of one colour on its tint, a dot, a hollow cell, a split in two colours and a checkerboard](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/status-grid/docs/images/shapes-light.png)

## Where a state is set

A state is set up in three places, each laid over the one before, field by field:

1. **A row of the States option** of the field, which every item has.
2. **The value's `shared`,** by the same name: what it names it changes for this item, and everything else of the row stays. `null` takes a field away.
3. **The cell itself,** which can change any of it once more.

So a colour, a label, a background, a link, a scale with its limits and the two locks can each be set for the field, for an item or for one cell. [The format](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/docs/format.md#shared-cells) has the rules.

## Editing

![The selection wheel open over a field of hexagons: four states around a button with a cross, the pointer on the first, and its name, "Healthy", under the wheel](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/status-grid/docs/images/wheel-light.png)

![The same field with a brush: the state "Draining" is framed in the legend, two cells have been painted with it beside one which was in it already, and the tooltip of the cell under the pointer says "Draining"](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/status-grid/docs/images/brush-light.png)

- **States are painted with a brush.** The brush is one of the states. With it, a click gives a cell that state, and a drag gives it to every cell the pointer crosses, the first one included. A cell which has it already stays as it is. The brush belongs to the open form and is never stored. The legend shows it: its entry is framed, and the pointer is a crosshair over the cells.
- **Without a brush a click changes nothing.**
- **The selection wheel picks the brush.** A right click anywhere on the cells or between them opens it where the pointer is, or as near to it as the window leaves room, and so does holding the button down for a moment. On a Mac a click with the Control key is a right click here as everywhere. The states stand around a button with a cross; the label under the wheel names what the pointer is on. A click on a state makes it the brush.
- **A right click puts the brush away:** with a brush it opens nothing. So do Escape while a cell has the focus, a click on the brush in the legend, and the cross in the middle of the wheel. To change one brush for another, hold the button down for the wheel, or use the legend.
- **The wheel behaves like the menu of a right click.** It waits for a click of its own, so the button can be let go after a long press. A click anywhere else closes it and does nothing more, as do Escape, scrolling and leaving the window. A long press on the cells beside an open wheel opens a new one there, and so does a right click while there is no brush. With a brush, a right click there closes the wheel and puts the brush away, as it does without a wheel.
- **The legend picks the brush too:** a click on a state takes it. Where the **Legend** option is off, only the brush is shown, while there is one; with more than 60 states to pick from, every state is listed all the same.
- **The wheel arranges itself.** Two states stand to the left and the right of the middle, three in a triangle, four in a square, and up to eight share one ring. More are spread over two or more rings with the same number on each, or one more on the outer rings where that does not divide, so no ring is left with a single state, and each ring stands in the gaps of the one inside it. No two states overlap, whatever the shape and the size of the cells: a state is drawn at the size of a cell, between 26 and 44 pixels, and a square a little smaller, since it reaches into its corners. A status grid with more than 60 states to pick from has no wheel: its legend picks the brush.
- **The wheel offers states, and nothing else.** A cell which is written out with a colour of its own is no state: it is not in the wheel and not in the legend. A state which is reserved, or one the value's `choices` leave out, is not in the wheel either. The legend still lists a reserved state, and one which is left out while a cell is in it, as text and not as a button.
- **Resizing,** where **Resize Cells** is on: without a brush, press on a cell and drag. Up or to the right makes it larger, down or to the left makes it smaller, and Shift makes the drag ten times finer. The size is stored as the cell's `scale`, a number in the range of the field, on its steps. A cell at the minimum is not drawn, but its place still takes the pointer, so it can be dragged back. With a brush the drag paints: put the brush away to resize. **Escape takes a drag back** while the button is still down: the cell has the size it had, and after a drag which paints the cells have the states they had. Where someone else has written the value during the drag, theirs stays: a cell which was resized gets its size back, and what a drag has painted is kept.

  ![A field of rounded squares of different sizes on a grey background. One is being dragged larger, and the tooltip above it says its size alone: 86%](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/status-grid/docs/images/resize-light.png)

- **A reserved state** is one only a flow or a script gives, such as "failed" where people may only set "ok" and "paused": tick **Reserved** in its row of the States option. The wheel does not offer it, and its entry of the legend is not a button. It is still drawn and counted, and a cell which is in it can be painted over with another state.
- **A cell with a link** is followed by a click while there is no brush, and by Enter and Space: the pointer over it is a hand, also where a drag would resize the cell. A link to an item opens the item in a side drawer over the form, view-only, as a related item opens from a relational field. A link which is an address opens in a new tab; one into an app, such as `slack://...` or `mailto:...`, is handed to that app by the browser. With a brush a click paints, and the link waits. Links are followed in a read-only field too.

  ![A field of rounded squares, one for each of 27 services: most are green, three are striped in amber and one is red. The red one is under the pointer, and the tooltip above it says its text and where a click on it leads: "Payments · ↗ status.example.com"](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/status-grid/docs/images/links-light.png)

- **The tooltip** of a cell appears at once above the cell the pointer is on, or below it where the window leaves no room above, with an arrow which points at the cell, and is gone the moment the pointer leaves it. It says the text of the cell: a state's label, unless the cell brings its own, and the name of the state where it has no label. Where sizes say something it adds the size, as in "Healthy · 52%": that is wherever **Resize Cells** is on, and wherever a cell of the value is drawn smaller than its place. **Prefix** and **Suffix** set the text around the number. A link which is an address adds where it leads, as in "Down · ↗ status.example.com", since a cell shows no address of its own. A cell with none of these has no tooltip.
- **Without Tooltip** there is none at all, not for the keys and not while a cell is resized. What it would say is still what a screen reader is told about the cell.
- **While a drag resizes a cell,** the tooltip says the size alone and follows the drag.
- **A press which does not move changes nothing to look at:** the cell, the pointer and the tooltip stay as they are. Only a drag takes the tooltip away.
- **The keys:** the Tab key reaches the status grid, and the arrow keys, Home and End move between its cells, and bring the cell they reach into view. With a brush, Enter and Space paint the cell. Without one they open the wheel, as Alt with the Down key always does; there the arrow keys go round the states and through the middle, Home and End jump to the first and the last state, Enter and Space pick, and Escape and the Tab key close. On a cell with a link, Enter and Space without a brush follow the link instead. Where cells can be resized, the plus and the minus key change the cell by one step, and Page Up and Page Down by ten. Every other arrow with Alt, and every arrow with Control or the Command key, is left to the browser. So are Enter and Space with Control or the Command key, with which the app applies a drawer: they paint nothing on the way.
- **What does not change,** by any of these: an empty place, the state of a cell with `lockState`, and the size of a cell with `lockScale`. The two locks are apart, so a cell can keep its state and still be resized, or the other way round. A cell which is written out with a colour of its own has no state, so the brush leaves it alone, but it can be resized. A state which is reserved, or not among the value's `choices`, is never given: it is not in the wheel.
- **Without Paint States** there is no brush and no wheel, and the legend is only a legend. With **Resize Cells** off as well, the field is a picture with tooltips.
- **In a read-only field** nothing can be changed, whatever these options say: there is no brush and no wheel, and no drag resizes a cell. It is the same whether **Readonly** is ticked in the field's settings or a condition or the permissions of the user make the field read-only, and for one which turns read-only while its form is open: a drag which is under way ends there. A link is still followed, by a click and by Enter and Space.
- **In a drawer,** as where a related item is opened from a relational field, the field works as it does on a page of its own, the wheel and its keys included.
- **A value which changes while its form is open,** written by a flow, a script or another person, is drawn as it arrives. During a drag what they wrote stays, and the drag is laid over it: the cells it has painted, or the size it has given.

## What a value can say

The value lists the cells, and can do more than name the field's states: bring states of its own, change one of the field's for this item, set the number of cells in a row, leave places empty, lock the state or the size of a cell, give a cell a tooltip and a link to an item or to an address, draw a cell smaller than its place and give that place a background, and name the states the brush can be. [docs/format.md](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/docs/format.md) has all of it.

```json
{
	"columns": 3,
	"cells": ["ok", { "use": "ok", "scale": 50 }, null, { "use": "down", "tip": "Rack 4, since Tuesday" }, "warn", "ok"]
}
```

## Accessibility and themes

![The first form in the dark theme: the solid colours of the states are what they were, the tints and the see-through cells are darker with the dark page behind them, and the boxes, the legends and the grey behind the smaller cells follow the theme](https://raw.githubusercontent.com/dkrutsko/directus-extensions/main/packages/status-grid/docs/images/form-dark.png)

- **Roles.** A status grid which is only a reading is one image, whose name says how many cells there are and how many are in each state: "Disks: 98 cells. 88 Healthy, 7 Degraded, 3 Failed". Where something can be changed by hand it is a group of buttons, one for each cell, with one tab stop; a cell says which cell of how many it is, its text, where sizes say something its size, and that it has a link: "Cell 12 of 98: Degraded, 52%, link to status.example.com". An empty place is no cell and is not counted, so both ways of saying it name the same number of cells. A read-only status grid with links is such a group too, so its links can be reached by the keys. The selection wheel is a menu of radio items.
- **The keys.** Everything a pointer does has a key, as [Editing](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/README.md#editing) lists them. The tooltip of the cell the keys have focused is shown as for the pointer.
- **Themes.** The colour of a state is the one it was given, in every theme: use a theme variable such as `var(--theme--success)` for one which should follow the theme. Everything else comes from the theme's tokens, so light, dark and custom themes work.
- **Reduced motion.** The only animations are the wheel which opens and the tooltip which appears. Neither plays for a user who asked for less motion.
- **Forced colours.** Under a contrast theme of the system the cells, the legend and the wheel keep the colours of their states, since those are what a status grid says. The borders, the focus ring, the brush of the legend and the tooltip are drawn in the system's colours.
- **Print.** The cells and the swatches of the legend ask the browser to print their colours, which it leaves out of a print otherwise.
- **Right-to-left.** In a page which is read from right to left the rows of cells run from the right, and the left and the right arrow key swap. The cells themselves are not mirrored: an angle of 45 degrees rises to the right in every language.

## Compatibility

- **Directus.** Built and tested against 11.17.4. The `host` range starts at 11.15.0; earlier versions in that range and Directus 12 were not tried.
- **Browsers.** The browser tests run in Chromium, the engine of Chrome and Edge. **Safari, Firefox and touch screens are untested:** nothing was tried in Firefox or Safari, with a pen, or with a screen reader, and a finger only as Chromium emulates one. The dark theme and forced colours were tried as Chromium emulates them, print was not. The box of the cells lights up for the focus of the keys by `:has()`, which every current browser has.
- **A value which is replaced.** The interface draws a new value when the field is given one, as the form does after every change. A value which some other code changes in place, without replacing it, is not drawn anew.

## Limitations

- **Size.** A status grid can have 10,000 cells, 500 states and 60 states in the wheel. How it feels depends on how many cells there are: measured in Chromium on one machine, up to about 2,500 cells everything follows the pointer; at 5,000 a drag which paints or resizes is drawn about a dozen times a second; at 10,000 about five times, and the tooltip follows the pointer about fifteen times a second. Reading a value of 10,000 cells takes under three milliseconds: the rest is the browser, which draws that many shapes anew, and the form, which takes in the whole value with every change.
- **Touch.** On a touch screen a drag over the cells does not scroll the page while there is a brush, or wherever cells can be resized: the drag paints or resizes. Without a brush, and with resizing off, it scrolls. A touch screen has no hover, so a cell shows no tooltip there; only a drag which resizes shows the size. A long press opens the wheel under the finger, or beside it at an edge of the window, and lifting the finger leaves it open. None of this has been tried on a device.
- **Small cells.** Stripes and a checkerboard run together below a cell size of about 10 pixels, and sooner in a cell which is drawn small.
- **Patterns across cells.** Stripes and a checkerboard go on from a cell into its neighbours of the same state, as one pattern over the grid: see [the format](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/docs/format.md#patterns-go-on-from-cell-to-cell). That is for a gap of 0; with a gap the cells do not touch, and each is drawn as it is without one. A striped cell is its own mirror image: its stripes are whole and stand in the middle, with half a gap at each side. With a gap of 0 a hair of the form may show between two cells, where the browser smooths their edges.
- **Links.** A cell is no anchor of the page: a link cannot be opened in a background tab or copied from the menu of the browser, and an address is always opened in a new tab. Whether an address into an app opens anything depends on the app being installed, which the interface cannot know.
- **English only.** The names of six options are the app's own strings and follow its language: Tooltip, Prefix, Suffix, Minimum Value, Maximum Value, and Label in a row of States. Every other text of the options, the notices, and what a screen reader is told about a cell are in English.
- **No display.** In a table and in other layouts the field shows what Directus shows for JSON.

## Development

This package lives in the [directus-extensions](https://github.com/dkrutsko/directus-extensions) repository, whose README covers the setup, the test Directus and releasing. The test Directus has a demo of the interface with every option side by side, [described in its README](https://github.com/dkrutsko/directus-extensions/blob/main/sandbox/README.md#demos). After `npm install` in the repository root, run these in `packages/status-grid`:

```bash
npm run dev       # watch build, unminified
npm run check     # vue-tsc, then tsc over the tests
npm test          # vitest
npm run build
npm run validate
```

## License

[MIT](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/LICENSE)
