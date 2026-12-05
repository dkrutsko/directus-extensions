# The value format

This is the reference for whoever writes the value of a field which uses the **Status Grid** interface: a flow, a hook, a script that talks to the API, or a person with a JSON editor. The interface draws the cells it is given, in the order they are listed, and changes one only when someone paints over it or resizes it.

## At a glance

```json
{
	"shared": {
		"ok": { "color": "#2ECDA7", "tip": "Healthy" },
		"warn": { "color": "#FFA439", "tip": "Degraded" },
		"down": { "color": { "type": "stripes", "colors": ["#E35169", "#7A1F30"] }, "tip": "Down" }
	},
	"columns": 4,
	"cells": ["ok", "ok", "warn", null, { "use": "down", "tip": "Rack 4, since Tuesday" }, { "use": "ok", "scale": 50 }, { "color": "#6644FF" }]
}
```

This draws seven places in rows of four: two green cells, an amber one, an empty place, a red striped one with a tooltip of its own, a green one at half its size and a purple one. Any of the three states can be picked as the brush and painted onto the cells which have a state. The purple cell has none, so the brush leaves it alone.

## The status grid

A field without a status grid holds `null`, and text without a character in it counts as that. Any other value is the status grid itself: an object with these fields.

| Field | Value |
|---|---|
| `cells` | Required. A list with one entry per place, from left to right and from the top down. |
| `shared` | Optional. An object of cells by name: the states. See [Shared cells](#shared-cells). |
| `columns` | Optional. The number of cells in a row, from 1 to 1,000. Without it the field's option decides, and without that the width of the form. |
| `choices` | Optional. A list of names of shared cells: the states the selection wheel offers as the brush, in its order. Without it, every shared cell. A name which is listed twice is offered once, where it comes first. A [reserved](#shared-cells) one is never offered, whether it is named here or not. |

`shared`, `columns` and `choices` set to `null` count as left out. Any other field next to these is ignored and kept when a change by hand writes the value, so a writer can keep bookkeeping of its own there, such as a timestamp.

## Cells

An entry of `cells` is one of three things:

- **A string** is the name of a shared cell: `"ok"`. This is the usual form, and the one the brush writes.
- **An object** is a cell with fields of its own, all optional:

  | Field | Value | Meaning |
  |---|---|---|
  | `use` | string | The name of a shared cell to start from. It is the state of the cell. |
  | `color` | string or object | The [colour](#colours) of the cell, or a pattern of one colour or two. |
  | `background` | string | The [colour](#colours) of the cell's place, behind the cell: it shows around a cell that is drawn smaller than its place, and through a see-through one. See [the background of a cell](#the-background-of-a-cell). |
  | `tip` | string | The tooltip, and what a screen reader calls the cell. In a shared cell it is also the label in the legend. A cell which has a state and no `tip` says the name of the state, as the legend does. |
  | `link` | string or object | Where a click on the cell leads: an address, or an item of a collection. See [Links](#links). |
  | `lockState` | boolean | `true`: the brush leaves the state of the cell alone. Its size can still be changed. |
  | `lockScale` | boolean | `true`: a drag and the keys leave the size of the cell alone. Its state can still be painted. |
  | `scale` | number | The size of the cell, in the numbers of the field: its minimum is nothing, its maximum all of the place, which is the default. With the field's own range, from 0 to 100, `50` is half its width. The cell shrinks around its centre and its place stays where it is. In a shared cell it is the scale of every cell of that state which sets none of its own. See [the scale of a cell](#the-scale-of-a-cell). |
  | `minScale` | number | The least the scale can be. See [the limits of a scale](#the-limits-of-a-scale). |
  | `maxScale` | number | The most it can be. |

- **`null`** is a place which is left empty. Nothing is drawn there, and the cells after it keep their places.

A field set to `null` takes away what the shared cell had. Fields the format does not know are ignored.

**Which cells can be changed by hand.** A cell has a state when it names a shared cell, as a string or with `use`. The brush replaces that name with its own, by a click or a drag, and an object keeps its other fields. A cell without `use` is written out: it is drawn, and the brush leaves it alone. A state which is reserved, or not among the `choices`, can only be written: nobody can give it to a cell by hand. A cell which is in such a state can still be painted over with another one. Where the field lets cells be resized, a drag writes the `scale` of any cell, written out or not.

**Locks.** `lockState` keeps the state of a cell from the brush, and `lockScale` keeps its size from a drag and from the keys. They are apart: set both for a cell nothing changes by hand. Both are `false` unless they are set, and each must be `true` or `false`. In a shared cell a lock holds for every cell of that state which does not set its own, so `"sold": { "lockState": true }` makes every sold seat keep its state.

## Links

A cell can have a `link`, which a click on the cell follows. It takes one of two forms.

**An item** of a collection, written as the [JSON Table](https://github.com/dkrutsko/directus-extensions/blob/main/packages/json-table/docs/format.md#links) of this repository writes it:

```json
{ "use": "down", "link": { "collection": "disks", "id": "4" } }
```

The `id` is always a string, also for a numeric key. The item opens in a side drawer over the form, the way a related item opens from a relational field. The drawer is view-only, whatever the user's permissions.

**An address,** as text:

```json
{ "use": "down", "link": "https://status.example.com/disks/4" }
```

It is opened in a new tab. **An address can have any scheme,** so a link can lead into an app as well as to a page: `slack://channel?team=T1&id=C1`, `mailto:oncall@example.com`, `tel:+15550100`. The browser hands such an address to the app its scheme belongs to, usually after asking; where no app has that scheme, nothing happens. An address without a scheme is one of the Data Studio itself: `/admin/content/disks/4`. One which does not begin with a slash is read against the address of the Data Studio, which ends in `/admin/`, and not against the page the form is on: `content/disks/4` is the same page.

- **Three schemes are rejected:** `javascript:`, `data:` and `vbscript:`. Such an address is no place to go to: it is a script, which would run as whoever clicks the cell.
- **A click follows the link while there is no brush,** and so do Enter and Space on the cell. With a brush a click paints, as on any cell: put the brush away to follow a link. A drag from a cell still resizes it where that is on, and only a press which does not move is a click.
- **A link is followed in a read-only field too.** There it is all a click does.
- **A link to an item is only offered when its collection exists and the user may read it.** Otherwise the cell is a cell like any other. The interface cannot know whether the item itself exists: a link to one which does not, or which the user may not read, opens no drawer, and Directus shows its own "You don't have permission to access this" dialog.
- **Some ids are never offered,** and the cell is then a cell like any other too:
  - `+`, `.` and `..`, which name no item: the first is the form for a new one.
  - **In a system collection** (one whose name starts with `directus_`, such as `directus_users`), an id which holds `/`, `\`, `?`, `#`, `%`, a space or a control character. The keys of those collections, which are numbers, UUIDs and names, hold none of these, and such an id would not name an item: it would be a request to another place of the API, sent as whoever clicks. The key of an item of your own collections can hold anything.
- **The tooltip says where an address leads,** after an arrow: the host of a page (`↗ status.example.com`), the address of a page of the Data Studio as it was written, or the scheme of anything else with what follows it, up to a question mark (`↗ slack://channel`, `↗ mailto:oncall@example.com`, `↗ tel:+15550100`), in 60 characters at most. **A long host is cut at its start,** so that its end, which is the domain the click goes to, is always shown. A cell shows no address of its own, and whoever clicks it did not write it.
- **It is handed down like every other field of a cell.** A shared cell can have a link, which every cell of that state then has, and a cell takes it away with `null`.
- The legend and the selection wheel follow no link: an entry there stands for a state, not for a cell.

## Colours

A colour takes one of two forms, and nothing else:

- **A hex colour:** `#RGB`, `#RGBA`, `#RRGGBB` or `#RRGGBBAA`. It is the same colour in the light and the dark theme, so check both.
- **A theme variable** of the Data Studio, written `var(--theme--name)`, such as `var(--theme--primary)`, `var(--theme--success)`, `var(--theme--warning)`, `var(--theme--danger)` or `var(--theme--foreground-subdued)`. It follows the theme. The name is lower-case letters and digits, in parts joined by one dash or two, and the whole is 80 characters at most.

A colour name (`red`), `rgb()` and a `var()` with a fallback are rejected, and the status grid is then not drawn. A cell without a colour is a quiet grey of the theme.

`color` is either one colour, or an object for a pattern. A cell's `background` is always one colour.

A pattern:

```json
{ "type": "split", "colors": ["#2ECDA7", "#E35169"], "angle": 90 }
```

| `type` | What is drawn |
|---|---|
| `solid` | The cell in the first colour. The same as writing the colour alone. A second colour is taken and not used. |
| `split` | The cell cut in two through its middle: the first colour above the cut, the second below it. A cut which stands upright has the first colour to its left. Takes an `angle`. |
| `dot` | The cell in the first colour, with a dot of the second in its middle. |
| `stripes` | The cell in the first colour, with stripes of the second, as thick as the gaps between them. Takes an `angle`. |
| `checker` | A checkerboard which follows the sides of the shape, the first colour at the top left. A square, a rounded square and a circle have four rows and columns, a diamond the same board on its corner. A hexagon of either kind is cut into 24 triangles along its sides, and a triangle into nine smaller ones: those which point up in the first colour, those which point down in the second. |
| `hollow` | Only the edge of the cell, in the first colour. The second colour is the inside. |

**`colors` is one colour or two, for every type.** Two are a list. One is a list of one, or the colour alone:

```json
{ "type": "stripes", "colors": "#E35169" }
```

**With one colour, a faint tint of it takes the place of the second:** the other half of a split, the dot, every second field of a checkerboard, the inside of a hollow cell. Stripes are the other way round: the stripes are in the colour and the gaps between them in the tint, which keeps the thin half gaps at the sides of a cell faint. The tint is see-through, so it shows what lies behind the cell: the cell's [background](#the-background-of-a-cell) where it has one, and the form where it has none. No colour and more than two are rejected.

Patterns scale with the cell, and with its `scale`. Below about 10 pixels stripes and a checkerboard run together into a blend; the others still read.

### The angle of a split and of stripes

`angle` is a number of degrees, read as on a protractor: **`0` lies flat, `45` rises to the right ( / ), `90` stands upright, `135` rises to the left ( \ ).** It is the angle of the cut of a split, and of the stripes. A line has no direction, so 200 is the line at 20, and -45 the one at 135. The other patterns have no direction and ignore it.

**A shape draws the angles it has.** The value is written for an item and the shape is set for the field, so a value may name an angle its shape has not. It is then drawn at the nearest one the shape has, and the value keeps what was written: 30 in a square is drawn at 45, and at 30 again once the field is set to hexagons. An angle halfway between two is drawn at the one along a side, and of two along a side at the one which leans: in a hexagon 45 and 60 are drawn at 30, and 120 and 135 at 150. So two angles which mirror each other still do.

Without an `angle` both follow the shape:

| Shape | Split | Stripes |
|---|---|---|
| Square, rounded square, circle | 45, from corner to corner | 45 |
| Hexagon | 30, through two corners | 30, along two sides |
| Flat hexagon | 60, through two corners | 60, along two sides |
| Diamond | 90, from the top corner to the bottom one | 45, along two sides |
| Triangle | 90, from the point to the middle of the side across | 60, along a side |

The angles each shape has:

| Shape | Along a side | From corner to corner, or across the sides |
|---|---|---|
| Square, rounded square | 0, 90 | 45, 135 |
| Circle | as a square: 0, 90 | 45, 135 |
| Diamond | 45, 135 | 0, 90 |
| Hexagon (a corner at the top) | 30, 90, 150 | 0 |
| Flat hexagon (a side at the top) | 0, 60, 120 | 90 |
| Triangle | 0, 60, 120 | 30, 90, 150, which halve it |

So every shape but the triangle has four: flat, upright and two which lean.

### Patterns go on from cell to cell

**Stripes and a checkerboard are one pattern over the whole grid, of which each cell shows its part.** Where the gap of the field is 0, two neighbours with the same stripes are striped as one: the stripes of one go on in the other, without a seam. With a gap the cells do not touch and nothing joins; each cell is drawn as it is without one, so across a small gap the stripes of two neighbours still nearly meet.

- **Stripes** are as thick as the gaps between them. How thick depends on the shape, the angle and the size, since the pattern has to come back to itself from one cell to the next: about three stripes cross a cell, and a shape has them about as thick at one of its angles as at another. **A cell is its own mirror image, and every stripe in it is whole.** Where the stripes run along a side, the cell begins and ends with half a gap in its first colour, so the stripes stand in the middle of the cell and two neighbours share a whole gap. Where they run along no side, a stripe passes through the centre. **With one colour, the stripes are in the colour and the gaps in its tint,** so the half gaps at the sides are the faint ones.
- **A checkerboard** of squares has an even number of fields in a row, so the colours take turns across the side to the next cell. The triangles of a hexagon and of a triangle are coloured by the way they point, in every cell alike, so a triangle which points down is mostly in the second colour.
- **A split** is one line through the centre of its own cell, and a dot and a hollow cell are the cell's own: these do not go on.
- **A cell which is drawn smaller than its place** has the pattern smaller with it, so its pattern is its own.
- Circles in a honeycomb have no stripes at 45 and 135 degrees which fit the grid: there each circle has its own three.

## The scale of a cell

`scale` is the size of a cell as a number, in the numbers of the field. The field's options name a **Minimum Value** and a **Maximum Value**, which are 0 and 100 unless they are set: a cell at the minimum is drawn as nothing, a cell at the maximum fills its place, and a cell in between is drawn by its share of the way. So in a field from 0 to 100 the scale is a percentage, and in a field from 50 to 500 a cell at 275 is drawn at half its size.

- **A cell without a `scale` has the maximum,** which is the full size. Most cells have none.
- **Any number can be written.** One outside the range is drawn, and shown, at the end of the range. The value keeps what was written.
- **The tooltip shows the scale itself,** between the prefix and the suffix of the field's options: "320 GB".
- **By hand a scale is set on the steps of the field:** the minimum, the minimum plus one step, plus two, and so on. The field's **Step** option says how far apart they are; left empty it is 1 from a range of 100 on, 0.1 from 10 and 0.01 from 1. A writer is not held to the steps.

A value does not say what range it is in: the field does. The same `"scale": 50` is half of a field from 0 to 100, and nothing in a field from 50 to 500.

### The limits of a scale

`minScale` and `maxScale` are the least and the most the `scale` of a cell can be, in the same numbers. Without them they are the ends of the field's range.

- **A cell is drawn within its limits.** A scale below the least is drawn at the least, and one above the most at the most; the value keeps what was written. A cell without a `scale` is at its most.
- **A drag stops at them,** and so do the keys. A limit can always be reached, also where no step is on it. A cell whose least is its most cannot be resized.
- **`"scale": null` takes away the scale which was handed down,** as `null` does for every field: the cell is then at the maximum of the field, not at the scale of its state.
- **They are handed down like every other field of a cell,** each on its own, and each step can set another or take one away with `null`, which makes it the end of the field's range again: a row of **States**, then a shared cell of the value, then the cell.
- A limit beyond the range of the field is the end of the range. Where the least comes out above the most, the most counts for both, and the cell is held at it.

```json
{ "use": "ok", "scale": 320, "minScale": 200, "maxScale": 350 }
```

## The background of a cell

`background` is one [colour](#colours), not a pattern. It fills the place of the cell, in the shape of a cell at its full size, and the cell is drawn over it, at any size. So **it shows wherever the cell does not cover it:**

- around a cell which is smaller than its place, one with a `scale` below the field's maximum, where it keeps the place in sight. A cell at the minimum is its background alone.
- through a cell which is see-through, at its full size too: a pattern of one colour, whose second is a tint, and a hex colour written with an alpha (`#RRGGBBAA`). The tint is then a tint over the background, and stays the same as the cell is made smaller.

A cell at its full size in solid colours covers its background.

It is handed down like every other field of a cell, and each step can set another or take it away with `null`:

1. **The field:** its **Cell Background** option is the background of every cell, the ones which are written out too. Without it there is none.
2. **A state of the field:** a row of **States** can name its own.
3. **A shared cell of the value:** `"shared": { "down": { "color": "#E35169", "background": "#E3516933" } }`.
4. **The cell:** `{ "use": "down", "scale": 50, "background": "#00000011" }`.

A value's shared cell is laid over the field's state of the same name, as below, so it keeps the background of that state's row unless it names its own or takes it away with `null`.

```json
{ "use": "ok", "scale": 50, "background": "var(--theme--background-normal)" }
```

## Shared cells

`shared` holds cells by name. They are the states of the status grid: what the legend lists, and what the selection wheel offers as the brush.

- **The field has shared cells too:** its **States** option, where a row can say everything a shared cell can. So a state is set up in three places, each over the one before:

  1. **A row of the field's States option.** Every item has it.
  2. **The value's `shared`,** by the same name. It is laid over the row **field by field**: what it names it changes, and everything else of the row stays, its `reserved` too. `"down": { "tip": "Down since Tuesday" }` changes the label of the field's "down" for this item and keeps its colour, its link and its locks. `null` takes a field away: `"down": { "link": null }`.
  3. **The cell,** with `use`, in the same way: `{ "use": "down", "scale": 50 }`.

  A name only the value has is added after the field's. So a value can name the field's states without defining any, change one thing of one for this item, or bring all of its own.
- **`use` starts a shared cell from another one instead.** A value's `"down": { "use": "warn" }` is the state "warn" under the name "down": it starts from "warn" as it is, and nothing of the field's row "down" is kept. Use it to replace a state of the field as a whole, or name every field with `null`.
- **A shared cell can be reserved:** `"reserved": true` makes it a state which only a writer gives. The selection wheel and the legend do not offer it as the brush, and `choices` cannot bring it back. It is still drawn, listed in the legend and counted. The field's **States** option has it as **Reserved**. Only a shared cell reads this field: in an entry of `cells` it is ignored.
- A shared cell which uses another has that one's fields, and its own win, field by field, `reserved` among them. A row of the States option can do the same (**Based On**), and sees what a value has made of the state it starts from. A chain which leads back to itself is rejected, and so is one of more than 32, in whatever order the shared cells are written.
- **A row of the States option never rejects a value by what it holds.** Only the number of rows can: they count among the 500 shared cells of [the limits](#limits), and a field with more rows than that refuses every value. Rows which are based on each other in a circle are based on nothing, each of them, and so is a row at the end of a chain of more than 32. The three toggles of a row (**Reserved**, **Lock State**, **Lock Size**) say something only where they are on, so a row cannot take away a lock or a reservation of the state it is based on. A value can: `"lockState": false`.
- A name which is not a shared cell is rejected, and so is a shared cell which is not an object. Every shared cell is checked, whether a cell uses it or not. A name is taken as it is written, with its spaces; only the name of a row of the States option is taken without the spaces around it, since it is typed into a form.
- The order of the states is the order they are written in: the field's first. JSON keeps the order of an object's keys, except that names which are whole numbers (`"1"`, `"2"`) sort first in JavaScript: use `choices` when the order matters and the names are numbers.

## What a change by hand writes

The value as it was, with the one cell changed (a drag which paints changes one cell after the other). The brush is not in the value: it belongs to the form which is open. `shared`, `columns`, `choices`, the fields the format does not know and every other cell are kept as written. A field which held `null` and drew the cells of its options gets `{ "cells": [...] }` with every cell by the name of its state. A list is never made longer: only a cell which the value lists is written.

A value may be written while the form is open and someone drags over the cells. What was written stays, and the drag is laid over it: the cells it has painted, or the size it has given the one cell. Where both have changed the same cell, the drag wins.

- **The brush** writes the name of its state: over a string, or into the `use` of an object.
- **A resize** writes `scale` on a step of the field, as a plain number: 0.3, not 0.30000000000000004. A cell which was a string becomes `{ "use": "ok", "scale": 50 }`. A scale which is what the cell would have anyway (that of its state, or the maximum) is not written: the field is taken out, `null` too, and a cell which then holds nothing but `use` is a string again.

## Limits

| What | At most |
|---|---|
| Cells | 10,000 |
| Cells in a row (`columns`) | 1,000 |
| Shared cells, those of the field's options among them | 500 |
| Shared cells which each `use` the next | 32 |
| States the selection wheel shows | 60. With more to pick from there is no wheel, and the legend picks the brush. |
| The text of a tooltip (`tip`) | 200 characters. A longer one is cut and ends in three dots. |
| The address of a `link` | 2,000 characters |
| A colour | 80 characters |
| What the tooltip says of an address | 60 characters. A longer one is cut and says so with three dots: a path and a scheme at their end, a host at its start. |

In a `tip`, a line break and every other control character is drawn as a space, and the marks which turn the direction of the text around are taken out. The name of a shared cell is treated the same, and cut the same, wherever it is shown: it is the label of a state which has no `tip`. A name with nothing in it to read, as one of spaces alone, is shown as "Unnamed". A value over one of the first four limits is rejected, and so are an address and a colour which are too long. How a status grid of some thousand cells feels in a form is in the [README](https://github.com/dkrutsko/directus-extensions/blob/main/packages/status-grid/README.md#limitations).

## When a value is rejected

A value which does not follow this page is not drawn. The field shows a notice with the first thing it found, which names the place: `Cell 12` counts from 1, and a shared cell is named, as in `The shared cell "ook"`. The form stays whole whatever the value holds.

| The notice | What it means |
|---|---|
| `The value is not valid JSON.` | The field holds text which is no JSON. |
| `The value must be an object which holds "cells".` | The value is a list, a number or text. |
| `"cells" must be a list.` | `cells` is missing or something else. |
| `There can be 10,000 cells at most.` | |
| `Cell 3 must be the name of a shared cell, an object or null.` | An entry of `cells` is a number, a boolean or a list. |
| `…: there is no shared cell "ook".` | A cell or a shared cell names a state which neither the field nor the value defines. |
| `"choices": there is no shared cell "ook".` | So does `choices`. |
| `…: "use" must be the name of a shared cell.` | `use` is not text. |
| `"shared" must be an object of cells by name.` | |
| `The shared cell "ok" must be an object.` | |
| `There can be 500 shared cells at most.` | |
| `…: the shared cells use each other in a circle, or in a chain of more than 32.` | |
| `…: "reserved" must be true or false.` | Also for `lockState` and `lockScale`. |
| `…: "red" is not a hex color or a theme variable.` | A colour of `color`. Also for one of more than 80 characters. |
| `…: "color" must be a color or an object with "type" and "colors".` | |
| `…: the "type" of a color must be one of solid, split, dot, stripes, checker, hollow.` | |
| `…: "stripes" needs one color or two in "colors".` | `colors` is missing, empty or longer than two. |
| `…: "colors" must hold hex colors or theme variables.` | An entry of `colors` is not text. |
| `…: "angle" must be a number of degrees.` | |
| `…: "background" must be a hex color or a theme variable.` | |
| `…: "tip" must be text.` | |
| `…: "link" must be an address, or an object with "collection" and "id".` | A link is a number, a list or text without a character in it. |
| `…: the "collection" and the "id" of a link must each be text which is not empty.` | Also for an `id` which is a number: write `"4"`. |
| `…: a link cannot be a "javascript:" address.` | Also for `data:` and `vbscript:`. |
| `…: "https://" is not an address a link can open.` | The text names a scheme and nothing a browser could go to. Also for `https:` or `http:` with no host after it, which a site of the other scheme cannot open. |
| `…: a link can be 2,000 characters at most.` | |
| `…: "scale" must be a number.` | Also for `minScale` and `maxScale`. Text which holds a number is not one. |
| `"choices" must be a list of names of shared cells.` | `choices` is no list, or an entry of it is not text. |
| `"columns" must be a whole number from 1 to 1,000.` | |
| `The value could not be read.` | Something went wrong which this page does not foresee. Please report it. |
