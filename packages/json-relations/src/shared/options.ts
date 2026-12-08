// The options of the field as the interface and the display use them, read from what is stored. Options are stored
// JSON which anyone can write through the API, so every one is read for what it can be and falls back to its default.
// No Vue, no DOM and no Directus: the unit tests run this file in Node.
//
// The keys are public API (root AGENTS.md, rule 6). Those which mean what an option of a stock interface means have
// its key: `enableSelect`, `enableCreate`, `limit`, `allowDuplicates` and `prefix` are the Builder's
// (app/src/interfaces/list-m2a/index.ts:19-83 in Directus 11.17.4), `enableLink` is the Many to One's
// (app/src/interfaces/select-dropdown-m2o/index.ts:69), `addLabel` and `fields` are the Repeater's
// (app/src/interfaces/list/list.vue:36-43), and `viewLimit` is that of `list-m2a-viewable` in this repository.

/** Per Page of a field which never set it, as in the stock relational interfaces. */
export const PAGE_SIZE = 15;

/** Labels Shown of a display which never set it. */
export const LABELS_SHOWN = 3;

/** One row of Collection Settings. */
export interface CollectionSettings {
	collection: string;
	/** The label of an item, or `null` for the display template of the collection. */
	template: string | null;
	/** What limits the items which can be picked. */
	filter: Record<string, unknown> | null;
	/** Whether items can be picked directly. Off leaves picking through. */
	direct: boolean;
	/** The collection to pick through. */
	through: string | null;
	/** A relational field of the through collection which lists the items. */
	throughField: string | null;
	/** A filter on the collection, in which `{{ $THROUGH }}` stands for the key of the item picked through. */
	throughFilter: Record<string, unknown> | null;
}

/** One row of Edit Fields, in the shape of a Directus field, which is also how the stock Repeater stores its own. */
export interface ExtraField {
	field: string;
	name: string;
	type: string;
	meta: Record<string, unknown>;
}

export interface Options {
	collections: string[];
	settings: Map<string, CollectionSettings>;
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
	fields: ExtraField[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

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

function readSettings(raw: unknown): CollectionSettings | null {
	if (!isObject(raw)) return null;

	const collection = text(raw['collection']);
	if (collection === null) return null;

	return {
		collection,
		template: text(raw['template']),
		filter: object(raw['filter']),
		direct: flag(raw['direct'], true),
		through: text(raw['through']),
		throughField: text(raw['throughField']),
		throughFilter: object(raw['throughFilter']),
	};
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

/** The options of a field, from what is stored for it. */
export function readOptions(raw: unknown): Options {
	const stored = isObject(raw) ? raw : {};

	const collections: string[] = [];

	if (Array.isArray(stored['collections'])) {
		for (const entry of stored['collections']) {
			if (typeof entry === 'string' && entry !== '' && !collections.includes(entry)) collections.push(entry);
		}
	}

	// The first row of a collection is the one which counts: one row a collection, in this version.
	const settings = new Map<string, CollectionSettings>();

	if (Array.isArray(stored['collectionSettings'])) {
		for (const row of stored['collectionSettings']) {
			const read = readSettings(row);
			if (read && !settings.has(read.collection)) settings.set(read.collection, read);
		}
	}

	// -1 is "all" where it is stored, and so is anything which is no number of entries.
	const viewLimit = count(stored['viewLimit']);

	return {
		collections,
		settings,
		maxItems: count(stored['maxItems']),
		enableSelect: flag(stored['enableSelect'], true),
		enableCreate: flag(stored['enableCreate'], false),
		enableLink: flag(stored['enableLink'], false),
		enableSort: flag(stored['enableSort'], true),
		allowDuplicates: flag(stored['allowDuplicates'], false),
		limit: count(stored['limit']) ?? PAGE_SIZE,
		viewLimit,
		prefix: text(stored['prefix']),
		addLabel: text(stored['addLabel']),
		fields: readFields(stored['fields']),
	};
}

/** One way to add entries: a collection picked directly, or through an item of another. */
export interface Source {
	collection: string;
	/** The collection to pick through, or `null` for a direct pick. */
	through: string | null;
}

/**
 * The ways to add entries, in the order of Collections: for each collection the direct pick, unless that is switched
 * off, and then the pick through another collection where one is set up. Picking through needs to know which items
 * belong to the one picked, so a row with neither a field nor a filter for that gives no such way.
 */
export function sourcesOf(options: Options): Source[] {
	const sources: Source[] = [];

	for (const collection of options.collections) {
		const settings = options.settings.get(collection);

		if (settings?.direct !== false) sources.push({ collection, through: null });

		if (settings?.through && (settings.throughField || settings.throughFilter)) {
			sources.push({ collection, through: settings.through });
		}
	}

	return sources;
}

/** The collections in which an item can be created from the field: those which can be picked directly. */
export function creatable(options: Options): string[] {
	return options.collections.filter((collection) => options.settings.get(collection)?.direct !== false);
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
