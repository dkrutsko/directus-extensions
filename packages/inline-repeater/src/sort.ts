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

// A number as the app writes it into text: digits with a sign or without, and
// a point with digits on either side of it or on both. The stock input of a
// decimal stores what is typed, with a comma turned into a point
// (app/src/components/v-input.vue:144-150, 242-249 in Directus 11.17.4), so
// ".5" and "5." are stored as they stand.
const NUMBER = /^-?(?:\d+\.?\d*|\.\d+)$/;
const WHOLE = /^-?\d+$/;

const isAmount = (value: unknown) => (typeof value === 'number' ? Number.isFinite(value) : typeof value === 'string' && NUMBER.test(value));

/**
 * Which of two numbers comes first, each a number or the text of one. Two
 * whole numbers as text are compared in full, so those which are too large
 * for a JavaScript number keep their order.
 */
function byAmount(a: unknown, b: unknown): number {
	if (typeof a === 'string' && typeof b === 'string' && WHOLE.test(a) && WHOLE.test(b)) {
		const [left, right] = [BigInt(a), BigInt(b)];
		return left < right ? -1 : left > right ? 1 : 0;
	}

	return Number(a) - Number(b);
}

/**
 * Which of two sort values comes first: negative when `a` does, positive when
 * `b` does, zero when they are equal. Numbers are compared as numbers and
 * booleans as off before on; everything else which can be compared is text.
 *
 * With `numbers`, text which is a number counts as that number. The app edits
 * a `bigInteger` and a `decimal` as text, so that no digit is lost
 * (app/src/constants.ts:170-173 in Directus 11.17.4), and as text "-10" would
 * come after "-2" and "1.25" after "1.5". It is asked for by the type of the
 * sub-field and not by the look of the values: "1.10" in a sub-field of text
 * may well be a version, which comes after "1.9". Whatever is no number
 * there (a lone "-", which the input also stores, or text written elsewhere)
 * comes after all the numbers, in the order of text: were it compared with a
 * number as text, three values could each come before the next, and the order
 * of the rows would depend on the order they were in.
 */
export function compareValues(a: unknown, b: unknown, order: TextOrder, numbers = false): number {
	const difference = rank(a) - rank(b);
	if (difference !== 0 || rank(a) !== COMPARABLE) return difference;

	if (typeof a === 'number' && typeof b === 'number') return a < b ? -1 : a > b ? 1 : 0;
	if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);

	if (numbers) {
		const [left, right] = [isAmount(a), isAmount(b)];
		if (left && right) return byAmount(a, b);
		if (left !== right) return left ? -1 : 1;
	}

	return order(String(a), String(b));
}

/**
 * The list in ascending order of the sub-field `key`, with the keys of the
 * rows moved along. The sort is stable: rows with equal values, and rows
 * without one, keep the order they had. `numbers` says that the sub-field
 * holds numbers (see `compareValues`).
 */
export function sortRows(list: Listed, key: string, order: TextOrder, numbers = false): Listed {
	const valueOf = (item: unknown) => (isRow(item) ? own(item, key) : undefined);

	const positions = list.items
		.map((_, index) => index)
		.sort((a, b) => compareValues(valueOf(list.items[a]), valueOf(list.items[b]), order, numbers) || a - b);

	return { items: positions.map((index) => list.items[index]), keys: positions.map((index) => list.keys[index]!) };
}
