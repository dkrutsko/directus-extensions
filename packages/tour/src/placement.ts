// The geometry of a tour: where the cut-out is, the shape of the dimming
// around it, and where the box goes. Everything here is a pure function of
// rectangles in the coordinates of the window, so the unit tests run it in
// Node and the component only measures and draws.
import type { Align, Direction, Side } from './tour';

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

/** What two rectangles share, or `null` when that is nothing with an area. */
export function intersect(a: Rect, b: Rect): Rect | null {
	const x = Math.max(a.x, b.x);
	const y = Math.max(a.y, b.y);
	const width = Math.min(a.x + a.width, b.x + b.width) - x;
	const height = Math.min(a.y + a.height, b.y + b.height) - y;

	return width > 0 && height > 0 ? { x, y, width, height } : null;
}

const grow = (rect: Rect, by: number): Rect => ({
	x: rect.x - by,
	y: rect.y - by,
	width: rect.width + 2 * by,
	height: rect.height + 2 * by,
});

/** What can be seen of a target: its rectangle cut by everything which clips it and by the window. */
export function visiblePart(target: Rect, clips: readonly Rect[], viewport: Size): Rect | null {
	let rect: Rect | null = target;
	for (const clip of [...clips, { x: 0, y: 0, ...viewport }]) rect = rect && intersect(rect, clip);
	return rect;
}

/**
 * The cut-out for a target: a little larger than the target, and cut by
 * everything which cuts the target (the scrolling parts of the page it is
 * in) and by the window, so that the hole never opens over something the
 * target is hidden behind. `null` when nothing of the target can be seen.
 */
export function cutOut(target: Rect, clips: readonly Rect[], viewport: Size, padding = PADDING): Rect | null {
	if (visiblePart(target, clips, viewport) === null) return null;
	return visiblePart(grow(target, padding), clips, viewport);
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

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The outline of the dimming as an SVG path: the whole window, and inside
 * it the cut-out with rounded corners. Used as a clip path with the even-odd
 * rule, the second outline is a hole, in what is drawn and in what takes
 * the pointer. Without a cut-out the whole window is dimmed.
 */
export function holePath(viewport: Size, hole: Rect | null, radius: number): string {
	const outer = `M0 0H${round(viewport.width)}V${round(viewport.height)}H0Z`;
	if (!hole || hole.width <= 0 || hole.height <= 0) return outer;

	const r = round(Math.max(0, Math.min(radius, hole.width / 2, hole.height / 2)));
	const left = round(hole.x);
	const top = round(hole.y);
	const right = round(hole.x + hole.width);
	const bottom = round(hole.y + hole.height);
	const corner = (x: number, y: number) => (r > 0 ? `A${r} ${r} 0 0 1 ${round(x)} ${round(y)}` : '');

	return [
		outer,
		`M${round(left + r)} ${top}`,
		`H${round(right - r)}`,
		corner(right, top + r),
		`V${round(bottom - r)}`,
		corner(right - r, bottom),
		`H${round(left + r)}`,
		corner(left, bottom - r),
		`V${round(top + r)}`,
		corner(left + r, top),
		'Z',
	].join('');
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
 * `target` is the cut-out, not the element: the box keeps its distance from
 * what is highlighted.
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
		const below = viewport.height - (target.y + target.height) - GAP - MARGIN;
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

	const right = target.x + target.width;
	const bottom = target.y + target.height;

	// How much is left on each side once the box, the gap and the margin are taken away.
	const slack: Record<Physical, number> = {
		top: target.y - GAP - MARGIN - box.height,
		bottom: viewport.height - bottom - GAP - MARGIN - box.height,
		left: target.x - GAP - MARGIN - box.width,
		right: viewport.width - right - GAP - MARGIN - box.width,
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
		const x = align === 'center' ? target.x + (target.width - box.width) / 2 : fromStart ? target.x : right - box.width;
		return { x: intoX(x), y: intoY(where === 'bottom' ? bottom + GAP : target.y - GAP - box.height), where, maxHeight: null };
	}

	const y = align === 'center' ? target.y + (target.height - box.height) / 2 : align === 'start' ? target.y : bottom - box.height;
	return { x: intoX(where === 'right' ? right + GAP : target.x - GAP - box.width), y: intoY(y), where, maxHeight: null };
}
