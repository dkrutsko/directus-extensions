// The stored value of a Builder (JSON) field, and every change the interface makes to it. No Vue, no DOM and no
// Directus here, so the unit tests run this file in Node, and a hook can use it one day. `docs/format.md` describes the
// format for those who read it from outside.
//
// The value is kept as the list of what was stored, entry by entry and untouched. Every change copies the list and
// touches only the entry it is about, so the two promises of the format hold by construction: a key this version does
// not know stays where it is, and an entry which cannot be read, or which the options no longer allow, is never
// dropped on the way.

import { isObject } from './object';

/** One item of one collection. The key is always text, whatever its type in the database. */
export interface Link {
	collection: string;
	item: string;
}

/** One step of the way to an entry: an item which was picked, and the field of it which lists what was picked next. */
export interface Step extends Link {
	field: string;
}

/**
 * One entry of the value, as far as this version reads it. Stored, an entry has the whole way to its item as one list,
 * `item`: the items it was picked through, each with the field which lists the next, and the item itself last. Read,
 * the item is the entry and the way to it is `via`.
 */
export interface Entry extends Link {
	/** The way the entry was picked, from the first item to the one which lists the entry. Left out for a direct pick. */
	via?: Step[];
	/** The values of the extra fields. */
	fields?: Record<string, unknown>;
}

/** What limits a value: the part of the options which `add` and `check` need. */
export interface Limits {
	/** Whether the options have a place for an entry: its collection, and the way it was picked. */
	allowed(entry: Entry): boolean;
	/** The most entries a value may hold, or `null` for no limit. */
	maxItems: number | null;
	allowDuplicates: boolean;
}

/**
 * The entries of a stored value, as stored. `null`, nothing and `[]` are all the empty value. A value which is text is
 * read as JSON first: a JSON column without the `cast-json` special hands its text over as it is. Anything else which
 * is not a list is kept as one entry which cannot be read, so the field shows it and never writes over it unseen.
 */
export function listOf(value: unknown): unknown[] {
	if (value === null || value === undefined || value === '') return [];
	if (Array.isArray(value)) return [...value];

	if (typeof value === 'string') {
		try {
			const parsed: unknown = JSON.parse(value);
			if (Array.isArray(parsed)) return parsed;
			if (parsed === null) return [];
		} catch {
			// Not JSON: kept as it is, below.
		}
	}

	return [value];
}

/** What the field emits for a list: the list, or `null` for an empty one, so there is one empty state. */
export function valueOf(list: readonly unknown[]): unknown[] | null {
	return list.length > 0 ? [...list] : null;
}

/**
 * A primary key as the value holds one, or `null` for what is none: text which is not empty, or a number as its text.
 * The API hands out the key of an integer column as a number, and a value written from outside may hold one.
 */
export function keyText(value: unknown): string | null {
	if (typeof value === 'string' && value !== '') return value;
	if (typeof value === 'number' && Number.isFinite(value)) return String(value);
	return null;
}

/** A link, when `raw` is one. A key which arrives as a number is read as its text; the writer only writes text. */
export function readLink(raw: unknown): Link | null {
	if (!isObject(raw)) return null;

	const { collection } = raw;
	const item = keyText(raw['item']);

	return typeof collection === 'string' && collection !== '' && item !== null ? { collection, item } : null;
}

/** A step, when `raw` is one: a link, and the name of a field. */
export function readStep(raw: unknown): Step | null {
	const link = readLink(raw);
	if (link === null || !isObject(raw)) return null;

	const { field } = raw;
	return typeof field === 'string' && field !== '' ? { ...link, field } : null;
}

/**
 * An entry, when `raw` is one, or `null` for what cannot be read. Its `item` is a list: the last of it is the item
 * of the entry, and everything before that a step of the way, which has to name its field. A list which is empty, or
 * of which one part cannot be read, makes the whole entry unreadable: the way is a part of what the entry is, and
 * guessing would turn it into another entry. `fields` which is not an object is left out, as if it held nothing.
 */
export function readEntry(raw: unknown): Entry | null {
	if (!isObject(raw)) return null;

	const way = raw['item'];
	if (!Array.isArray(way) || way.length === 0) return null;

	const link = readLink(way.at(-1));
	const steps = way.slice(0, -1).map(readStep);
	if (link === null || steps.some((step) => step === null)) return null;

	const entry: Entry = link;
	if (steps.length > 0) entry.via = steps as Step[];
	if (isObject(raw['fields'])) entry.fields = raw['fields'];

	return entry;
}

/** Whether two ways are the same one: the same items through the same fields, in the same order. */
export function sameWay(first: readonly Step[] | undefined, second: readonly Step[] | undefined): boolean {
	const one = first ?? [];
	const other = second ?? [];

	return (
		one.length === other.length &&
		one.every((step, index) => step.collection === other[index]!.collection && step.item === other[index]!.item && step.field === other[index]!.field)
	);
}

/** What makes two entries the same one: the collection, the item, and the way it was picked. */
export function identity(entry: Entry): string {
	return JSON.stringify([entry.collection, entry.item, ...(entry.via ?? []).map((step) => [step.collection, step.item, step.field])]);
}

/** The way to an entry as it is stored: each step with its field, then the item itself. */
function wayOf(entry: Entry): Record<string, unknown>[] {
	return [...(entry.via ?? []).map(({ collection, item, field }) => ({ collection, item, field })), { collection: entry.collection, item: entry.item }];
}

/** An entry as the field writes a new one: `item`, the way and the item at its end. Nothing else is written unasked. */
export function written(entry: Entry): Record<string, unknown> {
	const raw: Record<string, unknown> = { item: wayOf(entry) };
	if (entry.fields && Object.keys(entry.fields).length > 0) raw['fields'] = entry.fields;
	return raw;
}

export interface Added {
	list: unknown[];
	/** How many entries went in. */
	added: number;
	/** How many were left out because the field already holds them. */
	duplicates: number;
	/** How many were left out because the field is full. */
	cut: number;
}

/**
 * Adds entries to the end of the list. One which the list already holds is left out unless duplicates are allowed,
 * also when the same one comes twice in `entries`. What would go over the maximum is cut from the end, and the caller
 * is told how many, to say so. Every stored entry takes a place, readable or not: the maximum is of the value.
 */
export function add(list: readonly unknown[], entries: readonly Entry[], limits: Pick<Limits, 'maxItems' | 'allowDuplicates'>): Added {
	const held = new Set<string>();

	for (const raw of list) {
		const entry = readEntry(raw);
		if (entry) held.add(identity(entry));
	}

	const next = [...list];
	let added = 0;
	let duplicates = 0;
	let cut = 0;

	for (const entry of entries) {
		const id = identity(entry);

		if (!limits.allowDuplicates && held.has(id)) {
			duplicates++;
			continue;
		}

		if (limits.maxItems !== null && next.length >= limits.maxItems) {
			cut++;
			continue;
		}

		held.add(id);
		next.push(written(entry));
		added++;
	}

	return { list: next, added, duplicates, cut };
}

/** The list without the entry at `index`. */
export function removeAt(list: readonly unknown[], index: number): unknown[] {
	return list.filter((_, at) => at !== index);
}

/** The list with the entry at `from` moved to `to`. An index outside the list changes nothing. */
export function move(list: readonly unknown[], from: number, to: number): unknown[] {
	const next = [...list];
	if (!Number.isInteger(from) || !Number.isInteger(to)) return next;
	if (from < 0 || from >= next.length || to < 0 || to >= next.length || from === to) return next;

	const [moved] = next.splice(from, 1);
	next.splice(to, 0, moved);
	return next;
}

/**
 * The list with the entry at `index` pointing to another item. The entry keeps its place and everything else it
 * holds: the values of its extra fields say something of the place, such as a role, and not of who fills it. Only
 * `item` is new: the way and the item at its end.
 */
export function replaceAt(list: readonly unknown[], index: number, entry: Entry): unknown[] {
	return list.map((raw, at) => {
		if (at !== index) return raw;
		if (!isObject(raw)) return written(entry);

		return { ...raw, item: wayOf(entry) };
	});
}

/**
 * The list with the values of the extra fields of the entry at `index` changed. `changes` holds what a form hands
 * back: a key with `null` or nothing takes the value away, any other sets it. A key of `fields` which `changes` does
 * not name stays as it is, also one of a field which the options no longer list: it is not ours to drop. With nothing
 * left the entry has no `fields` at all.
 */
export function setFields(list: readonly unknown[], index: number, changes: Record<string, unknown>): unknown[] {
	return list.map((raw, at) => {
		if (at !== index || !isObject(raw)) return raw;

		const fields: Record<string, unknown> = isObject(raw['fields']) ? { ...raw['fields'] } : {};

		for (const [key, value] of Object.entries(changes)) {
			if (value === null || value === undefined) delete fields[key];
			else fields[key] = value;
		}

		const { fields: _, ...rest } = raw;
		return Object.keys(fields).length > 0 ? { ...rest, fields } : rest;
	});
}

/** What can be wrong with a value. */
export type Problem =
	/** The entry is not an object whose `item` is a list of steps which ends in an item. */
	| { index: number; code: 'shape' }
	/** The options have no place for the entry: its collection, or the way it was picked, is not one of theirs. */
	| { index: number; code: 'unlisted' }
	/** The entry is the same one as an earlier entry, and duplicates are not allowed. */
	| { index: number; code: 'duplicate'; of: number }
	/** The entry is one more than the maximum. */
	| { index: number; code: 'over' };

/**
 * Everything in a value which the options do not allow, entry by entry. The interface marks the entries with it; a hook
 * which guards writes through the API can refuse them with it. It changes nothing.
 */
export function check(value: unknown, limits: Limits): Problem[] {
	const problems: Problem[] = [];
	const seen = new Map<string, number>();

	listOf(value).forEach((raw, index) => {
		const entry = readEntry(raw);

		if (entry === null) {
			problems.push({ index, code: 'shape' });
		} else {
			if (!limits.allowed(entry)) problems.push({ index, code: 'unlisted' });

			const id = identity(entry);
			const first = seen.get(id);

			if (first === undefined) seen.set(id, index);
			else if (!limits.allowDuplicates) problems.push({ index, code: 'duplicate', of: first });
		}

		if (limits.maxItems !== null && index >= limits.maxItems) problems.push({ index, code: 'over' });
	});

	return problems;
}

/**
 * A value as this version writes it: `null` for an empty one, every key as text, and no empty `fields`. What
 * cannot be read is left as it is, and so is every key this version does not know. It takes nothing away: what `check`
 * reports is still there afterwards.
 */
export function normalize(value: unknown): unknown[] | null {
	const list = listOf(value).map((raw) => {
		if (!isObject(raw) || readEntry(raw) === null) return raw;

		const way = raw['item'] as Record<string, unknown>[];
		const next: Record<string, unknown> = { ...raw, item: way.map((part) => ({ ...part, item: String(part['item']) })) };

		if (isObject(raw['fields']) && Object.keys(raw['fields']).length === 0) delete next['fields'];

		return next;
	});

	return valueOf(list);
}
