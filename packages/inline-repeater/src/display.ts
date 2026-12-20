import { defineDisplay } from '@directus/extensions-sdk';
import DisplayComponent from './display.vue';
import { useTexts } from './i18n';
import { displayForm } from './settings';
import { shownOf, shownText } from './shown';
import { english, plural, TEXTS } from './texts';

type Options = Parameters<typeof defineDisplay>[0]['options'];

// The form of the options, made anew whenever the app draws it: the app calls
// this while it draws a form of its own, whose component has the app's
// translations like any other. The published type of `options` wants the
// field types spelled out, hence the cast.
const options = ((context: { field?: { meta?: { options?: unknown } | null } | null }) =>
	displayForm(useTexts(), context.field?.meta?.options ?? {})) as unknown as Options;

/**
 * The Inline Repeater display, for layouts and display templates: the
 * summaries of the first rows of a list and how many more there are, or the
 * number of rows alone.
 *
 * Directus 11.17.4 hands a display the options of the field's interface as
 * `interfaceOptions` (app/src/views/private/components/render-display.vue:28-37),
 * its `handler` the same in a context
 * (app/src/utils/render-string-template.ts:54-97), and its options form the
 * field. The display takes the sub-fields and the template of a row from
 * them, so a field is configured once, in its interface. The stock Repeater
 * stores both under the same keys, so the display serves a field of either.
 *
 * The `handler` gives the same line as text, where the app renders a template
 * to a string: the calendar layout, for one. It is called outside of any
 * component, where the app's translations cannot be reached, so what it adds
 * to the values is English.
 *
 * Interfaces and displays are registered apart, so this id can be the id of
 * the interface, as the stock `boolean` interface and display share theirs.
 * It is stored in the schema of every project which uses the display: never
 * rename it.
 */
export default defineDisplay({
	id: 'inline-repeater',
	name: 'Inline Repeater',
	description: 'The rows of a repeater in layouts: the summary of each row, or how many there are',
	icon: 'view_agenda',
	types: ['json'],
	component: DisplayComponent,
	handler: (value, options, context) =>
		shownText(
			shownOf(value, options, context?.interfaceOptions),
			(place) => english('row', { number: String(place) }),
			(count) => plural(TEXTS.items.text, count),
			(rest) => english('more', { count: String(rest) }),
		),
	options,
});
