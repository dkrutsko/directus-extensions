// The list itself, without Vue, DOM or Directus: what a stored value is, and
// every change a user can make to it. The unit tests run this file in Node.
//
// The stored value is the stock Repeater's (app/src/interfaces/list/list.vue
// in Directus 11.17.4): a JSON array with one plain object per row, or `null`
// when there are no rows (app/src/interfaces/list/list.vue:201-207). Never an
// empty array.
import type { Start } from './fields';

/** One row: a plain object keyed by sub-field key. */
export type Row = Record<string, unknown>;

/**
 * What a field holds. `incompatible` is anything which is neither a list nor
 * empty: text, a number, a boolean, an object. It is shown with a warning and
 * never touched until the user asks for it to be replaced.
 */
export interface Reading {
	state: 'empty' | 'rows' | 'incompatible';
	/** The elements of the list. None unless the state is `rows`. */
	items: unknown[];
}

/** A plain object. An element of the list which is not one is shown, kept and never opened. */
export function isRow(value: unknown): value is Row {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `value` where it is a plain object, else an empty one: for options and definitions, which may be anything. */
export function rowOf(value: unknown): Row {
	return isRow(value) ? value : {};
}

/**
 * What a row holds under a key of its own, or `undefined`. A key which the
 * row only inherits, as every object does `constructor` and `toString`, is
 * not a value of the row.
 */
export function own(row: Row, key: string): unknown {
	return Object.hasOwn(row, key) ? row[key] : undefined;
}

/** A JSON value as the text a person reads: text as it is, anything else as JSON, and nothing as no text. */
export function asText(value: unknown): string {
	if (value === null || value === undefined) return '';
	return typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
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
export interface Listed {
	items: unknown[];
	/** `keys[i]` is the key of `items[i]`. */
	keys: string[];
}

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

/** What the field keeps beside its value. */
export interface RowState {
	/** The key of each stored row. */
	keys: string[];
	/** The keys in the order the rows are shown in, or `null` when that is the stored order. */
	shown: string[] | null;
	/** The keys of the rows which are open. */
	open: string[];
}

/** The state of the rows of one list, with the list it is the state of. */
export interface SetAside extends RowState {
	/** The primary key of the item the list belongs to. */
	item: unknown;
	/** The value the list was read from. */
	value: unknown;
}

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
 * What was written last, until the form hands it back as the value: the list,
 * the keys which go with it, the value which was emitted for it and the order
 * to show it in.
 */
export interface Written extends Listed {
	value: unknown[] | null;
	shown: string[] | null;
}

/**
 * Everything the field keeps about the list it shows.
 *
 * - `items` are the rows which are drawn. The form hands the field a copy of
 *   its value whenever any field of the item changes
 *   (app/src/components/v-form/v-form.vue:89-95 in Directus 11.17.4), and a
 *   copy which holds the same data is not taken: the rows stay the objects
 *   they were, so nothing which is drawn from an untouched row is drawn again.
 * - `item` is the primary key the list arrived with, `value` the value it was
 *   read from.
 * - `standIn` says that the list arrived while the page was loading: the
 *   default value of the field, or the list which was saved under the key the
 *   form gives an item which is still loading.
 * - `aside` is the list which was shown before the page began to load (see
 *   `afterOutside`).
 */
export interface Kept extends RowState {
	items: unknown[];
	item: unknown;
	value: unknown;
	standIn: boolean;
	aside: SetAside | null;
}

/** What a field keeps before it has seen a value. */
export const NOTHING_KEPT: Kept = { items: [], keys: [], shown: null, open: [], item: undefined, value: undefined, standIn: false, aside: null };

/**
 * What a value which arrives is, and what the field keeps after it.
 *
 * - `own`: what the field wrote last came back. The keys are the ones the
 *   change was made with, and only the row which was changed is a new object.
 * - `same`: the same data for the same item, which the form hands over again
 *   with every change of any other field. Nothing changes, the rows included.
 * - `outside`: the value was replaced from outside: the item loaded, a
 *   revision was restored, another user's change arrived, the page is loading,
 *   or the form now shows another item, be it with the very same rows. What is
 *   open then is `afterOutside`'s to say.
 *
 * What the field showed before the page began to load is set aside until the
 * page has loaded, however many values it hands over meanwhile. After a save
 * it hands over the default value and then the saved list; a page which also
 * waits for the permissions of the item hands the saved list over twice, the
 * first time still under the key of an item which is loading
 * (app/src/composables/use-item/index.ts:92 and
 * app/src/modules/content/routes/item.vue:272-274). A list which arrived while
 * the page was loading therefore never takes the place of what is set aside.
 *
 * `loading` is the form's word that the page is loading, `start` which rows of
 * a list of its own are open to begin with.
 */
export function arrive(
	kept: Kept,
	written: Written | null,
	value: unknown,
	item: unknown,
	loading: boolean,
	mint: () => string,
	start: (keys: string[], items: readonly unknown[]) => string[] = () => [],
): { kind: 'own' | 'same' | 'outside'; kept: Kept } {
	if (written && sameValue(value ?? null, written.value)) {
		return { kind: 'own', kept: { ...kept, items: written.items, keys: written.keys, shown: written.shown, item, value, standIn: false, aside: null } };
	}

	const items = readValue(value).items;

	if (item === kept.item && kept.keys.length === items.length && sameValue(value ?? null, kept.value ?? null)) {
		return { kind: 'same', kept: { ...kept, value } };
	}

	const before: SetAside = { keys: kept.keys, shown: kept.shown, open: kept.open, item: kept.item, value: kept.value };
	const after = afterOutside(before, kept.aside, item, value, items.length, mint, (fresh) => start(fresh, items));

	// A list which is shown for real is set aside when it is replaced. A stand-in is not: what was set aside
	// before it stays until the page has loaded, and is let go of then.
	const aside = kept.standIn ? (loading ? kept.aside : null) : kept.keys.length > 0 ? before : null;

	return { kind: 'outside', kept: { items, ...after, item, value, standIn: loading, aside } };
}

/**
 * The keys of the rows which are open when a list arrives: none, the first
 * row or all rows (see `STARTS` in fields.ts). Only a row object can be open,
 * so the first is the first of those. `keys[i]` belongs to `items[i]`.
 */
export function startOpen(keys: readonly string[], items: readonly unknown[], start: Start): string[] {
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
