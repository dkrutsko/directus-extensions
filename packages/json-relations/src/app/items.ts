// What the interface and the display both need from the app: the loader of the items behind the entries, and what
// the stores know of a collection. This file uses the extensions SDK, so it runs in the Data Studio only; everything
// it decides is in `src/shared`, where the unit tests reach it.

import { useApi, useExtensions, useStores } from '@directus/extensions-sdk';
import { fieldsOf, templateOf } from '../shared/labels';
import { createLoader, type Item, type Loader } from '../shared/loader';
import type { Options } from '../shared/options';
import { endpointOf } from '../shared/system';

/**
 * One loader for the whole Data Studio. The interface and the display are entries of one bundle, so they share this
 * module and with it what is loaded: a table of fifty rows and the form opened from it ask for a label once.
 */
let shared: Loader | null = null;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export interface Items {
	loader: Loader;
	/** The field which holds the primary key of a collection. */
	primaryKeyOf(collection: string): string;
	/** Whether the project has the collection. */
	exists(collection: string): boolean;
	/** What the app calls a collection, and its icon. */
	nameOf(collection: string): string;
	iconOf(collection: string): string;
	/** The template the items of a collection are drawn with in a field with these options. */
	templateFor(collection: string, options: Options): string;
	/** The fields to ask the API for so that the template can be drawn. */
	fieldsFor(collection: string, template: string): string[];
}

/** Call in `setup`: the stores and the API of the app are injected. */
export function useItemSource(): Items {
	const api = useApi();
	const { useCollectionsStore, useFieldsStore } = useStores();
	const collectionsStore = useCollectionsStore();
	const fieldsStore = useFieldsStore();
	const { displays } = useExtensions();

	const primaryKeyOf = (collection: string): string => fieldsStore.getPrimaryKeyFieldForCollection(collection)?.field ?? 'id';

	shared ??= createLoader({
		// One request for the keys of one collection: `filter[<key>][_in]=...`, with the fields the templates need.
		async fetch(collection, keys, fields) {
			const response = await api.get(endpointOf(collection), {
				params: { filter: { [primaryKeyOf(collection)]: { _in: keys } }, fields, limit: -1 },
			});

			const data: unknown = response.data?.data;
			return Array.isArray(data) ? data.filter(isObject) : [];
		},
		keyOf(collection, item) {
			const key = item[primaryKeyOf(collection)];
			return typeof key === 'string' || typeof key === 'number' ? String(key) : null;
		},
	});

	/**
	 * The fields a template needs, with what the displays of those fields need on top. A display may name fields of
	 * its own to load, such as the title and the type of a file, which is part of the documented API of a display
	 * (`fields` of `defineDisplay`). The stock templates get them the same way.
	 */
	function fieldsFor(collection: string, template: string): string[] {
		const fields = new Set(fieldsOf(template, primaryKeyOf(collection)));

		for (const path of [...fields]) {
			if (path.endsWith('.*')) continue;

			try {
				const field = fieldsStore.getField(collection, path);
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
		templateFor: (collection, options) =>
			templateOf(
				options.settings.get(collection)?.template,
				collectionsStore.getCollection(collection)?.meta?.display_template,
				primaryKeyOf(collection),
			),
		fieldsFor,
	};
}

export type { Item };
