// The demo of the Inline Repeater interface and display. The interface has one form (a singleton) with the recipes of
// the README first, then every option, required sub-fields, a repeater inside a repeater and the states a field can
// be in. The display has a collection of its own beside it, with a few items and a table which shows it with each of
// its options. The sandbox builds both from this file; how a definition works is in sandbox/README.md, "Demos".
import { collection, field, group, table } from '../../../sandbox/demo/define.mjs';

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

const LINK = [
	sub('service', { width: 'half', required: true, ...dropdown('Video', 'Photos', 'Code', 'Blog') }),
	sub('url', { width: 'half', interface: 'input', options: { placeholder: 'https://' } }),
];

const QUESTION = [sub('question', { interface: 'input' }), sub('answer', { type: 'text', interface: 'input-multiline' })];

const HOURS = [
	sub('days', { width: 'full', interface: 'input' }),
	sub('opens', { width: 'half', interface: 'input', options: { placeholder: '09:00' }, note: 'The rows are in the order of this time.' }),
	sub('closes', { width: 'half', interface: 'input', options: { placeholder: '17:00' } }),
];

const NAMED = [sub('name', { interface: 'input' })];

// A decimal, which the app holds as text.
const PRICED = [sub('item', { width: 'half', interface: 'input' }), sub('price', { type: 'decimal', width: 'half', interface: 'input' })];

const ORDER = [
	sub('item', { width: 'half', interface: 'input' }),
	sub('how', { width: 'half', ...dropdown('Collected', 'Sent') }),
	sub('address', {
		interface: 'input',
		hidden: true,
		conditions: [{ name: 'An order which is sent has an address', rule: { how: { _eq: 'sent' } }, hidden: false }],
	}),
];

const TICKET = [
	sub('title', { interface: 'input' }),
	{ ...sub('status', { width: 'half', ...dropdown('Open', 'Waiting', 'Done') }), schema: { default_value: 'open' } },
	{ ...sub('reference', { width: 'half', interface: 'input', readonly: true }), schema: { default_value: 'T-000' } },
	sub('source', { interface: 'input', hidden: true }),
];

// A default of every kind: text, a number, a decimal (which the app holds as text), a boolean and a list.
const PURCHASE = [
	sub('item', { width: 'half', interface: 'input' }),
	{ ...sub('unit', { width: 'half', ...dropdown('Piece', 'Box', 'Pallet') }), schema: { default_value: 'piece' } },
	{ ...sub('amount', { type: 'integer', width: 'half', interface: 'input' }), schema: { default_value: 1 } },
	{ ...sub('price', { type: 'decimal', width: 'half', interface: 'input' }), schema: { default_value: '9.50' } },
	{ ...sub('taxed', { type: 'boolean', width: 'half', interface: 'boolean' }), schema: { default_value: true } },
	{ ...sub('labels', { type: 'json', width: 'half', interface: 'tags' }), schema: { default_value: ['new'] } },
];

const VENUE = [sub('name', { interface: 'input' }), sub('address', { type: 'json', interface: 'input-code', options: { language: 'JSON' } })];

const WALK = [
	sub('name', { width: 'half', interface: 'input' }),
	sub('length', { width: 'half', interface: 'input' }),
	sub('notes', { type: 'text', interface: 'input-multiline' }),
];

const CONTACT = [
	sub('name', { width: 'half', required: true, interface: 'input' }),
	sub('email', { width: 'half', required: true, interface: 'input' }),
	sub('role', { interface: 'input' }),
];

const SECTION = [
	sub('heading', { required: true, interface: 'input' }),
	sub('items', {
		type: 'json',
		interface: 'inline-repeater',
		options: { fields: [sub('label', { required: true, interface: 'input' })], addLabel: 'Add an item', confirmRemove: false },
	}),
];

const LINKS = [
	{ service: 'video', url: 'https://example.com/watch/harbour-walk' },
	{ service: 'photos', url: 'https://example.com/albums/spring' },
	{ service: 'code', url: 'https://example.com/garden-planner' },
];

const demo = collection('demo_inline_repeater', {
	name: 'Inline Repeater',
	icon: 'view_agenda',
	note: 'The Inline Repeater interface with every option',
	singleton: true,
	about:
		'**Inline Repeater** is the Repeater with its rows edited in place: a row opens where it is and shows the form of its sub-fields, ' +
		'any number of rows at once. It stores what the Repeater stores, so a field can change between the two.',

	fields: [
		group(
			'recipes',
			'Recipes',
			{ open: true, icon: 'menu_book', text: 'The set-ups most fields want. Drag a row by its handle, or move it with Alt and the arrow keys.' },
			[
				rows('links', 'A list of links', {
					note: 'A dropdown and an address in each row, and a summary made of both.',
					options: { fields: LINK, template: '{{service}} · {{url}}' },
					value: LINKS,
				}),
				rows('questions', 'Frequently asked questions', {
					note: 'A short sub-field for the summary and a long one which only shows in the open row.',
					options: { fields: QUESTION, template: '{{question}}', addLabel: 'Add a question' },
					value: [
						{
							question: 'When does the market open?',
							answer: 'Every Saturday at eight, on the square behind the town hall.\nIn December it moves into the old station.',
						},
						{ question: 'Can I bring my dog?', answer: 'Yes, on a lead.' },
						{ question: 'Is there parking?', answer: 'There is a car park at the station, five minutes on foot.' },
					],
				}),
				rows('hours', 'Opening hours, sorted', {
					note: 'The rows stay in the order of one sub-field. A row which is open keeps its place until it is closed or another field takes the focus.',
					options: { fields: HOURS, template: '{{days}}: {{opens}} to {{closes}}', sort: 'opens' },
					value: [
						{ days: 'Saturday', opens: '08:00', closes: '13:00' },
						{ days: 'Monday to Friday', opens: '09:00', closes: '18:00' },
						{ days: 'Sunday', opens: '10:00', closes: '12:00' },
					],
				}),
			],
		),

		group('options', 'Options', { icon: 'tune', text: 'Every option of the interface, and what a sub-field can be set to.' }, [
			rows('steps', 'Own text on the add button', {
				options: { fields: NAMED, addLabel: 'Add a step' },
				value: [{ name: 'Soak the beans overnight' }, { name: 'Simmer for an hour' }],
			}),
			rows('podium', 'At most three rows', {
				note: 'At the limit the add button is gone, Duplicate is switched off and the count is red, until a row is removed.',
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
				options: { fields: NAMED, toggleAll: false },
				value: [{ name: 'Return the library books' }, { name: 'Collect the parcel' }, { name: 'Water the tomatoes' }],
			}),
			rows('walks', 'One row open at a time', {
				note: 'Opening a row closes the one which was open, and the row you opened stays where it is on the page.',
				options: { fields: WALK, template: '{{name}}', expand: 'single' },
				value: [
					{
						name: 'Round the reservoir',
						length: '6 km',
						notes: 'Flat all the way, and the path is dry in any weather.\nThe kiosk at the dam opens at ten.',
					},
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
				options: { fields: NAMED, start: 'opened' },
				value: [{ name: 'Tent' }, { name: 'Stove' }],
			}),
			rows('briefing', 'All rows open, where one is open at a time', {
				note: 'The field is set to start with all rows open and to have one row open at a time. One wins: the first row is open, as with First Opened.',
				options: { fields: QUESTION, template: '{{question}}', expand: 'single', start: 'opened' },
				value: [
					{ question: 'What is the plan?', answer: 'Set up by ten, open at eleven.' },
					{ question: 'Who is on the door?', answer: 'Two of us, in turns of an hour.' },
				],
			}),
			rows('prices', 'Sorted by a number', {
				note: 'The rows are in the order of the amounts, not of their letters: 100 comes after 12, and .85 before 1.20. A price is a decimal, which is stored as text and still read as a number.',
				options: { fields: PRICED, template: '{{price}} · {{item}}', sort: 'price' },
				value: [
					{ item: 'Stamp', price: '.85' },
					{ item: 'Postcard', price: '1.20' },
					{ item: 'Poster', price: '12' },
					{ item: 'Framed print', price: '100' },
				],
			}),
			rows('tickets', 'Sub-fields with a default, read-only and hidden', {
				note: 'A new row starts with a status and a reference. The reference cannot be edited, and `source` is stored but is not in the form.',
				options: { fields: TICKET, template: '{{title}}' },
				value: [{ title: 'The gate does not close', status: 'open', reference: 'T-100', source: 'import' }],
			}),
			rows('purchases', 'Default values of every type', {
				note: 'A new row starts with a unit, an amount, a price, a tick and a label. The settings take each default as text and store it by the type of its sub-field.',
				options: { fields: PURCHASE, template: '{{amount}} × {{item}}' },
				value: [{ item: 'Seed trays', unit: 'box', amount: 4, price: '12.00', taxed: true, labels: ['garden'] }],
			}),
			rows('venues', 'A summary from inside a value', {
				note: 'A placeholder can be a path: `address.city` is the city of the object the sub-field `address` holds.',
				options: { fields: VENUE, template: '{{name}} · {{address.city}}' },
				value: [
					{ name: 'Town hall', address: { street: '1 Market Square', city: 'Ashford' } },
					{ name: 'Old station', address: { street: '8 Rail Yard', city: 'Welby' } },
				],
			}),
			rows('orders', 'A sub-field which a condition shows', {
				note: 'Conditions are written into the raw options of the field: here the address is only asked for when the order is sent.',
				options: { fields: ORDER, template: '{{item}} · {{how}}' },
				value: [
					{ item: 'Two loaves', how: 'collected' },
					{ item: 'A dozen rolls', how: 'sent', address: '4 Mill Lane' },
				],
			}),
			rows('ingredients', 'Own text for an empty list', {
				note: 'The `placeholder` option is read as the stock Repeater reads it, and like there it is not in the settings.',
				options: { fields: NAMED, placeholder: 'No ingredients yet' },
				value: null,
			}),
		]),

		group(
			'required',
			'Required sub-fields',
			{
				icon: 'star',
				text: 'A row which lacks a required value says so in its header while it is closed, and keeps the item from being saved while its field is drawn in the form: with this group closed, the item saves.',
			},
			[
				rows('contacts', 'A row which lacks a value', {
					note: 'The second row has no email address: try to save.',
					options: { fields: CONTACT, template: '{{name}}' },
					value: [
						{ name: 'Ada Brook', email: 'ada@example.com', role: 'Treasurer' },
						{ name: 'Ben Hale', email: null, role: null },
					],
				}),
			],
		),

		group(
			'nested',
			'A repeater inside a repeater',
			{ icon: 'account_tree', text: 'A sub-field can use this interface itself. What an inner row lacks is reported with the whole way to it.' },
			[
				rows('sections', 'Sections with items', {
					options: { fields: SECTION, template: '{{heading}}', addLabel: 'Add a section' },
					value: [
						{ heading: 'Before you travel', items: [{ label: 'Check your passport' }, { label: 'Book the ferry' }] },
						{ heading: 'On the day', items: [{ label: 'Leave by seven' }] },
					],
				}),
			],
		),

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
			rows('crew', 'More rows than the limit', {
				note: 'Another interface, an import or the API can write more rows than the limit of two. All are shown, none can be added or duplicated, and the count stays red until enough are removed.',
				options: { fields: NAMED, limit: 2 },
				value: [{ name: 'Skipper' }, { name: 'Mate' }, { name: 'Cook' }],
			}),
			rows('mixed', 'Elements which are not rows', {
				note: 'A list written by something else can hold text, a number or nothing where a row should be. Such an element is a dash: it can be moved and removed, and is stored as it is.',
				options: { fields: NAMED },
				value: [{ name: 'A row like any other' }, 'a line of text', 42, null],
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

// The display: a collection with a table, since a singleton has none.

/** The states of a task, whose labels are not the values which are stored. */
const STATES = [
	{ text: 'In Progress', value: 'doing', foreground: '#FFFFFF', background: '#FFA439' },
	{ text: 'Finished', value: 'done', foreground: '#FFFFFF', background: '#2ECDA7' },
];

const STOP = [sub('place', { width: 'half', interface: 'input' }), sub('stay', { width: 'half', interface: 'input' })];

const TASK = [
	sub('state', {
		width: 'half',
		interface: 'select-dropdown',
		options: { choices: STATES.map(({ text, value }) => ({ text, value })) },
		display: 'labels',
		display_options: { choices: STATES },
	}),
	sub('checked', { type: 'boolean', width: 'half', interface: 'boolean', display: 'boolean' }),
	sub('who', { interface: 'input' }),
];

/** A JSON field with the Inline Repeater display, on the Inline Repeater unless `interface` says otherwise. */
const shown = (key, name, spec) =>
	field(key, name, { type: 'json', interface: 'inline-repeater', display: 'inline-repeater', brief: { fields: subFields }, ...spec });

const STOPS = { fields: STOP, template: '{{place}} · {{stay}}' };

const TRIPS = [
	{
		name: 'Coast path',
		stops: [
			{ place: 'Harbour', stay: 'one night' },
			{ place: 'Lighthouse', stay: 'two nights' },
			{ place: 'Old quarry', stay: 'one night' },
			{ place: 'Ferry', stay: 'a morning' },
			{ place: 'Island', stay: 'three nights' },
		],
		tasks: [
			{ state: 'done', checked: true, who: 'Ada' },
			{ state: 'doing', checked: false, who: 'Ben' },
		],
	},
	{
		name: 'Canal loop',
		stops: [
			{ place: 'Lock', stay: 'a morning' },
			{ place: 'Mill', stay: 'one night' },
		],
		tasks: [{ state: 'doing', checked: false, who: 'Cy' }],
	},
	{ name: 'Not planned yet', stops: null, tasks: null },
];

/** The item of a trip: every field of the stops shows the same rows, each column by its own options. */
const trip = ({ name, stops, tasks }) => ({ name, stops, first: stops, places: stops, counted: stops, stock: stops, tasks });

const layouts = collection('demo_inline_repeater_layouts', {
	name: 'Inline Repeater in layouts',
	icon: 'table_rows',
	note: 'The Inline Repeater display in a table',
	supports: demo.collection,
	about:
		'The **Inline Repeater** display in the table: the summaries of the first rows of a field and how many more there are, or the number of rows. ' +
		'It reads the sub-fields and the template of the interface, so it needs no options of its own. The columns show the same rows with different options; ' +
		'the note under each field of the form says which. The items differ in how many rows they hold: five, two and none.',
	template: '{{name}}',

	fields: [
		field('name', 'Item', { interface: 'input', describe: false, note: 'How many rows the fields of this item hold.' }),
		shown('stops', 'By the options of the interface', {
			note: 'Nothing of its own: three summaries made with the template of the interface, then how many more rows there are.',
			options: STOPS,
		}),
		shown('first', 'One row shown', {
			note: 'The first summary alone, and the rest summed up.',
			options: STOPS,
			display_options: { limit: 1 },
		}),
		shown('places', 'A template of its own', {
			note: 'A shorter summary for the table than the header of a row in the form has, and up to five of them.',
			options: STOPS,
			display_options: { format: '{{place}}', limit: 5 },
		}),
		shown('counted', 'The number of rows', {
			options: STOPS,
			display_options: { show: 'count' },
		}),
		shown('stock', 'A field of the stock Repeater', {
			note: 'The display reads the options of the stock Repeater as it reads ours.',
			interface: 'list',
			options: STOPS,
		}),
		shown('tasks', 'Sub-fields with displays', {
			note: 'A value is drawn by the display of its sub-field, here as a label and as a tick, in the table as in the header of a row.',
			options: { fields: TASK, template: '{{state}} {{who}} {{checked}}' },
		}),
	],

	items: TRIPS.map(trip),

	// The summaries are cut where a column ends, so every column has a width.
	presets: [
		table(['name', 'stops', 'tasks', 'counted', 'first', 'places', 'stock'], {
			widths: { name: 150, stops: 270, tasks: 270, counted: 170, first: 170, places: 210, stock: 230 },
		}),
	],
});

export default [demo, layouts];
