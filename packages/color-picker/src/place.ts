// Where the dialog of the picker opens: beside the field it belongs to, or in the middle of the window. A pure
// function of rectangles in the coordinates of the window, so the unit tests run it in Node and the component only
// measures. No Vue, no DOM library and no Directus.
//
// The sides, their names and the order they are tried in are those of the box of the Tour extension of this
// repository (packages/tour/src/placement.ts), so the two place alike. What differs: the picker has the middle of
// the window as a place of its own, and goes there when no side has room for it, where the box of a tour takes the
// side which lacks the least. And `auto` keeps the picker above or below its field while one of the two has room,
// where a tour takes the side with the most: the picker is wide, a window has more room sideways than a form has
// height, and beside its field the picker lies over the field's neighbours.

export const PLACEMENTS = ['auto', 'top', 'bottom', 'start', 'end', 'center'] as const;
export type Placement = (typeof PLACEMENTS)[number];

export const DEFAULT_PLACEMENT: Placement = 'auto';

export function isPlacement(value: unknown): value is Placement {
	return PLACEMENTS.includes(value as Placement);
}

export type Direction = 'ltr' | 'rtl';
export type Rect = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };

/** Kept free between the dialog and the edges of the window. */
export const MARGIN = 16;

/** Between the field and the dialog. */
export const GAP = 8;

export type Side = 'top' | 'bottom' | 'left' | 'right';

/** Where the dialog was put: its top left corner in the window, and the side of the field it is on. */
export type Placed = { x: number; y: number; side: Side };

/** The sides to try for a wanted place, in order. `start` and `end` follow the text direction. */
function candidates(placement: Placement, direction: Direction): Side[] {
	const start: Side = direction === 'rtl' ? 'right' : 'left';
	const end: Side = direction === 'rtl' ? 'left' : 'right';

	switch (placement) {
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

const finite = (...values: number[]) => values.every((value) => Number.isFinite(value));

/**
 * Where the dialog goes, or `null` for the middle of the window, where the app puts a dialog by itself.
 *
 * - `center` is the middle. So is a field which cannot be seen in the window, and anything which was not measured.
 * - Otherwise the dialog is beside the field with a gap, where it has room without lying over the field: on the
 *   wanted side when it fits there, else on the opposite side, else on one of the other two. `auto` wants below,
 *   then above, and when neither fits takes the one of the two sides beside the field which has more room.
 * - When no side has room, it is in the middle.
 *
 * Above and below the field the dialog starts where the field starts, in the text direction; beside the field its
 * top is the field's. It is then moved into the window, a margin from every edge.
 */
export function place(input: { anchor: Rect | null; box: Size; viewport: Size; placement: Placement; direction: Direction }): Placed | null {
	const { anchor, box, viewport, placement, direction } = input;

	if (placement === 'center' || !anchor) return null;
	if (!finite(anchor.x, anchor.y, anchor.width, anchor.height, box.width, box.height, viewport.width, viewport.height)) return null;
	if (box.width <= 0 || box.height <= 0 || anchor.width <= 0 || anchor.height <= 0) return null;

	const far = anchor.x + anchor.width;
	const low = anchor.y + anchor.height;

	// A field which is out of sight has no place to open beside.
	if (far <= 0 || low <= 0 || anchor.x >= viewport.width || anchor.y >= viewport.height) return null;

	// How much is left on each side once the dialog, the gap and the margin are taken away.
	const slack: Record<Side, number> = {
		top: anchor.y - GAP - MARGIN - box.height,
		bottom: viewport.height - low - GAP - MARGIN - box.height,
		left: anchor.x - GAP - MARGIN - box.width,
		right: viewport.width - far - GAP - MARGIN - box.width,
	};

	// Along the side the dialog also has to fit into the window with its margins.
	const fits = (side: Side) =>
		slack[side] >= 0 && (side === 'top' || side === 'bottom' ? box.width <= viewport.width - 2 * MARGIN : box.height <= viewport.height - 2 * MARGIN);

	const [wanted, ...others] = candidates(placement, direction) as [Side, ...Side[]];
	const open = others.filter(fits);

	// For `auto` the others are above, then the two sides beside the field.
	const beside = open.filter((other) => other !== 'top');
	const roomier = beside.reduce<Side | null>((best, next) => (best === null || slack[next] > slack[best] ? next : best), null);

	const side = fits(wanted) ? wanted : placement !== 'auto' || open[0] === 'top' ? (open[0] ?? null) : roomier;
	if (side === null) return null;

	const intoX = (x: number) => Math.round(Math.max(MARGIN, Math.min(x, viewport.width - box.width - MARGIN)));
	const intoY = (y: number) => Math.round(Math.max(MARGIN, Math.min(y, viewport.height - box.height - MARGIN)));

	if (side === 'top' || side === 'bottom') {
		const x = direction === 'rtl' ? far - box.width : anchor.x;
		return { x: intoX(x), y: Math.round(side === 'bottom' ? low + GAP : anchor.y - GAP - box.height), side };
	}

	return { x: Math.round(side === 'right' ? far + GAP : anchor.x - GAP - box.width), y: intoY(anchor.y), side };
}

/** By how much the part of the page which stays clear is larger than the field, on every side. */
export const HALO = 4;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The outline of the dimming around a field as an SVG path: the whole window, and inside it the field with round
 * corners. Used as a clip path with the even-odd rule, the second outline is a hole, so the field which the
 * picker belongs to stays as clear as it was. No corner is rounded by more than half of the shorter side.
 */
export function holePath(viewport: Size, hole: Rect, radius: number): string {
	const whole = `M0 0H${round(viewport.width)}V${round(viewport.height)}H0Z`;
	if (![hole.x, hole.y, hole.width, hole.height].every(Number.isFinite) || hole.width <= 0 || hole.height <= 0) return whole;

	const r = round(Math.max(0, Math.min(Number.isFinite(radius) ? radius : 0, hole.width / 2, hole.height / 2)));
	const [left, top, right, bottom] = [round(hole.x), round(hole.y), round(hole.x + hole.width), round(hole.y + hole.height)];
	const arc = (x: number, y: number) => (r > 0 ? `A${r} ${r} 0 0 1 ${round(x)} ${round(y)}` : '');

	return (
		whole +
		`M${round(left + r)} ${top}H${round(right - r)}${arc(right, top + r)}V${round(bottom - r)}${arc(right - r, bottom)}` +
		`H${round(left + r)}${arc(left, bottom - r)}V${round(top + r)}${arc(left + r, top)}Z`
	);
}
