// The options of the field as the interface and the display use them, read from what is stored. Options are stored
// JSON which anyone can write through the API, so every one is read for what it can be and falls back to its default.
// No Vue, no DOM and no Directus: the unit tests run this file in Node.
//
// The keys are public API (root AGENTS.md, rule 6). Those which mean what an option of a stock interface means have
// its key: `enableSelect`, `enableCreate`, `limit`, `allowDuplicates` and `prefix` are the Builder's
// (app/src/interfaces/list-m2a/index.ts:19-83 in Directus 11.17.4), `enableLink` is the Many to One's
// (app/src/interfaces/select-dropdown-m2o/index.ts:69), `addLabel` and the `fields` of a place are the Repeater's
// (app/src/interfaces/list/list.vue:36-43), and `viewLimit` is that of `list-m2a-viewable` in this repository.

import { isObject } from './object';
import { listField, type ListField, type Schema } from './through';
import type { Entry } from './value';

/** Per Page of a field which never set it, as in the stock relational interfaces. */
export const PAGE_SIZE = 15;

/** Labels Shown of a display which never set it. */
export const LABELS_SHOWN = 3;

/** One extra field of an entry, in the shape of a Directus field, which is also how the stock Repeater stores its own. */
export interface ExtraField {
	field: string;
	name: string;
	type: string;
	meta: Record<string, unknown>;
}

/**
 * One place of the Collections option: a collection, or under it a field which lists items, and under that a field of
 * those items, as deep as the fields go. An entry of the value belongs to the place it was picked at.
 */
export interface Place {
	/**
	 * The collection of the first place, and from there each field with the collection of the items it lists:
	 * `teams.members:people.duties:duties`. What tells the places beside each other apart. Not stored.
	 */
	path: string;
	/** The collection of the items which are picked here. */
	collection: string;
	/** The field of the place above which lists them. `null` for a collection. */
	field: string | null;
	/** How that field lists them. `null` for a collection. */
	list: ListField | null;
	parent: Place | null;
	/** The label of an item, or `null` for the display template of its collection. */
	template: string | null;
	/** What limits the items which can be picked here. */
	filter: Record<string, unknown> | null;
	/** Whether an item can be picked here. Off leaves the place as a step on the way to what is under it. */
	selectable: boolean;
	/** The extra fields of an entry which was picked here. */
	fields: ExtraField[];
	children: Place[];
}

export interface Options {
	places: Place[];
	maxItems: number | null;
	enableSelect: boolean;
	enableCreate: boolean;
	enableLink: boolean;
	enableSort: boolean;
	allowDuplicates: boolean;
	limit: number;
	/** How many entries a read-only field shows, or `null` for all of them. */
	viewLimit: number | null;
	prefix: string | null;
	addLabel: string | null;
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value : null);

const object = (value: unknown): Record<string, unknown> | null => (isObject(value) && Object.keys(value).length > 0 ? value : null);

/** A switch: only `true` and `false` count, anything else is the default. */
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);

/**
 * A whole number from 1 up, as a number or as its text, or `null`. Text is read by `Number()` and not by `parseInt`,
 * which stops at the first character it does not know and so makes 15 of "15abc".
 */
export function count(value: unknown): number | null {
	let read: number;

	if (typeof value === 'number') read = value;
	else if (typeof value === 'string' && value.trim() !== '') read = Number(value.trim());
	else return null;

	return Number.isSafeInteger(read) && read >= 1 ? read : null;
}

/** The key of a field as a label: "start_date" and "startDate" both read "Start Date". */
export function titleOf(key: string): string {
	return key
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.split(/[\s_\-.]+/)
		.filter((word) => word !== '')
		.map((word) => word[0]!.toUpperCase() + word.slice(1))
		.join(' ');
}

/**
 * The extra fields, from the rows of Edit Fields. A row is a Directus field: `field`, `name`, `type` and `meta`. A row
 * without a key, or with the key of an earlier row, is left out. The name of a row which has none of its own is made
 * of its key, as the stock Repeater does for its rows (app/src/interfaces/list/list.vue:94-100).
 */
export function readFields(raw: unknown): ExtraField[] {
	if (!Array.isArray(raw)) return [];

	const fields: ExtraField[] = [];
	const taken = new Set<string>();

	for (const row of raw) {
		if (!isObject(row)) continue;

		const meta = isObject(row['meta']) ? row['meta'] : {};
		const field = text(row['field']) ?? text(meta['field']);
		if (field === null || taken.has(field)) continue;

		const name = text(row['name']);
		taken.add(field);

		fields.push({
			field,
			name: name !== null && name !== field ? name : titleOf(field),
			type: text(row['type']) ?? text(meta['type']) ?? 'string',
			meta,
		});
	}

	return fields;
}

/** Whether nothing is there: no value, or text without a character. */
const blank = (value: unknown): boolean => value === null || value === undefined || value === '';

/**
 * The extra fields which need a value and have none in `values`, the values an entry holds or would hold. Nothing on
 * the server knows these fields, so the field is the one place a required one is asked for.
 */
export function missing(fields: readonly ExtraField[], values: Record<string, unknown> | undefined): ExtraField[] {
	return fields.filter((field) => field.meta['required'] === true && blank(values?.[field.field]));
}

/**
 * One place and everything under it, from a row of the option. A collection is named by `collection`, or is the row
 * itself where that is text. A place under another is named by `field`, which has to be a field of the place above
 * which lists items, and by the `collection` of those items: a Many to Any and a Builder (JSON) field list items of
 * several, and a row says which is meant for every kind of field alike. What names no such field, or a collection the
 * field does not list, is left out with all that is under it. A name which an earlier row beside it has is left out
 * too: a place is there once.
 */
function readPlace(raw: unknown, parent: Place | null, schema: Schema): Place | null {
	const row = isObject(raw) ? raw : {};
	let collection: string | null;
	let list: ListField | null = null;

	if (parent === null) {
		collection = text(raw) ?? text(row['collection']);
	} else {
		const field = text(row['field']);
		const target = text(row['collection']);
		list = field === null || target === null ? null : listField(schema, parent.collection, field, target);
		collection = list?.collection ?? null;
	}

	if (collection === null) return null;

	const place: Place = {
		path: parent === null ? collection : `${parent.path}.${list!.field}:${collection}`,
		collection,
		field: list?.field ?? null,
		list,
		parent,
		template: text(row['template']),
		filter: object(row['filter']),
		selectable: flag(row['selectable'], true),
		fields: readFields(row['fields']),
		children: [],
	};

	place.children = readPlaces(row['children'], place, schema);
	return place;
}

function readPlaces(raw: unknown, parent: Place | null, schema: Schema): Place[] {
	if (!Array.isArray(raw)) return [];

	const places: Place[] = [];

	for (const row of raw) {
		const place = readPlace(row, parent, schema);
		if (place && !places.some((known) => known.path === place.path)) places.push(place);
	}

	return places;
}

/** The options of a field, from what is stored for it. The relations and the fields of the project say what the fields of a place list. */
export function readOptions(raw: unknown, schema: Schema): Options {
	const stored = isObject(raw) ? raw : {};

	return {
		places: readPlaces(stored['collections'], null, schema),
		maxItems: count(stored['maxItems']),
		enableSelect: flag(stored['enableSelect'], true),
		enableCreate: flag(stored['enableCreate'], false),
		enableLink: flag(stored['enableLink'], false),
		enableSort: flag(stored['enableSort'], true),
		allowDuplicates: flag(stored['allowDuplicates'], false),
		limit: count(stored['limit']) ?? PAGE_SIZE,
		// -1 is "all" where it is stored, and so is anything which is no number of entries.
		viewLimit: count(stored['viewLimit']),
		prefix: text(stored['prefix']),
		addLabel: text(stored['addLabel']),
	};
}

/** Every place, each before what is under it: the order of the menu to add entries. */
export function allPlaces(places: readonly Place[]): Place[] {
	return places.flatMap((place) => [place, ...allPlaces(place.children)]);
}

/** The way to a place: the collection it starts from, and each place on the way down to it, itself last. */
export function wayTo(place: Place): Place[] {
	return place.parent === null ? [place] : [...wayTo(place.parent), place];
}

/**
 * The places an entry passed on its way, and the one it belongs to, last: one for each step of its `via`, then its
 * own. `null` from where the options no longer have a place for it. The label of each item is drawn with the template
 * of its place.
 */
export function placesAlong(places: readonly Place[], entry: Entry): (Place | null)[] {
	const steps = entry.via ?? [];
	const collections = [...steps.map((step) => step.collection), entry.collection];
	const along: (Place | null)[] = [];

	let place: Place | null = places.find((root) => root.collection === collections[0]) ?? null;

	for (let index = 0; index < collections.length; index++) {
		if (place !== null && place.collection !== collections[index]) place = null;
		along.push(place);

		const step = steps[index];
		// A field can be a place once for each collection it lists, so the collection of what was picked next counts too.
		const next = collections[index + 1];
		place = place !== null && step ? (place.children.find((child) => child.field === step.field && child.collection === next) ?? null) : null;
	}

	return along;
}

/** The place an entry belongs to: the one it was picked at, by its collection and the way it was picked. */
export function placeOf(places: readonly Place[], entry: Entry): Place | null {
	return placesAlong(places, entry).at(-1) ?? null;
}

/** Whether the options have a place for an entry where an item can be picked. */
export function allowed(places: readonly Place[], entry: Entry): boolean {
	return placeOf(places, entry)?.selectable === true;
}

/** The ways to add entries, in the order of the option: every place where an item can be picked. */
export function sourcesOf(options: Options): Place[] {
	return allPlaces(options.places).filter((place) => place.selectable);
}

/** The collections in which an item can be created from the field: those which can be picked directly. */
export function creatable(options: Options): Place[] {
	return options.places.filter((place) => place.selectable);
}

/** Every extra field of every place, each key once: what the Prefix option offers. */
export function fieldsOfAll(places: readonly Place[]): ExtraField[] {
	const fields: ExtraField[] = [];

	for (const place of allPlaces(places)) {
		for (const field of place.fields) {
			if (!fields.some((known) => known.field === field.field)) fields.push(field);
		}
	}

	return fields;
}

/** What the display shows. */
export interface DisplayOptions {
	format: 'labels' | 'count';
	limit: number;
}

export function readDisplayOptions(raw: unknown): DisplayOptions {
	const stored = isObject(raw) ? raw : {};

	return {
		format: stored['format'] === 'count' ? 'count' : 'labels',
		limit: count(stored['limit']) ?? LABELS_SHOWN,
	};
}
