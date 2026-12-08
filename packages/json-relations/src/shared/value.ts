// The stored value of a Relations (JSON) field, and every change the interface makes to it. No Vue, no DOM and no
// Directus here, so the unit tests run this file in Node, and a hook can use it one day. `docs/format.md` describes the
// format for those who read it from outside.
//
// The value is kept as the list of what was stored, entry by entry and untouched. Every change copies the list and
// touches only the entry it is about, so the two promises of the format hold by construction: a key this version does
// not know stays where it is, and an entry which cannot be read, or whose collection is no longer allowed, is never
// dropped on the way.

/** One item of one collection. The key is always text, whatever its type in the database. */
export interface Link {
	collection: string;
	item: string;
}

/** One entry of the value, as far as this version reads it. */
export interface Entry extends Link {
	/** The item the entry was picked through. One level only. */
	via?: Link;
	/** The values of the extra fields. */
	fields?: Record<string, unknown>;
}

/** What limits a value: the part of the options which `add` and `check` need. */
export interface Limits {
	/** The collections an entry may point to. */
	collections: readonly string[];
	/** The most entries a value may hold, or `null` for no limit. */
	maxItems: number | null;
	allowDuplicates: boolean;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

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

/** A link, when `raw` is one. A key which arrives as a number is read as its text; the writer only writes text. */
export function readLink(raw: unknown): Link | null {
	if (!isObject(raw)) return null;

	const { collection, item } = raw;
	if (typeof collection !== 'string' || collection === '') return null;

	if (typeof item === 'string' && item !== '') return { collection, item };
	if (typeof item === 'number' && Number.isFinite(item)) return { collection, item: String(item) };

	return null;
}

/**
 * An entry, when `raw` is one, or `null` for what cannot be read. A `via` which is there and is not a link makes the
 * whole entry unreadable: it is a part of what the entry is, and guessing would turn it into another entry. `fields`
 * which is not an object is left out, as if it held nothing.
 */
export function readEntry(raw: unknown): Entry | null {
	const link = readLink(raw);
	if (link === null || !isObject(raw)) return null;

	const entry: Entry = link;

	if (raw['via'] !== undefined && raw['via'] !== null) {
		const via = readLink(raw['via']);
		if (via === null) return null;
		entry.via = via;
	}

	if (isObject(raw['fields'])) entry.fields = raw['fields'];

	return entry;
}

/** What makes two entries the same one: the collection, the item, and the item it was picked through. */
export function identity(entry: Entry): string {
	return JSON.stringify([entry.collection, entry.item, entry.via?.collection ?? null, entry.via?.item ?? null]);
}

/** An entry as the field writes a new one: the link, then `via` where it has one. Nothing else is written unasked. */
export function written(entry: Entry): Record<string, unknown> {
	const raw: Record<string, unknown> = { collection: entry.collection, item: entry.item };
	if (entry.via) raw['via'] = { collection: entry.via.collection, item: entry.via.item };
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
 * holds: the values of its extra fields say something of the place, such as a role, and not of who fills it. Only the
 * link is new, and `via`, which belongs to the link.
 */
export function replaceAt(list: readonly unknown[], index: number, entry: Entry): unknown[] {
	return list.map((raw, at) => {
		if (at !== index) return raw;
		if (!isObject(raw)) return written(entry);

		const { collection: _c, item: _i, via: _v, ...rest } = raw;
		return { ...written({ collection: entry.collection, item: entry.item, ...(entry.via ? { via: entry.via } : {}) }), ...rest };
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
	/** The entry is not an object with a collection and an item, or its `via` is not a link. */
	| { index: number; code: 'shape' }
	/** The entry points to a collection which the options do not allow. */
	| { index: number; code: 'collection'; collection: string }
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
			if (!limits.collections.includes(entry.collection)) problems.push({ index, code: 'collection', collection: entry.collection });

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
 * A value as this version writes it: `null` for an empty one, every key as text, and no empty `fields`. What cannot be
 * read is left as it is, and so is every key this version does not know. It takes nothing away: what `check` reports
 * is still there afterwards.
 */
export function normalize(value: unknown): unknown[] | null {
	const list = listOf(value).map((raw) => {
		if (!isObject(raw) || readEntry(raw) === null) return raw;

		const next: Record<string, unknown> = { ...raw, item: String(raw['item']) };

		if (isObject(raw['via'])) next['via'] = { ...raw['via'], item: String(raw['via']['item']) };
		else delete next['via'];

		if (isObject(raw['fields']) && Object.keys(raw['fields']).length === 0) delete next['fields'];

		return next;
	});

	return valueOf(list);
}
