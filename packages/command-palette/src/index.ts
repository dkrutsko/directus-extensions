import { defineModule } from '@directus/extensions-sdk';
import Page from './page.vue';
import { start } from './start';

/**
 * Command Palette
 *
 * A module, because a module is the one kind of app extension with code which the app runs on every page for every
 * user: its pre-register check. The app calls it for each module at every hydration, whether or not the module bar
 * shows the module (app/src/modules/index.ts:22-40 in Directus 11.17.4, called from app/src/hydrate.ts:77), and it is
 * where the palette starts. It always allows the module, whose one page explains the palette and opens it.
 *
 * The check is awaited inside hydration, and an exception there replaces the whole app by its error screen
 * (app/src/hydrate.ts:60-84): it never throws and never waits.
 *
 * The id is the path of the page (`/admin/command-palette`) and is stored in the module bar setting of every project
 * which shows the module: never rename it.
 */
export default defineModule({
	id: 'command-palette',
	name: 'Command Palette',
	icon: 'keyboard_command_key',
	routes: [{ path: '', component: Page }],
	preRegisterCheck() {
		try {
			start();
		} catch {
			// start() catches everything itself. This is the second lock on the same door.
		}

		return true;
	},
});
