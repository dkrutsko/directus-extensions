<script setup lang="ts">
import { useStores } from '@directus/extensions-sdk';
import { computed } from 'vue';
import { fromForm, optionFields, toForm } from './shared/option-fields';

/**
 * The options of the interface: a stock `v-form` over the fields of `shared/option-fields.ts`, which also says why this
 * is a component. Directus hands a component the options as `value` and takes them back with `input`, in the dialog
 * of a field and in the dialog of a field of a Repeater alike
 * (app/src/interfaces/_system/system-interface-options/system-interface-options.vue:107-113 in Directus 11.17.4).
 *
 * The form has no initial values, so what it emits is all of the options, as in the stock options form (the same
 * file, 96-104), and a default is shown without being stored.
 */
// Directus also hands over the collection of the field. It must not fall through to the form, which would then
// draw the fields of that collection in place of the ones it is given.
defineOptions({ inheritAttrs: false });

const props = defineProps<{ value?: Record<string, unknown> | null }>();
const emit = defineEmits<{ input: [value: Record<string, unknown>] }>();

const { useCollectionsStore } = useStores();
const collections = useCollectionsStore();

const fields = computed(() => optionFields(props.value, (collection) => collections.getCollection(collection)?.name ?? collection));
const form = computed(() => toForm(props.value));
</script>

<template>
	<div class="json-relations-options">
		<v-form :fields="fields" :model-value="form" primary-key="+" @update:model-value="emit('input', fromForm($event ?? {}, value))" />
	</div>
</template>
