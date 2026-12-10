// A small invented project for the tests of the rows and the list.
import { buildRows, type Can, type CollectionInfo, type FlowInfo, type Project, type Rights, type Row } from '../src/core/rows';
import { pageOf } from '../src/core/urls';

const collection = (key: string, name: string, more: Partial<CollectionInfo> = {}): CollectionInfo => ({
	collection: key,
	name,
	singular: null,
	icon: null,
	singleton: false,
	folder: false,
	hidden: false,
	...more,
});

export const flow = (id: string, name: string, more: Partial<FlowInfo> = {}): FlowInfo => ({
	id,
	name,
	icon: null,
	collections: ['articles'],
	location: null,
	requireSelection: true,
	...more,
});

export const PROJECT: Project = {
	collections: [
		collection('library', 'Library', { folder: true }),
		collection('articles', 'Articles', { singular: 'Article', icon: 'article' }),
		collection('authors', 'Authors'),
		collection('homepage', 'Homepage', { singleton: true, icon: 'home' }),
		collection('drafts', 'Drafts', { hidden: true }),
	],
	bookmarks: [
		{ id: 3, collection: 'articles', name: 'Unpublished', icon: 'visibility_off' },
		{ id: 4, collection: 'authors', name: 'Guests', icon: null },
		{ id: 5, collection: 'directus_users', name: 'Admins', icon: null },
	],
	dashboards: [{ id: 'd1', name: 'Traffic', icon: 'monitoring' }],
	flows: [
		flow('f-item', 'Publish', { location: 'item', icon: 'send' }),
		flow('f-both', 'Notify the editor', { location: 'both', requireSelection: false }),
		flow('f-unset', 'Archive'),
		flow('f-list', 'Rebuild the site', { location: 'collection', requireSelection: false }),
		flow('f-selection', 'Export the selection', { location: 'collection' }),
		flow('f-other', 'Greet', { collections: ['authors'] }),
	],
	settings: [
		{ path: '/settings/data-model', name: 'Data Model', icon: 'database' },
		{ path: '/settings/project', name: 'Settings', icon: 'tune' },
	],
	modules: ['content', 'users', 'files', 'insights', 'settings'],
};

export const everything: Can = () => true;

export const ADMIN: Rights = { user: 'u-admin', admin: true, can: everything, appearance: true, theme: 'light' };

/** A user who may only do what is listed, as `collection.action`. */
export const only = (...allowed: string[]): Rights => ({
	user: 'u-editor',
	admin: false,
	can: (collection, action) => allowed.includes(`${collection}.${action}`),
	appearance: false,
	theme: 'light',
});

export const rowsOn = (address: string, rights: Rights = ADMIN, project: Project = PROJECT) => buildRows(project, rights, pageOf(address));

export const ids = (rows: Row[], group?: Row['group']) => rows.filter((row) => group === undefined || row.group === group).map((row) => row.id);

/**
 * A project of some size, about 150 rows on the page of an article, to see what a query lists among many: thirty
 * collections, ten pages of Settings, bookmarks, dashboards and two flows. All invented.
 */
const MANY: [name: string, singular: string | null][] = [
	['Articles', 'Article'], ['Authors', 'Author'], ['Pages', 'Page'], ['Users Groups', null], ['Events', 'Event'], ['Stores', 'Store'],
	['Sales Reports', 'Sales Report'], ['Orders', 'Order'], ['Order Items', 'Order Item'], ['Blog Posts', 'Blog Post'], ['Site Settings', null], ['Partners', 'Partner'],
	['Smart Parts', null], ['Invoices', 'Invoice'], ['Translations Keys', null], ['Products', 'Product'], ['Product Categories', 'Product Category'], ['Customers', 'Customer'],
	['Addresses', 'Address'], ['Assets', 'Asset'], ['Shipments', 'Shipment'], ['Suppliers', 'Supplier'], ['Reviews', 'Review'], ['Tags', 'Tag'],
	['Menus', 'Menu'], ['Regions', 'Region'], ['Newsletters', 'Newsletter'], ['Campaigns', 'Campaign'], ['Coupons', 'Coupon'], ['Redirects', 'Redirect'],
]; // prettier-ignore

const LARGE: Project = {
	collections: MANY.map(([name, singular]) => collection(name.toLowerCase().replaceAll(' ', '_'), name, { singular, singleton: name === 'Site Settings' })),
	bookmarks: [
		{ id: 1, collection: 'articles', name: 'Waiting for review', icon: null },
		{ id: 2, collection: 'orders', name: 'Open', icon: null },
		{ id: 3, collection: 'events', name: 'This month', icon: null },
	],
	dashboards: [
		{ id: 'd1', name: 'Newsroom', icon: null },
		{ id: 'd2', name: 'Subscriptions', icon: null },
	],
	flows: [flow('f1', 'Publish', { location: 'item' }), flow('f2', 'Send to review', { location: 'item' })],
	settings: ['Data Model', 'Flows', 'User Roles', 'Access Policies', 'Settings', 'Appearance', 'Bookmarks', 'Translations', 'Marketplace', 'Extensions'].map((name) => ({
		path: `/settings/${name.toLowerCase().replaceAll(' ', '-')}`,
		name,
		icon: 'tune',
	})),
	modules: ['content', 'users', 'files', 'insights', 'settings'],
};

/** Every row an administrator has on the page of an article of the large project. */
export const LARGE_ROWS = buildRows(LARGE, ADMIN, pageOf('/content/articles/12'));

/**
 * The large project with names which hold the signs people put into names: a colon (which every bookmark row has), an
 * apostrophe, a hyphen, an ampersand, a period, brackets, and the ellipsis of the search rows.
 */
const SIGNED: [name: string, singular: string | null][] = [
	["Editor's picks", "Editor's pick"],
	['Check-in logs', 'Check-in log'],
	['Q&A entries', 'Q&A entry'],
	['v2.0 release', null],
	['Sales (EU)', null],
	['R&D projects', 'R&D project'],
	['Year-end reports', 'Year-end report'],
];

const SWEEP: Project = {
	...LARGE,
	collections: [...LARGE.collections, ...SIGNED.map(([name, singular], index) => collection(`signed_${index}`, name, { singular }))],
	bookmarks: [...LARGE.bookmarks, { id: 4, collection: 'articles', name: 'Drafts', icon: null }, { id: 5, collection: 'signed_0', name: "This week's", icon: null }],
	dashboards: [...LARGE.dashboards, { id: 'd3', name: 'Sales & returns', icon: null }],
	flows: [...LARGE.flows, flow('f3', 'Re-index (all)', { location: 'item' })],
};

/** Every row an administrator has on the page of an article of the project with signs in its names. */
export const SWEEP_ROWS = buildRows(SWEEP, ADMIN, pageOf('/content/articles/12'));
