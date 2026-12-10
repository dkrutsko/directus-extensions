import { describe, expect, it } from 'vitest';
import { blank, fitOf, FLOOR, rank, score, scoreOf } from '../src/core/rank';
import { LARGE_ROWS, SWEEP_ROWS } from './helpers';

const names = (rows: { row: { name: string } }[]) => rows.map((entry) => entry.row.name);

describe('score', () => {
	it('is 1 for the same text and 0 for text which does not hold the query in order', () => {
		expect(score('Articles', 'Articles')).toBe(1);
		expect(score('Articles', 'xyz')).toBe(0);
		expect(score('Articles', 'selcitra')).toBe(0);
		expect(score('Art', 'Articles')).toBe(0);
		expect(score('', 'a')).toBe(0);
	});

	it('takes an empty query for a fit of everything', () => {
		expect(score('Articles', '')).toBe(1);
		expect(score('Articles', '   ')).toBe(1);
	});

	it('ignores space around the query and counts a run of spaces as one', () => {
		expect(score('Sign Out', '  sign   out ')).toBe(score('Sign Out', 'sign out'));
	});

	// Each line: the query, the text which has to score higher, the text which has to score lower.
	it.each([
		['a run of characters beats the same characters scattered', 'art', 'Articles', 'A Great Team'],
		['a run beats starts of words', 'file', 'File Library', 'Find It Later, Eve'],
		['the start of the text beats the start of a later word', 'set', 'Settings', 'Project Settings'],
		['the start of a word beats the middle of one', 'lib', 'File Library', 'Calibration'],
		['the start of a word beats a place after punctuation', 'name', 'first name', 'first_name'],
		['after punctuation beats the middle of a word', 'name', 'first_name', 'firstname'],
		['less text after the match is better', 'art', 'Art', 'Articles'],
		['a shorter rest is better than a longer one', 'art', 'Articles', 'Articles of the month'],
		['a skipped character costs a little', 'ac', 'A Cat', 'A Big Cat'],
		['the right case beats the wrong one', 'Art', 'Art', 'art'],
		['letters in order beat two which are the wrong way round', 'sign', 'Sign Out', 'Sing Out'],
	])('%s', (_, query, better, worse) => {
		expect(score(better, query)).toBeGreaterThan(score(worse, query));
		expect(score(worse, query)).toBeGreaterThan(0);
	});

	it('gives the same for a match which differs only in case or accents, nearly', () => {
		expect(score('Café', 'cafe')).toBeGreaterThan(0.99);
		expect(score('ÉCOLE', 'ecole')).toBeGreaterThan(0.99);
		expect(score('cafe', 'CAFÉ')).toBeGreaterThan(0.99);
	});

	it('still matches two neighbouring letters which were swapped, well under a clean match and above the floor', () => {
		const swapped = score('Settings', 'settnigs');
		expect(swapped).toBeGreaterThan(FLOOR);
		expect(swapped).toBeLessThan(0.3);
		expect(score('Settings', 'settings')).toBeGreaterThan(0.99);
	});

	it('does not match two swaps, or letters which are further apart', () => {
		expect(score('Settings', 'estitngs')).toBe(0);
		expect(score('Settings', 'gettinss')).toBe(0);
	});

	it('puts one jump into a word above the floor and two under it', () => {
		expect(score('Bookmarks', 'bmarks')).toBeGreaterThan(FLOOR);
		expect(score('Bookmarks', 'bmrks')).toBeLessThan(FLOOR);
	});

	it('finds the best way to lay the query over the text, not the first', () => {
		// The first "a" is in the middle of a word; the one which starts "Articles" is the better start.
		expect(score('Search Articles', 'art')).toBeGreaterThan(0.8);
	});

	it('takes any sign which is not a letter, a digit, a space or a hyphen for punctuation', () => {
		for (const sign of ['/', '_', '+', '.', '#', '"', '@', '[', '(', '{', '&', ':']) {
			expect(score(`a${sign}bc`, 'bc'), sign).toBeCloseTo(score('a_bc', 'bc'), 10);
		}

		expect(score('a-bc', 'bc')).toBeCloseTo(score('a bc', 'bc'), 10);
	});

	it('copes with long text and with text which is nothing but the same letter', () => {
		expect(score('a'.repeat(5000), 'aaa')).toBeGreaterThan(0);
		expect(score('a'.repeat(5000), 'b')).toBe(0);
		expect(score(`${'x'.repeat(300)}needle`, 'needle')).toBe(0);
	});
});

describe('scoreOf, one word', () => {
	it('takes the best of the name and the keywords, a keyword a little under a name', () => {
		const row = { name: 'Sign Out', keywords: ['log out', 'exit'] };
		expect(scoreOf(row, 'log')).toBeCloseTo(0.95 * 0.99 * 0.999 ** 4, 10);
		expect(scoreOf(row, 'sign')).toBeGreaterThan(0.98);
		expect(scoreOf(row, 'exit')).toBeCloseTo(0.95, 10);
		expect(scoreOf(row, 'zzz')).toBe(0);
		expect(scoreOf({ name: 'Sign Out' }, 'log')).toBe(0);
	});

	it('finds a keyword by its start or the start of one of its words, not by its middle or with a swap', () => {
		expect(scoreOf({ name: 'Insights', keywords: ['charts'] }, 'art')).toBe(0);
		expect(scoreOf({ name: 'Insights', keywords: ['charts'] }, 'cha')).toBeGreaterThan(0.9);
		expect(scoreOf({ name: 'Copy ID', keywords: ['primary key'] }, 'key')).toBeGreaterThan(0.8);
		expect(scoreOf({ name: 'Sign Out', keywords: ['log out'] }, 'lgo')).toBe(0);
	});

	it('puts a name before a keyword which fits as well', () => {
		expect(scoreOf({ name: 'Dark' }, 'dark')).toBeGreaterThan(scoreOf({ name: 'Theme', keywords: ['dark'] }, 'dark'));
	});
});

describe('a query of several words', () => {
	const first = (query: string, count = 1) => names(rank(LARGE_ROWS, query)).slice(0, count);
	const starts = (name: string, letter: string) => name.split(/[^\p{L}\p{N}]+/u).some((word) => word.toLowerCase().startsWith(letter));

	// Each line: the query and the row which has to come first among the 150 of an invented project.
	it.each([
		['sea art', 'Search Articles…'],
		['se ar', 'Search Articles…'],
		['search art', 'Search Articles…'],
		['ord it', 'Order Items'],
		['order i', 'Order Items'],
		['acc pol', 'Access Policies'],
		['access pol', 'Access Policies'],
		['use rol', 'User Roles'],
		['user r', 'User Roles'],
		['con ord it', 'Configure Order Items'],
		['conf ord ite', 'Configure Order Items'],
		['configure blog', 'Configure Blog Posts'],
		['create order item', 'Create Order Item'],
		['create art', 'Create Article'],
		['site set', 'Site Settings'],
		['blog p', 'Blog Posts'],
		['switch theme', 'Switch to dark theme'],
		['sign out', 'Sign Out'],
		['data model', 'Data Model'],
		['file lib', 'File Library'],
		['my prof', 'My Profile'],
		['run pub', 'Run Publish'],
		['copy id', 'Copy ID'],
		['p c', 'Product Categories'],
	])('finds a row by the first letters of its words: "%s"', (query, name) => {
		expect(first(query)).toEqual([name]);
		expect(rank(LARGE_ROWS, query)[0]!.score).toBeGreaterThan(0.9);
	});

	// Each line: the query and the row it has to find first, by a hidden word with a word of the name or another hidden one.
	it.each([
		['new art', 'Create Article'],
		['add article', 'Create Article'],
		['art new', 'Create Article'],
		['new user', 'Create User'],
		['add user', 'Create User'],
		['invite user', 'Create User'],
		['dark mode', 'Switch to dark theme'],
		['dark theme', 'Switch to dark theme'],
		['files media', 'File Library'],
		['media lib', 'File Library'],
		['find art', 'Search Articles…'],
		['log out', 'Sign Out'],
	])('fits the words of a query to the name and the hidden words together: "%s"', (query, name) => {
		expect(first(query)).toEqual([name]);
		expect(rank(LARGE_ROWS, query)[0]!.score).toBeGreaterThan(0.8);
	});

	// Each line: a query of one word, and its first row. The rules for several words leave these alone.
	it.each([
		['art', 'Articles'],
		['set', 'Settings'],
		['user', 'User Roles'],
		['dark', 'Switch to dark theme'],
		['tran', 'Translations'],
		['post', 'Blog Posts'],
		['copy', 'Copy ID'],
		['api', 'Copy API URL'],
		['id', 'Copy ID'],
		['oredrs', 'Orders'],
		['artciles', 'Articles'],
		['new', 'Newsroom'],
		['upload', 'Upload File'],
		['sales', 'Sales Reports'],
		['fl', 'Flows'],
	])('leaves a query of one word as it was: "%s"', (query, name) => {
		expect(first(query)).toEqual([name]);
	});

	describe('the name comes first', () => {
		it('lists a row whose name holds every word before one which needs a hidden word', () => {
			expect(first('copy url', 2)).toEqual(['Copy API URL', 'Copy link to this item']);
			expect(first('data model', 2)[0]).toBe('Data Model');
			expect(first('sea a', 4).every((name) => /^Search A/.test(name))).toBe(true);
			expect(names(rank(LARGE_ROWS, 'sea a'))).not.toContain('Search Files…');
		});

		it('does so whatever the scores, when every word of the query starts a word of the name: a long name against a short one with a hidden word', () => {
			const hidden = { name: 'Copy link', keywords: ['url'] };
			const named = { name: 'Copy the endpoint of the item as a plain URL' };

			// The row with the hidden word scores more, and still comes second.
			expect(scoreOf(hidden, 'copy url')).toBeGreaterThan(scoreOf(named, 'copy url'));
			expect(names(rank([hidden, named], 'copy url'))).toEqual([named.name, hidden.name]);
			expect(fitOf(named, 'copy url').named).toBe(true);
			expect(fitOf(hidden, 'copy url').named).toBe(false);
		});

		it('gives that right only to a name whose words the query starts: letters inside a word leave it to the scores', () => {
			// "log" is inside "Blog": a weak fit of a name, against the exact hidden words of Sign Out.
			const outlines = [{ name: 'Blog Outlines' }, { name: 'Search Blog Outlines…', keywords: ['find'] }, { name: 'Configure Blog Outlines', keywords: ['data model'] }];
			const listed = names(rank([...outlines, ...LARGE_ROWS], 'log out'));

			expect(listed[0]).toBe('Sign Out');
			// The weak fits are still listed, after it.
			expect(listed.slice(1)).toEqual(['Blog Outlines', 'Search Blog Outlines…', 'Configure Blog Outlines']);
			expect(fitOf({ name: 'Blog Outlines' }, 'log out').named).toBe(false);
			expect(fitOf({ name: 'Blog Outlines' }, 'blo out').named).toBe(true);

			// One word from a start and one from the inside is not enough either.
			expect(fitOf({ name: 'Search Partners…' }, 'sea art').named).toBe(false);
			expect(names(rank([{ name: 'Search Partners…' }, { name: 'Find Art', keywords: ['search'] }], 'sea art'))).toEqual(['Find Art', 'Search Partners…']);
		});

		it('takes a hidden word only where the name does not hold the word', () => {
			// "url" is in the name: the hidden "url" is not needed, and the row is one of the first kind.
			expect(fitOf({ name: 'Copy API URL', keywords: ['url', 'endpoint'] }, 'copy url').named).toBe(true);
		});
	});

	describe('short words', () => {
		it('lists for two letters only the rows with a word which starts with each, a handful', () => {
			for (const [query, least, most] of [
				['s a', 2, 6],
				['c a', 4, 12],
				['s r', 2, 10],
				['sea a', 2, 6],
			] as const) {
				const listed = names(rank(LARGE_ROWS, query));
				const [one, two] = query.split(' ') as [string, string];
				expect(listed.length, query).toBeGreaterThanOrEqual(least);
				expect(listed.length, query).toBeLessThanOrEqual(most);
				for (const name of listed) expect(starts(name, one[0]!) && starts(name, two), `${name} for ${query}`).toBe(true);
			}

			expect(LARGE_ROWS.length).toBeGreaterThan(140);
		});

		it('has the row which creates an article among the first three for "c a"', () => {
			expect(first('c a', 3)).toContain('Create Article');
		});

		it('fits a word of one or two letters to the start of a word only, and one of three to its inside, weakly', () => {
			expect(scoreOf({ name: 'Create Page' }, 'c a')).toBe(0);
			expect(scoreOf({ name: 'Search Partners…' }, 'sea ar')).toBe(0);
			expect(scoreOf({ name: 'Search Partners…' }, 'sea pa')).toBeGreaterThan(0.9);
			expect(scoreOf({ name: 'Search Partners…' }, 'sea art')).toBeGreaterThan(FLOOR);
			expect(scoreOf({ name: 'Search Partners…' }, 'sea art')).toBeLessThan(0.25);
			expect(scoreOf({ name: 'Ledger 001' }, 'ledger 1')).toBe(0);
			expect(scoreOf({ name: 'Ledger 100' }, 'ledger 1')).toBeGreaterThan(0.9);
		});

		it('does not reach a hidden word with one letter, and does with two', () => {
			const row = { name: 'Create Page', keywords: ['new', 'add'] };
			expect(scoreOf(row, 'c a')).toBe(0);
			expect(scoreOf(row, 'c ad')).toBeGreaterThan(0.8);
			expect(scoreOf(row, 'ad pa')).toBeGreaterThan(0.8);
			// Not from the inside of a hidden word either.
			expect(scoreOf({ name: 'Insights', keywords: ['charts'] }, 'art insights')).toBe(0);
			expect(scoreOf({ name: 'Insights', keywords: ['charts'] }, 'cha ins')).toBeGreaterThan(0.8);
		});
	});

	describe('a word of the row for each word of the query', () => {
		it('needs every word to fit somewhere', () => {
			const create = { name: 'Create Article', keywords: ['new', 'add'] };
			expect(scoreOf(create, 'new zzz')).toBe(0);
			expect(scoreOf(create, 'new user')).toBe(0);
			expect(scoreOf({ name: 'Switch to dark theme', keywords: ['dark', 'mode'] }, 'dark files')).toBe(0);
			expect(names(rank(LARGE_ROWS, 'new art'))).not.toContain('Create User');
		});

		it('does not use one word of the row for two words of the query', () => {
			expect(scoreOf({ name: 'Search' }, 's s')).toBe(0);
			expect(scoreOf({ name: 'Articles' }, 'art art')).toBe(0);
			expect(scoreOf({ name: 'Sales Summary' }, 's s')).toBeGreaterThan(0.9);
			expect(scoreOf({ name: 'Blogposts' }, 'blog posts')).toBe(0);
		});

		it('does not list letters from inside words for their spaces', () => {
			for (const [query, name] of [
				['ar ic', 'Search Articles…'],
				['ea rt', 'Search Articles…'],
				['rc ic', 'Search Articles…'],
				['rd te', 'Order Items'],
				['on rd em', 'Configure Order Items'],
			] as const) {
				expect(scoreOf({ name }, query), `${query} in ${name}`).toBe(0);
			}
		});

		it('ranks the order which was typed above another order', () => {
			const row = { name: 'Sign Out' };
			expect(scoreOf(row, 'out sign')).toBeGreaterThan(0.7);
			expect(scoreOf(row, 'sign out')).toBeGreaterThan(scoreOf(row, 'out sign'));
			expect(names(rank([{ name: 'Out Sign' }, { name: 'Sign Out' }], 'sign out'))).toEqual(['Sign Out', 'Out Sign']);
		});

		it('ranks a row with fewer words left over above one with more', () => {
			expect(first('order i', 2)).toEqual(['Order Items', 'Search Order Items…']);
			expect(scoreOf({ name: 'Order Items' }, 'ord it')).toBeGreaterThan(scoreOf({ name: 'Configure Order Items' }, 'ord it'));
		});

		it('keeps the order of the navigation for rows which hold the words equally', () => {
			expect(names(rank(LARGE_ROWS, 'sea a'))).toEqual(['Search Articles…', 'Search Authors…', 'Search Addresses…', 'Search Assets…']);
		});

		it('takes a sign between two words of a name for the end of a word', () => {
			expect(scoreOf({ name: 'sandbox-command-palette-archive' }, 'sandbox arch')).toBeGreaterThan(0.8);
			expect(scoreOf({ name: 'Articles: Drafts' }, 'articles drafts')).toBeGreaterThan(0.9);
			expect(scoreOf({ name: 'first_name' }, 'first name')).toBeGreaterThan(0.9);
		});

		it('puts words typed by their starts well above letters scattered inside one word', () => {
			expect(scoreOf({ name: 'Search Articles…' }, 'sea art')).toBeGreaterThan(4 * score('Smart Parts', 'art'));
		});
	});
});

describe('rank', () => {
	const rows = [{ name: 'Authors' }, { name: 'Articles' }, { name: 'Create Article' }, { name: 'Search Articles…' }, { name: 'Smart Parts' }, { name: 'File Library' }];

	it('lists what fits, the best first', () => {
		expect(names(rank(rows, 'art'))).toEqual(['Articles', 'Create Article', 'Search Articles…', 'Smart Parts']);
	});

	it('keeps the order of rows which fit equally well', () => {
		const twins = [{ name: 'Notes', id: 1 }, { name: 'Other' }, { name: 'Notes', id: 2 }, { name: 'Notes', id: 3 }];
		expect(rank(twins, 'not').map((entry) => (entry.row as { id?: number }).id)).toEqual([1, 2, 3]);
	});

	it('drops rows at or under the floor', () => {
		expect(rank([{ name: 'Bookmarks' }], 'bmrks')).toEqual([]);
		expect(rank(rows, 'zzzz')).toEqual([]);
	});

	it('keeps every row in its order for an empty query', () => {
		expect(names(rank(rows, ''))).toEqual(rows.map((row) => row.name));
	});

	it('finds a row by a keyword', () => {
		expect(names(rank([{ name: 'Sign Out', keywords: ['log out'] }, { name: 'Catalogue' }], 'log out'))).toEqual(['Sign Out']);
	});

	it('ranks six hundred rows in a few milliseconds, also for a query of several words', () => {
		const many = Array.from({ length: 600 }, (_, index) => ({ name: `Search Collection number ${index}…`, keywords: ['find', 'new', 'add'] }));
		const start = performance.now();
		for (const query of ['c', 'co', 'col', 'coll', 'colle', 'number 5', 'find col num', 'sea col 12']) rank(many, query);
		expect((performance.now() - start) / 8).toBeLessThan(50);
	});
});

describe('a name which holds signs', () => {
	const first = (query: string) => rank(SWEEP_ROWS, query)[0]?.row.name;
	/** A name as someone types it who leaves its signs out: "Editor's picks" is "Editors picks", "Sales (EU)" is "Sales EU". */
	const bare = (name: string) =>
		name
			.replace(/[^\p{L}\p{N}\s]/gu, '')
			.replace(/\s+/g, ' ')
			.trim();

	it('has in its project a name with each of the usual signs', () => {
		const all = SWEEP_ROWS.map((row) => row.name).join('\n');
		for (const sign of [':', "'", '-', '&', '.', '(', ')', '…']) expect(all, sign).toContain(sign);

		for (const name of ['Articles: Drafts', "Editor's picks", 'Check-in logs', 'Q&A entries', 'v2.0 release', 'Sales (EU)', 'R&D projects', 'Year-end reports', 'Search Articles…']) {
			expect(SWEEP_ROWS.some((row) => row.name === name), name).toBe(true);
		}

		expect(SWEEP_ROWS.length).toBeGreaterThan(170);
	});

	// The sweep: whatever a row is called, typing its name finds it, at the top.
	it('lists every row of the project first for its own name: typed exactly, in lower case, and without its signs', () => {
		const missed: string[] = [];

		for (const { name } of SWEEP_ROWS) {
			for (const typed of [name, name.toLowerCase(), bare(name), bare(name).toLowerCase()]) {
				const found = first(typed);
				if (found !== name) missed.push(`"${typed}" lists ${found === undefined ? 'nothing' : `"${found}"`} first, not "${name}"`);
			}
		}

		expect(missed).toEqual([]);
	});

	it('does the same for the rows of the project without such names', () => {
		const missed = LARGE_ROWS.flatMap(({ name }) => [name, name.toLowerCase(), bare(name)].filter((typed) => rank(LARGE_ROWS, typed)[0]?.row.name !== name));
		expect(missed).toEqual([]);
	});

	// Each line of the tables below: a query, and the name of the row which has to be first among these.
	const ROWS = [
		'Articles: Drafts',
		"Editor's Picks",
		'Check-in Logs',
		'Year-end Reports',
		'Q&A Entries',
		'R&D Projects',
		'v2.0 Release Notes',
		'Sales (EU)',
		'Search Articles…',
		'Rv Notes: Open notes',
		'Search Rv Notes…',
		'Rv Notes',
		'Articles',
		'Sales Reports',
	].map((name) => ({ name }));

	it.each([
		['articles: drafts', 'Articles: Drafts'],
		["editor's picks", "Editor's Picks"],
		['editors picks', "Editor's Picks"],
		['check-in logs', 'Check-in Logs'],
		['year-end reports', 'Year-end Reports'],
		['q&a entries', 'Q&A Entries'],
		['r&d projects', 'R&D Projects'],
		['v2.0 release', 'v2.0 Release Notes'],
		['sales (eu)', 'Sales (EU)'],
		['search articles…', 'Search Articles…'],
		['rv notes: open notes', 'Rv Notes: Open notes'],
		['rv notes:', 'Rv Notes'],
		['search rv notes…', 'Search Rv Notes…'],
		['articles drafts', 'Articles: Drafts'],
		['check in logs', 'Check-in Logs'],
		['checkin logs', 'Check-in Logs'],
		['sales eu', 'Sales (EU)'],
		['editor picks', "Editor's Picks"],
		['qa entries', 'Q&A Entries'],
		['rd projects', 'R&D Projects'],
		['v20 release', 'v2.0 Release Notes'],
		['yearend reports', 'Year-end Reports'],
		['open notes', 'Rv Notes: Open notes'],
		['rv notes open', 'Rv Notes: Open notes'],
	])('finds a row by its name as it is drawn, and without its signs: "%s"', (query, name) => {
		const ranked = rank(ROWS, query);
		expect(ranked[0]?.row.name).toBe(name);
		expect(ranked[0]!.score).toBeGreaterThan(0.9);
	});

	it.each([
		['check-in', 'Check-in Logs'],
		['q&a', 'Q&A Entries'],
		['v2.0', 'v2.0 Release Notes'],
		['articles:', 'Articles'],
		["editor's", "Editor's Picks"],
		['(eu)', 'Sales (EU)'],
		['r&d', 'R&D Projects'],
	])('still finds a row by one word with a sign in it, typed alone: "%s"', (query, name) => {
		expect(rank(ROWS, query)[0]?.row.name).toBe(name);
	});

	it('never looks for a sign itself: it only ends a word', () => {
		expect(scoreOf({ name: 'Articles Drafts' }, 'articles: drafts')).toBeGreaterThan(0.99);
		expect(scoreOf({ name: 'Articles Drafts' }, '(articles) — "drafts"!')).toBeGreaterThan(0.99);
		expect(scoreOf({ name: 'Sign Out' }, 'sign-out')).toBeGreaterThan(0.99);
		expect(scoreOf({ name: 'Order Items' }, 'order_items')).toBeGreaterThan(0.99);
	});

	it('finds a name which is written without the sign that was typed', () => {
		const rows = [{ name: 'Checkin Logs' }, { name: 'Email Templates' }, { name: 'Check Lists' }, { name: 'Mail Rooms' }];
		expect(names(rank(rows, 'check-in logs'))).toEqual(['Checkin Logs']);
		expect(names(rank(rows, 'e-mail templates'))).toEqual(['Email Templates']);
		expect(names(rank(rows, 'e-mail'))[0]).toBe('Email Templates');
		// The words as typed still count where the name has them apart.
		expect(names(rank([{ name: 'E Mail' }, { name: 'Email' }, { name: 'Mail' }], 'e-mail')).sort()).toEqual(['E Mail', 'Email']);
		expect(scoreOf({ name: 'E Mail' }, 'e-mail')).toBeGreaterThan(0.99);
	});

	it('takes a query of nothing but signs and spaces for an empty one', () => {
		for (const query of ['…', ':', ' - ', '()', "' &", '  ']) {
			expect(names(rank(ROWS, query)), query).toEqual(ROWS.map((row) => row.name));
			expect(blank(query), query).toBe(true);
		}

		expect(blank('a')).toBe(false);
		expect(blank(': a')).toBe(false);
		expect(blank('')).toBe(true);
	});

	it('lays a word of the query on words of the name which only a sign holds apart, and on no others', () => {
		expect(scoreOf({ name: 'Check-in Logs' }, 'checkin lo')).toBeGreaterThan(0.9);
		expect(scoreOf({ name: "Editor's Picks" }, 'editors pi')).toBeGreaterThan(0.9);
		// A space is no sign: two words of a name are two words.
		expect(scoreOf({ name: 'Check in Logs' }, 'checkin lo')).toBe(0);
		expect(scoreOf({ name: 'File Library' }, 'filelibrary now')).toBe(0);
		// Such a run is used once, like a word.
		expect(scoreOf({ name: 'Check-in' }, 'checkin in')).toBe(0);
		expect(scoreOf({ name: 'Check-in Inbox' }, 'checkin in')).toBeGreaterThan(0.9);
	});

	it('takes an accent which is written apart from its letter for a part of the word', () => {
		// "Café" with the accent as a mark of its own, as some systems store it.
		const name = 'Cafe\u0301 menus';
		expect(scoreOf({ name }, 'cafe menus')).toBeGreaterThan(0.98);
		expect(scoreOf({ name }, 'café men')).toBeGreaterThan(0.9);
		expect(rank([{ name: 'Menus' }, { name }], name)[0]!.row.name).toBe(name);
	});

	it('counts the words of such a run which the query does not reach as words which were not typed', () => {
		// Four names which start alike, each one run of words. The shorter the rest, the better, whatever their order.
		const flows = ['archive', 'ping', 'broken', 'stamp'].map((end) => ({ name: `Run sandbox-command-palette-${end}` }));
		expect(names(rank(flows, 'run sandbox')).map((name) => name.split('-').pop())).toEqual(['ping', 'stamp', 'broken', 'archive']);
		expect(names(rank([...flows].reverse(), 'run sandbox')).map((name) => name.split('-').pop())).toEqual(['ping', 'stamp', 'broken', 'archive']);
		expect(scoreOf(flows[1]!, 'run sandbox')).toBeLessThan(0.95);
		expect(scoreOf(flows[1]!, 'run sandbox-command-palette-ping')).toBeGreaterThan(0.99);
		expect(scoreOf(flows[1]!, 'run sandboxcommand')).toBeGreaterThan(scoreOf(flows[1]!, 'run sandbox'));
	});

	it('keeps the first right of a name whose words the query starts, with signs in either', () => {
		const hidden = { name: 'Copy link', keywords: ['url'] };
		const named = { name: 'Copy: the item’s (plain) end-point URL' };
		expect(names(rank([hidden, named], 'copy url'))).toEqual([named.name, hidden.name]);
		expect(names(rank([hidden, named], 'copy: url…'))).toEqual([named.name, hidden.name]);
		expect(fitOf(named, 'copy endpoint').named).toBe(true);
	});
});
