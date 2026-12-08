// The fields of a collection which list items: what can be nested under a collection in the options, and how to read,
// from an item which was picked, the keys of the items one of its fields lists. No Vue, no DOM and no Directus: the
// unit tests run this file in Node.
//
// The relations of Directus say which fields these are, and so do the fields themselves for one kind which has no
// relation: a Builder (JSON) field, which names the items it lists in its own value. Both are public: `GET /relations`
// and `GET /fields` return them in these shapes.

import { listOf, readEntry } from './value';

/** The id of the interface of this package, as `src/interface.ts` defines it: what makes a field a Builder (JSON) field. */
export const BUILDER = 'list-json-relations';

/** A relation, as far as it is read here. */
export interface Relation {
	collection: string;
	field: string;
	related_collection: string | null;
	meta?: {
		one_field?: string | null;
		junction_field?: string | null;
		one_collection_field?: string | null;
		one_allowed_collections?: string[] | null;
	} | null;
}

/** A field, as far as it is read here. */
export interface Field {
	collection: string;
	field: string;
	meta?: {
		interface?: string | null;
		options?: unknown;
	} | null;
}

/** What says which fields list items: every relation and every field of the project, or at least those of the collections asked about. */
export interface Schema {
	relations: readonly Relation[];
	fields: readonly Field[];
}

/**
 * A field of a collection, and one collection whose items it lists. A One to Many and a Many to Many list items of one
 * collection. A Many to Any and a Builder (JSON) field list items of several, and are here once for each of them.
 */
export interface ListField {
	/** The key of the field. */
	field: string;
	/** The collection of the items it lists. */
	collection: string;
	/** The field of the junction which points to those items. `null` for a One to Many, which has no junction. */
	junction: string | null;
	/** The field of the junction which names the collection of each row, for a Many to Any. `null` for the others. */
	collectionField: string | null;
	/** Whether the items are named in the value of the field itself, as a Builder (JSON) field does: there is no relation to ask. */
	json: boolean;
	/** Whether the field lists items of other collections too: its name alone does not say which items are meant. */
	several: boolean;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * What the relation at the other end of `back` lists.
 *
 * - **One to Many:** the items of another collection point back to this one. The field lists them.
 * - **Many to Many:** the field lists the rows of a junction, each of which points to one item of another collection.
 * - **Many to Any:** the rows of the junction each name a collection and an item of it. The field lists items of every
 *   collection it allows, so it is returned once for each: a place in the options is of one collection.
 */
function listed(relations: readonly Relation[], back: Relation): ListField[] {
	const field = back.meta?.one_field;
	if (!field) return [];

	const junction = back.meta?.junction_field;
	if (!junction) return [{ field, collection: back.collection, junction: null, collectionField: null, json: false, several: false }];

	const onward = relations.find((relation) => relation.collection === back.collection && relation.field === junction);
	if (!onward) return [];

	const collectionField = onward.meta?.one_collection_field;

	if (collectionField) {
		const allowed = onward.meta?.one_allowed_collections;
		const collections = [...new Set(Array.isArray(allowed) ? allowed.filter((name) => typeof name === 'string' && name !== '') : [])];

		return collections.map((collection) => ({ field, collection, junction, collectionField, json: false, several: collections.length > 1 }));
	}

	return onward.related_collection ? [{ field, collection: onward.related_collection, junction, collectionField: null, json: false, several: false }] : [];
}

/**
 * The collections whose items can be picked in a Builder (JSON) field, in the order of its Collections option: that of
 * every place where an item can be picked, each once. The rows are read as they are stored (`options.ts` describes
 * them), and not as places: what a field of this kind lists must not hang on what another one lists, or two which nest
 * through each other would never be read to the end. So a row under another counts by the `collection` it names, which
 * the options form always stores, and one without it does not count.
 */
export function collectionsIn(options: unknown): string[] {
	const collections = new Set<string>();

	const read = (rows: unknown, top: boolean) => {
		if (!Array.isArray(rows)) return;

		for (const row of rows) {
			const collection = top && typeof row === 'string' ? row : isObject(row) ? row['collection'] : null;
			const selectable = !isObject(row) || row['selectable'] !== false;

			if (selectable && typeof collection === 'string' && collection.trim() !== '') collections.add(collection);
			if (isObject(row)) read(row['children'], false);
		}
	};

	read(isObject(options) ? options['collections'] : null, true);
	return [...collections];
}

/**
 * Every field of a collection which lists items: the relational ones in the order of the relations, then the Builder
 * (JSON) fields in the order of the fields. A Many to Any and a Builder (JSON) field are there once for each collection
 * they list.
 */
export function listFields(schema: Schema, collection: string): ListField[] {
	const fields: ListField[] = [];

	const add = (field: ListField) => {
		if (!fields.some((known) => known.field === field.field && known.collection === field.collection)) fields.push(field);
	};

	for (const relation of schema.relations) {
		if (relation.related_collection === collection) listed(schema.relations, relation).forEach(add);
	}

	for (const field of schema.fields) {
		if (field.collection !== collection || field.meta?.interface !== BUILDER) continue;
		// A relation names the field already: whatever its interface says, it is the relation which is asked.
		if (fields.some((known) => known.field === field.field && !known.json)) continue;

		const collections = collectionsIn(field.meta.options);

		for (const target of collections) {
			add({ field: field.field, collection: target, junction: null, collectionField: null, json: true, several: collections.length > 1 });
		}
	}

	return fields;
}

/**
 * One field of a collection, when it lists items, for one collection of them. Without `target` it is the first
 * collection the field lists, which for a One to Many and a Many to Many is the only one.
 */
export function listField(schema: Schema, collection: string, field: string, target?: string | null): ListField | null {
	return listFields(schema, collection).find((known) => known.field === field && (target == null || known.collection === target)) ?? null;
}

/**
 * What to ask for, on the item whose field it is, to get the keys of what the field lists: the fields, and what goes
 * into `deep` so that every row comes back, and of a Many to Any only the rows of the one collection. A Builder (JSON)
 * field is asked for its value, which has no rows to page.
 */
export function fieldsToAsk(list: ListField, targetKey: string): string[] {
	if (list.json) return [list.field];
	if (list.junction === null) return [`${list.field}.${targetKey}`];
	if (list.collectionField === null) return [`${list.field}.${list.junction}`];

	return [`${list.field}.${list.collectionField}`, `${list.field}.${list.junction}`];
}

export function deepToAsk(list: ListField): Record<string, Record<string, unknown>> {
	if (list.json) return {};

	const rows: Record<string, unknown> = { _limit: -1 };

	if (list.collectionField !== null) rows['_filter'] = { [list.collectionField]: { _eq: list.collection } };

	return { [list.field]: rows };
}

/** A primary key as the value stores it, or `null` for what is none. The API hands a related item over as its key or as an object. */
function keyOf(value: unknown, primaryKey: string): string | null {
	const key = isObject(value) ? value[primaryKey] : value;

	if (typeof key === 'string' && key !== '') return key;
	if (typeof key === 'number' && Number.isFinite(key)) return String(key);
	return null;
}

/**
 * The keys of the items a field lists, out of the item as the API returned it for `fieldsToAsk`. Each once. Of a Many
 * to Any, only the rows of the one collection count, whatever came back. Of a Builder (JSON) field it is the entries
 * of that collection which the field itself can read, however each was picked.
 */
export function keysOf(list: ListField, item: unknown, targetKey: string): string[] {
	if (list.json) {
		const entries = listOf(isObject(item) ? item[list.field] : null).map(readEntry);

		return [...new Set(entries.flatMap((entry) => (entry !== null && entry.collection === list.collection ? [entry.item] : [])))];
	}

	const rows: unknown[] = isObject(item) && Array.isArray(item[list.field]) ? (item[list.field] as unknown[]) : [];
	const { junction, collectionField } = list;

	const keys = rows.map((row) => {
		if (junction === null) return keyOf(row, targetKey);
		if (!isObject(row)) return null;
		if (collectionField !== null && row[collectionField] !== list.collection) return null;

		return keyOf(row[junction], targetKey);
	});

	return [...new Set(keys.filter((key): key is string => key !== null))];
}
