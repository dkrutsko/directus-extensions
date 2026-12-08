// Browser tests of the field against a server which limits the rows of one request (see ../../../sandbox/README.md).
// The sandbox sets no such limit, so these are skipped in a run of the suite. To run them, start it with one, and
// with a data folder of its own:
//
//   QUERY_LIMIT_MAX=25 SANDBOX_PORT=8156 SANDBOX_DATA=/some/new/folder npm run sandbox
//   SANDBOX_PORT=8156 SANDBOX_DATA=/some/new/folder npm run sandbox:test -- json-relations-limit
//
// With the limit set, a request for "all" rows is cut to that many without a word
// (api/src/utils/sanitize-query.ts:28-39 in Directus 11.17.4), which is what the field has to work around.
import { expect, openItem, test } from '../../../sandbox/support/fixtures.ts';
import {
	choose,
	DUTIES,
	fieldOf,
	GUESTS,
	MAIN,
	makeItem,
	makeWorld,
	offered,
	PEOPLE,
	person,
	pick,
	pickOne,
	ROSTER,
	rowsOf,
	TEAMS,
} from './json-relations-support.ts';

const LIMIT = 25;

test.beforeEach(async ({ api }) => {
	const most = (await api.get('/server/info')).queryLimit?.max;
	test.skip(most !== LIMIT, `the server is not started with QUERY_LIMIT_MAX=${LIMIT}`);

	await makeWorld(api);
});

/** Makes so many people, one by one: what is made together comes back as one answer, which the limit cuts too. */
async function makeHands(api: Parameters<typeof makeWorld>[0], count: number, team: number | null = null): Promise<string[]> {
	const keys: string[] = [];

	for (let n = 1; n <= count; n++) {
		const made = await api.post<{ id: number }>(`/items/${PEOPLE}`, { name: `Hand ${String(n).padStart(2, '0')}`, team });
		keys.push(String(made.id));
	}

	return keys;
}

test('picking through: the rows of a field are asked for page by page, and all of them are offered', async ({ page, api }) => {
	const crew = await api.post<{ id: number }>(`/items/${TEAMS}`, { name: 'Crew' });
	const hands = await makeHands(api, 60, crew.id);
	const watch = await api.post<{ id: number }>(`/items/${DUTIES}`, { name: 'Watch' });

	for (const hand of hands.slice(0, 30)) await api.post(`/items/${GUESTS}`, { team: crew.id, person: Number(hand) });

	// The roster holds duties between the people: the rows of another collection are no rows of a page of this one.
	for (const [at, hand] of hands.slice(0, 30).entries()) {
		await api.post(`/items/${ROSTER}`, { team: crew.id, collection: PEOPLE, item: hand });
		if (at % 2 === 0) await api.post(`/items/${ROSTER}`, { team: crew.id, collection: DUTIES, item: String(watch.id) });
	}

	const id = await makeItem(api, {});
	const urls: string[] = [];
	page.on('request', (request) => urls.push(decodeURIComponent(request.url())));

	await openItem(page, MAIN, id);

	// The field of the main collection, the way to choose in its menu, the field of the team, and how many it lists.
	const cases: [field: string, way: string | null, listed: string, count: number][] = [
		['members', null, 'members', 60],
		['links', 'Sandbox JSON Relations Teams › Guests', 'guests', 30],
		['roster', 'Sandbox JSON Relations Teams › Roster \\(Sandbox JSON Relations People\\)', 'roster', 30],
	];

	for (const [key, way, listed, count] of cases) {
		urls.length = 0;
		const field = fieldOf(page, key);

		await field.locator('.jr-add').click();
		if (way) await choose(page, way);
		await pickOne(page, 'Crew');

		// The team is asked for the rows of its field in pages of the limit, until one is not full.
		const offsets = () =>
			urls
				.filter((url) => url.includes(`/items/${TEAMS}/${crew.id}?`) && url.includes(`deep[${listed}][_limit]=${LIMIT}`))
				.map((url) => Number(/deep\[\w+\]\[_offset\]=(\d+)/.exec(url)?.[1]));

		await expect.poll(offsets).toEqual(Array.from({ length: Math.floor(count / LIMIT) + 1 }, (_, at) => at * LIMIT));
		await expect(offered(page).filter({ hasText: 'Hand 02' })).toHaveCount(1);

		// The picker is limited to every one of them, and not to those of the first page.
		const most = Math.max(...urls.filter((url) => url.includes(`/items/${PEOPLE}?`)).map((url) => url.split('[_in]').length - 1));
		expect(most).toBe(count);

		await pick(page, 'Hand 02');
		await expect(rowsOf(field).filter({ hasText: 'Hand 02' })).toHaveCount(1);
	}
});

test('labels: a page with more entries than the limit still draws every one', async ({ page, api }) => {
	await api.post(`/fields/${MAIN}`, {
		field: 'many',
		type: 'json',
		schema: {},
		meta: { interface: 'list-json-relations', special: ['cast-json'], options: { collections: [{ collection: PEOPLE }], limit: 100 } },
	});

	const hands = await makeHands(api, 60);
	const id = await makeItem(api, { many: hands.map((hand) => person(hand)) });

	await openItem(page, MAIN, id);
	const rows = rowsOf(fieldOf(page, 'many'));

	// Asked for together, sixty keys would come back as twenty-five items, and the rest would read as not there.
	await expect(rows).toHaveCount(60);
	await expect(rows.filter({ hasText: /Hand \d\d/ })).toHaveCount(60);
	await expect(rows.locator('.jr-unavailable')).toHaveCount(0);
});
