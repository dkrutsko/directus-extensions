# Changelog

## 0.1.1

- First release published by the manual Publish workflow through npm trusted publishing, which validates the trusted publisher configuration. No functional changes.

## 0.1.0

- Initial release. The **Status Grid** interface (`status-grid`) for `json` fields: a grid of small shapes, one for each entry of the value, each in the colours of its state and at a size of its own.
- Seven shapes: squares, rounded squares, circles, hexagons, flat hexagons, triangles and diamonds, with a size and a gap, and for the first three in straight columns or staggered.
- A state is one colour or a pattern of two, or of one and its tint: a split, a dot, stripes, a checkerboard or a hollow cell. A split and stripes take an angle, drawn at the nearest the shape has, and stripes and checkerboards go on from a cell into its neighbours.
- States are set in the field, in the value, or both, and one which is reserved is never offered for painting. A row of the field's States option can say everything a value can say of a state, and the value's is laid over it field by field. A legend lists the states with the number of cells in each.
- Painting: a right click or a long press opens a selection wheel where a state is picked as the brush; a click then gives it to a cell and a drag paints with it. The legend picks the brush too, and alone where there are more than 60 states to pick from. It works the same where the form is opened in a drawer.
- Sizes: the scale of a cell is a number in a range of the field (Minimum Value, Maximum Value and Step, as the Meter of this repository has them), drawn as the size of the cell within its place, with limits which a state and a cell can set and a background for the place. Where the option is on, a drag and the keys change it, and Escape takes a drag back.
- A cell can have a link, which a click without a brush follows: an item of a collection opens in a view-only drawer over the form, as in the JSON Table of this repository, and an address of any scheme but those which run a script opens in a new tab or in the app it belongs to. An item of a system collection, such as a user, is linked only by an id which can be nothing but a key.
- The keys do what the pointer does: the arrow keys, Home and End move between the cells and bring the one they reach into view, Enter and Space paint, follow a link or open the wheel, and the plus and the minus key resize.
- A cell can lock its state, its size or both, bring a tooltip of its own, and be left out as an empty place. The tooltip says the text of a cell, or else the name of its state, and its size, with a prefix and a suffix, and can be turned off.
- The value is described in `docs/format.md`. One which does not follow it is not drawn, and the field shows the first problem found.
- In a page which is read from right to left the rows of cells run from the right.
- A status grid can have 10,000 cells, 500 states and 60 states in the wheel. Up to about 2,500 cells it follows the pointer without delay; the README says what to expect beyond.
- Targets Directus `^11.15.0`. Built against 11.17.4 and tested in Chromium; Safari, Firefox and touch screens are untested.
