// The geometry of a tour: which fields are highlighted together, the shape of
// the cut-out around them and of the dimming around that, the way from one
// cut-out to the next, how far the page scrolls, and where the box goes.
// Everything here is a pure function of rectangles in the coordinates of the
// window, so the unit tests run it in Node and the component only measures
// and draws.
import type { Align, Direction, Side } from './tour';

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };

/** Kept free between the box and the edges of the window. */
export const MARGIN = 16;

/** Between the cut-out and the box. */
export const GAP = 12;

/** By how much the cut-out is larger than its target, on every side. */
export const PADDING = 6;

/** A window narrower than this gets the box docked across its top or bottom. */
export const NARROW = 600;

/** The least height a docked box is given: its heading, a few lines of text and its buttons. */
export const DOCKED_MIN = 176;

/** Where the box ended up: beside the cut-out, in the middle of the window, or docked. */
export type Where = 'top' | 'bottom' | 'left' | 'right' | 'center' | 'dock-top' | 'dock-bottom';

/**
 * `maxHeight` is how tall the box may be where it was put. It is a number
 * for a docked box, which must leave its target free, and `null` anywhere
 * else, where the stylesheet's limit of the window holds.
 */
export type Placed = { x: number; y: number; where: Where; maxHeight: number | null };

type Physical = 'top' | 'bottom' | 'left' | 'right';

const right = (rect: Rect) => rect.x + rect.width;
const bottom = (rect: Rect) => rect.y + rect.height;

/** What two rectangles share, or `null` when that is nothing with an area. */
export function intersect(a: Rect, b: Rect): Rect | null {
	const x = Math.max(a.x, b.x);
	const y = Math.max(a.y, b.y);
	const width = Math.min(right(a), right(b)) - x;
	const height = Math.min(bottom(a), bottom(b)) - y;

	return width > 0 && height > 0 ? { x, y, width, height } : null;
}

/** Whether two rectangles share more than a hair: fields which only touch do not lie over each other. */
const overlap = (a: Rect, b: Rect): boolean => {
	const shared = intersect(a, b);
	return shared !== null && shared.width > 1 && shared.height > 1;
};

export const grow = (rect: Rect, by: number): Rect => ({
	x: rect.x - by,
	y: rect.y - by,
	width: rect.width + 2 * by,
	height: rect.height + 2 * by,
});

/** The rectangle around several, or `null` for none. */
export function boundsOf(rects: readonly Rect[]): Rect | null {
	if (rects.length === 0) return null;

	const x = Math.min(...rects.map((rect) => rect.x));
	const y = Math.min(...rects.map((rect) => rect.y));

	return { x, y, width: Math.max(...rects.map(right)) - x, height: Math.max(...rects.map(bottom)) - y };
}

/** What can be seen of a target: its rectangle cut by everything which clips it and by the window. */
export function visiblePart(target: Rect, clips: readonly Rect[], viewport: Size): Rect | null {
	let rect: Rect | null = target;
	for (const clip of [...clips, { x: 0, y: 0, ...viewport }]) rect = rect && intersect(rect, clip);
	return rect;
}

/**
 * The room between two rectangles which face each other: above each other
 * (`stacked`) with a part of their width in common, or beside each other
 * with a part of their height in common. `null` when they only meet at a
 * corner or not at all. Two which touch or lie over each other have room of
 * no size.
 */
function between(a: Rect, b: Rect): { room: Rect; stacked: boolean } | null {
	const x = Math.max(a.x, b.x);
	const y = Math.max(a.y, b.y);
	const width = Math.min(right(a), right(b)) - x;
	const height = Math.min(bottom(a), bottom(b)) - y;

	if (width > 1) return { room: { x, y: y + Math.min(height, 0), width, height: Math.max(-height, 0) }, stacked: true };
	if (height > 1) return { room: { x: x + Math.min(width, 0), y, width: Math.max(-width, 0), height }, stacked: false };
	return null;
}

/**
 * Which of the fields a step names are highlighted together: the largest
 * set of them which hangs together, as places in `chosen`, in order.
 *
 * Two fields are next to each other when they face each other (see
 * `between`) and no other field lies in the room between them; `others` are
 * the fields of the form which the step does not name. A set hangs together
 * when every field of it is reached from every other through fields which
 * are next to each other. Of two sets of one size the one with the field
 * named first wins.
 */
export function together(chosen: readonly Rect[], others: readonly Rect[]): number[] {
	const next = (one: number, other: number) => {
		const gap = between(chosen[one]!, chosen[other]!);
		if (gap === null) return false;

		const blockers = [...others, ...chosen.filter((_, at) => at !== one && at !== other)];
		return !blockers.some((blocker) => overlap(gap.room, blocker));
	};

	let best: number[] = [];
	const placed = new Set<number>();

	for (let start = 0; start < chosen.length; start++) {
		if (placed.has(start)) continue;

		const set = [start];
		placed.add(start);

		for (let at = 0; at < set.length; at++) {
			for (let other = 0; other < chosen.length; other++) {
				if (!placed.has(other) && next(set[at]!, other)) {
					placed.add(other);
					set.push(other);
				}
			}
		}

		if (set.length > best.length) best = set;
	}

	return best.sort((one, other) => one - other);
}

/**
 * The cut-out for fields which are highlighted together, as rectangles
 * which cover it between them. It is larger than the fields by `padding`.
 *
 * When the rectangle around all of them holds no other field, that
 * rectangle is the cut-out: two fields of unequal height in one row make
 * one tidy box. When it would take in a field the step does not name, as
 * with a wide field above one of two narrow ones, the cut-out is the fields
 * themselves and the room between those which are next to each other, and
 * the other field stays dimmed.
 */
export function highlightOf(fields: readonly Rect[], others: readonly Rect[], padding = PADDING): Rect[] {
	const around = boundsOf(fields);
	if (around === null) return [];
	if (!others.some((other) => overlap(around, other))) return [grow(around, padding)];

	const shape = fields.map((field) => grow(field, padding));

	for (let one = 0; one < fields.length; one++) {
		for (let other = one + 1; other < fields.length; other++) {
			const gap = between(fields[one]!, fields[other]!);
			if (gap === null || others.some((blocker) => overlap(gap.room, blocker))) continue;

			// The room between the two, as wide as what they share and its padding.
			const { room } = gap;

			shape.push(
				gap.stacked
					? { x: room.x - padding, y: room.y, width: room.width + 2 * padding, height: room.height }
					: { x: room.x, y: room.y - padding, width: room.width, height: room.height + 2 * padding },
			);
		}
	}

	return shape;
}

/**
 * The cut-out as it shows: every rectangle of it cut by what clips the
 * target (the scrolling parts of the page it is in) and by the window, so
 * that the hole never opens over something the target is hidden behind.
 * Nothing when nothing of the target itself can be seen, not even where the
 * room around it would still show.
 */
export function cutOut(shape: readonly Rect[], target: Rect | null, clips: readonly Rect[], viewport: Size): Rect[] {
	if (target === null || visiblePart(target, clips, viewport) === null) return [];
	return shape.map((rect) => visiblePart(rect, clips, viewport)).filter((rect) => rect !== null);
}

/** The rectangle a part of the way from one to another: `t` is 0 at the first and 1 at the second. */
export function mix(from: Rect, to: Rect, t: number): Rect {
	const part = Math.max(0, Math.min(1, t));
	const between = (a: number, b: number) => a + (b - a) * part;

	return {
		x: between(from.x, to.x),
		y: between(from.y, to.y),
		width: between(from.width, to.width),
		height: between(from.height, to.height),
	};
}

/** How far along a movement is at a part `t` of its time: slow at both ends, and never outside 0 and 1. */
export function ease(t: number): number {
	const part = Math.max(0, Math.min(1, t));
	return part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
}

/**
 * The cut-out a part of the way from one to the next. Each rectangle of the
 * first moves to one of the second; where one cut-out has more of them than
 * the other, the last of the other is used again, so at both ends the shape
 * is exactly the one given. A cut-out which comes from nothing opens from
 * the middle of where it will be, and one which goes closes onto its own.
 */
export function morph(from: readonly Rect[], to: readonly Rect[], t: number): Rect[] {
	if (from.length === 0 && to.length === 0) return [];

	const closed = (shape: readonly Rect[]): Rect[] => {
		const around = boundsOf(shape)!;
		return [{ x: around.x + around.width / 2, y: around.y + around.height / 2, width: 0, height: 0 }];
	};

	const first = from.length > 0 ? from : closed(to);
	const second = to.length > 0 ? to : closed(from);

	return Array.from({ length: Math.max(first.length, second.length) }, (_, at) =>
		mix(first[Math.min(at, first.length - 1)]!, second[Math.min(at, second.length - 1)]!, t),
	);
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The outlines of the area which rectangles cover together, each as its
 * corners in order, clockwise around what is covered. Rectangles which
 * overlap or touch make one outline; an area with a gap inside it has a
 * second outline around the gap, which runs the other way.
 *
 * The edges of all rectangles cut the plane into cells; a cell is covered
 * when a rectangle covers it, and the outline is every side of a covered
 * cell which has no covered cell beyond it.
 */
export function outlinesOf(rects: readonly Rect[]): Point[][] {
	const boxes = rects
		.map((rect) => ({ left: round(rect.x), top: round(rect.y), right: round(right(rect)), bottom: round(bottom(rect)) }))
		.filter((box) => box.right > box.left && box.bottom > box.top);

	const xs = [...new Set(boxes.flatMap((box) => [box.left, box.right]))].sort((a, b) => a - b);
	const ys = [...new Set(boxes.flatMap((box) => [box.top, box.bottom]))].sort((a, b) => a - b);

	const covered = (column: number, row: number) =>
		column >= 0 &&
		row >= 0 &&
		column < xs.length - 1 &&
		row < ys.length - 1 &&
		boxes.some((box) => box.left <= xs[column]! && box.right >= xs[column + 1]! && box.top <= ys[row]! && box.bottom >= ys[row + 1]!);

	// Every side which is part of an outline, by the point it starts at.
	const sides = new Map<string, Point[]>();
	const name = (point: Point) => `${point.x} ${point.y}`;

	const side = (from: Point, to: Point) => {
		const list = sides.get(name(from));
		if (list) list.push(to);
		else sides.set(name(from), [to]);
	};

	for (let column = 0; column < xs.length - 1; column++) {
		for (let row = 0; row < ys.length - 1; row++) {
			if (!covered(column, row)) continue;

			const [left, top, far, low] = [xs[column]!, ys[row]!, xs[column + 1]!, ys[row + 1]!];

			if (!covered(column, row - 1)) side({ x: left, y: top }, { x: far, y: top });
			if (!covered(column + 1, row)) side({ x: far, y: top }, { x: far, y: low });
			if (!covered(column, row + 1)) side({ x: far, y: low }, { x: left, y: low });
			if (!covered(column - 1, row)) side({ x: left, y: low }, { x: left, y: top });
		}
	}

	const outlines: Point[][] = [];

	for (const [start, ends] of sides) {
		while (ends.length > 0) {
			const [x, y] = start.split(' ').map(Number) as [number, number];
			const path: Point[] = [{ x, y }];

			for (let at = ends.pop()!; name(at) !== start; at = sides.get(name(at))!.pop()!) path.push(at);

			// Only the corners: a point between two sides which run the same way is none.
			const corners = path.filter((point, index) => {
				const before = path[(index + path.length - 1) % path.length]!;
				const after = path[(index + 1) % path.length]!;
				return (before.x === point.x) !== (point.x === after.x);
			});

			outlines.push(corners);
		}
	}

	return outlines;
}

/**
 * The outline of the dimming as an SVG path: the whole window, and inside
 * it the cut-out with rounded corners. Used as a clip path with the even-odd
 * rule, the second outline is a hole, in what is drawn and in what takes
 * the pointer. Without a cut-out the whole window is dimmed.
 *
 * The cut-out is the area its rectangles cover together. No corner is
 * rounded by more than half of the shorter side which meets there.
 */
export function holePath(viewport: Size, hole: readonly Rect[], radius: number): string {
	let path = `M0 0H${round(viewport.width)}V${round(viewport.height)}H0Z`;

	for (const corners of outlinesOf(hole)) {
		const count = corners.length;

		// For each corner, where its rounding begins and ends, and which way it turns.
		const turns = corners.map((corner, index) => {
			const before = corners[(index + count - 1) % count]!;
			const after = corners[(index + 1) % count]!;
			const into = Math.hypot(corner.x - before.x, corner.y - before.y);
			const out = Math.hypot(after.x - corner.x, after.y - corner.y);
			const r = round(Math.max(0, Math.min(radius, into / 2, out / 2)));
			const from = { x: corner.x - ((corner.x - before.x) / into) * r, y: corner.y - ((corner.y - before.y) / into) * r };
			const to = { x: corner.x + ((after.x - corner.x) / out) * r, y: corner.y + ((after.y - corner.y) / out) * r };
			const clockwise = (corner.x - before.x) * (after.y - corner.y) - (corner.y - before.y) * (after.x - corner.x) > 0;

			return { r, from, to, clockwise };
		});

		turns.forEach((turn, index) => {
			path += `${index === 0 ? 'M' : 'L'}${round(turn.from.x)} ${round(turn.from.y)}`;
			if (turn.r > 0) path += `A${turn.r} ${turn.r} 0 0 ${turn.clockwise ? 1 : 0} ${round(turn.to.x)} ${round(turn.to.y)}`;
		});

		path += 'Z';
	}

	return path;
}

/**
 * How far a part of the page has to scroll so that a target shows in it:
 * positive is further down, or further to the right. `view` is the part of
 * the window in which that part of the page shows its content.
 *
 * A target which shows in full stays where it is. One which does not is put
 * in the middle, or with its top a margin under the top of the view when it
 * is taller than half of it, so that the box has room beside it. Sideways it
 * moves no further than it has to.
 */
export function scrollFor(target: Rect, view: Rect): Point {
	let x = 0;
	let y = 0;

	if (target.y < view.y || bottom(target) > bottom(view)) {
		y = target.height > view.height / 2 ? target.y - view.y - MARGIN : target.y - view.y - (view.height - target.height) / 2;
	}

	if (target.x < view.x || right(target) > right(view)) {
		const fits = target.width <= view.width - 2 * MARGIN;
		x = fits && right(target) > right(view) ? right(target) - right(view) + MARGIN : target.x - view.x - MARGIN;
	}

	return { x, y };
}

/** The sides to try for a wanted side, in order. `start` and `end` follow the text direction. */
function candidates(side: Side, direction: Direction): Physical[] {
	const start: Physical = direction === 'rtl' ? 'right' : 'left';
	const end: Physical = direction === 'rtl' ? 'left' : 'right';

	switch (side) {
		case 'top':
			return ['top', 'bottom', end, start];
		case 'start':
			return [start, end, 'bottom', 'top'];
		case 'end':
			return [end, start, 'bottom', 'top'];
		default:
			return ['bottom', 'top', end, start];
	}
}

/**
 * Where the box goes, as its top left corner in the window.
 *
 * - Without a target (a step which points at nothing, or a target which is
 *   out of sight) it sits in the middle of the window.
 * - In a narrow window it is docked: across the bottom, or across the top
 *   when there is more room above the target. Its width is the
 *   stylesheet's. It is no taller than the room beside the target, so it
 *   does not lie over the target while there is room not to, and never
 *   shorter than `DOCKED_MIN` or taller than the window less its margins;
 *   what does not fit scrolls inside the box.
 * - Otherwise it sits beside the target with a gap: on the wanted side when
 *   it fits there, else on the opposite side, else on one of the other two.
 *   `auto` wants below, and when below does not fit takes the side with the
 *   most room. When no side fits it takes the one which lacks the least.
 *   Along that side it lines up with the target as `align` says, in the
 *   text direction, and is then moved into the window, a margin from every
 *   edge.
 *
 * `target` is the rectangle around the cut-out, not the element: the box
 * keeps its distance from what is highlighted.
 */
export function place(input: {
	target: Rect | null;
	box: Size;
	viewport: Size;
	side: Side;
	align: Align;
	direction: Direction;
}): Placed {
	const { target, box, viewport, side, align, direction } = input;

	// The margin wins over the far edge when the box is larger than the window.
	const intoX = (x: number) => Math.round(Math.max(MARGIN, Math.min(x, viewport.width - box.width - MARGIN)));
	const intoY = (y: number) => Math.round(Math.max(MARGIN, Math.min(y, viewport.height - box.height - MARGIN)));

	const middleX = (viewport.width - box.width) / 2;

	if (!target) return { x: intoX(middleX), y: intoY((viewport.height - box.height) / 2), where: 'center', maxHeight: null };

	if (viewport.width < NARROW) {
		const above = target.y - GAP - MARGIN;
		const below = viewport.height - bottom(target) - GAP - MARGIN;
		const top = above > below;

		const most = Math.max(0, viewport.height - 2 * MARGIN);
		const maxHeight = Math.round(Math.min(most, Math.max(DOCKED_MIN, top ? above : below)));
		const height = Math.min(box.height, maxHeight);

		return {
			x: intoX(middleX),
			y: Math.round(top ? MARGIN : Math.max(MARGIN, viewport.height - MARGIN - height)),
			where: top ? 'dock-top' : 'dock-bottom',
			maxHeight,
		};
	}

	const far = right(target);
	const low = bottom(target);

	// How much is left on each side once the box, the gap and the margin are taken away.
	const slack: Record<Physical, number> = {
		top: target.y - GAP - MARGIN - box.height,
		bottom: viewport.height - low - GAP - MARGIN - box.height,
		left: target.x - GAP - MARGIN - box.width,
		right: viewport.width - far - GAP - MARGIN - box.width,
	};

	const order = candidates(side, direction);
	const [wanted, ...others] = order as [Physical, ...Physical[]];
	const roomiest = (sides: Physical[]) => sides.reduce((best, next) => (slack[next] > slack[best] ? next : best));

	const where =
		slack[wanted] >= 0
			? wanted
			: side === 'auto'
				? roomiest(others)
				: (others.find((other) => slack[other] >= 0) ?? roomiest(order));

	const fromStart = (align === 'start') === (direction === 'ltr');

	if (where === 'top' || where === 'bottom') {
		const x = align === 'center' ? target.x + (target.width - box.width) / 2 : fromStart ? target.x : far - box.width;
		return { x: intoX(x), y: intoY(where === 'bottom' ? low + GAP : target.y - GAP - box.height), where, maxHeight: null };
	}

	const y = align === 'center' ? target.y + (target.height - box.height) / 2 : align === 'start' ? target.y : low - box.height;
	return { x: intoX(where === 'right' ? far + GAP : target.x - GAP - box.width), y: intoY(y), where, maxHeight: null };
}
