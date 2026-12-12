import { defineInterface, useStores } from '@directus/extensions-sdk';
import InterfaceComponent from './interface.vue';
import preview from './preview';
import { DEFAULT_ICON, DEFAULT_LABEL, formOrder } from './tour';

type Choice = { text: string; value: string };

const numberOr = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/**
 * The fields of a collection which a step can point at, for the dropdown of
 * a step, in the order the form shows them. Groups are left out: a group has
 * no element of its own in the form, only its fields have.
 *
 * `null` when the fields cannot be listed: outside a collection, or where
 * the stores cannot be reached. The keys of the fields are then typed in.
 */
function fieldChoices(collection: string | undefined): Choice[] | null {
	if (!collection) return null;

	try {
		const fields: unknown = useStores()['useFieldsStore']().getFieldsForCollection(collection);
		if (!Array.isArray(fields)) return null;

		const known = fields
			.filter((field) => typeof field?.field === 'string')
			.map((field) => ({
				key: field.field as string,
				text: typeof field.name === 'string' ? field.name : (field.field as string),
				isGroup: field.meta?.special?.includes('group') === true,
				group: typeof field.meta?.group === 'string' ? (field.meta.group as string) : null,
				sort: numberOr(field.meta?.sort),
				id: numberOr(field.meta?.id),
				system: field.meta?.system === true,
			}));

		return formOrder(known)
			.filter((field) => !field.isGroup)
			.map((field) => ({ text: field.text, value: field.key }));
	} catch {
		return null;
	}
}

/** The buttons of the stock Markdown editor, less the one for tables, which a box of this width has little room for. */
const TOOLBAR = ['heading', 'bold', 'italic', 'strikethrough', 'bullist', 'numlist', 'blockquote', 'code', 'link', 'image', 'empty'];

const SEVERAL = 'Several are highlighted together when they are next to each other in the form.';
const CENTRED = 'Leave it empty for a step in the middle of the window, such as a welcome.';

/**
 * Tour
 *
 * A presentation interface: a field without data which draws one button,
 * "Start tour", where it is placed in the form. A click walks the user
 * through the steps listed in its options. Each step points at one or more
 * fields of the form, or at anything else on the page, with a title and a
 * text; the page is dimmed, the part in question is cut out of the dimming,
 * and a box beside it carries the text, the progress and Back and Next.
 *
 * It is declared like the stock Notice and Divider
 * (app/src/interfaces/presentation-notice/index.ts:11-16 in Directus
 * 11.17.4): an `alias` among the presentation fields, without a label or a
 * loader of its own, and with a key which the app makes up.
 *
 * The options are a function of the collection, so that a step can choose
 * its fields from a list. The id, the option keys and the keys of a step are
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
	options: ({ collection, field }) => {
		const choices = fieldChoices(collection);

		// The folder of the options, as far as it is chosen: the editor of a step puts the images it uploads there.
		const chosen: unknown = field?.meta?.options?.['folder'];
		const folder = typeof chosen === 'string' && chosen !== '' ? chosen : undefined;

		return [
			{
				field: 'steps',
				name: 'Steps',
				type: 'json',
				meta: {
					width: 'full',
					interface: 'list',
					note: 'In the order in which they are shown. A step whose fields or element are not on the page when its turn comes is skipped.',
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
									interface: 'input-rich-text-md',
									note: 'The text of the box, as Markdown: bold, lists, links, which open in a new tab, and images.',
									options: {
										toolbar: TOOLBAR,
										folder,
									},
								},
							},
							{
								field: 'fields',
								name: 'Fields',
								type: 'json',
								meta: choices
									? {
											width: 'half',
											interface: 'select-multiple-dropdown',
											note: `What this step points at. ${SEVERAL} ${CENTRED}`,
											options: { choices },
										}
									: {
											width: 'half',
											interface: 'tags',
											note: `The keys of the fields this step points at. ${SEVERAL} ${CENTRED}`,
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
				field: 'buttonType',
				name: 'Button type',
				type: 'string',
				meta: {
					width: 'half',
					interface: 'select-dropdown',
					note: 'The colour of the button. Normal is the quiet one.',
					options: {
						choices: [
							{ text: '$t:normal', value: 'normal' },
							{ text: '$t:primary', value: 'primary' },
							{ text: '$t:info', value: 'info' },
							{ text: '$t:success', value: 'success' },
							{ text: '$t:warning', value: 'warning' },
							{ text: '$t:danger', value: 'danger' },
						],
					},
				},
				schema: {
					default_value: 'normal',
				},
			},
			{
				field: 'folder',
				name: 'Image folder',
				type: 'uuid',
				meta: {
					width: 'half',
					interface: 'system-folder',
					note: 'Where an image goes which is uploaded while the text of a step is written. Without one it goes to the top of the file library.',
				},
			},
			{
				field: 'autoStart',
				name: 'Start by itself',
				type: 'boolean',
				meta: {
					width: 'half',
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
