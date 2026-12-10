// What the palette remembers in the browser: the commands chosen last, and the items opened from it. No Vue, DOM or
// Directus: the unit tests run it in Node, with a storage of their own.
//
// Both lists live in the local storage of the browser, one pair for each project address and user. The names of the
// keys and the two formats are read again by every later release: do not change them.

/** The start of every key this extension writes. */
export const PREFIX = 'directus-extension-command-palette';

/** How many items are remembered in all, and how many of one collection its search shows. */
export const ITEMS_KEPT = 50;
export const ITEMS_SHOWN = 5;

/** An item which was opened from the palette. The key is text, whatever type the primary key has. */
export interface RecentItem {
	collection: string;
	key: string;
}

/** The part of `Storage` which is used. Reading and writing may throw: a browser which blocks storage does. */
export interface Store {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
}

/** The key of one list: `<prefix>:<list>:<project address>:<user id>`, the last two encoded. */
export function storageKey(list: 'recent-commands' | 'recent-items', project: string, user: string): string {
	return `${PREFIX}:${list}:${encodeURIComponent(project)}:${encodeURIComponent(user)}`;
}

/** The entries of a stored list which are what they should be. Anything else is skipped on its own, never an error. */
function read<T>(store: Store | null, key: string, entry: (value: unknown) => T | null): T[] {
	let stored: unknown;

	try {
		stored = JSON.parse(store?.getItem(key) ?? 'null');
	} catch {
		return [];
	}

	if (!Array.isArray(stored)) return [];
	return stored.map(entry).filter((value): value is NonNullable<T> => value !== null);
}

/** Writes a list. Storage which is full or blocked means that nothing is remembered. */
function write(store: Store | null, key: string, list: unknown[]) {
	try {
		store?.setItem(key, JSON.stringify(list));
	} catch {
		// Nothing to do: the palette works without its memory.
	}
}

const command = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

function item(value: unknown): RecentItem | null {
	if (typeof value !== 'object' || value === null) return null;
	const { collection, key } = value as Record<string, unknown>;
	return typeof collection === 'string' && collection !== '' && typeof key === 'string' && key !== '' ? { collection, key } : null;
}

/** The ids of the commands chosen last, newest first, each once. */
export function recentCommands(store: Store | null, key: string, limit: number): string[] {
	return [...new Set(read(store, key, command))].slice(0, limit);
}

/** Puts a command at the front of the list and writes it. */
export function rememberCommand(store: Store | null, key: string, id: string, limit: number) {
	write(store, key, [id, ...recentCommands(store, key, limit).filter((entry) => entry !== id)].slice(0, limit));
}

const same = (a: RecentItem, b: RecentItem) => a.collection === b.collection && a.key === b.key;

/** The items opened last, newest first, each once. */
export function recentItems(store: Store | null, key: string): RecentItem[] {
	const items: RecentItem[] = [];
	for (const entry of read(store, key, item)) if (!items.some((other) => same(other, entry))) items.push(entry);
	return items.slice(0, ITEMS_KEPT);
}

/** Puts an item at the front of the list and writes it. */
export function rememberItem(store: Store | null, key: string, entry: RecentItem) {
	write(store, key, [entry, ...recentItems(store, key).filter((other) => !same(other, entry))].slice(0, ITEMS_KEPT));
}

/** The keys of the items of one collection which its search shows while nothing is typed, without the item in view. */
export function recentKeys(items: readonly RecentItem[], collection: string, inView: string | null): string[] {
	return items
		.filter((entry) => entry.collection === collection && entry.key !== inView)
		.slice(0, ITEMS_SHOWN)
		.map((entry) => entry.key);
}
