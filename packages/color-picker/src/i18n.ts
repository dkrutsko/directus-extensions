import { computed, effectScope, getCurrentInstance, type ComputedRef } from 'vue';
import { fill, textsFor, type Lookup, type TextName } from './texts';

export type Translate = (key: string, fallback: string) => string;

/** A text of the interface in the user's language, with values for its places. */
export type Text = (name: TextName, values?: Record<string, string>) => string;

/**
 * The app's `$t`, or `null` where there is none.
 *
 * The app installs vue-i18n in composition mode, which injects `$t` globally
 * (app/src/lang/index.ts:8-18 in Directus 11.17.4), so `$t` is on the app's
 * `globalProperties` and can be read from any component an extension
 * renders. That keeps `vue-i18n` out of the imports: an app bundle may import
 * only `vue` and the extensions SDK.
 */
function appLookup(): Lookup | null {
	const candidate: unknown = getCurrentInstance()?.appContext.config.globalProperties['$t'];
	return typeof candidate === 'function' ? (candidate as Lookup) : null;
}

/**
 * The app's own translations, by their keys: for the name of a preset which is one of them.
 *
 * The fallback is what the caller gets when the app has no `$t` or no such
 * key, so the text still reads correctly if a later release drops the key.
 * Call the result while rendering or in a computed value: the language is
 * then tracked, and a change of language draws the text again.
 */
export function useAppText(): Translate {
	const translate = appLookup();

	return (key, fallback) => {
		const text = translate?.(key);
		return typeof text === 'string' && text !== '' && text !== key ? text : fallback;
	};
}

const ENGLISH = textsFor(null);

/**
 * The texts in the user's language, looked up once for the whole app and again when the language or the
 * translations change: a form may hold many fields, and the picker is drawn anew for every step of a drag. The
 * value lives outside the component which first asks for it, so it is not lost when that one leaves the page.
 */
const shared = new WeakMap<Lookup, ComputedRef<Record<TextName, string>>>();

function textsOf(lookup: Lookup | null): Record<TextName, string> {
	if (!lookup) return ENGLISH;

	let texts = shared.get(lookup);

	if (!texts) {
		texts = effectScope(true).run(() => computed(() => textsFor(lookup)))!;
		shared.set(lookup, texts);
	}

	return texts.value;
}

/**
 * The texts of the interface (texts.ts) in the user's language. Call the result while rendering or in a
 * computed value, as with `useAppText`.
 *
 * It serves the options form too, which is no component of ours: the app calls for the options of an interface
 * while it draws its own form, and the component it is drawing has the app's `$t` like any other. Called where
 * there is no component, the texts are English.
 */
export function useTexts(): Text {
	const lookup = appLookup();

	return (name, values) => {
		const text = textsOf(lookup)[name];
		return values ? fill(text, values) : text;
	};
}
