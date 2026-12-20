<script setup lang="ts">
import { computed } from 'vue';
import { useAppText, useTexts } from './i18n';
import { NEW_ITEM } from './rows';
import { fromSettings, settingsForm, toSettings } from './settings';

/**
 * The settings of the interface in Settings, Data Model.
 *
 * One stock form whose fields are described in settings.ts. The sub-fields
 * are edited with the stock Repeater, a field of that form like any other,
 * so they are edited as in the settings of the stock Repeater and stored in
 * its shape.
 *
 * The app hands a settings component all options of the field as `value` and
 * takes all of them back with `input`
 * (app/src/modules/settings/routes/data-model/field-detail/shared/extension-options.vue:91-98
 * in Directus 11.17.4). The form is that of a new item, as the app's own
 * form of options is (the same file, line 88).
 */
defineOptions({ inheritAttrs: false });

const props = defineProps<{ value?: unknown }>();
const emit = defineEmits<{ input: [value: Record<string, unknown>] }>();

const text = useTexts();
const t = useAppText();

const fields = computed(() => settingsForm(text, t, props.value));

// The values are also the form's initial values, so that it marks no option as
// edited. What it reports may then hold only some of its keys, which
// `fromSettings` lays over the options as they are.
const values = computed(() => toSettings(props.value));
</script>

<template>
	<v-form
		class="inline-repeater-options"
		:fields="fields"
		:model-value="values"
		:initial-values="values"
		:primary-key="NEW_ITEM"
		@update:model-value="emit('input', fromSettings(props.value, $event))"
	/>
</template>
