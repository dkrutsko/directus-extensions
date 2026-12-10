// The page the user is on, and the addresses the palette makes. No Vue, DOM or Directus: the unit tests run it in Node.

/** The part of a system collection's name which its endpoint and its pages do not have. */
const SYSTEM = 'directus_';

/**
 * What the palette knows about the page in view, from its address alone.
 *
 * - `path` is the address inside the Data Studio with its query, as the router writes it (`/content/articles?bookmark=3`).
 * - `collection` is the collection whose page of the Content module this is, or `null` anywhere else.
 * - `key` is the primary key of the item in view, when the page is an item which exists.
 * - `creating` is the page of an item which does not exist yet (`+`).
 * - `version` is the key of the content version of the item which is open (`?version=draft`), or `null` for the item
 *   itself.
 */
export interface Page {
	path: string;
	collection: string | null;
	key: string | null;
	creating: boolean;
	version: string | null;
}

function decoded(part: string): string {
	try {
		return decodeURIComponent(part);
	} catch {
		return part;
	}
}

/**
 * Reads a page from an address inside the Data Studio. A collection is in view on `/content/<collection>` and on
 * `/content/<collection>/<key>`, which are the pages of the Content module (app/src/modules/content/index.ts:117-143 in
 * Directus 11.17.4). Whether `/content/<collection>` is a list or the one item of a singleton is not in the address:
 * the collection says.
 */
export function pageOf(address: string): Page {
	const path = address === '' ? '/' : address;
	const [, module, collection, key, ...more] = (path.split(/[?#]/)[0] ?? '').split('/');
	const none = { path, collection: null, key: null, creating: false, version: null };

	if (module !== 'content' || !collection || more.length > 0) return none;
	if (key === undefined || key === '') return { ...none, collection: decoded(collection) };
	if (key === '+') return { ...none, collection: decoded(collection), creating: true };

	// A version is a view of an item which exists, named in the query (app/src/utils/get-route.ts:54-73).
	const [, version] = /[?&]version=([^&#]+)/.exec(path) ?? [];
	return { ...none, collection: decoded(collection), key: decoded(key), version: version === undefined ? null : decoded(version) };
}

/**
 * The address of the project: where the API answers. The Data Studio lives under `admin/` of it, which is the base of
 * the app's router (app/src/router.ts:116-119), so the project is the page's origin and that base without `admin`.
 */
export function projectUrl(origin: string, base: string): string {
	return origin.replace(/\/+$/, '') + base.replace(/\/+$/, '').replace(/\/admin$/, '');
}

/**
 * The endpoint of a collection or of one of its items: `/items/<collection>`, and for a system collection its own, such
 * as `/users` for `directus_users`.
 */
export function apiUrl(project: string, collection: string, key?: string | null): string {
	const endpoint = collection.startsWith(SYSTEM) ? `/${collection.slice(SYSTEM.length)}` : `/items/${encodeURIComponent(collection)}`;
	return project + endpoint + (key === undefined || key === null ? '' : `/${encodeURIComponent(key)}`);
}

/** The address of a page of the Data Studio as someone else can open it. `path` starts with a slash. */
export function studioUrl(origin: string, base: string, path: string): string {
	return origin.replace(/\/+$/, '') + base.replace(/\/+$/, '') + path;
}

/** The pages of the system collections which have a module of their own. */
const MODULES: Record<string, string> = { directus_users: '/users', directus_files: '/files' };

/** The list page of a collection in the Data Studio. */
export function collectionPath(collection: string): string {
	return MODULES[collection] ?? `/content/${encodeURIComponent(collection)}`;
}

/** The page of one item. */
export function itemPath(collection: string, key: string | number): string {
	return `${collectionPath(collection)}/${encodeURIComponent(String(key))}`;
}

/** The page on which an item of the collection is created. */
export function createPath(collection: string): string {
	return `${collectionPath(collection)}/+`;
}

/**
 * What a row draws for an icon. An icon comes from the project's data (a collection, a bookmark, a flow, a dashboard),
 * and the app's icon component draws a name it does not know as text: only what looks like the name of an icon gets
 * through, anything else is the fallback.
 */
export function iconOr(icon: unknown, fallback: string): string {
	return typeof icon === 'string' && /^[a-z0-9_]{1,64}$/.test(icon) ? icon : fallback;
}
