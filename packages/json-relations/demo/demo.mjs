// The demo of Relations (JSON): a collection of items whose values differ, a form with the field in groups by topic,
// and a table which shows the display. Teams and people, where every person belongs to one team, are what the fields
// link to. The sandbox builds all of it from this file; how a definition works is in sandbox/README.md, "Demos".
//
// The keys of the items are the numbers 1, 2, 3 and so on, in the order of TEAMS and PEOPLE: the demo makes its
// collections anew each time, so the database counts from 1. A value names an item by that number, as text.
import { collection, field, group, table } from '../../../sandbox/demo/define.mjs';

const DEMO = 'demo_json_relations';
const TEAMS = 'demo_json_relations_teams';
const PEOPLE = 'demo_json_relations_people';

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

const team = (number) => ({ collection: TEAMS, item: String(number) });
const person = (number, more = {}) => ({ collection: PEOPLE, item: String(number), ...more });
const from = (number) => ({ via: team(number) });

/** A JSON field on the interface, with the display, which draws with the templates of the interface. */
const relations = (key, name, { values, ...spec }) => ({
	...field(key, name, { type: 'json', interface: 'list-json-relations', display: 'json-relations-labels', brief: BRIEF, ...spec }),
	values,
});

// What a note says of the options which are too long to write out.
const BRIEF = {
	collections: (list) => list.map((entry) => (entry === TEAMS ? 'teams' : 'people')).join(' and '),
	collectionSettings: (rows) =>
		rows
			.map((row) => {
				const parts = [];
				if (row.template) parts.push(`template \`${row.template}\``);
				if (row.direct === false) parts.push('not picked directly');
				if (row.throughField) parts.push(`through teams by the field \`${row.throughField}\``);
				if (row.throughFilter) parts.push(`through teams by the filter \`${JSON.stringify(row.throughFilter)}\``);
				if (row.filter) parts.push(`filter \`${JSON.stringify(row.filter)}\``);
				return `${row.collection === TEAMS ? 'teams' : 'people'}: ${parts.join(', ')}`;
			})
			.join('; '),
	fields: (rows) => rows.map((row) => `\`${row.field}\` (${row.meta.interface})`).join(' and '),
};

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

const SHARE = {
	field: 'share',
	name: 'share',
	type: 'integer',
	meta: { field: 'share', type: 'integer', interface: 'input', width: 'half', note: 'Of a hundred.', options: { min: 0, max: 100 } },
};

const PERSON_TEMPLATE = '{{ name }} ({{ job }})';
const BY_FIELD = { collection: PEOPLE, template: PERSON_TEMPLATE, through: TEAMS, throughField: 'members' };

// Each field has one value for each of the three items: a full one, a short one and none.
const RECIPES = [
	relations('owner', 'Owner: a team, or people of a team', {
		note: 'One field for what would take a Many to One and two junctions: a whole team, people picked from a team, and people picked directly.',
		options: { collections: [TEAMS, PEOPLE], collectionSettings: [BY_FIELD] },
		values: [[team(1), person(4, from(2)), person(5, from(2)), person(9)], [team(3)], null],
	}),
	relations('lead', 'A single link', {
		note: 'With a maximum of 1 the field is a Many to One: one item, replaced or removed.',
		width: 'half',
		options: { collections: [PEOPLE], maxItems: 1 },
		values: [[person(1)], [person(7)], null],
	}),
	relations('lead_role', 'A single link with fields', {
		note: 'The fields of the one link are under it, with no drawer in between.',
		width: 'half',
		options: { collections: [PEOPLE], maxItems: 1, fields: [ROLE, SHARE], prefix: '{{ fields.role }}:' },
		values: [[person(2, { fields: { role: 'Lead', share: 60 } })], [person(8)], null],
	}),
];

const LISTS = [
	relations('mixed', 'Two collections, sorted by hand', {
		note: 'The order of the entries is the order of the value. Drag a handle, or focus it and use the arrow keys.',
		options: { collections: [TEAMS, PEOPLE] },
		values: [[person(3), team(2), person(10), team(4)], [team(1), person(6)], null],
	}),
	relations('paged', 'More entries than a page', {
		note: 'Three to a page. The whole value is in the form; only the labels of the page are loaded.',
		options: { collections: [PEOPLE], limit: 3 },
		values: [[1, 2, 3, 4, 5, 6, 7, 8].map((number) => person(number)), [person(9), person(10)], null],
	}),
	relations('open', 'Create, link and duplicates', {
		note: 'An item made or changed from the field is saved at once, not with this item. The same person can be linked twice.',
		options: { collections: [PEOPLE], enableCreate: true, enableLink: true, allowDuplicates: true, addLabel: 'Add a person' },
		values: [[person(5), person(5), person(6)], [person(1)], null],
	}),
	relations('filtered', 'A filter, and a template', {
		note: 'Only the people of the Harbour team can be picked, and each is drawn with a template of the field.',
		options: {
			collections: [PEOPLE],
			collectionSettings: [{ collection: PEOPLE, template: PERSON_TEMPLATE, filter: { team: { name: { _eq: 'Harbour' } } } }],
		},
		values: [[person(1), person(3)], [person(2)], null],
	}),
];

const THROUGH = [
	relations('through_field', 'People through a team, by a field', {
		note: 'A team is picked first, then people among its members: the One to Many field `members` of the team lists them.',
		options: { collections: [PEOPLE], collectionSettings: [{ ...BY_FIELD, template: undefined, direct: false }] },
		values: [[person(1, from(1)), person(2, from(1)), person(7, from(3))], [person(9, from(4))], null],
	}),
	relations('through_filter', 'People through a team, by a filter', {
		note: 'The same, where no field lists the members: a filter on the people, in which `{{ $THROUGH }}` is the team which was picked.',
		options: {
			collections: [PEOPLE],
			collectionSettings: [{ collection: PEOPLE, direct: false, through: TEAMS, throughFilter: { team: { _eq: '{{ $THROUGH }}' } } }],
		},
		values: [[person(4, from(2)), person(6, from(2))], [person(8, from(3))], null],
	}),
];

const FIELDS = [
	relations('roles', 'Fields on each link, and a prefix', {
		note: 'Each entry has a role and a share, kept in the value beside the link. The role is shown before the name.',
		options: { collections: [PEOPLE], fields: [ROLE, SHARE], prefix: '{{ fields.role }}:' },
		values: [
			[person(1, { fields: { role: 'Lead', share: 50 } }), person(2, { fields: { role: 'Backup', share: 30 } }), person(3)],
			[person(5, { fields: { role: 'Observer' } })],
			null,
		],
	}),
	{
		...field('stops', 'Inside a Repeater', {
			type: 'json',
			interface: 'list',
			note: 'A stock Repeater whose rows each hold a label and a single link with a role. The interface is not relational, so the Repeater offers it.',
			brief: { fields: () => '`label` (input) and `who` (list-json-relations: people, at most 1, with the field `role`)' },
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
							options: { collections: [PEOPLE], maxItems: 1, fields: [ROLE] },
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
		options: { collections: [TEAMS, PEOPLE], limit: 3, viewLimit: 5 },
		values: [[team(1), ...[1, 2, 3, 4, 5, 6, 7].map((number) => person(number))], [team(2), person(4)], null],
	}),
	relations('left_behind', 'What is no longer there', {
		note: 'An entry whose item was deleted, and one of a collection which the field no longer allows. Both stay until someone removes them.',
		options: { collections: [PEOPLE] },
		values: [[person(2), person(999), team(3)], [person(998)], null],
	}),
	relations('count', 'The display as a number', {
		note: 'In the table this column says how many entries there are.',
		display_options: { format: 'count' },
		options: { collections: [PEOPLE] },
		values: [[person(1), person(2), person(3), person(4)], [person(5)], null],
	}),
];

const ALL = [...RECIPES, ...LISTS, ...THROUGH, ...FIELDS, ...READING];
const ITEMS = ['Full', 'Short', 'Empty'];

const plain = ({ values, ...rest }) => rest;
const keys = (fields) => fields.map((entry) => entry.field);
const widthsOf = (fields, width, own = {}) => ({ name: 120, ...Object.fromEntries(keys(fields).map((key) => [key, width])), ...own });

const demo = collection(DEMO, {
	name: 'Relations (JSON)',
	icon: 'link',
	note: 'The Relations (JSON) interface and display, in a form and in the table',
	template: '{{name}}',
	about:
		'**Relations (JSON)** links a field to items of one or more collections and keeps the links as JSON on the item itself, ' +
		'with no junction collection and no relation. The **Relations (JSON)** display draws their labels in the table. ' +
		'The items differ in how much their fields hold: "Full" shows the most, and "Empty" what a field looks like before anything is linked.',

	fields: [
		field('name', 'Item', { interface: 'input', describe: false, note: 'How much the fields of this item hold.' }),
		group('recipes', 'Recipes', { open: true, icon: 'menu_book', text: 'The set-ups of the README.' }, RECIPES.map(plain)),
		group('lists', 'Lists', { icon: 'format_list_bulleted' }, LISTS.map(plain)),
		group(
			'through',
			'Picking through',
			{ icon: 'account_tree', text: 'Both fields do the same in two ways. An entry remembers the team it was picked through.' },
			THROUGH.map(plain),
		),
		group('fields', 'Fields on a link', { icon: 'edit_note' }, FIELDS.map(plain)),
		group('reading', 'Reading', { icon: 'visibility' }, READING.map(plain)),
	],

	items: ITEMS.map((name, index) => ({ name, ...Object.fromEntries(ALL.map((entry) => [entry.field, entry.values[index]])) })),

	presets: [
		table(['name', ...keys(RECIPES), 'roles', 'count'], { widths: widthsOf(RECIPES, 260, { owner: 560, roles: 380, count: 120 }) }),
		table(['name', ...keys(LISTS)], { bookmark: 'Lists', widths: widthsOf(LISTS, 340) }),
		table(['name', ...keys(THROUGH), 'roles'], { bookmark: 'Through and fields', widths: widthsOf(THROUGH, 340, { roles: 380 }) }),
		table(['name', ...keys(READING)], { bookmark: 'Reading', widths: widthsOf(READING, 340, { count: 120 }) }),
	],
});

const teams = collection(TEAMS, {
	name: 'Teams',
	icon: 'groups',
	note: 'The teams which the fields of the Relations (JSON) demo link to',
	supports: DEMO,
	about: 'The teams which the fields of **Relations (JSON)** link to, and pick people through.',
	template: '{{name}}',
	fields: [
		field('name', 'Name', { interface: 'input', width: 'half', describe: false }),
		field('looks_after', 'Looks after', { interface: 'input', width: 'half', describe: false }),
		field('members', 'Members', {
			type: 'alias',
			special: ['o2m'],
			interface: 'list-o2m',
			options: { template: '{{name}}' },
			describe: false,
			note: 'The people of the team. Picking through a team reads this field.',
		}),
	],
	items: TEAM_LIST.map(([name, looks_after]) => ({ name, looks_after })),
});

const people = collection(PEOPLE, {
	name: 'People',
	icon: 'person',
	note: 'The people which the fields of the Relations (JSON) demo link to',
	supports: DEMO,
	about: 'The people which the fields of **Relations (JSON)** link to. Each belongs to one team.',
	template: '{{name}}',
	fields: [
		field('name', 'Name', { interface: 'input', width: 'half', describe: false }),
		field('job', 'Job', { interface: 'input', width: 'half', describe: false }),
		field('team', 'Team', {
			type: 'integer',
			special: ['m2o'],
			interface: 'select-dropdown-m2o',
			options: { template: '{{name}}' },
			display: 'related-values',
			display_options: { template: '{{name}}' },
			width: 'half',
			describe: false,
		}),
	],
	relations: [{ collection: PEOPLE, field: 'team', related_collection: TEAMS, meta: { one_field: 'members' }, schema: { on_delete: 'SET NULL' } }],
	items: PEOPLE_LIST.map(([name, job, number]) => ({ name, job, team: number })),
});

// The teams come before the people, whose items point to them.
export default [demo, teams, people];
