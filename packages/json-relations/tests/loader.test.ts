import { describe, expect, test } from 'vitest';
import { BATCH, createLoader, type Item, LIFETIME, RETRIES } from '../src/shared/loader';

/** Lets what was awaited inside the loader run on: a request which was answered, or which failed. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** A loader over a few people and teams, with a timer and a clock the test holds, and a record of every request. */
function setUp(settings: { batch?: number | (() => number); fail?: (collection: string) => boolean } = {}) {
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
	const retries: { again: () => void; attempt: number }[] = [];
	let time = 0;

	const loader = createLoader({
		async fetch(collection, keys, fields) {
			requests.push({ collection, keys, fields });
			if (settings.fail?.(collection)) throw new Error('Network Error');
			return (data[collection] ?? []).filter((item) => keys.includes(String(item['id'])));
		},
		keyOf: (_, item) => (item['id'] === undefined ? null : String(item['id'])),
		schedule: (flush) => void flushes.push(flush),
		retry: (again, attempt) => void retries.push({ again, attempt }),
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
		/** The requests which wait to be made again, by the number of the attempt. */
		waitingAgain: () => retries.map((retry) => retry.attempt),
		/** Makes the requests again which failed, as the timer of the loader would. */
		async again() {
			for (const retry of retries.splice(0)) retry.again();
			await settle();
		},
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

	test('how many fit is asked each time, for a number which is only known later', async () => {
		// A server which returns at most so many rows for one request: more keys in one would be cut short without a word.
		let most = 3;
		const { loader, requests, tick } = setUp({ batch: () => most });

		const first = ['1', '2', '3'].map((key) => loader.load('people', key, ['id']));
		tick();
		await Promise.all(first);
		expect(requests.map((request) => request.keys)).toEqual([['1', '2', '3']]);

		most = 1;
		loader.forget('people');
		const second = ['1', '2'].map((key) => loader.load('people', key, ['id']));
		tick();
		await Promise.all(second);
		expect(requests.slice(1).map((request) => request.keys)).toEqual([['1'], ['2']]);
	});

	test('a number which is none is one key in each request, and never a request without end', async () => {
		const { loader, requests, tick } = setUp({ batch: () => 0 });

		const loads = ['1', '2'].map((key) => loader.load('people', key, ['id']));
		tick();
		await Promise.all(loads);

		expect(requests.map((request) => request.keys)).toEqual([['1'], ['2']]);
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

	test('nothing is known of what was never asked for', () => {
		expect(setUp().loader.peek('people', '1', ['id'])).toBeUndefined();
	});
});

describe('a request which fails', () => {
	test('is made again, and what comes back then is given', async () => {
		let down = true;
		const { loader, tick, requests, waitingAgain, again } = setUp({ fail: () => down });

		const load = loader.load('teams', 'a', ['id']);
		tick();
		await settle();

		// No answer is no answer: the item is still being loaded, and is not held as one which is not there.
		expect(waitingAgain()).toEqual([1]);
		expect(loader.peek('teams', 'a', ['id'])).toBeUndefined();

		down = false;
		await again();

		expect(await load).toMatchObject({ id: 'a' });
		expect(requests).toHaveLength(2);
		expect(loader.peek('teams', 'a', ['id'])).toMatchObject({ id: 'a' });
	});

	test('which keeps failing gives null for all it asked for, does not reject, and is not held', async () => {
		const { loader, tick, requests, waitingAgain, again } = setUp({ fail: (collection) => collection === 'teams' });

		const loads = [loader.load('teams', 'a', ['id']), loader.load('people', '1', ['id'])];
		tick();
		await settle();

		for (let attempt = 1; attempt <= RETRIES; attempt++) {
			expect(waitingAgain()).toEqual([attempt]);
			await again();
		}

		expect(waitingAgain()).toEqual([]);
		expect(await Promise.all(loads)).toEqual([null, expect.objectContaining({ id: 1 })]);
		expect(requests.filter((request) => request.collection === 'teams')).toHaveLength(1 + RETRIES);

		// Nothing was learned of the team, so the next one who asks, asks the API.
		expect(loader.peek('teams', 'a', ['id'])).toBeUndefined();
		expect(loader.peek('people', '1', ['id'])).toMatchObject({ id: 1 });
	});

	test('does not hold up what is asked for meanwhile', async () => {
		const { loader, tick, waitingAgain } = setUp({ fail: (collection) => collection === 'teams' });

		void loader.load('teams', 'a', ['id']);
		tick();
		await settle();
		expect(waitingAgain()).toEqual([1]);

		const person = loader.load('people', '2', ['id']);
		tick();

		expect(await person).toMatchObject({ id: 2 });
	});
});

describe('what the loader holds', () => {
	test('is let go of once it is too old to be given out, when the loader next asks', async () => {
		const { loader, tick, wait } = setUp();

		const first = [loader.load('people', '1', ['id']), loader.load('people', '99', ['id']), loader.load('teams', 'a', ['id'])];
		tick();
		await Promise.all(first);
		expect(loader.size()).toBe(3);

		wait(LIFETIME + 1);
		expect(loader.size()).toBe(3);

		const next = loader.load('people', '2', ['id']);
		tick();
		await next;

		expect(loader.size()).toBe(1);
		expect(loader.peek('people', '2', ['id'])).toMatchObject({ id: 2 });
	});

	test('what was forgotten is not held', async () => {
		const { loader, tick } = setUp();

		const loads = [loader.load('people', '1', ['id']), loader.load('teams', 'a', ['id'])];
		tick();
		await Promise.all(loads);

		loader.forget('people', '1');
		expect(loader.size()).toBe(1);
	});
});

describe('what is on its way', () => {
	/** A loader whose requests are answered when the test says so. */
	function held() {
		const requests: { keys: string[]; fields: string[]; answer: (items: Item[]) => void; fail: () => void }[] = [];
		const flushes: (() => void)[] = [];
		const retries: (() => void)[] = [];

		const loader = createLoader({
			fetch: (_, keys, fields) =>
				new Promise((resolve, reject) => requests.push({ keys, fields, answer: resolve, fail: () => reject(new Error('Network Error')) })),
			keyOf: (_, item) => String(item['id']),
			schedule: (flush) => void flushes.push(flush),
			retry: (again) => void retries.push(again),
		});

		return { loader, requests, retries, tick: () => flushes.splice(0).forEach((flush) => flush()), scheduled: () => flushes.length };
	}

	test('asked for again before the answer, it is not asked of the API again', async () => {
		const { loader, requests, tick, scheduled } = held();

		const first = loader.load('people', '1', ['name']);
		tick();
		expect(requests).toHaveLength(1);

		// A table and the form opened from it: the second asks while the first still waits.
		const second = loader.load('people', '1', ['name']);
		expect(scheduled()).toBe(0);

		requests[0]!.answer([{ id: 1, name: 'Ada' }]);
		expect(await first).toEqual({ id: 1, name: 'Ada' });
		expect(await second).toEqual({ id: 1, name: 'Ada' });
		expect(requests).toHaveLength(1);
	});

	test('with a field the request does not ask for, it is asked again', async () => {
		const { loader, requests, tick } = held();

		void loader.load('people', '1', ['name']);
		tick();

		const other = loader.load('people', '1', ['job']);
		tick();

		expect(requests).toHaveLength(2);
		expect(requests[1]!.fields.sort()).toEqual(['job', 'name']);

		requests[1]!.answer([{ id: 1, name: 'Ada', job: 'Pilot' }]);
		expect(await other).toEqual({ id: 1, name: 'Ada', job: 'Pilot' });
	});

	test('while a request waits to be made again, whoever asks waits with it', async () => {
		const { loader, requests, retries, tick, scheduled } = held();

		const first = loader.load('people', '1', ['name']);
		tick();
		requests[0]!.fail();
		await settle();
		expect(retries).toHaveLength(1);

		const second = loader.load('people', '1', ['name']);
		expect(scheduled()).toBe(0);

		retries[0]!();
		requests[1]!.answer([{ id: 1, name: 'Ada' }]);

		expect(await first).toEqual({ id: 1, name: 'Ada' });
		expect(await second).toEqual({ id: 1, name: 'Ada' });
		expect(requests).toHaveLength(2);
	});

	test('once answered it is asked for anew, when what is held no longer serves', async () => {
		const { loader, requests, tick } = held();

		const first = loader.load('people', '1', ['name']);
		tick();
		requests[0]!.answer([{ id: 1, name: 'Ada' }]);
		await first;

		loader.forget('people', '1');
		void loader.load('people', '1', ['name']);
		tick();

		expect(requests).toHaveLength(2);
	});

	test('forgotten on its way, it is asked for anew, and the late answer is not held', async () => {
		const { loader, requests, tick } = held();

		const before = loader.load('people', '1', ['name']);
		tick();

		// The field changed the item while its label was still being asked for.
		loader.forget('people', '1');

		const after = loader.load('people', '1', ['name']);
		tick();
		expect(requests).toHaveLength(2);

		requests[0]!.answer([{ id: 1, name: 'Ada' }]);
		expect(await before).toEqual({ id: 1, name: 'Ada' });
		expect(loader.peek('people', '1', ['name'])).toBeUndefined();

		requests[1]!.answer([{ id: 1, name: 'Ada Lindqvist' }]);
		expect(await after).toEqual({ id: 1, name: 'Ada Lindqvist' });
		expect(loader.peek('people', '1', ['name'])).toEqual({ id: 1, name: 'Ada Lindqvist' });
	});
});
