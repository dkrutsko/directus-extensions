// The geometry of a status grid: where each cell stands and what its outline is. Plain numbers and strings, with no
// Vue, DOM or Directus, so the unit tests run it in Node.

export const SHAPES = ['square', 'rounded', 'circle', 'hexagon', 'flat-hexagon', 'triangle', 'diamond'] as const;
export type Shape = (typeof SHAPES)[number];

/** The shapes which stand in straight columns unless they are asked to be staggered. The others have one arrangement. */
export const STAGGERABLE: readonly Shape[] = ['square', 'rounded', 'circle'];

export interface Tiling {
	shape: Shape;
	/** Every second row starts half a cell further along. Only read for the shapes of `STAGGERABLE`. */
	staggered: boolean;
	/** The width of one drawn cell, in pixels. */
	size: number;
	/** The distance between the edges of two neighbours, in pixels. */
	gap: number;
}

export interface Place {
	/** The centre of the cell. For a triangle that is its centroid. */
	x: number;
	y: number;
	/** A triangle which points down. Always `false` for the other shapes. */
	flipped: boolean;
}

export interface Frame {
	width: number;
	height: number;
	columns: number;
	rows: number;
	places: Place[];
}

const ROOT2 = Math.SQRT2;
const ROOT3 = Math.sqrt(3);

/**
 * How the cells of a shape repeat: the step along a row, the step from one row to the next, how far every second
 * row is shifted along (`shift`), and how far every second column is moved down (`drop`). The steps are those of
 * a tiling whose tiles are `gap` apart on every side, so the gap is the same between any two neighbours: beside,
 * above and across a corner.
 *
 * - Squares and circles in straight columns step by their width and the gap, both ways.
 * - Staggered squares are laid like bricks. Staggered circles and hexagons are packed like a honeycomb, whose rows
 *   are closer than its columns by the factor √3 / 2. A hexagon has a corner at its top and is `size` wide between
 *   its flat sides.
 * - A flat hexagon is the same honeycomb turned by a quarter: it has a flat side at its top and is `size` wide
 *   between two corners, so it is the smaller hexagon at the same size. Its columns are closer than its rows, and
 *   every second column stands half a row lower.
 * - Diamonds are squares on a corner, `size` across. Their rows are half a diamond apart, every second one shifted.
 * - Triangles point up and down in turn, and each row starts with the other one. The steps are those of the larger
 *   triangle which holds one cell and half the gap around it.
 */
function lattice(tiling: Tiling): { stepX: number; stepY: number; shift: number; drop: number } {
	const pitch = tiling.size + tiling.gap;

	switch (tiling.shape) {
		case 'hexagon':
			return { stepX: pitch, stepY: (pitch * ROOT3) / 2, shift: pitch / 2, drop: 0 };
		case 'flat-hexagon': {
			// From one flat side to the one across, and the gap.
			const across = (tiling.size * ROOT3) / 2 + tiling.gap;
			return { stepX: (across * ROOT3) / 2, stepY: across, shift: 0, drop: across / 2 };
		}
		case 'circle':
			return tiling.staggered
				? { stepX: pitch, stepY: (pitch * ROOT3) / 2, shift: pitch / 2, drop: 0 }
				: { stepX: pitch, stepY: pitch, shift: 0, drop: 0 };
		case 'diamond': {
			const across = tiling.size + tiling.gap * ROOT2;
			return { stepX: across, stepY: across / 2, shift: across / 2, drop: 0 };
		}
		case 'triangle': {
			const side = tiling.size + tiling.gap * ROOT3;
			return { stepX: side / 2, stepY: (side * ROOT3) / 2, shift: 0, drop: 0 };
		}
		default:
			return { stepX: pitch, stepY: pitch, shift: tiling.staggered ? pitch / 2 : 0, drop: 0 };
	}
}

/** How far a cell reaches from its centre: to the left and right, up and down. */
export function reach(tiling: Tiling, flipped: boolean): { x: number; up: number; down: number } {
	const half = tiling.size / 2;

	if (tiling.shape === 'hexagon') return { x: half, up: tiling.size / ROOT3, down: tiling.size / ROOT3 };
	if (tiling.shape === 'flat-hexagon') return { x: half, up: (tiling.size * ROOT3) / 4, down: (tiling.size * ROOT3) / 4 };

	if (tiling.shape === 'triangle') {
		const far = tiling.size / ROOT3;
		const near = tiling.size / (2 * ROOT3);
		return flipped ? { x: half, up: near, down: far } : { x: half, up: far, down: near };
	}

	return { x: half, up: half, down: half };
}

/**
 * How many cells of a row fit into `available` pixels: at least one. A shifted row is counted in, so the answer
 * does not change when the cells run into a second row.
 */
export function columnsThatFit(tiling: Tiling, available: number): number {
	const { stepX, shift } = lattice(tiling);
	const fit = Math.floor((available - tiling.size - shift) / stepX) + 1;

	return Number.isFinite(fit) && fit > 1 ? fit : 1;
}

/**
 * Where `count` cells stand in rows of `columns`, from left to right and from the top down, and the size of the
 * drawing which holds them. The first cell touches the top and the left edge of it.
 *
 * `mirrored` is for a page which is read from right to left: the rows run from the right, and the first cell
 * touches the right edge. It is the same drawing seen in a mirror, cell for cell, and the cells themselves are not
 * turned: every tiling here is its own mirror image, so the cells still stand a whole number of steps apart, and
 * stripes and checkerboards go on from one into the next as they do from the left.
 */
export function frame(tiling: Tiling, columns: number, count: number, mirrored = false): Frame {
	const perRow = Math.max(1, Math.floor(columns));
	const { stepX, stepY, shift, drop } = lattice(tiling);
	const places: Place[] = [];

	let left = Infinity;
	let top = Infinity;
	let right = -Infinity;
	let bottom = -Infinity;

	for (let index = 0; index < count; index++) {
		const row = Math.floor(index / perRow);
		const column = index % perRow;
		const flipped = tiling.shape === 'triangle' && (row + column) % 2 === 1;

		// The centroid of a triangle is a third of its height from its base: a row holds both kinds, so the two
		// stand at different heights within it.
		const x = column * stepX + (row % 2 === 1 ? shift : 0);
		const y = tiling.shape === 'triangle' ? row * stepY + (flipped ? stepY / 3 : (2 * stepY) / 3) : row * stepY + (column % 2 === 1 ? drop : 0);

		const extent = reach(tiling, flipped);

		left = Math.min(left, x - extent.x);
		right = Math.max(right, x + extent.x);
		top = Math.min(top, y - extent.up);
		bottom = Math.max(bottom, y + extent.down);

		places.push({ x, y, flipped });
	}

	if (places.length === 0) return { width: 0, height: 0, columns: perRow, rows: 0, places };

	for (const place of places) {
		place.x = round(mirrored ? right - place.x : place.x - left);
		place.y = round(place.y - top);
	}

	return {
		width: round(right - left),
		height: round(bottom - top),
		columns: perRow,
		rows: Math.ceil(count / perRow),
		places,
	};
}

/** Two decimals are finer than a screen draws, and keep the drawing short. */
function round(value: number): number {
	return Math.round(value * 100) / 100;
}

function points(list: [number, number][]): string {
	return `M${list.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}Z`;
}

/** The corners of a regular polygon around the origin, the first one at `start` degrees (0 is to the right, 90 is down). */
function polygon(corners: number, radius: number, start: number): [number, number][] {
	return Array.from({ length: corners }, (_, corner) => {
		const angle = ((start + (360 / corners) * corner) * Math.PI) / 180;
		return [radius * Math.cos(angle), radius * Math.sin(angle)];
	});
}

/**
 * The corners of one cell around its centre, in the order of its outline. A circle has none, and a rounded square
 * has those of the square it is cut from.
 */
function cornersOf(shape: Shape, size: number, flipped: boolean): [number, number][] | null {
	const half = size / 2;

	switch (shape) {
		case 'circle':
			return null;
		case 'hexagon':
			return polygon(6, size / ROOT3, -90);
		case 'flat-hexagon':
			return polygon(6, half, 0);
		case 'triangle':
			return polygon(3, size / ROOT3, flipped ? 90 : -90);
		case 'diamond':
			return polygon(4, half, -90);
		default:
			return [
				[-half, -half],
				[half, -half],
				[half, half],
				[-half, half],
			];
	}
}

/** The outline of one cell as the `d` of an SVG path, around the centre the cell is placed by. */
export function outline(shape: Shape, size: number, flipped = false): string {
	const half = size / 2;

	switch (shape) {
		case 'circle': {
			const r = round(half);
			return `M${-r} 0A${r} ${r} 0 1 0 ${r} 0A${r} ${r} 0 1 0 ${-r} 0Z`;
		}
		case 'rounded': {
			const h = round(half);
			const r = round(size / 4);
			const inner = round(half - size / 4);
			return (
				`M${-inner} ${-h}H${inner}A${r} ${r} 0 0 1 ${h} ${-inner}V${inner}A${r} ${r} 0 0 1 ${inner} ${h}` +
				`H${-inner}A${r} ${r} 0 0 1 ${-h} ${inner}V${-inner}A${r} ${r} 0 0 1 ${-inner} ${-h}Z`
			);
		}
		default:
			return points(cornersOf(shape, size, flipped) ?? []);
	}
}

export interface Marks {
	/** The part of a cell which a split fills with the second colour, before it is cut to the outline. */
	split: string;
	/** The lines of the stripes, before they are cut to the outline, and how thick they are drawn. */
	stripes: string;
	stripeWidth: number;
	/** The fields of a checkerboard which are in the second colour, before they are cut to the outline. */
	checker: string;
	/** The radius of the dot. */
	dot: number;
	/**
	 * The other part of a pattern: what the first colour fills, before it is cut to the outline. A fill of one
	 * colour draws it over a faint tint of the whole cell, which so shows where the second colour would be. The
	 * dot is the outline with the dot left out of it, to be filled by the even-odd rule. Stripes have no such
	 * part: those of one colour are the stripes themselves, in the colour, on the tint.
	 */
	first: { split: string; checker: string; dot: string };
	/** How thick the line of a hollow cell is. It is drawn twice as thick and cut to the outline, so it lies inside. */
	rim: number;
}

/**
 * The angle of the line which splits a cell in two, and of its stripes, where a fill names none. In degrees as a
 * protractor reads them: 0 lies flat, 45 rises to the right, 90 stands upright, 135 rises to the left. Both follow
 * the shape and do not cut across it at an angle of their own.
 *
 * - **A split runs from corner to corner.** In a hexagon that line is also parallel to two of its sides. A diamond
 *   is split between its top and its bottom corner. A triangle has no corner opposite a corner, so it is split
 *   from its point to the middle of the side across.
 * - **Stripes are parallel to a side** where the shape has a slanted one: 30 degrees in a hexagon, 60 in a flat
 *   hexagon, whose split follows them as it does in the other one, 60 in a triangle
 *   (a side of the one which points up and of the one which points down alike), 45 in a diamond. A square and a
 *   circle have none, so their stripes follow the split, from corner to corner.
 */
export const DEFAULT_ANGLE: Record<Shape, { split: number; stripes: number }> = {
	square: { split: 45, stripes: 45 },
	rounded: { split: 45, stripes: 45 },
	circle: { split: 45, stripes: 45 },
	hexagon: { split: 30, stripes: 30 },
	'flat-hexagon': { split: 60, stripes: 60 },
	triangle: { split: 90, stripes: 60 },
	diamond: { split: 90, stripes: 45 },
};

/**
 * The angles a split and stripes can have in a shape: those which run along one of its sides, and those which run
 * from corner to corner or straight across its sides.
 *
 * - A square has flat, upright and its two diagonals. A circle has no sides and takes those of the square.
 * - A hexagon has the three angles of its sides and the one straight across them which lies flat; a flat hexagon
 *   has those of its sides and the one which stands upright. So both have flat, upright and two diagonals. The
 *   other two lines which mirror a hexagon, such as 60 and 120 degrees in one with a corner at its top, are left
 *   out, by decision: a hexagon has four angles, as a square has.
 * - A triangle has the three of its sides and the three which halve it.
 *
 * The order is the order of preference between two angles which are equally near: see `aligned`.
 */
export const ANGLES: Record<Shape, { along: readonly number[]; across: readonly number[] }> = {
	square: { along: [0, 90], across: [45, 135] },
	rounded: { along: [0, 90], across: [45, 135] },
	circle: { along: [0, 90], across: [45, 135] },
	hexagon: { along: [30, 150, 90], across: [0] },
	'flat-hexagon': { along: [60, 120, 0], across: [90] },
	triangle: { along: [60, 120, 0], across: [30, 150, 90] },
	diamond: { along: [45, 135], across: [0, 90] },
};

/**
 * The angle a shape draws for the angle a fill names: the nearest one the shape has. A fill is written for a value
 * and the shape is set for a field, so a value may name an angle its shape has not, such as 30 degrees in a
 * square, which is drawn at 45.
 *
 * An angle halfway between two goes to the one along a side, and of two along a side to the one which leans: 45
 * degrees in a hexagon is drawn at 30 and 135 at 150, 60 at 30 and 120 at 150. Either way two angles which mirror
 * each other left and right still do.
 */
export function aligned(shape: Shape, angle: number | null): number | null {
	if (angle === null || !Number.isFinite(angle)) return null;

	const turn = ((angle % 180) + 180) % 180;
	const angles = ANGLES[shape];

	let nearest = turn;
	let least = Infinity;

	for (const candidate of [...angles.along, ...angles.across]) {
		const apart = Math.min(Math.abs(turn - candidate), 180 - Math.abs(turn - candidate));

		if (apart < least - 1e-9) {
			nearest = candidate;
			least = apart;
		}
	}

	return nearest;
}

/**
 * How many fields of a checkerboard lie along one side of a shape. A square has that many rows and columns. A
 * hexagon is cut into triangles, that many along each of its sides, and a triangle into smaller ones.
 *
 * The board of a square has an even number, so that it goes on from one cell into the next: with an odd one the
 * same colour would meet itself where two cells touch.
 */
export const CHECKS: Record<Shape, number> = {
	square: 4,
	rounded: 4,
	circle: 4,
	diamond: 4,
	hexagon: 2,
	'flat-hexagon': 2,
	triangle: 3,
};

/**
 * The fields of a checkerboard which are in the second colour, with `checks` fields along a side. It follows the
 * sides of the shape, so it has one direction and takes no angle.
 *
 * - A square, a rounded square and a circle have rows and columns, the field at the top left in the first colour.
 * - A diamond has the same board, turned on its corner with it.
 * - A hexagon has no board of squares which follows six sides: it is cut into triangles along its sides, each in
 *   the other colour than its neighbours. With one field along a side these are the six which meet in the middle,
 *   with two there are 24.
 * - A triangle is cut into smaller triangles: those which point up are in the first colour and those which point
 *   down in the second, whichever way the cell itself points. So a cell which points down is mostly in the second
 *   colour, and the board goes on from a cell into its neighbours.
 *
 * Every one of these goes on from one cell into the next where the cells touch, as one board over all of them.
 *
 * `part` asks for the other fields instead, those of the first colour.
 */
export function checker(shape: Shape, size: number, flipped = false, checks = CHECKS[shape], part: 'second' | 'first' = 'second'): string {
	// In a triangle which points down, the fields which point as the cell does are those of the second colour.
	const second = (part === 'second') !== (shape === 'triangle' && flipped);
	const count = Math.max(1, Math.floor(checks));
	const fields: [number, number][][] = [];

	if (shape === 'hexagon' || shape === 'flat-hexagon') {
		// The triangles of the lattice whose points are the corners and the centre of a hexagon with a corner to the
		// right, which a flat hexagon is. The other hexagon is that one turned by 30 degrees.
		const radius = shape === 'hexagon' ? size / ROOT3 : size / 2;
		const side = radius / count;
		const inside = (radius * ROOT3) / 2;
		const turn = shape === 'hexagon' ? Math.PI / 6 : 0;
		const at = (i: number, j: number): [number, number] => [side * (i + j / 2), (side * j * ROOT3) / 2];

		for (let i = -2 * count; i < 2 * count; i++) {
			for (let j = -2 * count; j < 2 * count; j++) {
				const field = second ? [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] : [at(i, j), at(i + 1, j), at(i, j + 1)];
				const x = (field[0]![0] + field[1]![0] + field[2]![0]) / 3;
				const y = (field[0]![1] + field[1]![1] + field[2]![1]) / 3;

				// Its middle lies within the three pairs of sides.
				if (Math.max(Math.abs(y), Math.abs((x * ROOT3) / 2 + y / 2), Math.abs((x * ROOT3) / 2 - y / 2)) >= inside) continue;

				fields.push(field.map(([px, py]): [number, number] => [px * Math.cos(turn) - py * Math.sin(turn), px * Math.sin(turn) + py * Math.cos(turn)]));
			}
		}
	} else if (shape === 'triangle') {
		const [a, b, c] = cornersOf(shape, size, flipped) as [[number, number], [number, number], [number, number]];
		const at = (i: number, j: number): [number, number] => [
			a[0] + ((b[0] - a[0]) * i + (c[0] - a[0]) * j) / count,
			a[1] + ((b[1] - a[1]) * i + (c[1] - a[1]) * j) / count,
		];

		for (let i = 0; i < count; i++) {
			if (second) for (let j = 0; i + j < count - 1; j++) fields.push([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
			else for (let j = 0; i + j < count; j++) fields.push([at(i, j), at(i + 1, j), at(i, j + 1)]);
		}
	} else {
		// A board over the square, or over the square a diamond is: that one is turned by 45 degrees afterwards.
		const turned = shape === 'diamond';
		const board = turned ? size / ROOT2 : size;
		const step = board / count;
		const place = ([x, y]: [number, number]): [number, number] => (turned ? [(x - y) / ROOT2, (x + y) / ROOT2] : [x, y]);

		for (let row = 0; row < count; row++) {
			for (let column = 0; column < count; column++) {
				if (((row + column) % 2 === 1) !== second) continue;

				const left = -board / 2 + column * step;
				const top = -board / 2 + row * step;
				fields.push([place([left, top]), place([left + step, top]), place([left + step, top + step]), place([left, top + step])]);
			}
		}
	}

	return fields.map(points).join('');
}

/** The greatest length which goes into both of two lengths a whole number of times, or 0 where there is none. */
function common(one: number, other: number): number {
	let large = Math.max(Math.abs(one), Math.abs(other));
	let small = Math.min(Math.abs(one), Math.abs(other));
	const close = large * 1e-6;

	while (small > close) {
		const rest = large % small;
		large = small;
		// A rest of nearly the whole divisor is no rest, but the rounding of one.
		small = rest > large - close ? 0 : rest;
	}

	return large;
}

export interface Stripes {
	/** The direction the stripes run in, on the screen. */
	dx: number;
	dy: number;
	/** From the middle of one stripe to the middle of the next. A stripe is half of it thick, and so is a gap. */
	period: number;
	/** How far the middle of one of the stripes is from the centre of the cell, across the stripes. */
	first: number;
	/** The stripes go on from this cell into its neighbours. */
	joined: boolean;
}

/**
 * How wide the body of a shape is, as a part of its size: what the thickness of its stripes is measured by, so
 * that the stripes of the smaller shapes are no thicker for their size than those of the larger ones.
 */
const BODY: Record<Shape, number> = {
	square: 1,
	rounded: 1,
	circle: 1,
	hexagon: 1,
	'flat-hexagon': ROOT3 / 2,
	triangle: 0.75,
	diamond: 1 / ROOT2,
};

/** The period which suits a cell, as a part of the width of its body: seven bands across, stripes and gaps. */
const PERIOD = 0.29;

/**
 * Where the stripes of a cell lie.
 *
 * **They are one pattern over the whole grid, of which each cell shows its part,** so that where two cells of the
 * same stripes touch, the stripes of one go on in the other. For that the pattern has to come back to itself from
 * one cell to the next, whichever neighbour it is: the step to a neighbour, measured across the stripes, has to
 * be a whole number of periods. The period is therefore not the one which suits a cell best but the nearest to it
 * which goes into those steps, and every cell then has the same stripes, so one drawing serves them all.
 *
 * - **The steps are those of cells which touch, without a gap.** With a gap the cells do not touch and nothing
 *   can go on; laid out for cells which touch, the pattern fits the cell itself, whatever the gap, and across a
 *   small gap the stripes of two neighbours still nearly meet. Measured with the gap, the pattern would fit the
 *   cell and the gap together, and the gap would cut the last band of every cell down to a sliver.
 * - **A cell is its own mirror image, and every stripe in it is whole.** Where the stripes run along a side, that
 *   side is the middle of a gap: the cell begins and ends with half a gap, and two neighbours share a whole one.
 *   The halves are of the quiet colour, the one the stripes are drawn on, so they read as the edge of the cell
 *   and not as thin lines. That is why a pattern of one colour has its stripes in the colour and its gaps in the
 *   tint, and not the other way round. A whole band on each side cannot be had with this: the bands across a
 *   cell would be odd in number, and the stripes of two neighbours would not meet.
 * - The period is one for the shape at all its angles, as near as the steps allow, so stripes which lie flat are
 *   about as thick as those which lean.
 * - Where they run along no side, a stripe passes through the centre of the cell, and the shape ends in the tips
 *   of two bands.
 * - Triangles point up and down in turn: the steps are those between two which point the same way, and the one
 *   which points down has the pattern as far along as its centre is from that of its neighbour.
 * - Where no period goes into both steps, as for circles in a honeycomb at 45 degrees, the stripes are laid out
 *   for the cell alone.
 */
export function stripesOf(shape: Shape, size: number, flipped = false, asked: number | null = null, staggered = false): Stripes {
	const angle = ((aligned(shape, asked) ?? DEFAULT_ANGLE[shape].stripes) * Math.PI) / 180;

	// On a screen, up is the lesser y. The stripes are taken in the direction which counts across them downwards,
	// or to the right where they stand upright.
	let dx = Math.cos(-angle);
	let dy = Math.sin(-angle);
	if (dx < -1e-9 || (Math.abs(dx) <= 1e-9 && dy > 0)) [dx, dy] = [-dx, -dy];

	const across = ([x, y]: [number, number]) => -x * dy + y * dx;
	const wanted = size * BODY[shape] * PERIOD;

	// The steps to the neighbours of a cell which touches them, and from a cell which points up to one which
	// points down.
	const { stepX, stepY, shift, drop } = lattice({ shape, size, gap: 0, staggered });
	const steps: [[number, number], [number, number]] =
		shape === 'triangle'
			? [
					[2 * stepX, 0],
					[stepX, stepY],
				]
			: shape === 'flat-hexagon'
				? [
						[stepX, drop],
						[0, stepY],
					]
				: [
						[stepX, 0],
						[shift, stepY],
					];
	const turned: [number, number] = shape === 'triangle' && flipped ? [stepX, -stepY / 3] : [0, 0];

	const repeat = common(across(steps[0]), across(steps[1]));

	// No period fits the lattice: the stripes of the cell alone, one of them through its centre.
	if (repeat < size * 0.05) return { dx, dy, period: wanted, first: 0, joined: false };

	// The nearest period which goes into the steps. Half a step more than a whole number of them takes the finer.
	const period = repeat / Math.max(1, Math.floor(repeat / wanted + 0.5 + 1e-9));

	// How far the cell which points up reaches across its stripes, and whether it ends there in a side which the
	// stripes run along.
	const reach = cornersOf(shape, size, false)?.map(across) ?? [];
	const low = Math.min(...reach);
	const high = Math.max(...reach);
	const close = size * 1e-6;
	const lowSide = reach.filter((value) => value - low < close).length > 1;
	const highSide = reach.filter((value) => high - value < close).length > 1;

	// The middle of a stripe, from the centre of the cell which points up. A side the stripes run along is the
	// middle of a gap, so a stripe has its middle half a period from it: every such side of every cell is a whole
	// number of periods from this one. Without such a side, the stripe is the one through the centre.
	let first = lowSide ? low + period / 2 : highSide ? high + period / 2 : 0;

	// The cell which points down has the pattern as far along as its centre is away.
	first -= across(turned);

	// The stripe nearest the centre.
	first -= period * Math.round(first / period);

	return { dx, dy, period, first, joined: true };
}

/**
 * What the patterns draw over a cell of a shape. All of it scales with the cell, so a pattern keeps its look from
 * the smallest size to the largest; below about 10 pixels stripes run together, which the README says.
 *
 * `angle` turns the split and the stripes: degrees as a protractor reads them, from 0 up to 180. Without one, both
 * have the angle of the shape (`DEFAULT_ANGLE`). One the shape does not have is drawn at the nearest it has
 * (`aligned`).
 *
 * **A split** is cut through the centre. Its second colour is the half below the line, or to the right of a line
 * which stands upright.
 *
 * **Stripes** are as thick as the gaps between them. Where they lie is `stripesOf`: they are one pattern over
 * the whole grid, which needs to know whether the rows are staggered.
 */
export function marks(shape: Shape, size: number, flipped = false, asked: number | null = null, staggered = false): Marks {
	const angle = aligned(shape, asked);

	// The largest circle around the centre which stays inside the outline.
	const inside =
		shape === 'triangle' ? size / (2 * ROOT3) : shape === 'diamond' ? size / (2 * ROOT2) : shape === 'flat-hexagon' ? (size * ROOT3) / 4 : size / 2;

	// Far enough to reach over any cell from any line through it.
	const far = size * 2;

	// The direction of a line at an angle: on a screen, up is the lesser y.
	const along = (degrees: number): [number, number] => [Math.cos((-degrees * Math.PI) / 180), Math.sin((-degrees * Math.PI) / 180)];

	// The half of the plane to the right of the line, seen along it. The line is taken in the direction which puts
	// that half below it, or to its right where it stands upright.
	let [sx, sy] = along(angle ?? DEFAULT_ANGLE[shape].split);
	if (sx < -1e-9 || (Math.abs(sx) <= 1e-9 && sy > 0)) [sx, sy] = [-sx, -sy];

	const split = points([
		[-far * sx, -far * sy],
		[far * sx, far * sy],
		[far * sx - far * sy, far * sy + far * sx],
		[-far * sx - far * sy, -far * sy + far * sx],
	]);

	// The other half, above the line or to its left.
	const splitFirst = points([
		[-far * sx, -far * sy],
		[far * sx, far * sy],
		[far * sx + far * sy, far * sy - far * sx],
		[-far * sx + far * sy, -far * sy - far * sx],
	]);

	const { dx, dy, period, first } = stripesOf(shape, size, flipped, asked, staggered);
	const thick = period / 2;
	const lines: string[] = [];

	// A line across the cell whose middle is `off` the centre, across the direction of the stripes.
	const lineAt = (off: number) =>
		`M${round(-off * dy - far * dx)} ${round(off * dx - far * dy)}L${round(-off * dy + far * dx)} ${round(off * dx + far * dy)}`;

	for (let line = -6; line <= 6; line++) lines.push(lineAt(first + line * period));

	const dot = round(inside * 0.5);

	return {
		split,
		stripes: lines.join(''),
		stripeWidth: round(thick),
		checker: checker(shape, size, flipped),
		dot,
		rim: round(Math.max(1, size * 0.12)),
		first: {
			split: splitFirst,
			checker: checker(shape, size, flipped, CHECKS[shape], 'first'),
			dot: `${outline(shape, size, flipped)}M${-dot} 0A${dot} ${dot} 0 1 0 ${dot} 0A${dot} ${dot} 0 1 0 ${-dot} 0Z`,
		},
	};
}

/** The most choices a selection wheel shows. A status grid with more states has no wheel. */
export const MAX_CHOICES = 60;

/** The most choices of one ring: more than this, and the choices are spread over rings of equal numbers. */
const RING = 8;

/** The room between two choices of a wheel, and between a choice and the button in the middle, in pixels. */
const WHEEL_GAP = 8;

/** The widest a choice of a wheel is drawn, and the widest the circle around it may be, in pixels. */
const WHEEL_ITEM = 44;
const WHEEL_GIRTH = 52;

/**
 * How far the outline of a cell reaches from its centre, as a part of the cell's size: the radius of the smallest
 * circle around the centre which holds the cell. A square reaches furthest, into its corners.
 */
const REACH: Record<Shape, number> = {
	square: ROOT2 / 2,
	// The corners are rounded by a quarter of the size.
	rounded: (1 + ROOT2) / 4,
	circle: 0.5,
	hexagon: 1 / ROOT3,
	'flat-hexagon': 0.5,
	triangle: 1 / ROOT3,
	diamond: 0.5,
};

export interface Wheel {
	/** The width of one choice, in pixels. */
	item: number;
	/** The width of the circle around a choice which holds all of it, in pixels: what the choices are spaced by. */
	girth: number;
	/** How far the wheel reaches from its centre, the room around the outer ring included. */
	reach: number;
	/** Where each choice stands, from the centre of the wheel, in the order of the choices. */
	spots: { x: number; y: number; ring: number }[];
}

/**
 * The selection wheel of `count` choices for cells of `cellSize` and of a shape: where each choice stands around
 * the middle, which holds a round button as wide as a choice.
 *
 * - The choices of a ring are evenly spaced and mirror each other left and right: two stand to the left and the
 *   right of the middle, three in a triangle with its point up, four in a square, and so on, clockwise.
 * - Up to eight share one ring, which grows with them. More are spread over as few rings as hold them with eight
 *   each at most, like the shells of an atom in a textbook, and every ring gets the same number: where that does
 *   not divide, the outer rings, which have more room, get one more. So no ring is left with a lonely choice.
 * - A choice is drawn at the size of a cell, but not smaller than a finger can pick or larger than a wheel needs.
 * - **No two choices overlap, whatever their shape.** Each is given the circle which holds all of it, corners
 *   included, and those circles are kept apart: on a ring, from one ring to the next, and from the button in the
 *   middle. A square reaches far into its corners, so it is drawn a little smaller than a circle would be, which
 *   keeps a wheel of squares from growing large.
 */
export function wheel(count: number, cellSize: number, shape: Shape = 'circle'): Wheel {
	const item = round(Math.min(WHEEL_ITEM, WHEEL_GIRTH / (2 * REACH[shape]), Math.max(26, cellSize)));
	const girth = item * 2 * REACH[shape];
	const pitch = girth + WHEEL_GAP;
	const total = Math.max(0, Math.min(MAX_CHOICES, Math.floor(count)));
	const rings = Math.ceil(total / RING);
	const spots: Wheel['spots'] = [];

	let radius = 0;
	let inner: { x: number; y: number }[] = [];

	for (let ring = 0; ring < rings; ring++) {
		// The remainder goes to the outer rings: with 13 choices in two rings, 6 inside and 7 outside.
		const here = Math.floor(total / rings) + (ring >= rings - (total % rings) ? 1 : 0);

		// One choice at the top for an odd number, and the top between two choices for an even one. Every second
		// ring does it the other way round, so its choices stand between those of the ring inside it and not in
		// spokes behind them. Either way a ring mirrors itself left and right.
		const step = 360 / here;
		const start = (here % 2 === 1) !== (ring % 2 === 1) ? -90 : -90 - step / 2;
		const turns = Array.from({ length: here }, (_, place) => ((start + step * place) * Math.PI) / 180);
		const at = (far: number) => turns.map((turn) => ({ x: far * Math.cos(turn), y: far * Math.sin(turn) }));

		// Wide enough for the choices it holds: two neighbours are as far apart as the ring's chord between them.
		const wide = here > 1 ? pitch / (2 * Math.sin(Math.PI / here)) : 0;

		if (ring === 0) {
			// The first ring clears the button in the middle, which is a circle as wide as a choice.
			radius = Math.max(wide, girth / 2 + item / 2 + WHEEL_GAP);
		} else {
			// The others clear the ring inside them. Their choices stand in the gaps of that ring, so a ring need not
			// be a whole choice further out: it moves out, from half a choice on, until none of its choices is nearer
			// to one of that ring than two choices may be. A whole choice further out is always far enough.
			const latest = radius + pitch;
			const clear = (far: number) => at(far).every((one) => inner.every((other) => Math.hypot(one.x - other.x, one.y - other.y) >= pitch));

			radius = Math.max(wide, radius + pitch / 2);
			while (radius < latest && !clear(radius)) radius = Math.min(latest, radius + 0.5);
		}

		inner = at(radius);
		for (const spot of inner) spots.push({ x: round(spot.x), y: round(spot.y), ring });
	}

	return { item, girth: round(girth), reach: round(rings === 0 ? 0 : radius + girth / 2 + 10), spots };
}

/**
 * The cell which an arrow key leads to from `index`, or `index` itself where there is none that way. Left and right
 * follow the order of the cells and so run on into the next row; up and down keep the column.
 */
export function neighbour(index: number, key: string, columns: number, count: number): number {
	const last = count - 1;

	switch (key) {
		case 'ArrowLeft':
			return Math.max(0, index - 1);
		case 'ArrowRight':
			return Math.min(last, index + 1);
		case 'ArrowUp':
			return index - columns >= 0 ? index - columns : index;
		case 'ArrowDown':
			return index + columns <= last ? index + columns : index;
		case 'Home':
			return 0;
		case 'End':
			return last;
		default:
			return index;
	}
}
