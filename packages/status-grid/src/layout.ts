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
 * row is shifted along (`shift`), and how far every second column is moved down (`drop`). The steps are those of a tiling whose tiles are `gap` apart on every side, so the gap is
 * the same between any two neighbours: beside, above and across a corner.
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
 */
export function frame(tiling: Tiling, columns: number, count: number): Frame {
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
		place.x = round(place.x - left);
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
		case 'hexagon':
			return points(polygon(6, size / ROOT3, -90));
		case 'flat-hexagon':
			return points(polygon(6, half, 0));
		case 'triangle':
			return points(polygon(3, size / ROOT3, flipped ? 90 : -90));
		case 'diamond':
			return points(polygon(4, half, -90));
		default:
			return points([
				[-half, -half],
				[half, -half],
				[half, half],
				[-half, half],
			]);
	}
}

export interface Marks {
	/** The part of a cell which a split fills with the second colour, before it is cut to the outline. */
	split: string;
	/** The lines of the stripes, before they are cut to the outline, and how thick they are drawn. */
	stripes: string;
	stripeWidth: number;
	/** The radius of the dot. */
	dot: number;
	/** How thick the line of a hollow cell is. It is drawn twice as thick and cut to the outline, so it lies inside. */
	rim: number;
}

/**
 * The direction of the line which splits a cell in two, and of its stripes, in degrees (0 is to the right, -90 is
 * up), so that both follow the shape and do not cut across it at an angle of their own.
 *
 * - **A split runs from corner to corner.** In a hexagon that line is also parallel to two of its sides. A diamond
 *   is split between its top and its bottom corner. A triangle has no corner opposite a corner, so it is split
 *   from its point to the middle of the side across.
 * - **Stripes are parallel to a side** where the shape has a slanted one: 30 degrees in a hexagon, 60 in a flat
 *   hexagon, whose split follows them as it does in the other one, 60 in a triangle
 *   (a side of the one which points up and of the one which points down alike), 45 in a diamond. A square and a
 *   circle have none, so their stripes follow the split, from corner to corner.
 */
const LEAN: Record<Shape, { split: number; stripes: number }> = {
	square: { split: -45, stripes: -45 },
	rounded: { split: -45, stripes: -45 },
	circle: { split: -45, stripes: -45 },
	hexagon: { split: -30, stripes: -30 },
	'flat-hexagon': { split: -60, stripes: -60 },
	triangle: { split: -90, stripes: -60 },
	diamond: { split: -90, stripes: -45 },
};

/**
 * What the patterns draw over a cell of a shape. All of it scales with the cell, so a pattern keeps its look from
 * the smallest size to the largest; below about 10 pixels stripes run together, which the README says.
 *
 * The second colour of a split is the half below or to the right of the line. Stripes are as thick as the gaps
 * between them. Where they run along a side, a stripe lies on that side, so the pattern ends where the shape does
 * and not in a strip of the first colour: four stripes and three gaps cross a hexagon and a diamond from side to
 * side, and a triangle from its side to the corner across. A triangle which points down has that side across from
 * where the one which points up has it, so its stripes are those of the other one, turned over. A square and a
 * circle have no such side: there three stripes pass through the middle.
 */
export function marks(shape: Shape, size: number, flipped = false): Marks {
	// The largest circle around the centre which stays inside the outline.
	const inside =
		shape === 'triangle' ? size / (2 * ROOT3) : shape === 'diamond' ? size / (2 * ROOT2) : shape === 'flat-hexagon' ? (size * ROOT3) / 4 : size / 2;

	// Far enough to reach over any cell from any line through it.
	const far = size * 2;

	const along = (degrees: number): [number, number] => [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];

	// The half of the plane to the right of the line, seen along it: below it for a line which rises to the right.
	const [sx, sy] = along(LEAN[shape].split);
	const split = points([
		[-far * sx, -far * sy],
		[far * sx, far * sy],
		[far * sx - far * sy, far * sy + far * sx],
		[-far * sx - far * sy, -far * sy + far * sx],
	]);

	// How far the shape reaches across its stripes, from a side they run along to the side or the corner across,
	// and how far from the centre that side is. Four stripes and three gaps share the way.
	const across =
		shape === 'hexagon'
			? size
			: shape === 'diamond'
				? size / ROOT2
				: shape === 'triangle' || shape === 'flat-hexagon'
					? (size * ROOT3) / 2
					: null;
	const thick = across === null ? size / 6 : across / 7;
	const period = thick * 2;
	const edge = shape === 'triangle' ? inside : (across ?? 0) / 2;
	const first = across === null ? 0 : (shape === 'triangle' && flipped ? 1 : -1) * (edge - thick / 2);

	const [dx, dy] = along(LEAN[shape].stripes);
	const lines: string[] = [];

	for (let line = -5; line <= 5; line++) {
		// The middle of the stripe, moved off the centre across the direction of the stripes.
		const x = -(first + line * period) * dy;
		const y = (first + line * period) * dx;
		lines.push(`M${round(x - far * dx)} ${round(y - far * dy)}L${round(x + far * dx)} ${round(y + far * dy)}`);
	}

	return {
		split,
		stripes: lines.join(''),
		stripeWidth: round(thick),
		dot: round(inside * 0.5),
		rim: round(Math.max(1, size * 0.12)),
	};
}

/** The most choices a selection wheel shows. A status grid with more states has no wheel. */
export const MAX_CHOICES = 60;

/** The most choices of one ring: more than this, and the choices are spread over rings of equal numbers. */
const RING = 8;

export interface Wheel {
	/** The width of one choice, in pixels. */
	item: number;
	/** How far the wheel reaches from its centre, the room around the outer ring included. */
	reach: number;
	/** Where each choice stands, from the centre of the wheel, in the order of the choices. */
	spots: { x: number; y: number; ring: number }[];
}

/**
 * The selection wheel of `count` choices for cells of `cellSize`: where each choice stands around the middle,
 * which holds a button as large as a choice.
 *
 * - The choices of a ring are evenly spaced and mirror each other left and right: two stand to the left and the
 *   right of the middle, three in a triangle with its point up, four in a square, and so on, clockwise.
 * - Up to eight share one ring, which grows with them. More are spread over as few rings as hold them with eight
 *   each at most, like the shells of an atom in a textbook, and every ring gets the same number: where that does
 *   not divide, the outer rings, which have more room, get one more. So no ring is left with a lonely choice.
 * - A choice is drawn at the size of a cell, but not smaller than a finger can pick or larger than a wheel needs.
 */
export function wheel(count: number, cellSize: number): Wheel {
	const item = Math.min(44, Math.max(26, cellSize));
	const pitch = item + 8;
	const total = Math.max(0, Math.min(MAX_CHOICES, Math.floor(count)));
	const rings = Math.ceil(total / RING);
	const spots: Wheel['spots'] = [];

	// The first ring clears the button in the middle, and is wide enough for the choices it holds.
	let radius = pitch;

	for (let ring = 0; ring < rings; ring++) {
		// The remainder goes to the outer rings: with 13 choices in two rings, 6 inside and 7 outside.
		const here = Math.floor(total / rings) + (ring >= rings - (total % rings) ? 1 : 0);

		radius = Math.max(radius, (here * pitch) / (2 * Math.PI));

		// One choice at the top for an odd number, and the top between two choices for an even one. Every second
		// ring does it the other way round, so its choices stand between those of the ring inside it and not in
		// spokes behind them. Either way a ring mirrors itself left and right.
		const step = 360 / here;
		const start = (here % 2 === 1) !== (ring % 2 === 1) ? -90 : -90 - step / 2;

		for (let place = 0; place < here; place++) {
			const angle = ((start + step * place) * Math.PI) / 180;
			spots.push({ x: round(radius * Math.cos(angle)), y: round(radius * Math.sin(angle)), ring });
		}

		radius += pitch;
	}

	return { item, reach: round(rings === 0 ? 0 : radius - pitch + item / 2 + 10), spots };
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
