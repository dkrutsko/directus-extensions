import { computed, effectScope, getCurrentInstance, type ComputedRef } from 'vue';
import { fill, plural, PREFIX, TEXTS, textsFor, type Lookup, type TextName, type TextOf } from './texts';

export type Translate = (key: string, fallback: string) => string;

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
 * The app's own translations, by their keys: for the names of the field
 * types in the settings, which are the app's and not ours.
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
 * The texts in the user's language, looked up once for the whole app and
 * again when the language or the translations change: a form may hold many
 * fields, each with many rows. The value lives outside the component which
 * first asks for it, so it is not lost when that one leaves the page.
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
 * The texts of the interface (texts.ts) in the user's language. Call the
 * result while rendering or in a computed value, as with `useAppText`.
 */
export function useTexts(): TextOf {
	const lookup = appLookup();

	return (name, values) => {
		const text = textsOf(lookup)[name];
		return values ? fill(text, values) : text;
	};
}

/**
 * How many rows there are, in words: "3 Items". The app picks the plural form
 * of the user's language itself when it is handed the number, which the
 * lookup of the other texts cannot do: the project's translation of `items`
 * first, then the app's own `item_count`, then English.
 */
export function useCount(): (count: number) => string {
	const lookup = appLookup() as ((key: string, count: number) => unknown) | null;

	return (count) => {
		for (const key of lookup ? [PREFIX + 'items', TEXTS.items.app] : []) {
			try {
				const text = lookup!(key, count);
				if (typeof text === 'string' && text.trim() !== '' && text !== key) return text;
			} catch {
				// A translation which the app cannot read is none.
			}
		}

		return plural(TEXTS.items.text, count);
	};
}
