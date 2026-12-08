// Picking through: how to read, from the item which was picked through, the keys of the items which belong to it.
// No Vue, no DOM and no Directus: the unit tests run this file in Node.
//
// Through Field names a relational field of the through collection which lists the items: a One to Many, a Many to
// Many or a Many to Any. The relations of Directus say which it is, and with that, which fields to ask the API for and
// where the keys are in its answer. They are public: `GET /relations` returns them in this shape.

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

/** How to get the keys of the items which belong to one item of the through collection. */
export interface ThroughPlan {
	/** The fields to ask for, on the item which was picked through. */
	fields: string[];
	/** The keys, out of that item as the API returned it. */
	keys(item: unknown): string[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A primary key as the value stores it, or `null` for what is none. The API hands a related item over as its key or as an object. */
function keyOf(value: unknown, primaryKey: string): string | null {
	const key = isObject(value) ? value[primaryKey] : value;

	if (typeof key === 'string' && key !== '') return key;
	if (typeof key === 'number' && Number.isFinite(key)) return String(key);
	return null;
}

const rowsOf = (item: unknown, field: string): unknown[] => (isObject(item) && Array.isArray(item[field]) ? item[field] : []);

const unique = (keys: (string | null)[]): string[] => [...new Set(keys.filter((key): key is string => key !== null))];

/**
 * The plan for one Through Field, or `null` when the field is not a relation which lists items of the target.
 *
 * - **One to Many:** the items of the target point back to the through item. The field lists them.
 * - **Many to Many:** the field lists the rows of a junction, each of which points to one item of the target.
 * - **Many to Any:** the same, and each row also names the collection its item is of. Only the rows of the target count.
 *
 * `relations` is every relation of the project, or at least those of the through collection and of its junctions.
 */
export function throughPlan(relations: readonly Relation[], through: string, field: string, target: string, targetKey: string): ThroughPlan | null {
	// The relation which the field is the other end of: its many side points to the through collection.
	const back = relations.find((relation) => relation.related_collection === through && relation.meta?.one_field === field);
	if (!back) return null;

	const junctionField = back.meta?.junction_field;

	if (!junctionField) {
		if (back.collection !== target) return null;

		return {
			fields: [`${field}.${targetKey}`],
			keys: (item) => unique(rowsOf(item, field).map((row) => keyOf(row, targetKey))),
		};
	}

	const onward = relations.find((relation) => relation.collection === back.collection && relation.field === junctionField);
	if (!onward) return null;

	const collectionField = onward.meta?.one_collection_field;

	if (collectionField) {
		const allowed = onward.meta?.one_allowed_collections;
		if (Array.isArray(allowed) && !allowed.includes(target)) return null;

		return {
			fields: [`${field}.${collectionField}`, `${field}.${junctionField}`],
			keys: (item) =>
				unique(
					rowsOf(item, field)
						.filter((row) => isObject(row) && row[collectionField] === target)
						.map((row) => keyOf((row as Record<string, unknown>)[junctionField], targetKey)),
				),
		};
	}

	if (onward.related_collection !== target) return null;

	return {
		fields: [`${field}.${junctionField}`],
		keys: (item) => unique(rowsOf(item, field).map((row) => (isObject(row) ? keyOf(row[junctionField], targetKey) : null))),
	};
}
