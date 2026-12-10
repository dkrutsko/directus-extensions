export type Translate = (key: string, fallback: string, values?: Record<string, string>) => string;

const fill = (text: string, values: Record<string, string> = {}) => text.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

/**
 * The app's own translations, for the texts the palette shares with it.
 *
 * The app installs vue-i18n in composition mode, which injects `$t` and `$te` globally (app/src/lang/index.ts:8-18 in
 * Directus 11.17.4), so both are on the `globalProperties` of the app and can be read from any component drawn in its
 * context. That keeps `vue-i18n` out of the imports: an app bundle may import only `vue` and the extensions SDK.
 *
 * The fallback is what the caller gets when the app has no such key, so a text still reads correctly if a later
 * release drops it. `$te` is asked first where it is there, so a missing key never logs a warning. Call the result
 * while rendering or in a computed value: the language is then tracked, and a change of language draws the text again.
 */
export function appText(globals: Record<string, unknown>): Translate {
	const translate = typeof globals['$t'] === 'function' ? (globals['$t'] as (key: string, values?: Record<string, string>) => unknown) : null;
	const exists = typeof globals['$te'] === 'function' ? (globals['$te'] as (key: string) => unknown) : null;

	return (key, fallback, values) => {
		if (!translate || (exists && exists(key) !== true)) return fill(fallback, values);
		const text = values ? translate(key, values) : translate(key);
		return typeof text === 'string' && text !== '' && text !== key ? text : fill(fallback, values);
	};
}
