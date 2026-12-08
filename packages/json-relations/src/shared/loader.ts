// The loader of the items behind the entries. A table draws the display once in every row, and a list draws many
// entries at once; asking the API for each of them alone would be a request for every label. The loader collects what
// is asked for over a short moment, asks once for each collection, and remembers the answers for a while. A request
// which could not be made is tried again, and is never remembered as an answer.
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
	/** The most keys in one request. More are asked for in several. */
	batch?: number;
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
 * them stay well under the 8 kilobytes which servers and proxies commonly accept for an address.
 */
export const BATCH = 100;

interface Held {
	/** The item, or `null` for one the API did not return. */
	item: Item | null;
	fields: Set<string>;
	at: number;
}

interface Waiting {
	keys: Map<string, ((item: Item | null) => void)[]>;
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
	/** Forgets one item, or a whole collection, so the next `load` asks again. */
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

	async function ask(collection: string, keys: string[], fields: string[], waiters: Waiting['keys'], attempt = 0) {
		let items: Item[];

		try {
			items = await settings.fetch(collection, keys, fields);
		} catch {
			// No answer is not the answer "not there". It is asked again, and given up on without being held.
			if (attempt < retries) retry(() => void ask(collection, keys, fields, waiters, attempt + 1), attempt + 1);
			else for (const key of keys) for (const resolve of waiters.get(key) ?? []) resolve(null);

			return;
		}

		const found = new Map<string, Item>();

		for (const item of items) {
			const key = settings.keyOf(collection, item);
			if (key !== null) found.set(key, item);
		}

		let ofCollection = held.get(collection);
		if (!ofCollection) held.set(collection, (ofCollection = new Map()));

		for (const key of keys) {
			const item = found.get(key) ?? null;
			ofCollection.set(key, { item, fields: new Set(fields), at: now() });
			for (const resolve of waiters.get(key) ?? []) resolve(item);
		}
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

		const asked = [...waiting.entries()];
		waiting.clear();

		for (const [collection, { keys }] of asked) {
			const all = [...keys.keys()];
			const fields = [...(wanted.get(collection) ?? [])];
			for (let start = 0; start < all.length; start += batch) void ask(collection, all.slice(start, start + batch), fields, keys);
		}
	}

	return {
		peek,

		load(collection, key, fields) {
			const known = peek(collection, key, fields);
			if (known !== undefined) return Promise.resolve(known);

			return new Promise((resolve) => {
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
			if (key === undefined) held.delete(collection);
			else held.get(collection)?.delete(key);
		},

		size: () => [...held.values()].reduce((total, ofCollection) => total + ofCollection.size, 0),
	};
}
