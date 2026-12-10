import { reactive } from 'vue';

/**
 * What the palette and the module's page share. Both are in this bundle, so nothing outside it opens the palette: no
 * event on the window, no global.
 *
 * - `ready` is set once the palette is on the page and hears its key (palette.vue). Until then nothing opens.
 * - `open` is whether the panel shows.
 */
export const state = reactive({ ready: false, open: false });

export function openPalette() {
	if (state.ready) state.open = true;
}
