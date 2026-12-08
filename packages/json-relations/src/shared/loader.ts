// The loader of the items behind the entries. A table draws the display once in every row, and a list draws many
// entries at once; asking the API for each of them alone would be a request for every label. The loader collects what
// is asked for over a short moment, asks once for each collection, and remembers the answers for a while. What is asked
// for again while it is on its way waits for the same answer. A request which could not be made is tried again, and is
// never remembered as an answer.
// No Vue, no DOM and no Directus: the unit tests run this file in Node, with a clock and a timer of their own.

export type Item = Record<string, unknown>;

/**
 * Asks the API for the items of one collection with these keys, with these fields. Items it does not return do not
 * exist for this user: an answer which refuses the request is such an answer, and returns none. It rejects only when
 * there was no answer to go by: the network failed, or the server did.
 */
export type Fetch = (collection: string, keys: string[], fields: string[]) => Promise<Item[]>;

export interface LoaderSettings {
	fetch: Fetch;
	/** The key of an item out of what the API returned for its collection. */
	keyOf: (collection: string, item: Item) => string | null;
	/** Runs `flush` a moment later. The default waits `WAIT` milliseconds. */
	schedule?: (flush: () => void) => void;
	/** Runs `again` after a request failed, for the attempt of that number, from 1. The default waits `RETRY_WAIT` milliseconds times the number. */
	retry?: (again: () => void, attempt: number) => void;
	/** How often a request which failed is made again. */
	retries?: number;
	/** The time in milliseconds. */
	now?: () => number;
	/** How long an answer is good for, in milliseconds. */
	lifetime?: number;
	/**
	 * The most keys in one request. More are asked for in several. A function is asked each time, for a number which
	 * is only known later, such as the most rows the server returns for one request.
	 */
	batch?: number | (() => number);
}

/**
 * How long the loader collects before it asks. A table mounts its cells within one frame; this is a little more than
 * that, and too short to be seen.
 */
export const WAIT = 20;

/** How long the loader waits before it makes a request again which failed: this long, then twice this long. */
export const RETRY_WAIT = 1000;

/** How often a request which failed is made again before the loader gives up on it. */
export const RETRIES = 2;

/**
 * How long an answer is good for. Long enough for a page of a table and its form, short enough that a label which
 * someone else changed is not shown for the rest of the day. What the field itself changes is forgotten at once.
 */
export const LIFETIME = 30_000;

/**
 * The most keys in one request. The keys travel in the address of a GET, and a UUID is 36 characters: a hundred of
 * them stay well under the 8 kilobytes which servers and proxies commonly accept for an address. A server which
 * returns fewer rows than this for one request needs a smaller number: it cuts the answer short without a word, and
 * what it left out would read as not there.
 */
export const BATCH = 100;

interface Held {
	/** The item, or `null` for one the API did not return. */
	item: Item | null;
	fields: Set<string>;
	at: number;
}

type Waiters = ((item: Item | null) => void)[];

interface Waiting {
	keys: Map<string, Waiters>;
}

/** A key which has been asked for and not answered yet: with which fields, and who waits for it. */
interface Asked {
	fields: Set<string>;
	waiters: Waiters;
}

export interface Loader {
	/**
	 * The item of a collection with a key, with at least these fields, or `null` when the API does not return it: it
	 * was deleted, or this user may not read it. Never rejects. A request which fails is made again; when it keeps
	 * failing, all it asked for gets `null`, and nothing is held of it, so the next `load` asks again.
	 */
	load(collection: string, key: string, fields: readonly string[]): Promise<Item | null>;
	/** What is held of an item right now, without asking: the item, `null` for one which is not there, `undefined` for not known. */
	peek(collection: string, key: string, fields: readonly string[]): Item | null | undefined;
	/** Forgets one item, or a whole collection, so the next `load` asks again, also when a request for it is on its way. */
	forget(collection: string, key?: string): void;
	/** How many items are held right now, those which are not there among them. */
	size(): number;
}

export function createLoader(settings: LoaderSettings): Loader {
	const now = settings.now ?? (() => Date.now());
	const schedule = settings.schedule ?? ((flush) => void setTimeout(flush, WAIT));
	const retry = settings.retry ?? ((again, attempt) => void setTimeout(again, RETRY_WAIT * attempt));
	const retries = settings.retries ?? RETRIES;
	const lifetime = settings.lifetime ?? LIFETIME;
	const batch = settings.batch ?? BATCH;

	const held = new Map<string, Map<string, Held>>();
	const waiting = new Map<string, Waiting>();

	// What is on its way, the wait before another attempt included. Whoever asks for it meanwhile waits for the same
	// answer: two tables of one page, or a table and the form opened from it, do not ask twice.
	const asked = new Map<string, Map<string, Asked>>();

	// Every field ever asked for of a collection. Each request asks for all of them: two labels of the same item with
	// different templates would otherwise each replace what the other one loaded, and ask again for ever.
	const wanted = new Map<string, Set<string>>();
	let scheduled = false;

	function peek(collection: string, key: string, fields: readonly string[]): Item | null | undefined {
		const entry = held.get(collection)?.get(key);
		if (!entry || now() - entry.at > lifetime) return undefined;

		// An item which is not there is not there with any fields.
		if (entry.item !== null && !fields.every((field) => entry.fields.has(field))) return undefined;

		return entry.item;
	}

	/** Whether a key is still on its way for these waiters: it was not forgotten, nor asked for anew, since. */
	const onItsWay = (collection: string, key: string, waiters: Waiters | undefined) =>
		waiters !== undefined && asked.get(collection)?.get(key)?.waiters === waiters;

	/** Ends the wait for the keys of a request: each who waited gets the item, or `null`. */
	function answer(collection: string, keys: string[], waiters: Waiting['keys'], itemOf: (key: string) => Item | null) {
		for (const key of keys) {
			// Taken away first: who asks from inside an answer asks anew.
			if (onItsWay(collection, key, waiters.get(key))) asked.get(collection)?.delete(key);
			for (const resolve of waiters.get(key) ?? []) resolve(itemOf(key));
		}

		if (asked.get(collection)?.size === 0) asked.delete(collection);
	}

	async function ask(collection: string, keys: string[], fields: string[], waiters: Waiting['keys'], attempt = 0) {
		let items: Item[];

		if (attempt === 0) {
			const ofCollection = asked.get(collection) ?? new Map<string, Asked>();
			asked.set(collection, ofCollection);

			for (const key of keys) ofCollection.set(key, { fields: new Set(fields), waiters: waiters.get(key) ?? [] });
		}

		try {
			items = await settings.fetch(collection, keys, fields);
		} catch {
			// No answer is not the answer "not there". It is asked again, and given up on without being held.
			if (attempt < retries) retry(() => void ask(collection, keys, fields, waiters, attempt + 1), attempt + 1);
			else answer(collection, keys, waiters, () => null);

			return;
		}

		const found = new Map<string, Item>();

		for (const item of items) {
			const key = settings.keyOf(collection, item);
			if (key !== null) found.set(key, item);
		}

		let ofCollection = held.get(collection);
		if (!ofCollection) held.set(collection, (ofCollection = new Map()));

		// What was forgotten while it was on its way is not held: the answer may be older than what made it forgotten.
		for (const key of keys) {
			if (onItsWay(collection, key, waiters.get(key))) ofCollection.set(key, { item: found.get(key) ?? null, fields: new Set(fields), at: now() });
		}

		answer(collection, keys, waiters, (key) => found.get(key) ?? null);
	}

	/** Lets go of what is too old to be given out: a tab which is open all day would keep every label it ever drew. */
	function sweep() {
		const oldest = now() - lifetime;

		for (const [collection, ofCollection] of held) {
			for (const [key, entry] of ofCollection) if (entry.at < oldest) ofCollection.delete(key);
			if (ofCollection.size === 0) held.delete(collection);
		}
	}

	function flush() {
		scheduled = false;
		sweep();

		const due = [...waiting.entries()];
		waiting.clear();

		const most = Math.max(1, Math.floor(typeof batch === 'function' ? batch() : batch));

		for (const [collection, { keys }] of due) {
			const all = [...keys.keys()];
			const fields = [...(wanted.get(collection) ?? [])];
			for (let start = 0; start < all.length; start += most) void ask(collection, all.slice(start, start + most), fields, keys);
		}
	}

	return {
		peek,

		load(collection, key, fields) {
			const known = peek(collection, key, fields);
			if (known !== undefined) return Promise.resolve(known);

			return new Promise((resolve) => {
				// On its way already, with every field which is wanted here: the answer to that is the answer to this.
				const flying = asked.get(collection)?.get(key);

				if (flying && fields.every((field) => flying.fields.has(field))) {
					flying.waiters.push(resolve);
					return;
				}

				let ofCollection = waiting.get(collection);
				if (!ofCollection) waiting.set(collection, (ofCollection = { keys: new Map() }));

				let fieldsWanted = wanted.get(collection);
				if (!fieldsWanted) wanted.set(collection, (fieldsWanted = new Set()));
				for (const field of fields) fieldsWanted.add(field);

				const waiters = ofCollection.keys.get(key);
				if (waiters) waiters.push(resolve);
				else ofCollection.keys.set(key, [resolve]);

				if (!scheduled) {
					scheduled = true;
					schedule(flush);
				}
			});
		},

		forget(collection, key) {
			if (key === undefined) {
				held.delete(collection);
				asked.delete(collection);
			} else {
				held.get(collection)?.delete(key);
				asked.get(collection)?.delete(key);
			}
		},

		size: () => [...held.values()].reduce((total, ofCollection) => total + ofCollection.size, 0),
	};
}
