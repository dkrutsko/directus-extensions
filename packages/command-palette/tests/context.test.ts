import { describe, expect, it } from 'vitest';
import { contextOf } from '../src/core/context';

const SYSTEM = { stores: {}, api: {}, extensions: {} };

/** What Vue leaves on the element an application mounts on, as far as the palette reads it. */
function mounted(onApplication: object, inRoot: object | null) {
	const provides = { pinia: 'the app’s pinia', ...onApplication };
	const context = { config: { globalProperties: {} }, components: { VIcon: {} }, provides };
	// What a component provides inherits from what the application provides.
	const root = inRoot === null ? null : { provides: Object.assign(Object.create(provides), inRoot) };
	return { context, root, element: { __vue_app__: { _context: context }, _vnode: { component: root } } };
}

describe('contextOf', () => {
	it('takes the application’s own context where the app provides on the application (11.15.2 and later)', () => {
		const { context, element } = mounted(SYSTEM, {});
		expect(contextOf(element)).toBe(context);
	});

	it('takes what the root component provides where the app provides there (11.15.0 and 11.15.1)', () => {
		const { context, root, element } = mounted({}, SYSTEM);
		const chosen = contextOf(element) as unknown as typeof context;

		expect(chosen).not.toBe(context);
		expect(chosen.provides).toBe(root!.provides);
		// Everything the palette injects is found, and what the application provides is still there.
		expect('stores' in chosen.provides && 'api' in chosen.provides && 'extensions' in chosen.provides).toBe(true);
		expect((chosen.provides as Record<string, unknown>)['pinia']).toBe('the app’s pinia');
		// The rest of the context is the application's: its components, its configuration.
		expect(chosen.components).toBe(context.components);
		expect(chosen.config).toBe(context.config);
		// The application's own context is left as it was.
		expect('stores' in context.provides).toBe(false);
	});

	it('gives nothing where neither holds what the palette injects', () => {
		expect(contextOf(mounted({}, {}).element)).toBeNull();
		expect(contextOf(mounted({ stores: {}, api: {} }, { extensions: {} }).element)).not.toBeNull();
		expect(contextOf(mounted({ stores: {} }, { api: {} }).element)).toBeNull();
		expect(contextOf(mounted({}, null).element)).toBeNull();
	});

	it('gives nothing for an element without an application, or an application without a context', () => {
		expect(contextOf(null)).toBeNull();
		expect(contextOf(undefined)).toBeNull();
		expect(contextOf({})).toBeNull();
		expect(contextOf({ __vue_app__: null })).toBeNull();
		expect(contextOf({ __vue_app__: {} })).toBeNull();
		expect(contextOf({ __vue_app__: { _context: { provides: SYSTEM } } })).toBeNull();
		expect(contextOf({ __vue_app__: { _context: { config: {}, provides: null } }, _vnode: { component: { provides: SYSTEM } } })).toBeNull();
		// The root component alone is not enough: the palette is drawn with the application's components.
		expect(contextOf({ _vnode: { component: { provides: SYSTEM } } })).toBeNull();
		expect(contextOf({ __vue_app__: { _context: { config: {}, provides: {} } }, _vnode: null })).toBeNull();
		expect(contextOf({ __vue_app__: { _context: { config: {}, provides: {} } }, _vnode: { component: null } })).toBeNull();
		expect(contextOf('app')).toBeNull();
	});
});
