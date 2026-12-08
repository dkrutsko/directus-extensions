// Picking the entries of a field: the stock drawer of a collection, once for a collection and once for each step of
// a place under another. The field draws the drawers this file keeps (`pickers`) and takes what was picked (`take`).

import { useApi } from '@directus/extensions-sdk';
import { type ComputedRef, nextTick, ref, type Ref } from 'vue';
import { allOf, fill, type Filter, held, keyFilter } from '../shared/filters';
import { type Options, type Place, wayTo } from '../shared/options';
import { endpointOf } from '../shared/system';
import { listedKeys } from '../shared/through';
import type { Step } from '../shared/value';
import type { Translate } from './i18n';
import type { Items } from './items';

/** One drawer to pick in. */
export interface Picker {
	id: number;
	open: boolean;
	collection: string;
	multiple: boolean;
	filter: Filter | undefined;
	title: string;
	done(keys: string[]): void;
}

/** What picking needs of the field it is done for. */
export interface PickingContext {
	items: Items;
	options: ComputedRef<Options>;
	/** The stored entries of the field, as they are right now. */
	list: ComputedRef<unknown[]>;
	/** The values of the form the field is in, for the `{{ field }}` of a filter. */
	formValues: Ref<Record<string, unknown>>;
	text: Translate;
	notify(title: string, type?: 'info' | 'warning' | 'error'): void;
	/** Says what the API said was wrong. */
	failed(error: unknown): void;
	/** Takes what was picked: the keys of items of a collection, the way they were picked, and the entry they replace. */
	take(collection: string, keys: readonly string[], via: readonly Step[], replace: number | null): void;
}

export interface Picking {
	/**
	 * The pickers which are mounted: the one which is open, and the one before it while it slides out. A place under
	 * another is picked in steps, a drawer for each, and the next one opens while the last one closes.
	 */
	pickers: Ref<Picker[]>;
	/** The way to a place in words, as the menu to add entries lists it: "Teams › Members". */
	sourceLabel(place: Place): string;
	/** Picks at a place: entries to add, or the one which replaces the entry at `replace`. */
	pick(place: Place, replace?: number | null): void;
	/** What a drawer hands back when it is confirmed. */
	picked(picker: Picker, keys: (string | number)[] | null): void;
	/** A drawer which says that it closed. */
	closed(id: number, active: boolean): void;
}

/** Call in `setup`: the API of the app is injected. */
export function usePicking({ items, options, list, formValues, text, notify, failed, take }: PickingContext): Picking {
	const api = useApi();
	const pickers = ref<Picker[]>([]);
	let lastPicker = 0;

	/**
	 * What a place is called: its collection, or the field which lists its items. A field which lists several
	 * collections has the one which is meant after it: "Members (People)".
	 */
	function placeName(place: Place) {
		if (place.parent === null || place.field === null) return items.nameOf(place.collection);

		const name = items.fieldName(place.parent.collection, place.field);
		return place.list?.several ? `${name} (${items.nameOf(place.collection)})` : name;
	}

	const sourceLabel = (place: Place) => wayTo(place).map(placeName).join(' › ');

	// A drawer is mounted closed and opened a tick later, so that it slides in (`interface.vue` says why).
	async function openPicker(next: Omit<Picker, 'id' | 'open'>) {
		const id = ++lastPicker;

		// Whatever closed before the last one has long gone from the screen.
		pickers.value = [...pickers.value.filter((picker, at, all) => picker.open || at === all.length - 1), { ...next, id, open: false }];

		await nextTick();
		pickers.value = pickers.value.map((picker) => (picker.id === id ? { ...picker, open: true } : picker));
	}

	/**
	 * One step of picking at a place. `way` is the way to the place, from its collection down, and `via` the items
	 * which were picked on it so far. The first step picks an item of the collection. Each later one asks the item
	 * before it for the keys its field lists, and offers those. The last step picks the entries; the steps before it
	 * pick one item each.
	 */
	async function step(way: Place[], via: Step[], replace: number | null) {
		const place = way[via.length]!;
		const last = via.length === way.length - 1;
		const primaryKey = items.primaryKeyOf(place.collection);
		const before = via.at(-1);
		let listed: Filter | undefined;

		if (before && place.list) {
			let keys: string[];

			try {
				const address = `${endpointOf(before.collection)}/${encodeURIComponent(before.item)}`;

				keys = await listedKeys(place.list, primaryKey, items.mostRows(), async (params) => (await api.get(address, { params })).data?.data);
			} catch (error) {
				failed(error);
				return;
			}

			if (keys.length === 0) {
				notify(`${placeName(place)}: nothing is listed there for what was picked.`, 'info');
				return;
			}

			listed = keyFilter(primaryKey, keys, true);
		}

		// What the field holds already is left out, as the stock Builder does (app/src/interfaces/list-m2a/list-m2a.vue:285-330).
		const taken = last && !options.value.allowDuplicates ? held(list.value, place.collection, via) : [];
		const room = !last || replace !== null ? 1 : options.value.maxItems === null ? null : options.value.maxItems - list.value.length;

		await openPicker({
			collection: place.collection,
			multiple: room !== 1,
			filter: allOf(fill(place.filter, formValues.value), listed, keyFilter(primaryKey, taken, false)),
			title: way.length > 1 ? sourceLabel(way.at(-1)!) : text('select_item', 'Select Item'),
			done: (keys) => {
				if (last) take(place.collection, keys, via, replace);
				else if (keys[0] !== undefined)
					void step(way, [...via, { collection: place.collection, item: keys[0], field: way[via.length + 1]!.field! }], replace);
			},
		});
	}

	return {
		pickers,
		sourceLabel,

		pick(place, replace = null) {
			void step(wayTo(place), [], replace);
		},

		picked(picker, keys) {
			if (Array.isArray(keys)) picker.done(keys.map(String));
		},

		// A picker closing itself closes only itself: by then the next step may be open already.
		closed(id, active) {
			if (!active) pickers.value = pickers.value.map((picker) => (picker.id === id ? { ...picker, open: false } : picker));
		},
	};
}
