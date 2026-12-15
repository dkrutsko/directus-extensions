// The list itself, without Vue, DOM or Directus: what a stored value is, and
// every change a user can make to it. The unit tests run this file in Node.
//
// The stored value is the stock Repeater's (app/src/interfaces/list/list.vue
// in Directus 11.17.4): a JSON array with one plain object per row, or `null`
// when there are no rows (list.vue:201-207). Never an empty array.

/** One row: a plain object keyed by sub-field key. */
export type Row = Record<string, unknown>;

/**
 * What a field holds. `incompatible` is anything which is neither a list nor
 * empty: text, a number, a boolean, an object. It is shown with a warning and
 * never touched until the user asks for it to be replaced.
 */
export type Reading = { state: 'empty' | 'rows' | 'incompatible'; items: unknown[] };

/** A plain object. An element of the list which is not one is shown, kept and never opened. */
export function isRow(value: unknown): value is Row {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readValue(value: unknown): Reading {
	if (value === null || value === undefined) return { state: 'empty', items: [] };
	if (!Array.isArray(value)) return { state: 'incompatible', items: [] };
	return { state: value.length === 0 ? 'empty' : 'rows', items: value };
}

/** What is written for a list: the list, or `null` when it is empty. */
export function toStored(items: readonly unknown[]): unknown[] | null {
	return items.length === 0 ? null : [...items];
}

/** Whether two JSON values hold the same data. The order of an object's keys does not count. */
export function sameValue(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;

	if (Array.isArray(a) || Array.isArray(b)) {
		if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
		return a.every((entry, index) => sameValue(entry, b[index]));
	}

	const left = a as Row;
	const right = b as Row;
	const keys = Object.keys(left);

	if (keys.length !== Object.keys(right).length) return false;
	return keys.every((key) => Object.hasOwn(right, key) && sameValue(left[key], right[key]));
}

/**
 * The rows with an identity each.
 *
 * A stored row has no id, so the component gives every element a key of its
 * own, kept beside the value: `keys[i]` belongs to `items[i]`. What is open,
 * what is focused and which form belongs to which row hang on the key, never
 * on the position, so a row keeps its state when rows around it are added,
 * removed, moved or sorted. Every operation below returns both lists.
 */
export type Listed = { items: unknown[]; keys: string[] };

/** A source of keys which are never repeated within one field. */
export function keyMaker(prefix = 'row'): () => string {
	let count = 0;
	return () => `${prefix}-${++count}`;
}

/**
 * The keys for a value which was replaced from outside (the item loaded, a
 * revision was restored, another user's change arrived). Nothing says which
 * row is which, so they are matched by position: the first rows keep their
 * keys, further rows get new ones, and the keys of rows which are gone are
 * dropped.
 */
export function fitKeys(keys: readonly string[], length: number, mint: () => string): string[] {
	const fitted = keys.slice(0, length);
	while (fitted.length < length) fitted.push(mint());
	return fitted;
}

/** What the field keeps beside its value: the key of each stored row, the keys in the order shown when that is not the stored order, and the keys of the open rows. */
export type RowState = { keys: string[]; shown: string[] | null; open: string[] };

/** The state of the rows of one list: which item the list belongs to, and what it holds. */
export type SetAside = RowState & { item: unknown; value: unknown };

/** What the form gives as the primary key of an item which is not saved yet, and of any item while it loads. */
export const NEW_ITEM = '+';

/**
 * The rows after a value arrived which the field did not write itself.
 *
 * Which rows are open belongs to one item's list. The page hands a field
 * something else for a moment whenever it loads: after a save the field's
 * default value (`null`, or the rows of the default) and then the list which
 * was saved; on the way to another item the same, and then that item's list.
 * `state` is the list the field shows now, and `aside` what was set aside when
 * the list before it was replaced.
 *
 * - The same item, and a list which holds the same data as the one which was
 *   set aside: that list is back, and its rows are as they were.
 * - A new item which was saved: the form then shows the item it made, under
 *   its own key, with the list which was typed. Those rows were open a moment
 *   ago in the same form, so a list of a new item counts as the same item's
 *   when the same data arrives, whether the page showed something else in
 *   between or not.
 * - Anything else is a list of its own: another item's, a revision, another
 *   user's change. Nothing says which row is which, so the rows keep their
 *   keys by position, and all of them are closed and shown as stored. What
 *   was open in one saved item must never open a row of another.
 *
 * `item` is the primary key the form gives the field, `length` the number of
 * rows of the arriving list. `start` says which rows of a list of its own are
 * open to begin with, by their keys (see `startOpen`): none, unless the field
 * is set otherwise. It is not asked about a list which is back.
 */
export function afterOutside(
	state: SetAside,
	aside: SetAside | null,
	item: unknown,
	value: unknown,
	length: number,
	mint: () => string,
	start: (keys: string[]) => string[] = () => [],
): RowState {
	const same = (kept: SetAside | null, of: unknown): kept is SetAside => kept !== null && kept.item === of && sameValue(value ?? null, kept.value ?? null);

	// The list of this very item first: while an item loads, the form calls it
	// a new one, so the list shown in between must not pass for the one saved.
	const back = same(aside, item) ? aside : same(state, NEW_ITEM) ? state : same(aside, NEW_ITEM) ? aside : null;

	if (back) return { keys: back.keys, shown: back.shown, open: back.open };

	const keys = fitKeys(state.keys, length, mint);
	return { keys, shown: null, open: start(keys) };
}

/**
 * The keys of the rows which are open when a list arrives: none, the first
 * row or all rows. Only a row object can be open, so the first is the first
 * of those. `keys[i]` belongs to `items[i]`.
 */
export function startOpen(keys: readonly string[], items: readonly unknown[], start: 'closed' | 'first' | 'all'): string[] {
	if (start === 'closed') return [];

	const openable = keys.filter((_, index) => isRow(items[index]));
	return start === 'first' ? openable.slice(0, 1) : openable;
}

export function insertRow(list: Listed, index: number, item: unknown, key: string): Listed {
	const at = Math.max(0, Math.min(index, list.items.length));
	const items = [...list.items];
	const keys = [...list.keys];
	items.splice(at, 0, item);
	keys.splice(at, 0, key);
	return { items, keys };
}

export function appendRow(list: Listed, item: unknown, key: string): Listed {
	return insertRow(list, list.items.length, item, key);
}

export function removeRow(list: Listed, key: string): Listed {
	const index = list.keys.indexOf(key);
	if (index === -1) return list;
	return { items: list.items.filter((_, at) => at !== index), keys: list.keys.filter((_, at) => at !== index) };
}

export function replaceRow(list: Listed, key: string, item: unknown): Listed {
	const index = list.keys.indexOf(key);
	if (index === -1) return list;
	return { items: list.items.map((entry, at) => (at === index ? item : entry)), keys: [...list.keys] };
}

/** Moves the row at `from` so that it ends up at `to`, both positions in the list. */
export function moveRow(list: Listed, from: number, to: number): Listed {
	const last = list.items.length - 1;
	if (from < 0 || from > last) return list;

	const target = Math.max(0, Math.min(to, last));
	if (target === from) return list;

	const items = [...list.items];
	const keys = [...list.keys];
	items.splice(target, 0, ...items.splice(from, 1));
	keys.splice(target, 0, ...keys.splice(from, 1));
	return { items, keys };
}

/** A copy of a JSON value which shares nothing with it. */
export function copyOf<T>(value: T): T {
	if (Array.isArray(value)) return value.map((entry) => copyOf(entry)) as T;
	if (isRow(value)) return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, copyOf(entry)])) as T;
	return value;
}

/**
 * The order in which rows are shown while some of them are held in place.
 *
 * With a sort option the stored list is sorted on every change, but a row
 * which is open must not jump away under the user's hands: it stays in the
 * slot it is shown in, and the other rows take the remaining slots in stored
 * order. `shown` is the order on screen before the change, `stored` the new
 * stored order and `held` the keys which must not move. A row which is new
 * appears where it is stored: a row which was just added has no sort value
 * yet and is stored last, and a copy is stored after the row it was made of.
 */
export function heldOrder(shown: readonly string[], stored: readonly string[], held: ReadonlySet<string>): string[] {
	const present = new Set(stored);
	const slots = shown.filter((key) => present.has(key));
	const known = new Set(slots);

	stored.forEach((key, index) => {
		if (!known.has(key)) slots.splice(Math.min(index, slots.length), 0, key);
	});

	const free = stored.filter((key) => !held.has(key));

	let next = 0;
	return slots.map((key) => (held.has(key) ? key : free[next++]!));
}
