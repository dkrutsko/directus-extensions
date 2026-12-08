// Which entries of the value the field shows. The whole value is in memory; a page only decides which rows are drawn,
// and so which labels are loaded. No Vue, no DOM and no Directus: the unit tests run this file in Node.

/** A stretch of the value: the entries from `start` up to, and not with, `end`, and how many follow which are not shown. */
export interface Shown {
	start: number;
	end: number;
	rest: number;
}

/** How many pages `total` entries make. An empty value has one page, so the page is never 0. */
export function pageCount(total: number, limit: number): number {
	return Math.max(1, Math.ceil(total / Math.max(1, limit)));
}

/** A page which exists: `page` kept between 1 and the last, as when the last entry of the last page was removed. */
export function pageWithin(page: number, total: number, limit: number): number {
	return Math.min(Math.max(1, Math.trunc(page) || 1), pageCount(total, limit));
}

/**
 * What is shown while the field can be edited (one page of `limit`), and while it is read-only: the first `viewLimit`
 * entries without pagination, or all of them for `null`, as in `list-m2a-viewable`.
 */
export function shownOf(total: number, viewOnly: boolean, page: number, limit: number, viewLimit: number | null): Shown {
	if (viewOnly) {
		const end = viewLimit === null ? total : Math.min(total, viewLimit);
		return { start: 0, end, rest: total - end };
	}

	const start = (pageWithin(page, total, limit) - 1) * Math.max(1, limit);
	return { start, end: Math.min(total, start + Math.max(1, limit)), rest: 0 };
}

/** A row as it lies, from the top of the page: where it begins and where it ends. One with rows under it reaches to the end of the last of them. */
export interface Box {
	top: number;
	bottom: number;
}

/**
 * Where a row which is dragged would land among the rows beside it. `boxes` are those rows as they lay when the drag
 * began, from top to bottom, the dragged one among them, and `shift` is how far it has been dragged since.
 *
 * It takes the place of the furthest row whose middle its leading edge has passed: its upper edge on the way up, its
 * lower edge on the way down. The edge and not its own middle, because the rows need not be of one height: a row of
 * the Collections tree moves with everything under it, and the middle of such a row is far from where the eye puts it.
 */
export function landing(boxes: readonly Box[], from: number, shift: number): number {
	const own = boxes[from];
	if (!own) return from;

	const edge = (shift < 0 ? own.top : own.bottom) + shift;
	let to = from;

	for (let index = 0; index < boxes.length; index++) {
		const middle = (boxes[index]!.top + boxes[index]!.bottom) / 2;

		if (index < from && edge < middle) {
			to = index;
			break;
		}

		if (index > from && edge > middle) to = index;
	}

	return to;
}

/** How far the rows a dragged row passes move to make room for it: its height, and the gap to the row beside it. */
export function roomOf(boxes: readonly Box[], from: number): number {
	const own = boxes[from];
	if (!own) return 0;

	const after = boxes[from + 1];
	const before = boxes[from - 1];
	const gap = after ? after.top - own.bottom : before ? own.top - before.bottom : 0;

	return own.bottom - own.top + gap;
}
