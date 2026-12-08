import { defineInterface } from '@directus/extensions-sdk';
import type { InterfaceConfig } from '@directus/types';
import InterfaceComponent from './interface.vue';
import OptionsComponent from './options.vue';
import preview from './preview';

/**
 * Relations (JSON)
 *
 * A field which links to items of one or more collections and keeps the links as a JSON array on the item itself:
 * no junction collection and no Directus relation. In the form it does what Many to One, Many to Many and Builder
 * (M2A) do, and three things they cannot: fields on each link which are kept in the value, picking items through
 * another item, and use as a field of a Repeater.
 *
 * `relational` stays false although the field sits with the relational interfaces: the Repeater offers its rows only
 * interfaces which are not relational (app/src/interfaces/_system/system-interface/system-interface.vue:35-36 in
 * Directus 11.17.4), and there is no relation for the app to set up. `group` alone decides where the interface is
 * listed when a field is made (app/src/modules/settings/routes/data-model/field-detail/field-detail-simple/field-detail-simple.vue:44-88).
 *
 * The id, the option keys and the format of the value are stored in the projects which use the interface: never
 * rename them. The options are a component: `shared/option-fields.ts` says why.
 */
export default defineInterface({
	id: 'list-json-relations',
	name: 'Relations (JSON)',
	description:
		'Links to items of one or more collections, kept as JSON on the item itself: with fields on each link, picking through another item, and use inside a Repeater',
	icon: 'link',
	component: InterfaceComponent,
	types: ['json'],
	localTypes: ['standard'],
	relational: false,
	group: 'relational',
	recommendedDisplays: ['json-relations-labels'],
	// The type of `options` names the fields and the function, and a component only as Vue's own options object.
	options: OptionsComponent as unknown as InterfaceConfig['options'],
	preview,
});
