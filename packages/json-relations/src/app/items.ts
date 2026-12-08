// What the interface and the display both need from the app: the loader of the items behind the entries, and what
// the stores know of a collection. This file uses the extensions SDK, so it runs in the Data Studio only; everything
// it decides is in `src/shared`, where the unit tests reach it.

import { useApi, useExtensions, useStores } from '@directus/extensions-sdk';
import { computed, type ComputedRef } from 'vue';
import { fieldsOf, templateOf } from '../shared/labels';
import { BATCH, createLoader, type Item, type Loader } from '../shared/loader';
import { isObject } from '../shared/object';
import { type Options, readOptions, titleOf } from '../shared/options';
import { endpointOf, refused } from '../shared/system';
import type { Field, Relation, Schema } from '../shared/through';
import { keyText } from '../shared/value';

/**
 * One loader for the whole Data Studio. The interface and the display are entries of one bundle, so they share this
 * module and with it what is loaded: a table of fifty rows and the form opened from it ask for a label once.
 */
let shared: Loader | null = null;

export interface Items {
	loader: Loader;
	/** The field which holds the primary key of a collection. */
	primaryKeyOf(collection: string): string;
	/** Whether the project has the collection. */
	exists(collection: string): boolean;
	/** What the app calls a collection, and its icon. */
	nameOf(collection: string): string;
	iconOf(collection: string): string;
	/** What the app calls a field of a collection. */
	fieldName(collection: string, field: string): string;
	/** Every relation and every field of the project: what says which fields list items. */
	schema(): Schema;
	/** The most rows the server returns for one request, or `null` where it sets no limit. */
	mostRows(): number | null;
	/** The options of a field, from what is stored for it. Computed: it follows the stored options, the relations and the fields. */
	optionsOf(stored: () => unknown): ComputedRef<Options>;
	/** The template an item of a collection is drawn with: that of its place, or what the collection falls back to. */
	templateFor(collection: string, own: string | null | undefined): string;
	/** The fields to ask the API for so that the template can be drawn. */
	fieldsFor(collection: string, template: string): string[];
}

/** The path of a field as a template names it: keys with dots between them, and the collection of a Many to Any after a colon. */
const PLAIN_PATH = /^[\w.:-]+$/;

/** Call in `setup`: the stores and the API of the app are injected. */
export function useItemSource(): Items {
	const api = useApi();
	const { useCollectionsStore, useFieldsStore, useRelationsStore, useServerStore } = useStores();
	const collectionsStore = useCollectionsStore();
	const fieldsStore = useFieldsStore();
	const relationsStore = useRelationsStore();
	const serverStore = useServerStore();

	const schema = (): Schema => ({ relations: relationsStore.relations as Relation[], fields: fieldsStore.fields as Field[] });
	const { displays } = useExtensions();

	const primaryKeyOf = (collection: string): string => fieldsStore.getPrimaryKeyFieldForCollection(collection)?.field ?? 'id';

	// The server says its limit with what else it says of itself (api/src/services/server.ts:102-105), -1 for none.
	const mostRows = (): number | null => {
		const most: unknown = (serverStore.info as { queryLimit?: { max?: unknown } } | undefined)?.queryLimit?.max;
		return typeof most === 'number' && Number.isInteger(most) && most > 0 ? most : null;
	};

	shared ??= createLoader({
		// One request for the keys of one collection: `filter[<key>][_in]=...`, with the fields the templates need.
		async fetch(collection, keys, fields) {
			try {
				const response = await api.get(endpointOf(collection), {
					params: { filter: { [primaryKeyOf(collection)]: { _in: keys } }, fields, limit: -1 },
				});

				const data: unknown = response.data?.data;
				return Array.isArray(data) ? data.filter(isObject) : [];
			} catch (error) {
				// A refusal is an answer: none of the items is this user's to read. Anything else is for the loader to try again.
				if (refused((error as { response?: { status?: unknown } } | null)?.response?.status)) return [];
				throw error;
			}
		},
		keyOf: (collection, item) => keyText(item[primaryKeyOf(collection)]),
		// Never more keys than the server returns rows: "all of them" (`limit: -1`) is cut to its limit without a word
		// (api/src/utils/sanitize-query.ts:28-39), and the items it left out would be drawn as unavailable.
		batch: () => Math.min(BATCH, mostRows() ?? BATCH),
	});

	/**
	 * The fields a template needs, with what the displays of those fields need on top. A display may name fields of
	 * its own to load, such as the title and the type of a file, which is part of the documented API of a display
	 * (`fields` of `defineDisplay`). The stock templates get them the same way.
	 *
	 * A field which the app does not know is left out: it is not there, or it is not this user's to read, and the
	 * API refuses a whole request which names one such field. The loader asks for the fields of every template of a
	 * collection together, so one of them would cost every label of that collection. The template then draws
	 * nothing in its place.
	 */
	function fieldsFor(collection: string, template: string): string[] {
		const fields = new Set(fieldsOf(template, primaryKeyOf(collection)));

		for (const path of [...fields]) {
			if (path.endsWith('.*')) continue;

			try {
				const field = fieldsStore.getField(collection, path);

				// A plain path only: one with a function around it names a field the store is not asked for this way.
				if (!field && PLAIN_PATH.test(path)) fields.delete(path);

				const display = displays.value.find((entry) => entry.id === field?.meta?.display);
				if (!field || !display?.fields) continue;

				const wanted =
					typeof display.fields === 'function'
						? display.fields(field.meta?.display_options ?? {}, { collection: field.collection, field: field.field, type: field.type })
						: display.fields;

				for (const part of wanted) fields.add(`${path}.${part}`);
			} catch {
				// A display which cannot say what it needs gets the field as it is.
			}
		}

		return [...fields];
	}

	return {
		loader: shared,
		primaryKeyOf,
		exists: (collection) => collectionsStore.getCollection(collection) !== null,
		nameOf: (collection) => collectionsStore.getCollection(collection)?.name ?? collection,
		iconOf: (collection) => collectionsStore.getCollection(collection)?.icon ?? 'box',
		fieldName: (collection, field) => fieldsStore.getField(collection, field)?.name ?? titleOf(field),
		schema,
		mostRows,
		optionsOf: (stored) => computed(() => readOptions(stored(), schema())),
		templateFor: (collection, own) => templateOf(own, collectionsStore.getCollection(collection)?.meta?.display_template, primaryKeyOf(collection)),
		fieldsFor,
	};
}

export type { Item };
