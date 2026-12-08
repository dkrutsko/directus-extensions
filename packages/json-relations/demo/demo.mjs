// The demo of Builder (JSON): a collection of items whose values differ, a form with the field in groups by topic, and
// a table which shows the display. Teams, the people who belong to them and the duties of those people are what the
// fields link to. The sandbox builds all of it from this file; how a definition works is in sandbox/README.md, "Demos".
//
// The keys of the items are the numbers 1, 2, 3 and so on, in the order of TEAM_LIST, PEOPLE_LIST and DUTY_LIST: the
// demo makes its collections anew each time, so the database counts from 1. A value names an item by that number, as
// text.
import { collection, field, group, table } from '../../../sandbox/demo/define.mjs';

const DEMO = 'demo_json_relations';
const TEAMS = 'demo_json_relations_teams';
const PEOPLE = 'demo_json_relations_people';
const DUTIES = 'demo_json_relations_duties';
const ROSTER = 'demo_json_relations_roster';

// Name and what the team looks after.
const TEAM_LIST = [
	['Harbour', 'Arrivals, departures and the quay'],
	['Lantern', 'Lights, signals and the night watch'],
	['Orchard', 'Stores, supplies and the kitchen garden'],
	['Compass', 'Charts, routes and the weather'],
];

// Name, what they do, and the number of their team.
const PEOPLE_LIST = [
	['Ada Lindqvist', 'Harbour master', 1],
	['Bram Okafor', 'Pilot', 1],
	['Cleo Marchetti', 'Dock hand', 1],
	['Dov Halloran', 'Lamplighter', 2],
	['Esme Tanaka', 'Signaller', 2],
	['Felix Auclair', 'Night watch', 2],
	['Greta Novak', 'Quartermaster', 3],
	['Hugo Bellamy', 'Gardener', 3],
	['Ines Castellan', 'Navigator', 4],
	['Jonas Wetherby', 'Forecaster', 4],
];

// What is to do, and the number of the person whose duty it is.
const DUTY_LIST = [
	['Open the quay', 1],
	['Log the arrivals', 1],
	['Guide ships in', 2],
	['Light the lamps', 4],
	['Trim the wicks', 4],
	['Answer the signals', 5],
	['Count the stores', 7],
	['Plot the route', 9],
];

// Who and what is on the roster of a team this week: the number of the team, then a person or a duty by its number.
// The roster is a Many to Any field, so it lists items of both collections, and of any team.
const ROSTER_LIST = [
	[1, PEOPLE, 4],
	[1, PEOPLE, 9],
	[1, DUTIES, 8],
	[2, PEOPLE, 1],
	[2, DUTIES, 1],
	[3, PEOPLE, 10],
];

// Who and what a team calls on from outside: the number of the team, then a person or a duty by its number. The
// contacts are a field of this interface on the team, so they are in the value of the team and in no junction.
const CONTACT_LIST = [
	[1, PEOPLE, 5],
	[1, PEOPLE, 7],
	[1, DUTIES, 6],
	[2, PEOPLE, 2],
	[4, PEOPLE, 1],
];

/** One item of a collection, as a part of the way to an entry. */
const link = (collection, number) => ({ collection, item: String(number) });

/**
 * An entry as the field stores it: `item` is the whole way to its item as one list, the steps it was picked through
 * first, each with the field which lists the next, and the item itself last. `via` are those steps.
 */
const entry = (collection, number, { via = [], ...more } = {}) => ({ item: [...via, link(collection, number)], ...more });

const team = (number, more) => entry(TEAMS, number, more);
const person = (number, more) => entry(PEOPLE, number, more);

/** How an entry was picked: through a team and one of its fields. */
const through = (field) => (number) => ({ via: [{ ...link(TEAMS, number), field }] });

/** Through the members of a team, and for a duty on through the member. */
const ofTeam = through('members');
const duty = (number, teamNumber, personNumber) =>
	entry(DUTIES, number, {
		via: [
			{ ...link(TEAMS, teamNumber), field: 'members' },
			{ ...link(PEOPLE, personNumber), field: 'duties' },
		],
	});

/** An entry which was picked from the roster of a team. */
const onRoster = through('roster');

/** An entry which was picked from the contacts of a team. */
const amongContacts = through('contacts');

const NAMES = { [TEAMS]: 'teams', [PEOPLE]: 'people', [DUTIES]: 'duties' };

/** A place of Collections in a note: what it is, in brackets what it sets, and after an arrow what is under it. */
function described(row) {
	const parts = [];
	if (row.selectable === false) parts.push('not selectable');
	if (row.template) parts.push(`template \`${row.template}\``);
	if (row.filter) parts.push(`filter \`${JSON.stringify(row.filter)}\``);
	if (row.fields) parts.push(`fields ${row.fields.map((entry) => `\`${entry.field}\``).join(' and ')}`);

	// A place under another is a field, and the collection of the items it lists.
	const what = row.field ? `\`${row.field}\` of ${NAMES[row.collection]}` : NAMES[row.collection];
	const own = `${what}${parts.length > 0 ? ` (${parts.join(', ')})` : ''}`;
	return row.children ? `${own} › ${row.children.map(described).join(', ')}` : own;
}

// What a note says of the option which is too long to write out.
const BRIEF = { collections: (rows) => rows.map(described).join('; ') };

/** A JSON field on the interface, with the display, which draws with the templates of the interface. */
const relations = (key, name, { values, ...spec }) => ({
	...field(key, name, { type: 'json', interface: 'list-json-relations', display: 'json-relations-labels', brief: BRIEF, ...spec }),
	values,
});

const ROLE = {
	field: 'role',
	name: 'role',
	type: 'string',
	meta: {
		field: 'role',
		type: 'string',
		interface: 'select-dropdown',
		width: 'half',
		options: {
			choices: [
				{ text: 'Lead', value: 'Lead' },
				{ text: 'Backup', value: 'Backup' },
				{ text: 'Observer', value: 'Observer' },
			],
		},
	},
};

// The same field with the switch for a value which is required.
const REQUIRED_ROLE = { ...ROLE, meta: { ...ROLE.meta, required: true } };

const SHARE = {
	field: 'share',
	name: 'share',
	type: 'integer',
	meta: { field: 'share', type: 'integer', interface: 'input', width: 'half', note: 'Of a hundred.', options: { min: 0, max: 100 } },
};

const PERSON_TEMPLATE = '{{ name }} ({{ job }})';

// Each field has one value for each of the three items: a full one, a short one and none.
const RECIPES = [
	relations('owner', 'Owner: a team, or people of a team', {
		note: 'One field for what would take a Many to One and two junctions: a whole team, people picked from the members of a team, and people picked directly.',
		options: {
			collections: [
				{ collection: TEAMS, children: [{ field: 'members', collection: PEOPLE, template: PERSON_TEMPLATE }] },
				{ collection: PEOPLE, template: PERSON_TEMPLATE },
			],
		},
		values: [[team(1), person(4, ofTeam(2)), person(5, ofTeam(2)), person(9)], [team(3)], null],
	}),
	relations('lead', 'A single link', {
		note: 'With a maximum of 1 the field is a Many to One: one item, replaced or removed.',
		width: 'half',
		options: { collections: [{ collection: PEOPLE }], maxItems: 1 },
		values: [[person(1)], [person(7)], null],
	}),
	relations('lead_role', 'A single link with fields', {
		note: 'The fields of the one link are under it, with no drawer in between.',
		width: 'half',
		options: { collections: [{ collection: PEOPLE, fields: [ROLE, SHARE] }], maxItems: 1, prefix: '{{ fields.role }}:' },
		values: [[person(2, { fields: { role: 'Lead', share: 60 } })], [person(8)], null],
	}),
];

const LISTS = [
	relations('mixed', 'Two collections, sorted by hand', {
		note: 'The order of the entries is the order of the value. Drag a handle, or focus it and use the arrow keys.',
		options: { collections: [{ collection: TEAMS }, { collection: PEOPLE }] },
		values: [[person(3), team(2), person(10), team(4)], [team(1), person(6)], null],
	}),
	relations('paged', 'More entries than a page', {
		note: 'Three to a page. The whole value is in the form; only the labels of the page are loaded.',
		options: { collections: [{ collection: PEOPLE }], limit: 3 },
		values: [[1, 2, 3, 4, 5, 6, 7, 8].map((number) => person(number)), [person(9), person(10)], null],
	}),
	relations('open', 'Create, link and duplicates', {
		note: 'An item made or changed from the field is saved at once, not with this item. The same person can be linked twice.',
		options: { collections: [{ collection: PEOPLE }], enableCreate: true, enableLink: true, allowDuplicates: true, addLabel: 'Add a person' },
		values: [[person(5), person(5), person(6)], [person(1)], null],
	}),
	relations('filtered', 'A filter, and a template', {
		note: 'Only the people of the Harbour team can be picked, and each is drawn with a template of the field.',
		options: { collections: [{ collection: PEOPLE, template: PERSON_TEMPLATE, filter: { team: { name: { _eq: 'Harbour' } } } }] },
		values: [[person(1), person(3)], [person(2)], null],
	}),
];

const NESTED = [
	relations('members_only', 'People of a team, and no team', {
		note: 'A team is picked first, then people among its members. The team itself cannot be linked: it is only the step to its members.',
		options: { collections: [{ collection: TEAMS, selectable: false, children: [{ field: 'members', collection: PEOPLE }] }] },
		values: [[person(1, ofTeam(1)), person(2, ofTeam(1)), person(7, ofTeam(3))], [person(9, ofTeam(4))], null],
	}),
	relations('duties', 'Three levels: a duty of a member of a team', {
		note: 'A team, then one of its members, then duties of that member. A member can be linked as well, a team cannot.',
		options: {
			collections: [
				{
					collection: TEAMS,
					selectable: false,
					children: [{ field: 'members', collection: PEOPLE, children: [{ field: 'duties', collection: DUTIES }] }],
				},
			],
		},
		values: [[duty(1, 1, 1), duty(2, 1, 1), person(4, ofTeam(2)), duty(4, 2, 4)], [duty(8, 4, 9)], null],
	}),
	relations('roster', 'Through a Many to Any field', {
		note: 'The roster of a team lists people and duties. The field is a place once for each of the two, with a template of its own.',
		options: {
			collections: [
				{
					collection: TEAMS,
					selectable: false,
					children: [
						{ field: 'roster', collection: PEOPLE, template: PERSON_TEMPLATE },
						{ field: 'roster', collection: DUTIES },
					],
				},
			],
		},
		values: [[person(4, onRoster(1)), entry(DUTIES, 8, onRoster(1)), person(1, onRoster(2))], [person(10, onRoster(3))], null],
	}),
	relations('contacts', 'Through a Builder (JSON) field', {
		note: 'A team keeps its contacts in a field of this interface, with no relation. It is picked through like any other: the field is a place once for each collection it links to.',
		options: {
			collections: [
				{
					collection: TEAMS,
					selectable: false,
					children: [
						{ field: 'contacts', collection: PEOPLE, template: PERSON_TEMPLATE },
						{ field: 'contacts', collection: DUTIES },
					],
				},
			],
		},
		values: [[person(5, amongContacts(1)), entry(DUTIES, 6, amongContacts(1)), person(2, amongContacts(2))], [person(1, amongContacts(4))], null],
	}),
];

const FIELDS = [
	relations('roles', 'Fields on each link, and a prefix', {
		note: 'Each entry has a role and a share, kept in the value beside the link. The role is shown before the name. It is required here: an entry without one is marked with a warning, and its drawer does not close without it.',
		options: { collections: [{ collection: PEOPLE, fields: [REQUIRED_ROLE, SHARE] }], prefix: '{{ fields.role }}:' },
		values: [
			[person(1, { fields: { role: 'Lead', share: 50 } }), person(2, { fields: { role: 'Backup', share: 30 } }), person(3)],
			[person(5, { fields: { role: 'Observer' } })],
			null,
		],
	}),
	relations('roles_by_place', 'Other fields at each place', {
		note: 'A team which is linked has a share, and a member of a team who is linked has a role: the fields belong to the place an entry was picked at.',
		options: {
			collections: [{ collection: TEAMS, fields: [SHARE], children: [{ field: 'members', collection: PEOPLE, fields: [ROLE] }] }],
			prefix: '{{ fields.role }}{{ fields.share }}:',
		},
		values: [
			[{ ...team(1), fields: { share: 40 } }, { ...team(2), fields: { share: 60 } }, person(4, { ...ofTeam(2), fields: { role: 'Lead' } })],
			[person(1, ofTeam(1))],
			null,
		],
	}),
	{
		...field('stops', 'Inside a Repeater', {
			type: 'json',
			interface: 'list',
			note: 'A stock Repeater whose rows each hold a label and a single link with a role. The interface is not relational, so the Repeater offers it.',
			brief: { fields: () => '`label` (input) and `who` (list-json-relations: people with the field `role`, at most 1)' },
			options: {
				template: '{{ label }}',
				fields: [
					{ field: 'label', name: 'label', type: 'string', meta: { field: 'label', type: 'string', interface: 'input', width: 'full' } },
					{
						field: 'who',
						name: 'who',
						type: 'json',
						meta: {
							field: 'who',
							type: 'json',
							interface: 'list-json-relations',
							width: 'full',
							options: { collections: [{ collection: PEOPLE, fields: [ROLE] }], maxItems: 1 },
						},
					},
				],
			},
		}),
		values: [
			[
				{ label: 'Morning round', who: [person(4, { fields: { role: 'Lead' } })] },
				{ label: 'Evening round', who: [person(6)] },
			],
			[{ label: 'Stocktake', who: [person(7, { fields: { role: 'Lead' } })] }],
			null,
		],
	},
];

const READING = [
	relations('archive', 'Read-only, cut short', {
		note: 'A read-only field has no pagination: it shows as many entries as it is told, and says how many follow. Every entry still opens its item.',
		readonly: true,
		options: { collections: [{ collection: TEAMS }, { collection: PEOPLE }], limit: 3, viewLimit: 5 },
		values: [[team(1), ...[1, 2, 3, 4, 5, 6, 7].map((number) => person(number))], [team(2), person(4)], null],
	}),
	relations('left_behind', 'What is no longer there', {
		note: 'An entry whose item was deleted, and one which the options of the field no longer have a place for. Both stay until someone removes them.',
		options: { collections: [{ collection: PEOPLE }] },
		values: [[person(2), person(999), team(3)], [person(998)], null],
	}),
	relations('count', 'The display as a number', {
		note: 'In the table this column says how many entries there are.',
		display_options: { format: 'count' },
		options: { collections: [{ collection: PEOPLE }] },
		values: [[person(1), person(2), person(3), person(4)], [person(5)], null],
	}),
];

const ALL = [...RECIPES, ...LISTS, ...NESTED, ...FIELDS, ...READING];
const ITEMS = ['Full', 'Short', 'Empty'];

const plain = ({ values, ...rest }) => rest;
const keys = (fields) => fields.map((entry) => entry.field);
const widthsOf = (fields, width, own = {}) => ({ name: 120, ...Object.fromEntries(keys(fields).map((key) => [key, width])), ...own });

const ABOUT_NESTED =
	'Under a collection go the fields of it which list items, and under those the fields of the items they list: ' +
	'a One to Many, a Many to Many, and a Many to Any or a field of this interface once for each collection it lists. ' +
	'An entry remembers the way it was picked, and shows it in brackets after its name.';

const demo = collection(DEMO, {
	name: 'Builder (JSON)',
	icon: 'link',
	note: 'The Builder (JSON) interface and display, in a form and in the table',
	template: '{{name}}',
	about:
		'**Builder (JSON)** links a field to items of one or more collections and keeps the links as JSON on the item itself, ' +
		'with no junction collection and no relation. The **Builder (JSON)** display draws their labels in the table. ' +
		'The items differ in how much their fields hold: "Full" shows the most, and "Empty" what a field looks like before anything is linked.',

	fields: [
		field('name', 'Item', { interface: 'input', describe: false, note: 'How much the fields of this item hold.' }),
		group('recipes', 'Recipes', { open: true, icon: 'menu_book', text: 'The set-ups of the README.' }, RECIPES.map(plain)),
		group('lists', 'Lists', { icon: 'format_list_bulleted' }, LISTS.map(plain)),
		group('nested', 'Picking through', { icon: 'account_tree', text: ABOUT_NESTED }, NESTED.map(plain)),
		group('fields', 'Fields on a link', { icon: 'edit_note' }, FIELDS.map(plain)),
		group('reading', 'Reading', { icon: 'visibility' }, READING.map(plain)),
	],

	items: ITEMS.map((name, index) => ({ name, ...Object.fromEntries(ALL.map((entry) => [entry.field, entry.values[index]])) })),

	presets: [
		table(['name', ...keys(RECIPES), 'roles', 'count'], { widths: widthsOf(RECIPES, 260, { owner: 560, roles: 380, count: 120 }) }),
		table(['name', ...keys(LISTS)], { bookmark: 'Lists', widths: widthsOf(LISTS, 340) }),
		table(['name', ...keys(NESTED), 'roles', 'roles_by_place'], {
			bookmark: 'Through and fields',
			widths: widthsOf(NESTED, 380, { roles: 380, roles_by_place: 380 }),
		}),
		table(['name', ...keys(READING)], { bookmark: 'Reading', widths: widthsOf(READING, 340, { count: 120 }) }),
	],
});

const support = (key, spec) => collection(key, { supports: DEMO, template: '{{name}}', ...spec });
const plainField = (key, name, spec = {}) => field(key, name, { interface: 'input', width: 'half', describe: false, ...spec });

/** The many side of a One to Many of the demo, and the field at its other end which lists the items. */
const belongsTo = (key, name) =>
	field(key, name, {
		type: 'integer',
		special: ['m2o'],
		interface: 'select-dropdown-m2o',
		options: { template: '{{name}}' },
		display: 'related-values',
		display_options: { template: '{{name}}' },
		width: 'half',
		describe: false,
	});

const lists = (key, name, note) =>
	field(key, name, { type: 'alias', special: ['o2m'], interface: 'list-o2m', options: { template: '{{name}}' }, describe: false, note });

const teams = support(TEAMS, {
	name: 'Teams',
	icon: 'groups',
	note: 'The teams which the fields of the Builder (JSON) demo link to',
	about: 'The teams which the fields of **Builder (JSON)** link to, and pick people through.',
	fields: [
		plainField('name', 'Name'),
		plainField('looks_after', 'Looks after'),
		lists('members', 'Members', 'The people of the team. Picking through a team reads this field.'),
		field('roster', 'Roster', {
			type: 'alias',
			special: ['m2a'],
			interface: 'list-m2a',
			describe: false,
			note: 'People and duties from any team, on a Many to Any field. Picking through the roster reads this field.',
		}),
		field('contacts', 'Contacts', {
			type: 'json',
			interface: 'list-json-relations',
			display: 'json-relations-labels',
			options: { collections: [{ collection: PEOPLE, template: PERSON_TEMPLATE }, { collection: DUTIES }] },
			describe: false,
			note: 'People and duties from any team, on a Builder (JSON) field. Picking through the contacts reads this field.',
		}),
	],
	items: TEAM_LIST.map(([name, looks_after], index) => ({
		name,
		looks_after,
		contacts: CONTACT_LIST.filter(([number]) => number === index + 1).map(([, collection, item]) => entry(collection, item)),
	})),
});

const people = support(PEOPLE, {
	name: 'People',
	icon: 'person',
	note: 'The people which the fields of the Builder (JSON) demo link to',
	about: 'The people which the fields of **Builder (JSON)** link to. Each belongs to one team, and some have duties.',
	fields: [plainField('name', 'Name'), plainField('job', 'Job'), belongsTo('team', 'Team'), lists('duties', 'Duties', 'What this person has to do.')],
	relations: [{ collection: PEOPLE, field: 'team', related_collection: TEAMS, meta: { one_field: 'members' }, schema: { on_delete: 'SET NULL' } }],
	items: PEOPLE_LIST.map(([name, job, number]) => ({ name, job, team: number })),
});

const duties = support(DUTIES, {
	name: 'Duties',
	icon: 'task_alt',
	note: 'The duties which the fields of the Builder (JSON) demo link to',
	about: 'The duties of the people, which a field of **Builder (JSON)** picks through a team and one of its members.',
	fields: [plainField('name', 'Name'), belongsTo('person', 'Person')],
	relations: [{ collection: DUTIES, field: 'person', related_collection: PEOPLE, meta: { one_field: 'duties' }, schema: { on_delete: 'SET NULL' } }],
	items: DUTY_LIST.map(([name, number]) => ({ name, person: number })),
});

// The junction of the roster, which the navigation does not show.
const rosterRows = support(ROSTER, {
	name: 'Roster',
	icon: 'import_export',
	note: 'The junction of the roster of a team in the Builder (JSON) demo',
	about: 'The rows of the roster of a team: each names a collection and an item of it.',
	template: null,
	fields: [
		field('team', 'Team', { type: 'integer', hidden: true, describe: false }),
		field('collection', 'Collection', { hidden: true, describe: false }),
		field('item', 'Item', { hidden: true, describe: false }),
	],
	relations: [
		{
			collection: ROSTER,
			field: 'team',
			related_collection: TEAMS,
			meta: { one_field: 'roster', junction_field: 'item' },
			schema: { on_delete: 'SET NULL' },
		},
		{ collection: ROSTER, field: 'item', meta: { junction_field: 'team', one_collection_field: 'collection', one_allowed_collections: [PEOPLE, DUTIES] } },
	],
	items: ROSTER_LIST.map(([number, collection, item]) => ({ team: number, collection, item: String(item) })),
});

const roster = { ...rosterRows, meta: { ...rosterRows.meta, hidden: true } };

// Each collection comes before the one whose items point to it.
export default [demo, teams, people, duties, roster];
