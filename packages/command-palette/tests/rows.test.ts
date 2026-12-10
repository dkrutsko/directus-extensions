import { describe, expect, it } from 'vitest';
import { buildRows, copied, flowsFor, LABELS, type Row } from '../src/core/rows';
import { pageOf } from '../src/core/urls';
import { ADMIN, flow, ids, only, PROJECT, rowsOn } from './helpers';

const byId = (rows: Row[], id: string) => rows.find((row) => row.id === id);

describe('an administrator', () => {
	const rows = rowsOn('/users');

	it('has the groups in their order', () => {
		expect([...new Set(rowsOn('/content/articles/12').map((row) => row.group))]).toEqual(['context', 'collections', 'bookmarks', 'users', 'files', 'insights', 'settings', 'account']);
	});

	it('has a row for every collection which is neither a folder nor hidden, in the order of the navigation', () => {
		expect(ids(rows.filter((row) => row.listed), 'collections')).toEqual(['collection:articles', 'collection:authors', 'collection:homepage']);
	});

	it('has the rows which search, create and configure, found by typing only', () => {
		const typed = rows.filter((row) => row.group === 'collections' && !row.listed);

		expect(typed.map((row) => [row.id, row.name])).toEqual([
			['search:articles', 'Search Articles…'],
			['create:articles', 'Create Article'],
			['configure:articles', 'Configure Articles'],
			['search:authors', 'Search Authors…'],
			['create:authors', 'Create item in Authors'],
			['configure:authors', 'Configure Authors'],
			['configure:homepage', 'Configure Homepage'],
		]);
	});

	it('opens a collection, its new item and its data model', () => {
		expect(byId(rows, 'collection:articles')?.action).toEqual({ type: 'go', to: '/content/articles' });
		expect(byId(rows, 'collection:homepage')?.action).toEqual({ type: 'go', to: '/content/homepage' });
		expect(byId(rows, 'create:articles')?.action).toEqual({ type: 'go', to: '/content/articles/+' });
		expect(byId(rows, 'configure:articles')?.action).toEqual({ type: 'go', to: '/settings/data-model/articles' });
		expect(byId(rows, 'search:articles')?.action).toEqual({ type: 'search', collection: 'articles' });
	});

	it('uses the icon of the collection, and a stock one for a collection without', () => {
		expect(byId(rows, 'collection:articles')?.icon).toBe('article');
		expect(byId(rows, 'collection:authors')?.icon).toBe('database');
	});

	it('has the bookmarks of the collections it lists, named by the collection', () => {
		const bookmarks = rows.filter((row) => row.group === 'bookmarks');
		expect(bookmarks.map((row) => [row.id, row.name, row.icon])).toEqual([
			['bookmark:3', 'Articles: Unpublished', 'visibility_off'],
			['bookmark:4', 'Authors: Guests', 'bookmark'],
		]);
		expect(bookmarks[0]?.action).toEqual({ type: 'go', to: '/content/articles?bookmark=3' });
		expect(bookmarks.every((row) => row.listed)).toBe(true);
	});

	it('has the rows of users, files and insights', () => {
		const on = rowsOn('/content');
		expect(on.filter((row) => row.group === 'users').map((row) => [row.id, row.name, row.listed])).toEqual([
			['users', 'User Directory', true],
			['search:directus_users', 'Search Users…', false],
			['users:create', 'Create User', false],
		]);
		expect(on.filter((row) => row.group === 'files').map((row) => [row.id, row.name, row.listed])).toEqual([
			['files', 'File Library', true],
			['search:directus_files', 'Search Files…', false],
			['files:upload', 'Upload File', false],
		]);
		expect(on.filter((row) => row.group === 'insights').map((row) => [row.id, row.name, row.listed])).toEqual([
			['insights', 'Insights', true],
			['dashboard:d1', 'Traffic', true],
		]);
		expect(byId(on, 'dashboard:d1')?.action).toEqual({ type: 'go', to: '/insights/d1' });
		expect(byId(on, 'users:create')?.action).toEqual({ type: 'go', to: '/users/+' });
		expect(byId(on, 'files:upload')?.action).toEqual({ type: 'go', to: '/files/+' });
	});

	it('has a row for each page of Settings it was given, named as given', () => {
		expect(rows.filter((row) => row.group === 'settings').map((row) => [row.id, row.name, row.action])).toEqual([
			['settings:/settings/data-model', 'Data Model', { type: 'go', to: '/settings/data-model' }],
			['settings:/settings/project', 'Settings', { type: 'go', to: '/settings/project' }],
		]);
	});

	it('has the rows of the account, the profile being their own', () => {
		expect(rows.filter((row) => row.group === 'account').map((row) => [row.id, row.name])).toEqual([
			['account:profile', 'My Profile'],
			['account:theme', 'Switch to dark theme'],
			['account:sign-out', 'Sign Out'],
		]);
		expect(byId(rows, 'account:profile')?.action).toEqual({ type: 'go', to: '/users/u-admin' });
		expect(byId(rows, 'account:sign-out')?.action).toEqual({ type: 'go', to: '/logout' });
	});

	it('offers the other theme than the one in effect', () => {
		expect(byId(rows, 'account:theme')?.action).toEqual({ type: 'theme', to: 'dark' });
		const dark = byId(rowsOn('/users', { ...ADMIN, theme: 'dark' }), 'account:theme');
		expect(dark?.name).toBe('Switch to light theme');
		expect(dark?.action).toEqual({ type: 'theme', to: 'light' });
	});

	it('has unique ids', () => {
		const all = ids(rowsOn('/content/articles/12'));
		expect(new Set(all).size).toBe(all.length);
	});
});

describe('hidden keywords', () => {
	const rows = rowsOn('/content/articles/12');

	it.each([
		['account:sign-out', 'log out'],
		['account:theme', 'dark'],
		['account:theme', 'light'],
		['account:theme', 'appearance'],
		['context:copy-id', 'primary key'],
		['create:articles', 'new'],
		['create:articles', 'add'],
		['users:create', 'invite'],
	])('%s is found by "%s"', (id, keyword) => {
		expect(byId(rows, id)?.keywords).toContain(keyword);
	});
});

describe('a row which would open the page in view', () => {
	it('is left out on the list of its collection, and on no other page', () => {
		expect(ids(rowsOn('/content/articles'))).not.toContain('collection:articles');
		expect(ids(rowsOn('/content/articles'))).toContain('collection:authors');
		expect(ids(rowsOn('/content/articles/12'))).toContain('collection:articles');
		expect(ids(rowsOn('/content/homepage'))).not.toContain('collection:homepage');
	});

	it('is left out for the bookmark in view, while the collection without it is offered', () => {
		const rows = rowsOn('/content/articles?bookmark=3');
		expect(ids(rows)).not.toContain('bookmark:3');
		expect(ids(rows)).toContain('bookmark:4');
		expect(ids(rows)).toContain('collection:articles');
	});

	it('is left out for the new-item page, the user directory, a settings page and the own profile', () => {
		expect(ids(rowsOn('/content/articles/+'))).not.toContain('create:articles');
		expect(ids(rowsOn('/users'))).not.toContain('users');
		expect(ids(rowsOn('/files'))).not.toContain('files');
		expect(ids(rowsOn('/insights/d1'))).not.toContain('dashboard:d1');
		expect(ids(rowsOn('/settings/project'))).not.toContain('settings:/settings/project');
		expect(ids(rowsOn('/users/u-admin'))).not.toContain('account:profile');
	});
});

describe('context', () => {
	it('is there on a page of a collection in Content only', () => {
		for (const address of ['/users', '/users/12', '/files/abc', '/insights', '/settings/data-model/articles', '/content', '/command-palette']) {
			expect(ids(rowsOn(address), 'context'), address).toEqual([]);
		}
	});

	it('copies the API URL on a list, and also the link and the id on an item', () => {
		const plain = { ...PROJECT, flows: [] };
		expect(ids(rowsOn('/content/authors', ADMIN, plain), 'context')).toEqual(['context:copy-api']);
		expect(ids(rowsOn('/content/authors/7', ADMIN, plain), 'context')).toEqual(['context:copy-api', 'context:copy-link', 'context:copy-id']);
	});

	it('offers neither the link nor the id nor a flow for an item which does not exist yet', () => {
		expect(ids(rowsOn('/content/articles/+'), 'context')).toEqual(['context:copy-api']);
	});

	it('runs on an item the flows for items, for both, and those which say nothing', () => {
		const rows = rowsOn('/content/articles/12').filter((row) => row.action.type === 'flow');
		expect(rows.map((row) => [row.id, row.name, row.icon])).toEqual([
			['flow:f-item', 'Run Publish', 'send'],
			['flow:f-both', 'Run Notify the editor', 'bolt'],
			['flow:f-unset', 'Run Archive', 'bolt'],
		]);
		expect(rows[0]?.action).toEqual({ type: 'flow', flow: 'f-item' });
	});

	it('offers no flow while a version of the item is open, the draft included, and still copies', () => {
		for (const address of ['/content/articles/12?version=spring', '/content/articles/12?version=draft', '/content/articles/12?bookmark=3&version=spring']) {
			expect(ids(rowsOn(address), 'context'), address).toEqual(['context:copy-api', 'context:copy-link', 'context:copy-id']);
		}

		// A query which only looks like one changes nothing.
		expect(ids(rowsOn('/content/articles/12?conversion=1'), 'context')).toContain('flow:f-item');
	});

	it('runs on a list the flows which need no selection', () => {
		expect(ids(rowsOn('/content/articles'), 'context')).toEqual(['context:copy-api', 'flow:f-both', 'flow:f-list']);
	});

	it('runs only the flows of the collection in view', () => {
		expect(ids(rowsOn('/content/authors/7'), 'context')).toEqual(['context:copy-api', 'context:copy-link', 'context:copy-id', 'flow:f-other']);
	});

	it('offers no flow on a singleton, whose item has no key in the address', () => {
		const project = { ...PROJECT, flows: [flow('f-home', 'Refresh', { collections: ['homepage'], location: 'both', requireSelection: false })] };
		expect(ids(rowsOn('/content/homepage', ADMIN, project), 'context')).toEqual(['context:copy-api']);
	});

	it('is there for a hidden collection, which has no rows of its own', () => {
		const rows = rowsOn('/content/drafts/2');
		expect(ids(rows, 'context')).toEqual(['context:copy-api', 'context:copy-link', 'context:copy-id']);
		expect(ids(rows).filter((id) => id.endsWith(':drafts'))).toEqual([]);
	});

	it('is not there for a collection the user may not read, or which does not exist', () => {
		expect(ids(rowsOn('/content/articles/12', only('authors.read')), 'context')).toEqual([]);
		expect(ids(rowsOn('/content/nothing/12'), 'context')).toEqual([]);
		expect(ids(rowsOn('/content/library'), 'context')).toEqual([]);
	});

	it('is never listed as going somewhere', () => {
		expect(rowsOn('/content/articles/12').filter((row) => row.group === 'context' && row.listed)).toEqual([]);
	});
});

describe('a user with few rights', () => {
	const rows = rowsOn('/content/articles/12', only('articles.read'));

	it('has the rows of the one collection they may read, and no row which creates or configures', () => {
		expect(ids(rows, 'collections')).toEqual(['collection:articles', 'search:articles']);
	});

	it('has the bookmarks of that collection only', () => {
		expect(ids(rows, 'bookmarks')).toEqual(['bookmark:3']);
	});

	it('has no users, files, insights or settings, and no theme row', () => {
		expect(ids(rows).filter((id) => !id.startsWith('context:') && !id.startsWith('flow:'))).toEqual(['collection:articles', 'search:articles', 'bookmark:3', 'account:profile', 'account:sign-out']);
	});

	it('creates where they may create', () => {
		expect(ids(rowsOn('/users', only('articles.read', 'articles.create')), 'collections')).toEqual(['collection:articles', 'search:articles', 'create:articles']);
	});

	it('has the users, files and insights rows they have a right to, without the administrator\'s', () => {
		const some = rowsOn('/content', only('directus_users.read', 'directus_files.read', 'directus_dashboards.read'));
		expect(ids(some)).toEqual(['users', 'search:directus_users', 'files', 'search:directus_files', 'insights', 'dashboard:d1', 'account:profile', 'account:sign-out']);
		expect(ids(rowsOn('/content', only('directus_files.read', 'directus_files.create')), 'files')).toEqual(['files', 'search:directus_files', 'files:upload']);
	});

	it('has the theme row when they may change their appearance', () => {
		expect(ids(rowsOn('/content', { ...only(), appearance: true }), 'account')).toEqual(['account:profile', 'account:theme', 'account:sign-out']);
	});
});

describe('modules', () => {
	it('leaves out users, files and insights when the module bar does not show them', () => {
		const rows = rowsOn('/content', ADMIN, { ...PROJECT, modules: ['content', 'settings'] });
		expect(rows.filter((row) => ['users', 'files', 'insights'].includes(row.group))).toEqual([]);
		expect(ids(rows)).toContain('account:profile');
	});
});

describe('labels', () => {
	it('takes the app\'s words, and keeps the English ones as keywords', () => {
		const rows = buildRows(PROJECT, ADMIN, pageOf('/content'), { ...LABELS, signOut: 'Abmelden', users: 'Benutzerverzeichnis' });
		expect(byId(rows, 'account:sign-out')?.name).toBe('Abmelden');
		expect(byId(rows, 'account:sign-out')?.keywords).toContain('Sign Out');
		expect(byId(rows, 'users')?.keywords).toContain('User Directory');
		expect(byId(rows, 'files')?.keywords).not.toContain('File Library');
	});
});

describe('untrusted names', () => {
	it('keeps a name as text and refuses an icon which is not the name of one', () => {
		const project = {
			...PROJECT,
			collections: [{ ...PROJECT.collections[1]!, name: '<img src=x onerror=alert(1)>', icon: '<b>x</b>' }],
			flows: [flow('f', '<script>', { icon: 'not an icon' })],
			bookmarks: [],
		};

		const rows = rowsOn('/content/articles/1', ADMIN, project);
		expect(byId(rows, 'collection:articles')?.name).toBe('<img src=x onerror=alert(1)>');
		expect(byId(rows, 'collection:articles')?.icon).toBe('database');
		expect(byId(rows, 'flow:f')?.name).toBe('Run <script>');
		expect(byId(rows, 'flow:f')?.icon).toBe('bolt');
	});

	it('does not read a placeholder out of a name', () => {
		const project = { ...PROJECT, collections: [{ ...PROJECT.collections[1]!, name: '{name}', singular: '{collection}' }], bookmarks: [{ id: 1, collection: 'articles', name: '{collection}', icon: null }] };
		const rows = rowsOn('/users', ADMIN, project);
		expect(byId(rows, 'search:articles')?.name).toBe('Search {name}…');
		expect(byId(rows, 'create:articles')?.name).toBe('Create {collection}');
		expect(byId(rows, 'bookmark:1')?.name).toBe('{name}: {collection}');
	});
});

describe('flowsFor', () => {
	it('gives nothing outside a collection, on a new item and on a singleton', () => {
		expect(flowsFor(PROJECT.flows, pageOf('/users'), false)).toEqual([]);
		expect(flowsFor(PROJECT.flows, pageOf('/content/articles/+'), false)).toEqual([]);
		expect(flowsFor(PROJECT.flows, pageOf('/content/articles'), true)).toEqual([]);
		expect(flowsFor(PROJECT.flows, pageOf('/content/articles/12?version=draft'), false)).toEqual([]);
		expect(flowsFor(PROJECT.flows, pageOf('/content/articles/12'), false)).toHaveLength(3);
	});
});

describe('copied', () => {
	const origin = 'https://cms.example.com';

	it('makes the endpoint of the list and of the item', () => {
		expect(copied('api', pageOf('/content/articles?bookmark=3'), origin, '/admin/')).toBe('https://cms.example.com/items/articles');
		expect(copied('api', pageOf('/content/articles/12'), origin, '/admin/')).toBe('https://cms.example.com/items/articles/12');
		expect(copied('api', pageOf('/content/articles/+'), origin, '/admin/')).toBe('https://cms.example.com/items/articles');
		expect(copied('api', pageOf('/content/articles/12'), 'https://example.com', '/cms/admin/')).toBe('https://example.com/cms/items/articles/12');
	});

	it('makes the address of the item in the Data Studio, without its query', () => {
		expect(copied('link', pageOf('/content/articles/12?version=draft'), origin, '/admin/')).toBe('https://cms.example.com/admin/content/articles/12');
		expect(copied('link', pageOf('/content/articles/a%2Fb'), 'https://example.com', '/cms/admin')).toBe('https://example.com/cms/admin/content/articles/a%2Fb');
	});

	it('gives the primary key as it is', () => {
		expect(copied('id', pageOf('/content/articles/12'), origin, '/admin/')).toBe('12');
		expect(copied('id', pageOf('/content/articles/a%2Fb'), origin, '/admin/')).toBe('a/b');
	});

	it('gives nothing where there is nothing to copy', () => {
		expect(copied('link', pageOf('/content/articles'), origin, '/admin/')).toBeNull();
		expect(copied('id', pageOf('/content/articles/+'), origin, '/admin/')).toBeNull();
		expect(copied('api', pageOf('/users'), origin, '/admin/')).toBeNull();
	});
});
