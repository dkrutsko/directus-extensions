import { describe, expect, it } from 'vitest';
import { countText, drawn, firstOf, GROUP_GAP, HEADING_HEIGHT, kept, layout, moved, rootSections, ROW_HEIGHT, spanOf, type Section } from '../src/core/list';
import type { GroupId } from '../src/core/rows';
import { only, rowsOn } from './helpers';

const TITLES: Record<GroupId, string> = {
	context: 'Context',
	recent: 'Recent',
	collections: 'Collections',
	bookmarks: 'Bookmarks',
	users: 'Users',
	files: 'Files',
	insights: 'Insights',
	settings: 'Settings',
	account: 'Account',
};

const root = (address: string, query = '', recent: string[] = [], rights = undefined as Parameters<typeof rowsOn>[1]) => rootSections(rowsOn(address, rights), recent, query, TITLES);
const shape = (sections: Section[]) => sections.map((section) => [section.id, section.rows.map((row) => row.key)]);
const section = (id: string, ...keys: string[]): Section => ({ id, title: id, rows: keys.map((key) => ({ key })) });

describe('the root list while nothing is typed', () => {
	it('has Context first, then Recent, then the rows which go somewhere, group by group', () => {
		expect(shape(root('/content/articles/12', '', ['users', 'create:articles']))).toEqual([
			['context', ['context:copy-api', 'context:copy-link', 'context:copy-id', 'flow:f-item', 'flow:f-both', 'flow:f-unset']],
			['recent', ['recent/users', 'recent/create:articles']],
			['collections', ['collection:articles', 'collection:authors', 'collection:homepage']],
			['bookmarks', ['bookmark:3', 'bookmark:4']],
			['users', ['users']],
			['files', ['files']],
			['insights', ['insights', 'dashboard:d1']],
			['settings', ['settings:/settings/data-model', 'settings:/settings/project']],
			['account', ['account:profile', 'account:theme', 'account:sign-out']],
		]);
	});

	it('draws no group without rows, and names each group', () => {
		const sections = root('/content', '', [], only('articles.read'));
		expect(shape(sections)).toEqual([
			['collections', ['collection:articles']],
			['bookmarks', ['bookmark:3']],
			['account', ['account:profile', 'account:sign-out']],
		]);
		expect(sections.map((entry) => entry.title)).toEqual(['Collections', 'Bookmarks', 'Account']);
	});

	it('shows five recent commands at most, newest first', () => {
		const recent = ['users', 'files', 'insights', 'account:profile', 'account:sign-out', 'collection:authors'];
		expect(shape(root('/content', '', recent))[0]).toEqual(['recent', ['recent/users', 'recent/files', 'recent/insights', 'recent/account:profile', 'recent/account:sign-out']]);
	});

	it('leaves out a recent command which this user or this page does not have, and one of Context', () => {
		const recent = ['collection:authors', 'configure:articles', 'gone', 'context:copy-id', 'collection:articles'];
		expect(shape(root('/content/articles', '', recent, only('articles.read', 'authors.read')))[1]).toEqual(['recent', ['recent/collection:authors']]);
	});

	it('gives a recent row the row it stands for', () => {
		const [recent] = root('/content', '', ['search:articles']);
		expect(recent?.rows[0]?.row.action).toEqual({ type: 'search', collection: 'articles' });
	});
});

describe('the root list for a query', () => {
	it('puts the group with the best row first, and the best row first in it', () => {
		const sections = root('/users', 'art');
		expect(sections[0]?.id).toBe('collections');
		expect(sections[0]?.rows.map((row) => row.key)).toEqual(['collection:articles', 'create:articles', 'search:articles', 'configure:articles']);
		expect(sections[1]?.id).toBe('bookmarks');
	});

	it('hides Recent', () => {
		expect(root('/users', 'art', ['collection:articles']).map((entry) => entry.id)).not.toContain('recent');
	});

	it('ranks Context like any other group', () => {
		const sections = root('/content/articles/12', 'sign out');
		expect(sections[0]?.id).toBe('account');
		expect(root('/content/articles/12', 'copy')[0]?.id).toBe('context');
	});

	it('finds a row by a hidden keyword, and the rows which are not listed otherwise', () => {
		expect(shape(root('/content', 'log out'))).toEqual([['account', ['account:sign-out']]]);
		expect(root('/content', 'upload')[0]?.rows[0]?.key).toBe('files:upload');
	});

	it('is empty when nothing fits', () => {
		expect(root('/content', 'zzzz')).toEqual([]);
	});

	it('takes a query of spaces, or of nothing but signs, for none', () => {
		expect(shape(root('/content', '  '))).toEqual(shape(root('/content')));
		expect(shape(root('/content', '…'))).toEqual(shape(root('/content')));
		expect(shape(root('/content', ' : - '))).toEqual(shape(root('/content')));
	});

	it('finds a row by its name as it is drawn, signs included', () => {
		expect(root('/content', 'articles: unpublished')[0]?.rows[0]?.key).toBe('bookmark:3');
		expect(root('/content', 'Search Articles…')[0]?.rows[0]?.key).toBe('search:articles');
	});
});

describe('layout', () => {
	const sections = [section('a', 'a1', 'a2'), { ...section('b', 'b1'), note: 'The search failed' }, { ...section('c'), note: 'Nothing found' }];
	const { placed, height, count } = layout(sections);

	it('stacks headings, rows and notes, with a gap between groups', () => {
		expect(placed.map((group) => [group.top, group.rows.map((row) => row.top), group.note])).toEqual([
			[0, [HEADING_HEIGHT, HEADING_HEIGHT + ROW_HEIGHT], null],
			[104 + GROUP_GAP, [104 + GROUP_GAP + HEADING_HEIGHT], 104 + GROUP_GAP + HEADING_HEIGHT + ROW_HEIGHT],
			[216 + GROUP_GAP, [], 216 + GROUP_GAP + HEADING_HEIGHT],
		]);
		expect(height).toBe(216 + GROUP_GAP + HEADING_HEIGHT + ROW_HEIGHT);
	});

	it('counts the rows over all groups, from 1', () => {
		expect(count).toBe(3);
		expect(placed.flatMap((group) => group.rows.map((row) => row.position))).toEqual([1, 2, 3]);
	});

	it('is empty for no groups', () => {
		expect(layout([])).toEqual({ placed: [], height: 0, count: 0 });
	});

	it('finds where a row starts and ends, the first of a group with its heading', () => {
		expect(spanOf(placed, 'a1')).toEqual({ top: 0, bottom: HEADING_HEIGHT + ROW_HEIGHT });
		expect(spanOf(placed, 'a2')).toEqual({ top: HEADING_HEIGHT + ROW_HEIGHT, bottom: HEADING_HEIGHT + 2 * ROW_HEIGHT });
		expect(spanOf(placed, 'b1')).toEqual({ top: 104 + GROUP_GAP, bottom: 104 + GROUP_GAP + HEADING_HEIGHT + ROW_HEIGHT });
		expect(spanOf(placed, 'nothing')).toBeNull();
		expect(spanOf(placed, null)).toBeNull();
	});
});

describe('drawn', () => {
	const many = [section('a', ...Array.from({ length: 300 }, (_, index) => `a${index}`)), section('b', ...Array.from({ length: 300 }, (_, index) => `b${index}`))];
	const { placed, height } = layout(many);
	const keys = (from: number, to: number) => drawn(placed, from, to).flatMap((group) => group.rows.map((row) => row.entry.key));

	it('draws only the rows inside the window', () => {
		expect(keys(0, 180)).toEqual(['a0', 'a1', 'a2', 'a3', 'a4']);
		expect(keys(HEADING_HEIGHT + 10 * ROW_HEIGHT, HEADING_HEIGHT + 12 * ROW_HEIGHT)).toEqual(['a10', 'a11']);
	});

	it('draws a row which is cut by an edge of the window', () => {
		expect(keys(HEADING_HEIGHT + ROW_HEIGHT - 1, HEADING_HEIGHT + 2 * ROW_HEIGHT + 1)).toEqual(['a0', 'a1', 'a2']);
	});

	it('draws a group with its heading as soon as one of its lines is inside, and no other group', () => {
		const middle = drawn(placed, 5000, 5400);
		expect(middle.map((group) => group.section.id)).toEqual(['a']);
		expect(middle[0]?.top).toBe(0);

		const seam = drawn(placed, HEADING_HEIGHT + 299 * ROW_HEIGHT, HEADING_HEIGHT + 300 * ROW_HEIGHT + GROUP_GAP + HEADING_HEIGHT + 1);
		expect(seam.map((group) => [group.section.id, group.rows.map((row) => row.entry.key)])).toEqual([
			['a', ['a299']],
			['b', ['b0']],
		]);
	});

	it('never draws more than fits the window, however long the list', () => {
		for (let from = 0; from < height; from += 997) expect(keys(from, from + 600).length).toBeLessThanOrEqual(18);
		expect(keys(height - 2 * ROW_HEIGHT, height + 500)).toEqual(['b298', 'b299']);
		expect(drawn(placed, height + 1, height + 500)).toEqual([]);
	});

	it('draws a group which has only a note', () => {
		const { placed: lone } = layout([{ ...section('c'), note: 'Nothing found' }]);
		expect(drawn(lone, 0, 400).map((group) => [group.section.id, group.note])).toEqual([['c', HEADING_HEIGHT]]);
	});
});

describe('moved', () => {
	const sections = [section('a', 'a1', 'a2'), section('empty'), section('b', 'b1'), section('c', 'c1', 'c2', 'c3')];

	it.each([
		['down goes to the next row', 'a1', 'down', 'a2'],
		['down crosses into the next group', 'a2', 'down', 'b1'],
		['down wraps from the last row to the first', 'c3', 'down', 'a1'],
		['up goes to the row before', 'a2', 'up', 'a1'],
		['up crosses into the group before', 'b1', 'up', 'a2'],
		['up wraps from the first row to the last', 'a1', 'up', 'c3'],
		['the next group gives its first row', 'a1', 'nextGroup', 'b1'],
		['the next group from the middle of one', 'c1', 'nextGroup', 'a1'],
		['the next group wraps', 'c3', 'nextGroup', 'a1'],
		['the group before gives its first row', 'c3', 'previousGroup', 'b1'],
		['the group before wraps', 'a2', 'previousGroup', 'c1'],
	] as const)('%s', (_, from, move, to) => {
		expect(moved(sections, from, move)).toBe(to);
	});

	it('starts at an end when nothing is highlighted, or a row which is gone', () => {
		expect(moved(sections, null, 'down')).toBe('a1');
		expect(moved(sections, null, 'nextGroup')).toBe('a1');
		expect(moved(sections, null, 'up')).toBe('c3');
		expect(moved(sections, 'gone', 'up')).toBe('c3');
		expect(moved(sections, null, 'previousGroup')).toBe('c1');
	});

	it('stays on the only row', () => {
		const one = [section('a', 'a1')];
		for (const move of ['down', 'up', 'nextGroup', 'previousGroup'] as const) expect(moved(one, 'a1', move)).toBe('a1');
	});

	it('gives nothing for a list without rows', () => {
		expect(moved([], null, 'down')).toBeNull();
		expect(moved([{ ...section('a'), note: 'Nothing found' }], 'x', 'up')).toBeNull();
	});
});

describe('kept', () => {
	const before = [section('commands', 'c1', 'c2')];

	it('stays on its row when rows arrive after it, before it, or around it', () => {
		expect(kept([...before, section('items', 'i1', 'i2')], 'c2')).toBe('c2');
		expect(kept([section('items', 'i1'), ...before], 'c1')).toBe('c1');
	});

	it('goes to the first row when its row is gone, or nothing was highlighted', () => {
		expect(kept([section('items', 'i1', 'i2')], 'c2')).toBe('i1');
		expect(kept([section('empty'), section('items', 'i1')], null)).toBe('i1');
	});

	it('is nothing for a list without rows', () => {
		expect(kept([], 'c1')).toBeNull();
		expect(firstOf([section('empty')])).toBeNull();
	});

	it('starts at the first row', () => {
		expect(firstOf(before)).toBe('c1');
	});
});

describe('countText', () => {
	it('counts in words', () => {
		expect(countText(0)).toBe('No results');
		expect(countText(1)).toBe('1 result');
		expect(countText(12)).toBe('12 results');
	});
});
