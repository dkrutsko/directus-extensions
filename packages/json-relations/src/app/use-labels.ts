import { reactive, ref, watchEffect } from 'vue';
import type { Link } from '../shared/value';
import type { Item, Items } from './items';

/** What is known of the item behind a link: the item, `null` for one which cannot be loaded, `undefined` while it loads. */
export type LabelState = Item | null | undefined;

/** An item to draw: which one, and the template it is drawn with, which says which of its fields are needed. */
export interface Labelled extends Link {
	template: string;
}

export interface Labels {
	stateOf(link: Labelled): LabelState;
	/** Loads an item again, after the field changed it. */
	reload(link: Link): void;
}

/**
 * The items behind the links which are drawn right now, for the interface and for the display. `links` names what is
 * visible: the entries of the page, and the items they were picked through, each with its template. Each is asked of
 * the shared loader, which makes one request of all that is asked for within a moment, for each collection.
 */
export function useLabels(items: Items, links: () => Labelled[]): Labels {
	const loaded = reactive(new Map<string, Item | null>());
	const round = ref(0);

	// What is asked for and has not come back yet. Not reactive on purpose: it only keeps one run of the effect from
	// asking again for what an earlier run asked for.
	const pending = new Set<string>();

	// The fields of a template are worked out once: every row which is drawn asks for them.
	const worked = new Map<string, string[]>();

	function fieldsOf(link: Labelled): string[] {
		const key = `${link.collection}\n${link.template}`;

		let fields = worked.get(key);
		if (!fields) worked.set(key, (fields = items.fieldsFor(link.collection, link.template)));
		return fields;
	}

	// The fields are part of the name: another template asks for other fields, and so for the item again. A link is
	// named once: the template asks for the state of each several times in one drawing.
	const names = new WeakMap<Labelled, string>();

	function nameOf(link: Labelled): string {
		let name = names.get(link);
		if (name === undefined) names.set(link, (name = JSON.stringify([link.collection, link.item, fieldsOf(link)])));
		return name;
	}

	watchEffect(() => {
		void round.value;

		for (const link of links()) {
			const name = nameOf(link);
			if (loaded.has(name) || pending.has(name)) continue;

			// A collection the project does not have cannot be asked for: its name would be the path of a request.
			if (!items.exists(link.collection)) {
				loaded.set(name, null);
				continue;
			}

			const wanted = fieldsOf(link);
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
		stateOf: (link) => loaded.get(nameOf(link)),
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
