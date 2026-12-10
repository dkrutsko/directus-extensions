import { h, render, type AppContext } from 'vue';
import { contextOf } from './core/context';
import Palette from './palette.vue';

/** The id of the element on `body` which holds the palette. */
const HOST_ID = 'directus-extension-command-palette';

let started = false;

/**
 * Puts the palette on the page, once per page load however often it is called. The app calls the module's pre-register
 * check at every hydration, so also when someone signs out and in again without a reload: the palette and its key
 * listener of the first call stay, and are inert while nobody is signed in.
 *
 * Never throws: a failure in here would end in the app's "unexpected error" screen (app/src/hydrate.ts:60-84).
 */
export function start(): void {
	if (started) return;
	started = true;

	try {
		// The app's own Vue context, read from the element it mounts on: core/context.ts says how, and what it relies on.
		const context = contextOf(document.getElementById('app')) as AppContext | null;

		if (!context) {
			console.warn('[command-palette] The Data Studio has changed in a way this extension does not know: the palette is off.');
			return;
		}

		const host = document.createElement('div');
		host.id = HOST_ID;
		document.body.append(host);

		// A vnode with the app's context is drawn as a part of the app: `v-icon`, `v-dialog`, `$t`, the stores and the
		// router are the app's own, not copies in a second application.
		const palette = h(Palette);
		palette.appContext = context;
		render(palette, host);
	} catch (error) {
		console.warn('[command-palette] The palette could not start.', error);
	}
}
