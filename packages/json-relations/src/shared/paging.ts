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

/**
 * Where a row which is dragged would land: the place among the rows of the one whose middle the pointer has passed.
 * `middles` are the vertical middles of the rows as they lie, from top to bottom, the dragged one included.
 */
export function landing(middles: readonly number[], from: number, pointer: number): number {
	let to = from;

	for (let index = 0; index < middles.length; index++) {
		if (index < from && pointer < middles[index]!) {
			to = index;
			break;
		}

		if (index > from && pointer > middles[index]!) to = index;
	}

	return to;
}
