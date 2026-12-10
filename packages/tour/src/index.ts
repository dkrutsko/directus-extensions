import { defineInterface, useStores } from '@directus/extensions-sdk';
import InterfaceComponent from './interface.vue';
import preview from './preview';
import { DEFAULT_ICON, DEFAULT_LABEL } from './tour';

type Choice = { text: string; value: string };

/**
 * The fields of a collection which a step can point at, for the dropdown of
 * a step. Groups are left out: a group has no element of its own in the
 * form, only its fields have.
 *
 * `null` when the fields cannot be listed: outside a collection, or where
 * the stores cannot be reached. The key of the field is then typed in.
 */
function fieldChoices(collection: string | undefined): Choice[] | null {
	if (!collection) return null;

	try {
		const fields: unknown = useStores()['useFieldsStore']().getFieldsForCollection(collection);
		if (!Array.isArray(fields)) return null;

		return fields
			.filter((field) => typeof field?.field === 'string' && field.meta?.special?.includes('group') !== true)
			.map((field) => ({ text: typeof field.name === 'string' ? field.name : field.field, value: field.field }));
	} catch {
		return null;
	}
}

const CENTRED = 'Leave it empty for a step in the middle of the window, such as a welcome.';

/**
 * Tour
 *
 * A presentation interface: a field without data which draws one button,
 * "Start tour", where it is placed in the form. A click walks the user
 * through the steps listed in its options. Each step points at a field of
 * the form, or at anything else on the page, with a title and a text; the
 * page is dimmed, the part in question is cut out of the dimming and stays
 * usable, and a box beside it carries the text, the progress and Back and
 * Next.
 *
 * It is declared like the stock Notice and Divider
 * (app/src/interfaces/presentation-notice/index.ts:11-16 in Directus
 * 11.17.4): an `alias` among the presentation fields, without a label or a
 * loader of its own, and with a key which the app makes up.
 *
 * The options are a function of the collection, so that a step can choose
 * its field from a list. The id, the option keys and the keys of a step are
 * stored in the schema of every project which uses the interface: never
 * rename them.
 */
export default defineInterface({
	id: 'tour',
	name: 'Tour',
	description: 'A button which walks editors through the form step by step',
	icon: DEFAULT_ICON,
	component: InterfaceComponent,
	types: ['alias'],
	localTypes: ['presentation'],
	group: 'presentation',
	hideLabel: true,
	hideLoader: true,
	autoKey: true,
	options: ({ collection }) => {
		const choices = fieldChoices(collection);

		return [
			{
				field: 'steps',
				name: 'Steps',
				type: 'json',
				meta: {
					width: 'full',
					interface: 'list',
					note: 'In the order in which they are shown. A step whose field or element is not on the page when its turn comes is skipped.',
					options: {
						template: '{{ title }}',
						addLabel: 'Add step',
						fields: [
							{
								field: 'title',
								name: '$t:title',
								type: 'string',
								meta: {
									width: 'full',
									interface: 'system-input-translated-string',
									note: 'The heading of the box, and the name of the step in this list.',
								},
							},
							{
								field: 'description',
								name: '$t:description',
								type: 'text',
								meta: {
									width: 'full',
									interface: 'input-multiline',
									note: 'The text of the box. Plain text; line breaks are kept.',
								},
							},
							{
								field: 'field',
								name: '$t:field',
								type: 'string',
								meta: choices
									? {
											width: 'half',
											interface: 'select-dropdown',
											note: `The field this step points at. ${CENTRED}`,
											options: { choices, allowNone: true },
										}
									: {
											width: 'half',
											interface: 'input',
											note: `The key of the field this step points at. ${CENTRED}`,
											options: { font: 'monospace', trim: true },
										},
							},
							{
								field: 'element',
								name: 'Element',
								type: 'string',
								meta: {
									width: 'half',
									interface: 'input',
									note: 'For what is not a field, such as a button of the header: a CSS selector. Used only when no field is chosen.',
									options: { font: 'monospace', trim: true, placeholder: '.header-bar .actions' },
								},
							},
							{
								field: 'side',
								name: 'Side',
								type: 'string',
								meta: {
									width: 'half',
									interface: 'select-dropdown',
									note: 'Where the box sits. Start and End follow the text direction. It moves to another side when this one has no room.',
									options: {
										choices: [
											{ text: '$t:automatic', value: 'auto' },
											{ text: '$t:top', value: 'top' },
											{ text: '$t:bottom', value: 'bottom' },
											{ text: '$t:start', value: 'start' },
											{ text: '$t:end', value: 'end' },
										],
									},
								},
								schema: {
									default_value: 'auto',
								},
							},
							{
								field: 'align',
								name: 'Alignment',
								type: 'string',
								meta: {
									width: 'half',
									interface: 'select-dropdown',
									note: 'How the box lines up with the highlighted part along that side.',
									options: {
										choices: [
											{ text: '$t:start', value: 'start' },
											{ text: '$t:center', value: 'center' },
											{ text: '$t:end', value: 'end' },
										],
									},
								},
								schema: {
									default_value: 'start',
								},
							},
							{
								field: 'forceClick',
								name: 'Click to continue',
								type: 'boolean',
								meta: {
									width: 'half',
									interface: 'boolean',
									note: 'The step has no Next: it moves on when the user clicks the highlighted part.',
									options: { label: 'Wait for a click' },
								},
								schema: {
									default_value: false,
								},
							},
							{
								field: 'preventBack',
								name: 'No going back',
								type: 'boolean',
								meta: {
									width: 'half',
									interface: 'boolean',
									note: 'For a step after which the one before no longer makes sense.',
									options: { label: 'Hide Back' },
								},
								schema: {
									default_value: false,
								},
							},
						],
					},
				},
			},
			{
				field: 'buttonLabel',
				name: 'Button label',
				type: 'string',
				meta: {
					width: 'half',
					interface: 'system-input-translated-string',
					note: 'The text of the button in the form.',
					options: {
						placeholder: DEFAULT_LABEL,
					},
				},
			},
			{
				field: 'buttonIcon',
				name: 'Button icon',
				type: 'string',
				meta: {
					width: 'half',
					interface: 'select-icon',
					note: 'Clear it for a button without an icon.',
				},
				schema: {
					default_value: DEFAULT_ICON,
				},
			},
			{
				field: 'autoStart',
				name: 'Start by itself',
				type: 'boolean',
				meta: {
					width: 'full',
					interface: 'boolean',
					note: 'Starts the tour when the form opens, once for every user. What a user has seen is remembered in the browser, so it starts again in another browser, and after the steps were changed.',
					options: { label: 'Once for every user' },
				},
				schema: {
					default_value: false,
				},
			},
		];
	},
	preview,
});
