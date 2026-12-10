// Which key opens the palette. No Vue, DOM or Directus: the unit tests run it in Node.

/** The part of a keyboard event which is looked at. */
export interface Pressed {
	key: string;
	code?: string;
	metaKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
	shiftKey: boolean;
}

/** Whether the platform's own modifier is Command: a Mac, an iPhone or an iPad. `platform` is `navigator.platform`. */
export function isApple(platform: string): boolean {
	return /^(mac|iphone|ipad|ipod)/i.test(platform);
}

/**
 * Whether a key press opens or closes the palette: Command+K on an Apple platform, Control+K anywhere else, without
 * any other modifier. Control+K on a Mac is left alone: there it deletes to the end of the line in a text field.
 *
 * A keyboard layout without a Latin K sends another letter as `key`; the position of the key decides then, as it does
 * for the app's own shortcuts (packages/composables/src/use-shortcut.ts:86-97 in Directus 11.17.4).
 */
export function opens(event: Pressed, apple: boolean): boolean {
	if (event.altKey || event.shiftKey) return false;
	if (apple ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey) return false;
	return /^[a-z0-9]$/i.test(event.key) ? event.key.toLowerCase() === 'k' : event.code === 'KeyK';
}

/** The key as the page and the footer write it. */
export function shortcut(apple: boolean): string {
	return apple ? '⌘K' : 'Ctrl+K';
}
