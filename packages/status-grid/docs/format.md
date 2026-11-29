# The value format

This is the reference for whoever writes the value of a field which uses the **Status Grid** interface: a flow, a hook, a script that talks to the API, or a person with a JSON editor. The interface draws the cells it is given, in the order they are listed, and changes one only when someone paints over it or resizes it.

The format has a version, currently `1`.

## At a glance

```json
{
	"version": 1,
	"data": {
		"shared": {
			"ok": { "color": "#2ECDA7", "tip": "Healthy" },
			"warn": { "color": "#FFA439", "tip": "Degraded" },
			"down": { "color": { "type": "stripes", "colors": ["#E35169", "#7A1F30"] }, "tip": "Down" }
		},
		"columns": 4,
		"cells": ["ok", "ok", "warn", null, { "use": "down", "tip": "Rack 4, since Tuesday" }, { "use": "ok", "scale": 0.5 }, { "color": "#6644FF" }]
	}
}
```

This draws seven places in rows of four: two green cells, an amber one, an empty place, a red striped one with a tooltip of its own, a green one at half its size and a purple one. Any of the three states can be picked as the brush and painted onto the cells which have a state. The purple cell has none, so the brush leaves it alone.

## The wrapper

A field without a status grid holds `null`. Any other value is an object with these fields:

| Field | Value |
|---|---|
| `version` | Always the number `1`. |
| `data` | The status grid: an object. |

Any other field next to these is ignored and kept when a change by hand writes the value, so a writer can keep bookkeeping of its own there, such as a timestamp.

## The status grid

| Field | Value |
|---|---|
| `cells` | Required. A list with one entry per place, from left to right and from the top down. |
| `shared` | Optional. An object of cells by name: the states. See [Shared cells](#shared-cells). |
| `columns` | Optional. The number of cells in a row, from 1 to 1,000. Without it the field's option decides, and without that the width of the form. |
| `choices` | Optional. A list of names of shared cells: the states the selection wheel offers as the brush, in its order. Without it, every shared cell. A [reserved](#shared-cells) one is never offered, whether it is named here or not. |

A status grid can have 10,000 cells. Other fields in `data` are ignored and kept.

## Cells

An entry of `cells` is one of three things:

- **A string** is the name of a shared cell: `"ok"`. This is the usual form, and the one the brush writes.
- **An object** is a cell with fields of its own, all optional:

  | Field | Value | Meaning |
  |---|---|---|
  | `use` | string | The name of a shared cell to start from. It is the state of the cell. |
  | `color` | string or object | The [colour](#colours) of the cell, or a pattern of two. |
  | `tip` | string | The tooltip, and what a screen reader calls the cell. In a shared cell it is also the label in the legend. |
  | `lockState` | boolean | `true`: the brush leaves the state of the cell alone. Its size can still be changed. |
  | `lockScale` | boolean | `true`: a drag and the keys leave the size of the cell alone. Its state can still be painted. |
  | `scale` | number from 0 to 1 | How large the cell is drawn within its place: `1` is all of it, which is the default, `0.5` half its width, `0` nothing. The cell shrinks around its centre and its place stays where it is. In a shared cell it is the scale of every cell of that state which sets none of its own. |

- **`null`** is a place which is left empty. Nothing is drawn there, and the cells after it keep their places.

A field set to `null` takes away what the shared cell had. Fields the format does not know are ignored.

**Which cells can be changed by hand.** A cell has a state when it names a shared cell, as a string or with `use`. The brush replaces that name with its own, by a click or a drag, and an object keeps its other fields. A cell without `use` is written out: it is drawn, and the brush leaves it alone. A state which is reserved, or not among the `choices`, can only be written: nobody can give it to a cell by hand. A cell which is in such a state can still be painted over with another one. Where the field lets cells be resized, a drag writes the `scale` of any cell, written out or not.

**Locks.** `lockState` keeps the state of a cell from the brush, and `lockScale` keeps its size from a drag and from the keys. They are apart: set both for a cell nothing changes by hand. Both are `false` unless they are set, and each must be `true` or `false`. In a shared cell a lock holds for every cell of that state which does not set its own, so `"sold": { "lockState": true }` makes every sold seat keep its state. There is no `locked`: an earlier draft had it for both at once, and it is ignored now, as every field the format does not know.

## Colours

A colour takes one of two forms, and nothing else:

- **A hex colour:** `#RGB`, `#RGBA`, `#RRGGBB` or `#RRGGBBAA`. It is the same colour in the light and the dark theme, so check both.
- **A theme variable** of the Data Studio, written `var(--theme--name)`, such as `var(--theme--primary)`, `var(--theme--success)`, `var(--theme--warning)`, `var(--theme--danger)` or `var(--theme--foreground-subdued)`. It follows the theme.

A colour name (`red`), `rgb()` and a `var()` with a fallback are rejected, and the status grid is then not drawn. A cell without a colour is a quiet grey of the theme.

`color` is either one colour, or an object for a pattern:

```json
{ "type": "split", "colors": ["#2ECDA7", "#E35169"] }
```

| `type` | `colors` | What is drawn |
|---|---|---|
| `solid` | one | The cell in that colour. The same as writing the colour alone. |
| `split` | two | The cell cut in two from corner to corner: the first colour at the top left, the second at the bottom right. In a hexagon of either kind the cut is also parallel to two of its sides. A diamond and a triangle are cut down the middle, with the second colour to the right. |
| `dot` | two | The cell in the first colour, with a dot of the second in its middle. |
| `stripes` | two | The cell in the first colour, with slanted stripes of the second. They run along a side of the shape where it has a slanted one (a hexagon of either kind, a triangle, a diamond), with a stripe on that side, so four stripes cross a hexagon and the outer two lie on its sides. In a square and a circle three stripes run from corner to corner. |
| `hollow` | one | Only the edge of the cell, with a faint tint inside. |

Patterns scale with the cell, and with its `scale`. Below about 10 pixels stripes run together into a blend; the others still read.

## Shared cells

`shared` holds cells by name. They are the states of the status grid: what the legend lists, and what the selection wheel offers as the brush.

- **The field has shared cells too:** its **States** option. The value's `shared` is laid over them by name. A name which both have is the value's, as a whole: none of the field's settings for it are kept, so a value which redefines a reserved state says `reserved` again where it should stay so. A name only the value has is added after the field's. So a value can name the field's states without defining any, change one for this item, or bring all of its own.
- **A shared cell can be reserved:** `"reserved": true` makes it a state which only a writer gives. The selection wheel and the legend do not offer it as the brush, and `choices` cannot bring it back. It is still drawn, listed in the legend and counted. The field's **States** option has it as **Reserved**. Only a shared cell reads this field: in an entry of `cells` it is ignored.
- A shared cell can `use` another one, and its own fields win, field by field, `reserved` among them. A chain which leads back to itself is rejected, and so is one of more than 32.
- A name which is not a shared cell is rejected, and so is a shared cell which is not an object. Every shared cell is checked, whether a cell uses it or not.
- The order of the states is the order they are written in: the field's first. JSON keeps the order of an object's keys, except that names which are whole numbers (`"1"`, `"2"`) sort first in JavaScript: use `choices` when the order matters and the names are numbers.

## What a change by hand writes

The value as it was, with the one cell changed (a drag which paints changes one cell after the other). The brush is not in the value: it belongs to the form which is open. The wrapper's other fields, `shared`, `columns`, `choices` and every other cell are kept as written. A field which held `null` and drew the cells of its options gets `{ "version": 1, "data": { "cells": [...] } }` with every cell by the name of its state.

- **The brush** writes the name of its state: over a string, or into the `use` of an object.
- **A resize** writes `scale` in hundredths. A cell which was a string becomes `{ "use": "ok", "scale": 0.5 }`. A scale which is what the cell would have anyway (that of its state, or 1) is not written: the field is taken out, and a cell which then holds nothing but `use` is a string again.

## When a value is rejected

A value which does not follow this page is not drawn. The field shows a notice which names the place, such as `Cell 12: there is no shared cell "ook".`
