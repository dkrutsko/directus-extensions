import { reactive, ref, watchEffect } from 'vue';
import type { Options } from '../shared/options';
import type { Link } from '../shared/value';
import type { Item, Items } from './items';

/** What is known of the item behind a link: the item, `null` for one which cannot be loaded, `undefined` while it loads. */
export type LabelState = Item | null | undefined;

export interface Labels {
	stateOf(link: Link): LabelState;
	templateOf(collection: string): string;
	/** Loads the item of a link again, after the field changed it. */
	reload(link: Link): void;
}

/**
 * The items behind the links which are drawn right now, for the interface and for the display. `links` names what is
 * visible: the entries of the page, and the items they were picked through. Each is asked of the shared loader, which
 * makes one request of all that is asked for within a moment, for each collection.
 */
export function useLabels(items: Items, options: () => Options, links: () => Link[]): Labels {
	const loaded = reactive(new Map<string, Item | null>());
	const round = ref(0);

	const templateOf = (collection: string) => items.templateFor(collection, options());

	// The fields are part of the name: another template asks for other fields, and so for the item again.
	const nameOf = (link: Link, fields: readonly string[]) => JSON.stringify([link.collection, link.item, fields]);

	// What is asked for and has not come back yet. Not reactive on purpose: it only keeps one run of the effect from
	// asking again for what an earlier run asked for.
	const pending = new Set<string>();

	// The fields of a template are worked out once: every row which is drawn asks for them.
	const worked = new Map<string, string[]>();

	function fieldsOf(collection: string): string[] {
		const template = templateOf(collection);
		const key = `${collection}\n${template}`;

		let fields = worked.get(key);
		if (!fields) worked.set(key, (fields = items.fieldsFor(collection, template)));
		return fields;
	}

	watchEffect(() => {
		void round.value;

		const fields = new Map<string, string[]>();

		for (const link of links()) {
			let wanted = fields.get(link.collection);
			if (!wanted) fields.set(link.collection, (wanted = fieldsOf(link.collection)));

			const name = nameOf(link, wanted);
			if (loaded.has(name) || pending.has(name)) continue;

			// A collection the project does not have cannot be asked for.
			if (!items.exists(link.collection)) {
				loaded.set(name, null);
				continue;
			}

			const known = items.loader.peek(link.collection, link.item, wanted);

			if (known !== undefined) {
				loaded.set(name, known);
				continue;
			}

			pending.add(name);

			void items.loader.load(link.collection, link.item, wanted).then((item) => {
				pending.delete(name);
				loaded.set(name, item);
			});
		}
	});

	return {
		templateOf,
		stateOf: (link) => loaded.get(nameOf(link, fieldsOf(link.collection))),
		reload(link) {
			items.loader.forget(link.collection, link.item);

			for (const name of [...loaded.keys()]) {
				const [collection, item] = JSON.parse(name) as [string, string];
				if (collection === link.collection && item === link.item) loaded.delete(name);
			}

			round.value++;
		},
	};
}
