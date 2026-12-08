import { defineDisplay } from '@directus/extensions-sdk';
import DisplayComponent from './display.vue';
import { LABELS_SHOWN } from './shared/options';
import { listOf } from './shared/value';

/**
 * The display of a Builder (JSON) field, for tables and other layouts: the labels of the first entries, and how
 * many more there are, or their number alone.
 *
 * It draws the labels with the templates of the field's interface. Directus 11.17.4 hands a display the options of
 * the interface as `interfaceOptions` (app/src/views/private/components/render-display.vue:12,32), so the templates
 * are set once, in the Collections option of the interface.
 *
 * A table draws the display in every row. The items behind the labels are loaded together, one request for each
 * collection, by the loader which the interface uses too (`app/items.ts`, `shared/loader.ts`).
 *
 * Where only text can be shown, as in a display template, it is the number of entries: a label needs the item, and a
 * handler cannot wait for one.
 *
 * The id and the option keys are stored in the projects which use the display: never rename them.
 */
export default defineDisplay({
	id: 'json-relations-labels',
	name: 'Builder (JSON)',
	description: 'The labels of the linked items, or how many there are',
	icon: 'link',
	types: ['json'],
	component: DisplayComponent,
	handler: (value) => {
		const count = listOf(value).length;
		return count === 1 ? '1 item' : `${count} items`;
	},
	options: [
		{
			field: 'format',
			name: 'Format',
			type: 'string',
			meta: {
				interface: 'select-dropdown',
				width: 'half',
				options: {
					choices: [
						{ text: 'Labels', value: 'labels' },
						{ text: 'Count', value: 'count' },
					],
				},
			},
			schema: { default_value: 'labels' },
		},
		{
			field: 'limit',
			name: 'Labels Shown',
			type: 'integer',
			meta: {
				interface: 'input',
				width: 'half',
				options: { min: 1 },
				note: 'What does not fit is summed up as "+2 more".',
			},
			schema: { default_value: LABELS_SHOWN },
		},
	],
});
