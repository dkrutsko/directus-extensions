// The demo of the Tour interface: one form (a singleton) of a book on a shelf, with Tour fields which differ in their
// options, and a second form under it whose tour starts by itself. The sandbox builds both from this file; how a
// definition works is in sandbox/README.md, "Demos".
//
// A tour points at fields of the form it is in. The book's fields are in the first group, which is open, so the tours
// of the other groups find them. To add a tour: put it into a group, and point its steps at the fields of the book.
import { collection, field, group } from '../../../sandbox/demo/define.mjs';

const code = (text) => `\`${text}\``;

/** A step in a note: what it points at, and where its box sits when the step says so. */
const stepText = ({ fields, element, side, align }) => {
	const target = fields ? fields.map(code).join(' + ') : element ? code(element) : 'no target';
	return side ? `${target} (${side}${align ? `, ${align}` : ''})` : target;
};

// The form shows the button, not the steps behind it. So the note lists what each step points at, in order, instead of
// the count the machinery would write.
const steps = (list) => list.map(stepText).join(' → ');

/** A Tour field: a presentation field, which holds no data, half as wide as the form. */
const tour = (key, name, spec) =>
	field(key, name, { type: 'alias', special: ['alias', 'no-data'], interface: 'tour', width: 'half', brief: { steps }, ...spec });

/** A stock field of the book, which only gives the tours something to point at. */
const plain = (key, name, spec) => field(key, name, { describe: false, width: 'half', ...spec });

const BOOK = [
	plain('title', 'Title', { interface: 'input', value: 'The Lighthouse Keeper’s Almanac', note: 'As printed on the cover.' }),
	plain('author', 'Author', { interface: 'input', value: 'Marit Solberg' }),
	plain('summary', 'Summary', {
		type: 'text',
		interface: 'input-multiline',
		width: 'full',
		value: 'Twelve months on a rock in the North Sea: the weather, the birds, the ships which pass and the ones which do not.',
	}),
	plain('shelf', 'Shelf', {
		interface: 'select-dropdown',
		options: { choices: ['Travel', 'Nature', 'History', 'Cookery'].map((text) => ({ text, value: text.toLowerCase() })) },
		value: 'nature',
	}),
	plain('on_loan', 'On loan', { type: 'boolean', interface: 'boolean', options: { label: 'Somebody has it' }, value: false }),
	plain('borrower', 'Borrowed by', {
		interface: 'input',
		width: 'full',
		note: 'Only there while the book is on loan.',
		hidden: true,
		conditions: [{ name: 'On loan', rule: { _and: [{ on_loan: { _eq: true } }] }, hidden: false }],
		value: 'Idris, from the flat upstairs',
	}),
	group('more', 'More about the book', { icon: 'unfold_more' }, [
		plain('isbn', 'ISBN', { interface: 'input', options: { font: 'monospace' }, value: '978-0-00-000000-2' }),
		plain('pages', 'Pages', { type: 'integer', interface: 'input', value: 312 }),
	]),
];

// A picture for a text, kept in the definition so that the demo needs no file: a lighthouse on a rock, by night.
const PICTURE = `data:image/svg+xml;base64,${Buffer.from(
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120" width="320" height="120">' +
		'<rect width="320" height="120" fill="#1b2a41"/>' +
		'<circle cx="262" cy="26" r="11" fill="#f4e9c9"/>' +
		'<path d="M0 104h320v16H0z" fill="#0c1524"/>' +
		'<path d="M96 104q30-18 64-18t64 18z" fill="#324a5f"/>' +
		'<path d="M150 88l4-52h12l4 52z" fill="#f2f4f7"/>' +
		'<path d="M152 62h16v9h-16z" fill="#c8553d"/>' +
		'<path d="M151 28h18v8h-18z" fill="#f4e9c9"/>' +
		'<path d="M149 28l11-9 11 9z" fill="#c8553d"/>' +
		'<path d="M169 32l92-14v28z" fill="#f4e9c9" opacity=".25"/>' +
		'</svg>',
).toString('base64')}`;

// The save button of the header, which has no name of its own to go by: the round button with the check mark.
const SAVE = '.header-bar .actions .v-button:has([data-icon="check"])';

const demo = collection('demo_tour', {
	name: 'Tour',
	icon: 'tour',
	note: 'The Tour interface with every option',
	singleton: true,
	about:
		'**Tour** draws a button which walks an editor through the form step by step: the page is dimmed, the field in ' +
		'question is cut out of the dimming, and a small box beside it says what the field is for. ' +
		'Every button below starts a tour of the book in the first group.',

	fields: [
		group('recipes', 'Recipes', { open: true, icon: 'menu_book', text: 'A book on a shelf, and the tours most forms want.' }, [
			...BOOK,
			tour('basics', 'A welcome, two fields and a closing word', {
				note: 'The usual tour: a step without a target is shown in the middle of the window.',
				options: {
					steps: [
						{ title: 'A book on the shelf', description: 'This form describes one book of the library.\n\nThe next steps show the fields which matter most.' },
						{ fields: ['title'], title: 'The title', description: 'As printed on the cover, with capitals as they are there.' },
						{ fields: ['summary'], title: 'The summary', description: 'Two or three sentences for the catalogue.' },
						{ title: 'That is all', description: 'Save the book with the button at the top of the page.' },
					],
				},
			}),
			tour('saving', 'Aimed at the save button', {
				note: 'A step can point at anything on the page by a CSS selector, here at the save button of the header.',
				options: {
					buttonLabel: 'How to save',
					buttonIcon: 'save',
					steps: [
						{ fields: ['title'], title: 'Change something', description: 'For example the title.' },
						{ element: SAVE, title: 'Then save', description: 'The check mark turns blue as soon as there is something to save.' },
					],
				},
			}),
			tour('formatted', 'A text with formatting, a link and a picture', {
				note: 'The text of a step is Markdown. A link opens in a new tab, and a picture is never wider than the box.',
				options: {
					buttonLabel: 'About the summary',
					buttonIcon: 'format_bold',
					steps: [
						{
							fields: ['summary'],
							title: 'The summary',
							description:
								'Two or three sentences for the catalogue. A good one says:\n\n' +
								'- what the book is **about**\n' +
								'- who it is *for*\n' +
								'- why it is worth the time\n\n' +
								'Pictures for the catalogue are kept in the [file library](/admin/files).',
						},
						{
							fields: ['title'],
							title: 'The title',
							description: `As printed on the **cover**, with capitals as they are there.\n\n![A lighthouse on a rock, by night](${PICTURE})\n\n> The cover of this one shows the lighthouse.`,
						},
					],
				},
			}),
		]),

		group('placement', 'Sides and alignment', { icon: 'open_with', text: 'Where the box sits. It moves to another side when the one it wants has no room.' }, [
			tour('sides', 'Each side in turn', {
				note: 'Start and End follow the text direction.',
				options: {
					buttonLabel: 'The four sides',
					steps: ['top', 'bottom', 'start', 'end'].map((side) => ({
						fields: ['author'],
						side,
						title: `Side: ${side}`,
						description: 'The box of this step wants this side of the field.',
					})),
				},
			}),
			tour('alignments', 'Each alignment in turn', {
				note: 'Along the side it is on, the box lines up with the start, the middle or the end of the field.',
				options: {
					buttonLabel: 'The three alignments',
					steps: ['start', 'center', 'end'].map((align) => ({
						fields: ['summary'],
						side: 'bottom',
						align,
						title: `Alignment: ${align}`,
						description: 'Below the field.',
					})),
				},
			}),
		]),

		group('behaviour', 'Several fields, and skipped steps', { icon: 'select_all' }, [
			tour('several', 'Fields which are highlighted together', {
				note: 'A step can name several fields which are next to each other. The second step names a wide field and one of the two under it, and leaves the other one dimmed.',
				options: {
					buttonLabel: 'Fields together',
					steps: [
						{ fields: ['title', 'author'], title: 'What it is called, and by whom', description: 'Both as printed on the **cover**.' },
						{ fields: ['summary', 'shelf'], title: 'What it is about', description: 'The shelf follows from the summary more often than not.' },
						{ fields: ['title', 'author', 'summary', 'shelf', 'on_loan'], title: 'The whole book', description: 'Five fields, one block.' },
					],
				},
			}),
			tour('apart', 'Fields which are not next to each other', {
				note: 'The summary lies between the two fields of the first step, so only the one named first is highlighted. A line in the box tells an administrator, and nobody else.',
				options: {
					buttonLabel: 'Fields apart',
					steps: [
						{ fields: ['title', 'shelf'], title: 'Two fields with one between them', description: 'Only the title is highlighted.' },
						{ fields: ['shelf', 'on_loan'], title: 'Two fields in one row', description: 'These two are next to each other.' },
					],
				},
			}),
			tour('skipping', 'Steps whose target is not there', {
				note: 'Of six steps two are shown, 1 and 6. The others point at a field in a closed group, at a field hidden by a condition, at a selector which matches nothing and at one which is no selector.',
				options: {
					buttonLabel: 'Two of six',
					steps: [
						{ fields: ['title'], title: 'The first of six', description: 'The next four steps point at nothing which is on the page, so Next goes to the last.' },
						{ fields: ['isbn'], title: 'In a closed group', description: 'Shown only while “More about the book” is open.' },
						{ fields: ['borrower'], title: 'Hidden by a condition', description: 'Shown only while the book is on loan.' },
						{ element: '.no-such-element', title: 'Matches nothing' },
						{ element: '#1abc', title: 'Not a selector' },
						{ fields: ['author'], title: 'The last of six', description: 'The progress counts every step, shown or not.' },
					],
				},
			}),
		]),

		group('button', 'The button, and a tour without steps', { icon: 'smart_button' }, [
			tour('labelled', 'Own label and icon', {
				options: {
					buttonLabel: 'Show me around',
					buttonIcon: 'explore',
					steps: [{ fields: ['shelf'], title: 'The shelf', description: 'Where the book stands.' }],
				},
			}),
			...['primary', 'info', 'success', 'warning', 'danger'].map((type) =>
				tour(`type_${type}`, `Type: ${type}`, {
					options: {
						buttonLabel: type[0].toUpperCase() + type.slice(1),
						buttonType: type,
						steps: [{ fields: ['shelf'], title: 'The shelf', description: 'Where the book stands.' }],
					},
				}),
			),
			tour('bare', 'Icon cleared', {
				note: 'A cleared icon is stored as `null` and leaves a button of text alone.',
				options: {
					buttonIcon: null,
					steps: [{ fields: ['shelf'], title: 'The shelf', description: 'Where the book stands.' }],
				},
			}),
			tour('empty', 'No steps yet', {
				note: 'Without a step there is nothing to start: the form shows a notice, for whoever sets the field up.',
				options: {},
			}),
		]),
	],
});

const welcome = collection('demo_tour_welcome', {
	name: 'Welcome tour',
	icon: 'waving_hand',
	note: 'A tour which starts when the form opens, once',
	supports: 'demo_tour',
	singleton: true,
	about:
		'The tour of this form **starts by itself**, the first time a user opens it. It is remembered in the browser: to see ' +
		'it start again, open the form in a private window, or change a step of the field `welcome` in Settings, Data Model. ' +
		'The button starts it at any time.',

	fields: [
		plain('club', 'Name of the club', { interface: 'input', value: 'The Tuesday Readers' }),
		plain('meets', 'Meets', { interface: 'input', value: 'Every second Tuesday, 19:00' }),
		plain('motto', 'Motto', { interface: 'input', width: 'full', value: 'One book a month, read to the end.' }),
		tour('welcome', 'Starts by itself', {
			width: 'full',
			note: 'Once for every user, in every browser.',
			options: {
				autoStart: true,
				buttonLabel: 'Show the tour again',
				steps: [
					{ title: 'Welcome to the reading club', description: 'A few words about this form, shown once.' },
					{ fields: ['club'], title: 'The name', description: 'As it stands on the membership cards.' },
					{ fields: ['motto'], title: 'The motto', description: 'Printed under the name.' },
				],
			},
		}),
	],
});

export default [demo, welcome];
