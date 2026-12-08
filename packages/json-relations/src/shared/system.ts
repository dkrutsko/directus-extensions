// Where the items of a collection are in the API and in the Data Studio. No Vue, no DOM and no Directus: the unit
// tests run this file in Node.

const SYSTEM = 'directus_';

/**
 * The path of a collection's items in the REST API. The items of a system collection are not under `/items`: those of
 * `directus_users` are at `/users`, and so on for every system collection, as the API reference lists them.
 */
export function endpointOf(collection: string): string {
	return collection.startsWith(SYSTEM) ? `/${collection.slice(SYSTEM.length)}` : `/items/${collection}`;
}

/**
 * The page of an item in the Data Studio, without the `/admin` in front, or `null` where there is none to link to.
 * Users and files have pages of their own modules; the other system collections have no page for one item.
 */
export function routeOf(collection: string, key: string): string | null {
	const part = encodeURIComponent(key);

	if (collection === 'directus_users') return `/users/${part}`;
	if (collection === 'directus_files') return `/files/${part}`;
	if (collection.startsWith(SYSTEM)) return null;

	return `/content/${encodeURIComponent(collection)}/${part}`;
}

/**
 * Whether the API answered a request with a refusal, going by the status of its answer: the collection or a field is
 * not this user's to read, or is not there. That is an answer, and asking again would get it again. Not so "too many
 * requests" and "timed out", nor any answer of a server which failed, nor no answer at all: those may go better the
 * next time.
 */
export function refused(status: unknown): boolean {
	return typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429;
}

// What the key of an item of a system collection must not hold: whatever ends a part of a path or begins another one
// (`/`, and `\`, which a browser reads as one), whatever ends the path (`?`, `#`), the sign which writes any of these
// in another way (`%`), and the spaces and control characters which a browser takes out of an address before it reads
// it.
const UNSAFE_KEY = /[/\\?#%\s\u0000-\u001f\u007f-\u009f]/;

/**
 * Whether the key of an entry may be handed to the stock drawer of an item. The drawer takes "+" for a new item, and
 * asks for an item of a system collection with its key as it is in the path of the request
 * (app/src/views/private/components/overlay-item.vue:358-362 in Directus 11.17.4), where a key such as
 * `../flows/trigger/1` would be a request to another place of the API, sent as whoever clicks the entry. A value is
 * written by one person and opened by another, so such a key never reaches the drawer. The keys of the system
 * collections hold none of these characters.
 *
 * The field asks for more before it opens an entry: that the API returned an item with exactly this key. This rule
 * does not lean on that.
 */
export function openable(collection: string, key: string): boolean {
	if (key === '' || key === '+' || key === '.' || key === '..') return false;
	return !(collection.startsWith(SYSTEM) && UNSAFE_KEY.test(key));
}
