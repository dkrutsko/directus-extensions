// The filters which the pickers get: what an option holds, with its placeholders filled in, and what keeps out the
// items the field already has. No Vue, no DOM and no Directus: the unit tests run this file in Node.

import { type Entry, readEntry } from './value';

export type Filter = Record<string, unknown>;

/** What stands in a Through Filter for the key of the item which was picked through. */
export const THROUGH = '$THROUGH';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A value of the form by its key, or by a path of keys with dots for a value which is an object. */
function lookup(values: Record<string, unknown>, path: string): unknown {
	let at: unknown = values;

	for (const key of path.split('.')) {
		if (!isObject(at)) return undefined;
		at = at[key];
	}

	return at;
}

const WHOLE = /^{{\s*([^{}\s]+)\s*}}$/;
const PART = /{{\s*([^{}\s]+)\s*}}/g;

/**
 * A filter with its placeholders filled in. `{{ key }}` is the value of that field in the form the interface sits in,
 * as in the filter of the stock Many to One (app/src/interfaces/select-dropdown-m2o/select-dropdown-m2o.vue:56-68 in
 * Directus 11.17.4), and `{{ $THROUGH }}` is `through`, the key of the item which was picked through.
 *
 * A placeholder which is all of a value is replaced by the value itself, a number as a number, so `_eq` on a number
 * compares numbers. One inside a longer text is written into it. A field without a value gives `null`, which the API
 * reads as "is empty" under `_eq`, and not the text "undefined".
 *
 * The placeholder has braces and not the bare `$THROUGH` because the stock filter input, on a field which is a number
 * or a UUID, only takes a value which is one, a variable of its own list or a `{{ ... }}`
 * (app/src/interfaces/_system/system-filter/input-component.vue:85-99, packages/utils/shared/is-dynamic-variable.ts:1).
 * The bare word is read too, for a filter written by hand.
 */
export function fill<T>(filter: T, values: Record<string, unknown>, through?: string | null): T {
	const valueOf = (path: string): unknown => (path === THROUGH ? (through ?? null) : (lookup(values, path) ?? null));

	const walk = (node: unknown): unknown => {
		if (Array.isArray(node)) return node.map(walk);
		if (isObject(node)) return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, walk(value)]));
		if (typeof node !== 'string') return node;

		if (node === THROUGH) return through ?? null;

		const whole = WHOLE.exec(node);
		if (whole) return valueOf(whole[1]!);

		return node.replace(PART, (_, path: string) => {
			const value = valueOf(path);
			return value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
		});
	};

	return walk(filter) as T;
}

/** One filter which holds when all of the given ones do. Those which are missing or empty are left out. */
export function allOf(...filters: (Filter | null | undefined)[]): Filter | undefined {
	const used = filters.filter((filter): filter is Filter => isObject(filter) && Object.keys(filter).length > 0);

	if (used.length === 0) return undefined;
	if (used.length === 1) return used[0];
	return { _and: used };
}

/** The filter which keeps the items with these keys, or the one which keeps them out. An empty list filters nothing. */
export function keyFilter(primaryKey: string, keys: readonly string[], keep: boolean): Filter | undefined {
	if (keys.length === 0) return undefined;
	return { [primaryKey]: { [keep ? '_in' : '_nin']: [...keys] } };
}

/**
 * The keys which the field already holds of one collection, picked the same way: directly, or through the same item.
 * The picker leaves them out, as the stock Builder leaves out what it holds
 * (app/src/interfaces/list-m2a/list-m2a.vue:285-330). The same item picked through another item is another entry, and
 * stays on offer.
 */
export function held(list: readonly unknown[], collection: string, via: Entry['via'] | null): string[] {
	const keys = new Set<string>();

	for (const raw of list) {
		const entry = readEntry(raw);
		if (entry === null || entry.collection !== collection) continue;

		const same = via ? entry.via?.collection === via.collection && entry.via.item === via.item : entry.via === undefined;
		if (same) keys.add(entry.item);
	}

	return [...keys];
}
