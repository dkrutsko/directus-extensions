// The demo of the Inline Repeater interface: one form (a singleton) with the recipes of the README first, then every
// option, required sub-fields, a repeater inside a repeater and the states a field can be in. The sandbox builds it
// from this file; how a definition works is in sandbox/README.md, "Demos".
import { collection, field, group } from '../../../sandbox/demo/define.mjs';

/**
 * A sub-field, in the shape the settings of the interface (and of the stock Repeater) store it: the key is also the
 * name, and everything else is its `meta`.
 */
const sub = (key, { type = 'string', ...meta } = {}) => ({ field: key, name: key, type, meta: { field: key, type, ...meta } });

/** What the note of a demo field says about its sub-fields: their keys, and which of them are required. */
const subFields = (fields) => fields.map(({ field: key, meta }) => `\`${key}\`${meta.required ? ' (required)' : ''}`).join(', ');

/** A JSON field on the Inline Repeater. */
const rows = (key, name, spec) => field(key, name, { type: 'json', interface: 'inline-repeater', brief: { fields: subFields }, ...spec });

const dropdown = (...choices) => ({ interface: 'select-dropdown', options: { choices: choices.map((text) => ({ text, value: text.toLowerCase() })) } });

const LINK = [sub('service', { width: 'half', required: true, ...dropdown('Video', 'Photos', 'Code', 'Blog') }), sub('url', { width: 'half', interface: 'input', options: { placeholder: 'https://' } })];

const QUESTION = [sub('question', { interface: 'input' }), sub('answer', { type: 'text', interface: 'input-multiline' })];

const HOURS = [
	sub('days', { width: 'full', interface: 'input' }),
	sub('opens', { width: 'half', interface: 'input', options: { placeholder: '09:00' }, note: 'The rows are in the order of this time.' }),
	sub('closes', { width: 'half', interface: 'input', options: { placeholder: '17:00' } }),
];

const NAMED = [sub('name', { interface: 'input' })];

const TICKET = [
	sub('title', { interface: 'input' }),
	{ ...sub('status', { width: 'half', ...dropdown('Open', 'Waiting', 'Done') }), schema: { default_value: 'open' } },
	{ ...sub('reference', { width: 'half', interface: 'input', readonly: true }), schema: { default_value: 'T-000' } },
	sub('source', { interface: 'input', hidden: true }),
];

const WALK = [sub('name', { width: 'half', interface: 'input' }), sub('length', { width: 'half', interface: 'input' }), sub('notes', { type: 'text', interface: 'input-multiline' })];

const CONTACT = [sub('name', { width: 'half', required: true, interface: 'input' }), sub('email', { width: 'half', required: true, interface: 'input' }), sub('role', { interface: 'input' })];

const SECTION = [
	sub('heading', { required: true, interface: 'input' }),
	sub('items', { type: 'json', interface: 'inline-repeater', options: { fields: [sub('label', { required: true, interface: 'input' })], addLabel: 'Add an item', confirmRemove: false } }),
];

const LINKS = [
	{ service: 'video', url: 'https://example.com/watch/harbour-walk' },
	{ service: 'photos', url: 'https://example.com/albums/spring' },
	{ service: 'code', url: 'https://example.com/garden-planner' },
];

export default collection('demo_inline_repeater', {
	name: 'Inline Repeater',
	icon: 'view_agenda',
	note: 'The Inline Repeater interface with every option',
	singleton: true,
	about:
		'**Inline Repeater** is the Repeater with its rows edited in place: a row opens where it is and shows the form of its sub-fields, ' +
		'any number of rows at once. It stores what the Repeater stores, so a field can change between the two.',

	fields: [
		group('recipes', 'Recipes', { open: true, icon: 'menu_book', text: 'The set-ups most fields want. Drag a row by its handle, or move it with Alt and the arrow keys.' }, [
			rows('links', 'A list of links', {
				note: 'A dropdown and an address in each row, and a summary made of both.',
				options: { fields: LINK, template: '{{service}} · {{url}}' },
				value: LINKS,
			}),
			rows('questions', 'Frequently asked questions', {
				note: 'A short sub-field for the summary and a long one which only shows in the open row.',
				options: { fields: QUESTION, template: '{{question}}', addLabel: 'Add a question' },
				value: [
					{ question: 'When does the market open?', answer: 'Every Saturday at eight, on the square behind the town hall.\nIn December it moves into the old station.' },
					{ question: 'Can I bring my dog?', answer: 'Yes, on a lead.' },
					{ question: 'Is there parking?', answer: 'There is a car park at the station, five minutes on foot.' },
				],
			}),
			rows('hours', 'Opening hours, sorted', {
				note: 'The rows stay in the order of one sub-field. A row which is open keeps its place until it is closed.',
				options: { fields: HOURS, template: '{{days}}: {{opens}} to {{closes}}', sort: 'opens' },
				value: [
					{ days: 'Saturday', opens: '08:00', closes: '13:00' },
					{ days: 'Monday to Friday', opens: '09:00', closes: '18:00' },
					{ days: 'Sunday', opens: '10:00', closes: '12:00' },
				],
			}),
		]),

		group('options', 'Options', { icon: 'tune', text: 'What the settings of the interface offer besides the sub-fields.' }, [
			rows('steps', 'Own text on the add button', {
				options: { fields: NAMED, addLabel: 'Add a step' },
				value: [{ name: 'Soak the beans overnight' }, { name: 'Simmer for an hour' }],
			}),
			rows('podium', 'At most three rows', {
				note: 'At the limit there is no add button and no Duplicate, and the count beside it is red; both return when a row is removed.',
				options: { fields: NAMED, limit: 3 },
				value: [{ name: 'First place' }, { name: 'Second place' }, { name: 'Third place' }],
			}),
			rows('shortlist', 'Two of five rows', {
				note: 'A field with a limit says how many rows it has of how many.',
				options: { fields: NAMED, limit: 5 },
				value: [{ name: 'The blue one' }, { name: 'The one with the handle' }],
			}),
			rows('tags', 'Removed without a question', {
				note: 'The remove button is a cross, and a click on it removes the row at once.',
				options: { fields: NAMED, confirmRemove: false },
				value: [{ name: 'Seasonal' }, { name: 'Local' }, { name: 'Organic' }],
			}),
			rows('errands', 'Without Expand All and Collapse All', {
				note: 'The two buttons at the end of the line are gone. Any number of rows still open, each by itself.',
				options: { fields: NAMED, expand: 'many' },
				value: [{ name: 'Return the library books' }, { name: 'Collect the parcel' }, { name: 'Water the tomatoes' }],
			}),
			rows('walks', 'One row open at a time', {
				note: 'Opening a row closes the one which was open, and the row you opened stays where it is on the page.',
				options: { fields: WALK, template: '{{name}}', expand: 'one' },
				value: [
					{ name: 'Round the reservoir', length: '6 km', notes: 'Flat all the way, and the path is dry in any weather.\nThe kiosk at the dam opens at ten.' },
					{ name: 'Up to the old quarry', length: '9 km', notes: 'Steep for the first half hour.\nTake water: there is none on the way.' },
					{ name: 'Along the canal', length: '4 km', notes: 'Shaded, and good with a pushchair.' },
				],
			}),
			rows('agenda', 'The first row open', {
				note: 'When the item is opened, the first row is open. What you open and close afterwards stays so through a save.',
				options: { fields: QUESTION, template: '{{question}}', start: 'first' },
				value: [
					{ question: 'Who brings the keys?', answer: 'Whoever locked up last time.' },
					{ question: 'Where do we meet?', answer: 'At the side door, at nine.' },
				],
			}),
			rows('packing', 'All rows open', {
				note: 'Every row is open when the item is opened: for short lists which are read as a whole.',
				options: { fields: NAMED, start: 'all' },
				value: [{ name: 'Tent' }, { name: 'Stove' }],
			}),
			rows('tickets', 'Sub-fields with a default, read-only and hidden', {
				note: 'A new row starts with a status and a reference. The reference cannot be edited, and a third sub-field is stored but not in the form.',
				options: { fields: TICKET, template: '{{title}}' },
				value: [{ title: 'The gate does not close', status: 'open', reference: 'T-100', source: 'import' }],
			}),
			rows('ingredients', 'Own text for an empty list', {
				note: 'The `placeholder` option is read as the stock Repeater reads it, and like there it is not in the settings.',
				options: { fields: NAMED, placeholder: 'No ingredients yet' },
				value: null,
			}),
		]),

		group('required', 'Required sub-fields', { icon: 'star', text: 'A row which lacks a required value says so in its header while it is closed, and keeps the item from being saved while its field is drawn in the form: with this group closed, the item saves.' }, [
			rows('contacts', 'A row which lacks a value', {
				note: 'The second row has no email address: try to save.',
				options: { fields: CONTACT, template: '{{name}}' },
				value: [
					{ name: 'Ada Brook', email: 'ada@example.com', role: 'Treasurer' },
					{ name: 'Ben Hale', email: null, role: null },
				],
			}),
		]),

		group('nested', 'A repeater inside a repeater', { icon: 'account_tree', text: 'A sub-field can use this interface itself. What an inner row lacks is reported with the whole way to it.' }, [
			rows('sections', 'Sections with items', {
				options: { fields: SECTION, template: '{{heading}}', addLabel: 'Add a section' },
				value: [
					{ heading: 'Before you travel', items: [{ label: 'Check your passport' }, { label: 'Book the ferry' }] },
					{ heading: 'On the day', items: [{ label: 'Leave by seven' }] },
				],
			}),
		]),

		group('states', 'States', { icon: 'lock', text: 'What a field looks like when there is nothing to edit, or nothing it can show.' }, [
			rows('read_only', 'Read-only', {
				note: 'No handle, menu, remove or add button, but the rows still open to be read.',
				readonly: true,
				options: { fields: LINK, template: '{{service}} · {{url}}' },
				value: LINKS,
			}),
			rows('empty', 'Empty', {
				options: { fields: NAMED },
				value: null,
			}),
			rows('not_a_list', 'A value which is not a list', {
				note: 'The field holds an object. It is left alone, and the add button asks before it replaces it.',
				options: { fields: NAMED },
				value: { imported: 'from the old site', rows: 3 },
			}),
			rows('no_sub_fields', 'No sub-fields', {
				note: 'Nothing can be added before the settings define at least one sub-field.',
				options: {},
				value: [{ name: 'Stored before the settings were cleared' }],
			}),
		]),
	],
});
