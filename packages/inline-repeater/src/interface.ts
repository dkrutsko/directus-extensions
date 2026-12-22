import { defineInterface } from '@directus/extensions-sdk';
import { ID } from './fields';
import InterfaceComponent from './interface.vue';
import OptionsComponent from './options.vue';
import preview from './preview';

type Options = Parameters<typeof defineInterface>[0]['options'];

/**
 * Inline Repeater
 *
 * An interface for `json` fields which hold a list of rows of the same shape.
 * It is the stock Repeater with the rows edited in place: each row opens like
 * an accordion and shows the form of its sub-fields, any number at once.
 *
 * It stores what the stock Repeater stores (a JSON array of objects, or `null`
 * without rows) and reads the stock Repeater's option keys `fields`,
 * `template`, `addLabel`, `sort`, `limit` and `placeholder`
 * (app/src/interfaces/list/list.vue:23-41 in Directus 11.17.4), so a field
 * moves between the two interfaces in either direction with its data and its
 * options. `confirmRemove`, `expand`, `toggleAll` and `start` are the keys of
 * its own.
 *
 * The display of the same name (display.ts) is the other entry of the bundle.
 *
 * The id (`ID` in fields.ts) and the option keys are stored in the schema of
 * every project which uses the interface: never rename them.
 */
export default defineInterface({
	id: ID,
	name: 'Inline Repeater',
	description: 'A list of rows which are edited in place, stored as the Repeater stores it',
	icon: 'view_agenda',
	component: InterfaceComponent,
	types: ['json'],
	recommendedDisplays: [ID],
	group: 'selection',
	// A settings form of our own, since the sub-fields are stored in another
	// shape than they are edited in. The app mounts a component it finds here
	// (app/src/modules/settings/routes/data-model/field-detail/shared/extension-options.vue:35-39, 91-98),
	// as it does for the stock Repeater (app/src/interfaces/list/index.ts:15).
	// The published type of `options` leaves components out, hence the cast.
	options: OptionsComponent as unknown as Options,
	preview,
});
