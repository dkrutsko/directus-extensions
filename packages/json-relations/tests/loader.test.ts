import { describe, expect, test } from 'vitest';
import { BATCH, createLoader, type Item, LIFETIME } from '../src/shared/loader';

/** A loader over a few people and teams, with a timer and a clock the test holds, and a record of every request. */
function setUp(settings: { batch?: number; fail?: (collection: string) => boolean } = {}) {
	const data: Record<string, Item[]> = {
		people: [
			{ id: 1, name: 'Ada', job: 'Pilot' },
			{ id: 2, name: 'Bram', job: 'Cook' },
			{ id: 3, name: 'Cleo', job: 'Scout' },
		],
		teams: [{ id: 'a', name: 'Harbour' }],
	};

	const requests: { collection: string; keys: string[]; fields: string[] }[] = [];
	const flushes: (() => void)[] = [];
	let time = 0;

	const loader = createLoader({
		async fetch(collection, keys, fields) {
			requests.push({ collection, keys, fields });
			if (settings.fail?.(collection)) throw new Error('403');
			return (data[collection] ?? []).filter((item) => keys.includes(String(item['id'])));
		},
		keyOf: (_, item) => (item['id'] === undefined ? null : String(item['id'])),
		schedule: (flush) => void flushes.push(flush),
		now: () => time,
		...(settings.batch ? { batch: settings.batch } : {}),
	});

	return {
		loader,
		requests,
		data,
		/** Runs what the loader scheduled, as its timer would. */
		tick() {
			for (const flush of flushes.splice(0)) flush();
		},
		scheduled: () => flushes.length,
		wait(milliseconds: number) {
			time += milliseconds;
		},
	};
}

describe('asking together', () => {
	test('what a page of rows asks for becomes one request for each collection', async () => {
		const { loader, requests, tick, scheduled } = setUp();

		// Three rows of a table: each asks for its own labels.
		const rows = [
			[loader.load('people', '1', ['id', 'name']), loader.load('teams', 'a', ['id', 'name'])],
			[loader.load('people', '2', ['id', 'name'])],
			[loader.load('people', '1', ['id', 'name']), loader.load('people', '3', ['id', 'name'])],
		];

		expect(requests).toEqual([]);
		expect(scheduled()).toBe(1);

		tick();
		const items = await Promise.all(rows.flat());

		expect(requests).toEqual([
			{ collection: 'people', keys: ['1', '2', '3'], fields: ['id', 'name'] },
			{ collection: 'teams', keys: ['a'], fields: ['id', 'name'] },
		]);

		expect(items.map((item) => item?.['name'])).toEqual(['Ada', 'Harbour', 'Bram', 'Ada', 'Cleo']);
	});

	test('never one request for each row', async () => {
		const { loader, requests, tick } = setUp();

		const loads = Array.from({ length: 50 }, (_, row) => loader.load('people', String((row % 3) + 1), ['id', 'name']));
		tick();
		await Promise.all(loads);

		expect(requests).toHaveLength(1);
	});

	test('the fields of everything asked for are asked for together', async () => {
		const { loader, requests, tick } = setUp();

		const loads = [loader.load('people', '1', ['id', 'name']), loader.load('people', '2', ['id', 'job'])];
		tick();
		await Promise.all(loads);

		expect(requests).toEqual([{ collection: 'people', keys: ['1', '2'], fields: ['id', 'name', 'job'] }]);
	});

	test('more keys than fit into one request are asked for in several', async () => {
		const { loader, requests, tick } = setUp({ batch: 2 });

		const loads = ['1', '2', '3'].map((key) => loader.load('people', key, ['id']));
		tick();
		const items = await Promise.all(loads);

		expect(requests.map((request) => request.keys)).toEqual([['1', '2'], ['3']]);
		expect(items.map((item) => item?.['id'])).toEqual([1, 2, 3]);
		expect(BATCH).toBe(100);
	});

	test('what is asked for after the request went out waits for the next one', async () => {
		const { loader, requests, tick } = setUp();

		const first = loader.load('people', '1', ['id']);
		tick();
		const second = loader.load('people', '2', ['id']);
		tick();
		await Promise.all([first, second]);

		expect(requests.map((request) => request.keys)).toEqual([['1'], ['2']]);
	});
});

describe('remembering', () => {
	test('an item which was loaded is not asked for again', async () => {
		const { loader, requests, tick, scheduled } = setUp();

		const first = loader.load('people', '1', ['id', 'name']);
		tick();
		await first;

		expect(await loader.load('people', '1', ['id', 'name'])).toMatchObject({ name: 'Ada' });
		expect(await loader.load('people', '1', ['id'])).toMatchObject({ name: 'Ada' });
		expect(scheduled()).toBe(0);
		expect(requests).toHaveLength(1);
	});

	test('it is asked for again when a field is needed which was not loaded, and then with every field', async () => {
		const { loader, requests, tick } = setUp();

		const first = loader.load('people', '1', ['id', 'name']);
		tick();
		await first;

		const second = loader.load('people', '1', ['id', 'job']);
		tick();
		await second;

		expect(requests[1]).toEqual({ collection: 'people', keys: ['1'], fields: ['id', 'name', 'job'] });

		// Both templates are served from what is held now: neither asks again.
		expect(loader.peek('people', '1', ['id', 'name'])).toBeTruthy();
		expect(loader.peek('people', '1', ['id', 'job'])).toBeTruthy();
	});

	test('an answer is good for a while, and then asked for again', async () => {
		const { loader, requests, tick, wait } = setUp();

		const first = loader.load('people', '1', ['id']);
		tick();
		await first;

		wait(LIFETIME);
		expect(loader.peek('people', '1', ['id'])).toBeTruthy();

		wait(1);
		expect(loader.peek('people', '1', ['id'])).toBeUndefined();

		const again = loader.load('people', '1', ['id']);
		tick();
		await again;
		expect(requests).toHaveLength(2);
	});

	test('what the field changed is forgotten at once: one item, or a collection', async () => {
		const { loader, data, tick } = setUp();

		const loads = [loader.load('people', '1', ['id', 'name']), loader.load('people', '2', ['id', 'name'])];
		tick();
		await Promise.all(loads);

		data['people']![0]!['name'] = 'Ada Lindqvist';
		loader.forget('people', '1');

		expect(loader.peek('people', '1', ['id', 'name'])).toBeUndefined();
		expect(loader.peek('people', '2', ['id', 'name'])).toBeTruthy();

		const again = loader.load('people', '1', ['id', 'name']);
		tick();
		expect(await again).toMatchObject({ name: 'Ada Lindqvist' });

		loader.forget('people');
		expect(loader.peek('people', '2', ['id', 'name'])).toBeUndefined();
	});
});

describe('what cannot be loaded', () => {
	test('an item the API does not return is null, and that is remembered too', async () => {
		const { loader, requests, tick } = setUp();

		const loads = [loader.load('people', '1', ['id']), loader.load('people', '99', ['id'])];
		tick();

		expect(await Promise.all(loads)).toEqual([expect.objectContaining({ id: 1 }), null]);
		expect(loader.peek('people', '99', ['id', 'anything'])).toBeNull();
		expect(await loader.load('people', '99', ['id'])).toBeNull();
		expect(requests).toHaveLength(1);
	});

	test('a request which fails gives null for all it asked for, and does not reject', async () => {
		const { loader, tick } = setUp({ fail: (collection) => collection === 'teams' });

		const loads = [loader.load('teams', 'a', ['id']), loader.load('people', '1', ['id'])];
		tick();

		expect(await Promise.all(loads)).toEqual([null, expect.objectContaining({ id: 1 })]);
	});

	test('nothing is known of what was never asked for', () => {
		expect(setUp().loader.peek('people', '1', ['id'])).toBeUndefined();
	});
});
