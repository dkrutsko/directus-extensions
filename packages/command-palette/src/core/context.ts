// Where the palette finds the Data Studio's own Vue application. No Vue, DOM or Directus: the unit tests run it in
// Node, with made-up applications.
//
// This file is the one place which knows internals of the app and of Vue. There are two, and neither is public API:
//
// 1. The application on the element it mounts on. The app mounts on `#app` (app/src/main.ts:60 in Directus 11.17.4),
//    and Vue leaves the application on that element as `__vue_app__`, with its context as `_context`: its components,
//    directives, global properties (`$t`, `$router`) and what was provided on it. A vnode which is given that context is
//    drawn as a part of the app.
// 2. The root component of the application, with what was provided in its setup as `provides`. Vue leaves what it drew
//    into an element on that element as `_vnode`, whose `component` is the root component. (The application's own
//    `_instance` would be the same component, but Vue only sets it for its developer tools.) Directus 11.15.0 and
//    11.15.1 provide the stores, the API client and the extensions there (`useSystem()` in the setup of
//    app/src/app.vue:90 at those tags). From 11.15.2 on they are provided on the application before it mounts
//    (app/src/main.ts:59), and the first internal is enough.
//
// When a release of Directus or of Vue moves these so that neither holds what the palette injects, `contextOf` gives
// `null`: the Data Studio works as before, without the palette, with one warning in the console, and the page of the
// module says that the palette could not start.

/** The keys under which the app provides what the SDK's `useStores`, `useApi` and `useExtensions` inject. */
const INJECTED = ['stores', 'api', 'extensions'];

/** The part of Vue's application context which is looked at. The rest is handed on untouched. */
export interface HostContext {
	config: object;
	provides: object;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const holdsAll = (provides: unknown): provides is object => isObject(provides) && INJECTED.every((key) => key in provides);

/**
 * The context to draw the palette in, from the element the app mounts on: the application's own where it holds what
 * the palette injects, else the same context with what the root component provides, else `null`.
 */
export function contextOf(mount: unknown): HostContext | null {
	const application = isObject(mount) ? mount['__vue_app__'] : null;
	const context = isObject(application) ? application['_context'] : null;
	if (!isObject(application) || !isObject(context) || !isObject(context['config']) || !isObject(context['provides'])) return null;
	if (holdsAll(context['provides'])) return context as unknown as HostContext;

	// What a component provides inherits from what the application provides, so nothing of the first kind is lost.
	const drawn = isObject(mount) ? mount['_vnode'] : null;
	const root = isObject(drawn) && isObject(drawn['component']) ? drawn['component']['provides'] : null;
	if (!holdsAll(root)) return null;
	return Object.create(context, { provides: { value: root, enumerable: true } }) as HostContext;
}
