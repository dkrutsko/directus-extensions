// The `sort` option, without Vue, DOM or Directus: rows in ascending order of
// one sub-field. The unit tests run this file in Node.
import { isRow, own, type Listed } from './rows';

/** Compares two texts the way the user's language does, with "10" after "9". */
export type TextOrder = (a: string, b: string) => number;

/**
 * The order of text in a language. A language tag which the runtime does not
 * know (the app allows custom ones) falls back to the runtime's own.
 */
export function textOrder(language?: string | null): TextOrder {
	try {
		return new Intl.Collator(language || undefined, { numeric: true }).compare;
	} catch {
		return new Intl.Collator(undefined, { numeric: true }).compare;
	}
}

// Where a kind of value stands: what can be compared comes first, then what
// cannot (lists and objects, which keep the order they have), and a row
// without a value comes last, so that a row which was just added stays at the
// end until its sort value is entered.
const COMPARABLE = 0;
const OTHER = 1;
const MISSING = 2;

function rank(value: unknown): number {
	if (value === null || value === undefined) return MISSING;
	if (typeof value === 'number') return Number.isNaN(value) ? MISSING : COMPARABLE;
	return typeof value === 'string' || typeof value === 'boolean' ? COMPARABLE : OTHER;
}

/**
 * Which of two sort values comes first: negative when `a` does, positive when
 * `b` does, zero when they are equal. Numbers are compared as numbers and
 * booleans as off before on; everything else which can be compared is text.
 */
export function compareValues(a: unknown, b: unknown, order: TextOrder): number {
	const difference = rank(a) - rank(b);
	if (difference !== 0 || rank(a) !== COMPARABLE) return difference;

	if (typeof a === 'number' && typeof b === 'number') return a - b;
	if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
	return order(String(a), String(b));
}

/**
 * The list in ascending order of the sub-field `key`, with the keys of the
 * rows moved along. The sort is stable: rows with equal values, and rows
 * without one, keep the order they had.
 */
export function sortRows(list: Listed, key: string, order: TextOrder): Listed {
	const valueOf = (item: unknown) => (isRow(item) ? own(item, key) : undefined);

	const positions = list.items.map((_, index) => index).sort((a, b) => compareValues(valueOf(list.items[a]), valueOf(list.items[b]), order) || a - b);

	return { items: positions.map((index) => list.items[index]), keys: positions.map((index) => list.keys[index]!) };
}
