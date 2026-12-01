// What a status grid looks like on the page: where every cell is drawn, which look it has, what it says, and what
// the legend lists. Plain objects, with no Vue, DOM or Directus, so the unit tests run it in Node. The component
// draws what this file works out and nothing of its own.
import { aligned, columnsThatFit, frame, marks, outline } from './layout';
import type { Marks, Tiling } from './layout';
import { cleanText, destination, opens, paintable, resizable, seeThrough, sizeText, tally } from './grid';
import type { Fill, Link, StatusGrid } from './grid';

/** The outlines of the cells of a field, and what its patterns draw. */
export interface Shapes {
	upright: string;
	/** The outline of a triangle which points down. The other shapes have one outline, and this is it again. */
	flipped: string;
	/** A view box which holds one cell around its centre, for a swatch of the legend. */
	box: string;
	/** What the patterns draw, for the way a cell points and the angle of its fill as the shape draws it. */
	marks(flipped: boolean, angle: number | null): Marks;
}

/**
 * The outlines and the patterns of a tiling. What the patterns draw is worked out once for each way a cell points
 * and each angle, however many looks share it and however often the cells are drawn again.
 */
export function shapesOf(tiling: Tiling): Shapes {
	const { shape, size, staggered } = tiling;
	const known = new Map<string, Marks>();

	return {
		upright: outline(shape, size, false),
		flipped: outline(shape, size, true),
		// Room for the tallest outline around its centre: the corner of a hexagon is 0.58 of its width away.
		box: `${-size * 0.6} ${-size * 0.6} ${size * 1.2} ${size * 1.2}`,
		marks(flipped, angle) {
			const key = `${flipped ? 1 : 0} ${angle ?? ''}`;
			let drawn = known.get(key);

			if (!drawn) {
				// The stripes are one pattern over the whole grid, so they depend on how the cells stand.
				drawn = marks(shape, size, flipped, angle, staggered);
				known.set(key, drawn);
			}

			return drawn;
		},
	};
}

/** One look a cell can have: a fill, and for a triangle the way it points. It is drawn once, and every cell which has it refers to it. */
export interface Tile {
	id: string;
	fill: Fill;
	outline: string;
	/** The clip path of the outline, as a reference for an attribute. */
	clip: string;
	marks: Marks;
}

/** One cell as it is drawn. */
export interface DrawnCell {
	/** Its place in the list of the value. */
	index: number;
	x: number;
	y: number;
	flipped: boolean;
	/**
	 * What the element of the cell refers to, which is what the pointer meets and the keys focus: the look of the
	 * cell where it fills its place and nothing is behind it, the outline of its place otherwise.
	 */
	href: string;
	/** The look which is drawn within the outline of the place, scaled around the centre. `null`: there is none to draw. */
	look: string | null;
	scale: number;
	/** How large the look is drawn within the place, from 0 to 1. */
	share: number;
	minScale: number;
	maxScale: number;
	/** The colour of the place, where any of it shows. */
	background: string | null;
	/** What its tooltip says of it: its text, or else the name of its state. `null`: a cell without either. */
	tip: string | null;
	/** Where a click on the cell leads, where that is offered. `null`: nowhere. */
	link: Link | null;
	/** Where the address of a link leads, in a few words, for the tooltip. `null`: the cell has no address. */
	goes: string | null;
	/** The size as its tooltip says it. `null`: the sizes of this status grid say nothing. */
	size: string | null;
	/** What a screen reader is told, a link among it. Empty where the cells are no buttons, and nobody is told. */
	label: string;
	/** The brush can change its state, and a drag its size, where the field lets them. */
	paintable: boolean;
	resizable: boolean;
}

/** One entry of the legend. */
export interface Entry {
	name: string;
	label: string;
	href: string;
	count: number;
	/** It can be given by hand, so it can be the brush. */
	choice: boolean;
}

export interface Drawing {
	width: number;
	height: number;
	columns: number;
	/** How many places there are, the empty ones among them. */
	total: number;
	cells: DrawnCell[];
	byIndex: Map<number, DrawnCell>;
	legend: Entry[];
	/** What the selection wheel offers: the choices, in their order. */
	choices: Entry[];
	tiles: Tile[];
}

/** What of the field's options the drawing needs. */
export interface Look {
	tiling: Tiling;
	/** The cells of one row which the options ask for. `null`: as many as fit. */
	columns: number | null;
	/** The cells can be resized by hand. */
	resize: boolean;
	prefix: string;
	suffix: string;
	/** The page is read from right to left: the rows of cells run from the right. */
	rtl: boolean;
	/** Whether the user can read a collection: a link to an item of one which they cannot is not offered. */
	readable: (collection: string) => boolean;
	/** The scheme of the page, `http:` or `https:`, which says how an address is read. Not given: `https:`. */
	protocol?: string;
}

/** Whether two links lead to the same place. The value is read anew with every change, so the same link is a new object each time. */
function sameLink(one: Link | null, other: Link | null): boolean {
	if (one === null || other === null || typeof one === 'string' || typeof other === 'string') return one === other;

	return one.collection === other.collection && one.id === other.id;
}

function alike(one: DrawnCell, other: DrawnCell): boolean {
	for (const key of Object.keys(one) as (keyof DrawnCell)[]) {
		if (key === 'link' ? !sameLink(one.link, other.link) : one[key] !== other[key]) return false;
	}

	return true;
}

/** What a state is called whose name holds nothing to read, and which has no text of its own. */
export const UNNAMED = 'Unnamed';

/**
 * A question about a collection which is asked once for each collection, however many cells link to it: the
 * answer is a walk through the collections of the app, and ten thousand cells would walk it ten thousand times.
 * It is made anew for every draw, so an answer is never older than what is drawn with it.
 */
export function once(ask: (collection: string) => boolean): (collection: string) => boolean {
	const answers = new Map<string, boolean>();

	return (collection) => {
		let answer = answers.get(collection);

		if (answer === undefined) {
			answer = ask(collection);
			answers.set(collection, answer);
		}

		return answer;
	};
}

/**
 * What a screen reader is told of a status grid which is only a reading, and so one picture: the name of its
 * field, how many cells there are, and how many are in each state which has any.
 */
export function summaryOf(name: string, drawing: Pick<Drawing, 'cells' | 'legend'>): string {
	const cells = drawing.cells.length === 1 ? '1 cell' : `${drawing.cells.length} cells`;
	const parts = drawing.legend.filter((entry) => entry.count > 0).map((entry) => `${entry.count} ${entry.label}`);

	return `${name}: ${cells}${parts.length > 0 ? `. ${parts.join(', ')}` : ''}`;
}

/**
 * What the tooltip of a cell says: its text, its size and where its address leads, as far as it has them, or the
 * size alone while a drag resizes it. `null`: nothing.
 */
export function tipOf(cell: Pick<DrawnCell, 'tip' | 'size' | 'goes'>, sizeOnly: boolean): string | null {
	if (sizeOnly) return cell.size;

	// An address says where it leads, behind an arrow which points out of the page.
	const goes = cell.goes === null ? null : `\u2197 ${cell.goes}`;

	return [cell.tip, cell.size, goes].filter((part) => part !== null).join(' \u00b7 ') || null;
}

/**
 * Makes the function which draws the status grids of one field, again and again as its value changes.
 *
 * It keeps what it has drawn, so that what has not changed is the very object it was before, and whoever draws
 * the page can tell at a glance what to leave alone:
 *
 * - **A look keeps its id** for as long as the field is open. Numbered in the order the cells show them, the ids
 *   of all looks would move up when a cell near the start is painted with a look that used to come later, and
 *   every cell would have to be pointed at a new one.
 * - **The looks are listed in the order of their ids,** which is the order they were first seen in. Listed in
 *   the order the cells show them now, one would change its place in the page when such a cell is painted, and a
 *   look which is moved is drawn anew by every cell that refers to it.
 * - **A cell which is drawn as before is the same object,** and so is a look.
 *
 * `uid` is unique to the field on the page: it is the start of every id. `available` is the width the cells may
 * take, and `editable` whether anything can be done to a cell, by a change or by a link: only then is a cell a
 * button with a name.
 */
export function drawer(uid: string): (grid: StatusGrid, look: Look, shapes: Shapes, available: number, editable: boolean) => Drawing {
	// The number of every look which was ever drawn here, by its key. The id of a look ends in its number.
	const numbers = new Map<string, number>();
	let minted = 0;
	let tilesBefore = new Map<string, Tile>();
	let cellsBefore = new Map<number, DrawnCell>();

	return (grid, look, shapes, available, editable) => {
		const { tiling, resize, prefix, suffix, rtl, protocol } = look;
		const readable = once(look.readable);
		const columns = grid.columns ?? look.columns ?? columnsThatFit(tiling, available);
		const placed = frame(tiling, columns, grid.cells.length, rtl);

		const tiles = new Map<string, Tile>();

		function tileOf(fill: Fill, flipped: boolean): string {
			// The angle as the shape draws it: two which are drawn alike are one look.
			const angle = aligned(tiling.shape, fill.angle);
			const key = `${fill.pattern} ${fill.color} ${fill.accent ?? ''} ${angle ?? ''} ${flipped ? 1 : 0}`;
			let tile = tiles.get(key);

			if (!tile) {
				let number = numbers.get(key);

				if (number === undefined) {
					number = minted++;
					numbers.set(key, number);
				}

				const fresh: Tile = {
					id: `${uid}-t${number}`,
					fill,
					outline: flipped ? shapes.flipped : shapes.upright,
					clip: `url(#${uid}-c${flipped ? 1 : 0})`,
					marks: shapes.marks(flipped, angle),
				};

				// The fill of a look is told by its key, so one with the same key, outline and marks is the same look.
				const before = tilesBefore.get(key);
				tile = before && before.outline === fresh.outline && before.marks === fresh.marks ? before : fresh;
				tiles.set(key, tile);
			}

			return `#${tile.id}`;
		}

		const total = grid.cells.length;
		const cells: DrawnCell[] = [];

		// A screen reader is told which cell of how many one is. An empty place is no cell, and is not counted.
		const count = grid.cells.reduce((sum, cell) => (cell === null ? sum : sum + 1), 0);
		const byIndex = new Map<number, DrawnCell>();

		// Whether the sizes of the cells say something: they can be changed, or one of them is not the full size. Then
		// every cell says its size, in its tooltip and to a screen reader.
		const measured = resize || grid.cells.some((cell) => cell !== null && cell.share !== 1);

		// The name of a state is the text of a cell and of an entry of the legend which have no other. A value
		// writes it, so it is cleaned and cut as a `tip` is: once for each name, not for each cell. A name with
		// nothing in it to read, as one of spaces alone, would leave a button of the legend and a choice of the
		// wheel without a name, so such a state is called what it is.
		const names = new Map<string, string>();
		const nameOf = (name: string): string => {
			let text = names.get(name);

			if (text === undefined) {
				text = cleanText(name) || UNNAMED;
				names.set(name, text);
			}

			return text;
		};

		for (let index = 0; index < total; index++) {
			const cell = grid.cells[index];
			const place = placed.places[index];
			if (!cell || !place) continue;

			const whole = cell.share >= 1;
			const size = measured ? sizeText(cell.scale, prefix, suffix) : null;
			const tile = tileOf(cell.fill, place.flipped);

			// The background is behind the cell at any size. It is left out only where none of it would show: behind a
			// cell at its full size which is not see-through. Drawn there, it would edge the cell with a faint line.
			const background = cell.background !== null && (!whole || seeThrough(cell.fill)) ? cell.background : null;

			// A cell at its full size, with nothing behind it, is its look. Any other is the outline of its place, in
			// the colour of its background, with the look in it.
			const seated = !whole || background !== null;

			// A link is offered where it can lead somewhere. An address says where, since a cell shows none.
			const link = cell.link !== null && opens(cell.link, readable) ? cell.link : null;
			const goes = typeof link === 'string' ? destination(link, protocol) || null : null;

			// What the cell says: its text, or else the name of its state, as the legend calls a state which has no
			// text. The tooltip and a screen reader are told the same.
			const text = cell.tip ?? (cell.state === null ? null : nameOf(cell.state));

			let label = '';

			if (editable) {
				const leads = link === null ? '' : goes === null ? ', link' : `, link to ${goes}`;
				label = `Cell ${cells.length + 1} of ${count}${text === null ? '' : `: ${text}`}${size === null ? '' : `, ${size}`}${leads}`;
			}

			const fresh: DrawnCell = {
				index,
				x: place.x,
				y: place.y,
				flipped: place.flipped,
				href: seated ? `#${uid}-h${place.flipped ? 1 : 0}` : tile,
				look: !seated || cell.share <= 0 ? null : tile,
				scale: cell.scale,
				// Four decimals are finer than a screen draws.
				share: Math.round(cell.share * 10000) / 10000,
				minScale: cell.minScale,
				maxScale: cell.maxScale,
				background,
				tip: text,
				link,
				goes,
				size,
				label,
				paintable: paintable(cell),
				resizable: resizable(cell),
			};

			const before = cellsBefore.get(index);
			const drawn = before && alike(fresh, before) ? before : fresh;

			cells.push(drawn);
			byIndex.set(index, drawn);
		}

		const counts = tally(grid);
		const offered = new Set(grid.choices);
		const entries = new Map<string, Entry>();

		for (const state of grid.states) {
			// What can be painted, what a cell is in, and what a writer may yet give.
			if (!offered.has(state.name) && !counts.has(state.name) && !state.reserved) continue;

			entries.set(state.name, {
				name: state.name,
				label: state.tip ?? nameOf(state.name),
				href: tileOf(state.fill, false),
				count: counts.get(state.name) ?? 0,
				// Only a choice can be given by hand, so only such a one can be the brush.
				choice: offered.has(state.name),
			});
		}

		const choices = grid.choices.flatMap((name) => entries.get(name) ?? []);

		// The numbers of looks which are long gone are forgotten, so a field whose colours keep changing does not
		// keep them all.
		if (numbers.size > tiles.size * 2 + 256) {
			for (const key of numbers.keys()) {
				if (!tiles.has(key)) numbers.delete(key);
			}
		}

		tilesBefore = tiles;
		cellsBefore = byIndex;

		return {
			width: placed.width,
			height: placed.height,
			columns: placed.columns,
			total,
			cells,
			byIndex,
			legend: [...entries.values()],
			choices,
			tiles: [...tiles.entries()].sort(([one], [other]) => (numbers.get(one) ?? 0) - (numbers.get(other) ?? 0)).map(([, tile]) => tile),
		};
	};
}
