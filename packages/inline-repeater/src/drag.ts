// Dragging a row to another place, without Vue or DOM: only the arithmetic.
// The unit tests run this file in Node.
//
// All positions are along the block axis (top to bottom) and measured from
// the same origin, the start of the list. They are taken once, when the drag
// starts, and are never read again: the rows move by transforms while a row is
// dragged, which changes no layout, so the numbers stay true and the row under
// the pointer cannot flicker between two places.

/** Where a row is: its start and its size. */
export type Box = { start: number; size: number };

/**
 * The position the dragged row would take if it were dropped now: the number
 * of other rows whose middle is before the pointer.
 */
export function landing(pointer: number, boxes: readonly Box[], dragged: number): number {
	let index = 0;

	boxes.forEach((box, at) => {
		if (at !== dragged && box.start + box.size / 2 < pointer) index++;
	});

	return index;
}

/**
 * How far each row is pushed, in pixels, to make room at `to` for the row
 * taken from `from`: the rows between the two move by the size of the dragged
 * row and one gap, towards the place it left. The dragged row itself follows
 * the pointer and gets 0 here.
 */
export function shifts(boxes: readonly Box[], from: number, to: number, gap: number): number[] {
	const step = (boxes[from]?.size ?? 0) + gap;

	return boxes.map((_, at) => {
		if (from < to && at > from && at <= to) return -step;
		if (to < from && at >= to && at < from) return step;
		return 0;
	});
}

/** Where the gap is which the dragged row would fill: the box of the placeholder. */
export function slot(boxes: readonly Box[], from: number, to: number): Box {
	const dragged = boxes[from] ?? { start: 0, size: 0 };
	const target = boxes[to] ?? dragged;

	// Moved down, the row ends where the row at `to` ended; moved up, it starts where that row started.
	return { start: to > from ? target.start + target.size - dragged.size : target.start, size: dragged.size };
}

/**
 * How fast the scrolling area moves, in pixels per frame, while the pointer
 * is within `zone` of its start or end: faster the nearer the edge, negative
 * towards the start, 0 in between.
 */
export function scrollSpeed(pointer: number, start: number, end: number, zone = 56, fastest = 18): number {
	if (end - start < zone * 2) return 0;
	if (pointer < start + zone) return -Math.ceil((Math.min(zone, start + zone - pointer) / zone) * fastest);
	if (pointer > end - zone) return Math.ceil((Math.min(zone, pointer - (end - zone)) / zone) * fastest);
	return 0;
}
