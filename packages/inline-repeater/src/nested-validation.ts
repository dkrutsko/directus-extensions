import { inject, provide } from 'vue';
import type { NestedError } from './required';

/**
 * The one place which touches the app's nested-validation context.
 *
 * It is an internal of the app, not a documented extension API. The item page
 * and the drawer of a related item each provide, under the string key
 * `nestedValidation`, an object with `updateNestedValidationErrors(fieldKey,
 * errors)` (app/src/composables/use-nested-validation.ts:4, 10, 14-16 in
 * Directus 11.17.4). When the item is saved they add whatever fields reported
 * there to their own validation errors and refuse to save while there are any
 * (app/src/composables/use-item/index.ts:108, 157, 327 and
 * app/src/views/private/components/overlay-item.vue:458, 539-541). The stock
 * Translations interface reports the same way
 * (app/src/interfaces/translations/translations.vue:310-323).
 *
 * Everything else in this package goes through the two functions below. Where
 * the context is not there, or is not what it was in 11.17.4, reporting does
 * nothing: the rows are still marked, only the save is not refused.
 */
const KEY = 'nestedValidation';

export type Report = (fieldKey: string, errors: NestedError[]) => void;

/** The context of whatever surrounds this component: `report(fieldKey, errors)`, where an empty list withdraws. */
export function useNestedReport(): Report {
	const context = inject<unknown>(KEY, null);

	const update =
		typeof context === 'object' && context !== null
			? (context as { updateNestedValidationErrors?: unknown }).updateNestedValidationErrors
			: null;

	if (typeof update !== 'function') return () => {};

	return (fieldKey, errors) => {
		try {
			(update as Report)(fieldKey, errors);
		} catch {
			// Never let the reporting break the form it reports to.
		}
	};
}

/**
 * A context of our own for everything inside this component, so that a field
 * in a row reports to the row and not past it to the item: its errors only
 * make sense with the row in front.
 */
export function provideNestedReport(report: Report): void {
	provide(KEY, { updateNestedValidationErrors: report });
}
