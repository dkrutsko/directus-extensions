// The commands of the palette, from a plain description of the project, of what the user may do and of the page in
// view. No Vue, DOM or Directus: the unit tests run it in Node, and say who sees what.
import { apiUrl, collectionPath, createPath, iconOr, projectUrl, studioUrl, type Page } from './urls';

/** The groups of the list, in the order they have while nothing is typed. */
export const GROUPS = ['context', 'recent', 'collections', 'bookmarks', 'users', 'files', 'insights', 'settings', 'account'] as const;
export type GroupId = (typeof GROUPS)[number];

/** What choosing a row does. */
export type Action =
	/** Opens a page of the Data Studio. `to` is a path of the app's router. */
	| { type: 'go'; to: string }
	/** Opens the search of one collection inside the palette. */
	| { type: 'search'; collection: string }
	/** Puts a text on the clipboard. `what` picks the address the component makes, since only it knows the origin. */
	| { type: 'copy'; what: 'api' | 'link' | 'id' }
	/** Runs a manual flow on the item or the collection in view. */
	| { type: 'flow'; flow: string }
	/** Saves the other appearance for the user. */
	| { type: 'theme'; to: 'light' | 'dark' };

export interface Row {
	/**
	 * Names the command, the same on every page and at every start: the list of recent commands in the browser's
	 * storage holds these, so one which changes is forgotten there.
	 */
	id: string;
	group: Exclude<GroupId, 'recent'>;
	name: string;
	icon: string;
	/** Other words people type for it. Never shown. */
	keywords: string[];
	/** A row which goes somewhere is listed while nothing is typed. The others are found by typing. */
	listed: boolean;
	action: Action;
}

/** A collection as the navigation of Content shows it. */
export interface CollectionInfo {
	collection: string;
	/** The name in the user's language. */
	name: string;
	/** The name of one item in the user's language, where the project has one. */
	singular: string | null;
	icon: string | null;
	singleton: boolean;
	/** A folder of the navigation: it has a name and no table. */
	folder: boolean;
	/** Hidden from the navigation. It has no rows of its own, but its pages have their context rows. */
	hidden: boolean;
}

export interface BookmarkInfo {
	id: number | string;
	collection: string;
	name: string;
	icon: string | null;
}

export interface DashboardInfo {
	id: string;
	name: string;
	icon: string | null;
}

/** A manual flow as the app has loaded it: active, and started by hand. */
export interface FlowInfo {
	id: string;
	name: string;
	icon: string | null;
	collections: string[];
	/** Where the app shows its button: on the page of an item, on the list, or on both (also when nothing is set). */
	location: 'item' | 'collection' | 'both' | null;
	/** Whether it needs items ticked in the list. Only a flow which says it does not can run without. */
	requireSelection: boolean;
}

/** A page of Settings, as its navigation names it. */
export interface SettingsPage {
	path: string;
	name: string;
	icon: string;
}

export interface Project {
	/** The collections of the project, without those of the system, in the order of the navigation. */
	collections: CollectionInfo[];
	bookmarks: BookmarkInfo[];
	dashboards: DashboardInfo[];
	flows: FlowInfo[];
	settings: SettingsPage[];
	/** The ids of the modules which the module bar shows. */
	modules: string[];
}

export type Can = (collection: string, action: 'create' | 'read' | 'update' | 'delete') => boolean;

export interface Rights {
	/** The id of the user, for the page of their profile. */
	user: string;
	admin: boolean;
	can: Can;
	/** Whether the user may change the appearance of their own account. */
	appearance: boolean;
	/** The theme which is drawn now. */
	theme: 'light' | 'dark';
}

/** Every text of a row which is not a name of the project. The component swaps in the app's own words where it has them. */
export const LABELS = {
	copyApi: 'Copy API URL',
	copyLink: 'Copy link to this item',
	copyId: 'Copy ID',
	run: 'Run {name}',
	search: 'Search {name}…',
	create: 'Create {name}',
	createIn: 'Create item in {name}',
	configure: 'Configure {name}',
	bookmark: '{collection}: {name}',
	users: 'User Directory',
	usersGroup: 'Users',
	createUser: 'Create User',
	files: 'File Library',
	filesGroup: 'Files',
	upload: 'Upload File',
	insights: 'Insights',
	profile: 'My Profile',
	dark: 'Switch to dark theme',
	light: 'Switch to light theme',
	signOut: 'Sign Out',
};

export type Labels = typeof LABELS;

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

/**
 * The manual flows which the app offers on this page: for an item those for items, for a list those which need no
 * selection. None while a version of the item is open: the app shows its flows only for the item itself
 * (app/src/modules/content/routes/item.vue:987 in Directus 11.17.4), and a flow acts on the item, not on the version
 * in view.
 */
export function flowsFor(flows: readonly FlowInfo[], page: Page, singleton: boolean): FlowInfo[] {
	if (page.collection === null || page.creating || page.version !== null || singleton) return [];
	const collection = page.collection;
	const here = page.key === null ? 'collection' : 'item';

	return flows.filter((flow) => {
		if (!flow.collections.includes(collection)) return false;
		if (flow.location !== null && flow.location !== 'both' && flow.location !== here) return false;
		return here === 'item' || !flow.requireSelection;
	});
}

/**
 * Every command this user has on this page, in the order of the groups and, inside a group, in the order the list shows
 * them while nothing is typed. A row which would open the page in view is left out.
 */
export function buildRows(project: Project, rights: Rights, page: Page, labels: Labels = LABELS): Row[] {
	const rows: Row[] = [];
	const { can, admin } = rights;
	const shows = (module: string) => project.modules.includes(module);

	// A name of the app in another language is still found by its English one.
	const also = (key: keyof Labels) => (labels[key] === LABELS[key] ? [] : [LABELS[key]]);

	const add = (row: Omit<Row, 'keywords' | 'listed'> & { keywords?: string[]; listed?: boolean }) => {
		if (row.action.type === 'go' && row.action.to === page.path) return;
		rows.push({ keywords: [], listed: false, ...row });
	};

	const readable = project.collections.filter((entry) => !entry.folder && can(entry.collection, 'read'));
	const collections = readable.filter((entry) => !entry.hidden);
	const inView = readable.find((entry) => entry.collection === page.collection) ?? null;

	// Context: what can be done with the page in view. Only for a collection the user may read.
	if (inView) {
		add({ id: 'context:copy-api', group: 'context', name: labels.copyApi, icon: 'api', keywords: ['endpoint', 'rest'], action: { type: 'copy', what: 'api' } });

		if (page.key !== null) {
			add({ id: 'context:copy-link', group: 'context', name: labels.copyLink, icon: 'link', keywords: ['url', 'address', 'share'], action: { type: 'copy', what: 'link' } });
			add({ id: 'context:copy-id', group: 'context', name: labels.copyId, icon: 'key', keywords: ['primary key', ...also('copyId')], action: { type: 'copy', what: 'id' } });
		}

		for (const flow of flowsFor(project.flows, page, inView.singleton)) {
			add({
				id: `flow:${flow.id}`,
				group: 'context',
				name: fill(labels.run, { name: flow.name }),
				icon: iconOr(flow.icon, 'bolt'),
				keywords: ['flow', 'trigger'],
				action: { type: 'flow', flow: flow.id },
			});
		}
	}

	// Collections: first the rows which open one, in the order of the navigation, then what is found by typing.
	for (const { collection, name, icon } of collections) {
		add({ id: `collection:${collection}`, group: 'collections', name, icon: iconOr(icon, 'database'), listed: true, action: { type: 'go', to: collectionPath(collection) } });
	}

	for (const { collection, name, singular, icon, singleton } of collections) {
		if (!singleton) {
			add({ id: `search:${collection}`, group: 'collections', name: fill(labels.search, { name }), icon: 'search', keywords: ['find'], action: { type: 'search', collection } });
		}

		if (!singleton && can(collection, 'create')) {
			add({
				id: `create:${collection}`,
				group: 'collections',
				name: singular ? fill(labels.create, { name: singular }) : fill(labels.createIn, { name }),
				icon: 'add',
				keywords: ['new', 'add'],
				action: { type: 'go', to: createPath(collection) },
			});
		}

		if (admin) {
			add({
				id: `configure:${collection}`,
				group: 'collections',
				name: fill(labels.configure, { name }),
				icon: iconOr(icon, 'database'),
				keywords: ['data model', 'fields', 'schema'],
				action: { type: 'go', to: `/settings/data-model/${encodeURIComponent(collection)}` },
			});
		}
	}

	// Bookmarks, of the collections which have a row above.
	for (const bookmark of project.bookmarks) {
		const of = collections.find((entry) => entry.collection === bookmark.collection);
		if (!of) continue;

		add({
			id: `bookmark:${bookmark.id}`,
			group: 'bookmarks',
			name: fill(labels.bookmark, { collection: of.name, name: bookmark.name }),
			icon: iconOr(bookmark.icon, 'bookmark'),
			listed: true,
			action: { type: 'go', to: `${collectionPath(bookmark.collection)}?bookmark=${encodeURIComponent(String(bookmark.id))}` },
		});
	}

	if (shows('users') && can('directus_users', 'read')) {
		add({ id: 'users', group: 'users', name: labels.users, icon: 'people_alt', keywords: ['users', 'people', 'members', ...also('users')], listed: true, action: { type: 'go', to: '/users' } });
		add({ id: 'search:directus_users', group: 'users', name: fill(labels.search, { name: labels.usersGroup }), icon: 'search', keywords: ['find'], action: { type: 'search', collection: 'directus_users' } });

		if (admin) {
			add({ id: 'users:create', group: 'users', name: labels.createUser, icon: 'person_add', keywords: ['new', 'add', 'invite', ...also('createUser')], action: { type: 'go', to: '/users/+' } });
		}
	}

	if (shows('files') && can('directus_files', 'read')) {
		add({ id: 'files', group: 'files', name: labels.files, icon: 'folder', keywords: ['files', 'assets', 'media', 'images', ...also('files')], listed: true, action: { type: 'go', to: '/files' } });
		add({ id: 'search:directus_files', group: 'files', name: fill(labels.search, { name: labels.filesGroup }), icon: 'search', keywords: ['find'], action: { type: 'search', collection: 'directus_files' } });

		if (can('directus_files', 'create')) {
			add({ id: 'files:upload', group: 'files', name: labels.upload, icon: 'upload', keywords: ['new', 'add', 'import', ...also('upload')], action: { type: 'go', to: '/files/+' } });
		}
	}

	if (shows('insights') && can('directus_dashboards', 'read')) {
		add({ id: 'insights', group: 'insights', name: labels.insights, icon: 'insights', keywords: ['dashboards', 'charts', ...also('insights')], listed: true, action: { type: 'go', to: '/insights' } });

		for (const dashboard of project.dashboards) {
			add({
				id: `dashboard:${dashboard.id}`,
				group: 'insights',
				name: dashboard.name,
				icon: iconOr(dashboard.icon, 'space_dashboard'),
				keywords: ['dashboard'],
				listed: true,
				action: { type: 'go', to: `/insights/${encodeURIComponent(dashboard.id)}` },
			});
		}
	}

	if (admin) {
		for (const { path, name, icon } of project.settings) {
			add({ id: `settings:${path}`, group: 'settings', name, icon, keywords: ['settings'], listed: true, action: { type: 'go', to: path } });
		}
	}

	add({ id: 'account:profile', group: 'account', name: labels.profile, icon: 'account_circle', keywords: ['account', 'me', 'user'], listed: true, action: { type: 'go', to: `/users/${encodeURIComponent(rights.user)}` } });

	if (rights.appearance) {
		const to = rights.theme === 'dark' ? 'light' : 'dark';
		add({ id: 'account:theme', group: 'account', name: labels[to], icon: to === 'dark' ? 'dark_mode' : 'light_mode', keywords: ['dark', 'light', 'appearance', 'mode'], listed: true, action: { type: 'theme', to } });
	}

	add({ id: 'account:sign-out', group: 'account', name: labels.signOut, icon: 'logout', keywords: ['log out', 'logout', 'exit', ...also('signOut')], listed: true, action: { type: 'go', to: '/logout' } });

	return rows;
}

/**
 * What a copy row puts on the clipboard: the endpoint of the collection or the item in view, the address of the item in
 * the Data Studio, or its primary key. `origin` is the origin of the page and `base` the base of the app's router.
 */
export function copied(what: 'api' | 'link' | 'id', page: Page, origin: string, base: string): string | null {
	if (page.collection === null) return null;
	if (what === 'api') return apiUrl(projectUrl(origin, base), page.collection, page.key);
	if (page.key === null) return null;
	return what === 'id' ? page.key : studioUrl(origin, base, page.path.split(/[?#]/)[0] ?? '');
}
