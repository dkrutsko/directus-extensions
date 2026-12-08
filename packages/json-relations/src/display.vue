<script setup lang="ts">
import { computed } from 'vue';
import { useAppText } from './app/i18n';
import { useItemSource } from './app/items';
import { useLabels } from './app/use-labels';
import { prefixOf } from './shared/labels';
import { readDisplayOptions, readOptions } from './shared/options';
import { type Entry, listOf, readEntry } from './shared/value';

/**
 * The labels of the first entries of a Relations (JSON) value as chips, then "+N more", or the number of entries
 * alone. `display.ts` says where the templates come from and how the items are loaded.
 *
 * An entry whose item cannot be loaded shows its key, greyed: the table of a user who may not read a collection still
 * shows that something is linked, and what.
 */
const props = defineProps<{
	value?: unknown;
	interfaceOptions?: unknown;
	format?: unknown;
	limit?: unknown;
}>();

const items = useItemSource();
const text = useAppText();

const own = computed(() => readDisplayOptions(props));
const options = computed(() => readOptions(props.interfaceOptions));

const entries = computed(() => listOf(props.value).map(readEntry));
const shown = computed(() => (own.value.format === 'labels' ? entries.value.slice(0, own.value.limit) : []));
const rest = computed(() => entries.value.length - shown.value.length);

const labels = useLabels(
	items,
	() => options.value,
	() => shown.value.filter((entry): entry is Entry => entry !== null).map(({ collection, item }) => ({ collection, item })),
);

const count = computed(() => {
	const total = entries.value.length;
	return text('item_count', total === 1 ? '1 item' : `${total} items`, total);
});
</script>

<template>
	<span v-if="own.format === 'count'" class="json-relations-labels jrl-count">{{ count }}</span>

	<span v-else class="json-relations-labels">
		<template v-for="(entry, index) in shown" :key="index">
			<v-chip v-if="entry === null" small disabled class="jrl-chip jrl-off">?</v-chip>

			<v-chip v-else small class="jrl-chip" :class="{ 'jrl-off': labels.stateOf(entry) === null }">
				<span v-if="prefixOf(options.prefix, entry)" class="jrl-prefix">{{ prefixOf(options.prefix, entry) }}</span>

				<render-template
					v-if="labels.stateOf(entry)"
					:collection="entry.collection"
					:item="labels.stateOf(entry)"
					:template="labels.templateOf(entry.collection)"
				/>
				<code v-else-if="labels.stateOf(entry) === null">{{ entry.item }}</code>
				<span v-else class="jrl-loading" />
			</v-chip>
		</template>

		<span v-if="rest > 0" class="jrl-more">+{{ rest }} more</span>
	</span>
</template>

<style scoped>
.json-relations-labels {
	display: inline-flex;
	gap: 4px;
	align-items: center;
	max-inline-size: 100%;
	overflow: hidden;
	vertical-align: middle;
}

.jrl-chip {
	flex: 0 1 auto;
	min-inline-size: 0;
	overflow: hidden;
}

.jrl-chip :deep(.chip-content) {
	display: inline-flex;
	gap: 4px;
	align-items: center;
	min-inline-size: 0;
	overflow: hidden;
	white-space: nowrap;
}

.jrl-off {
	color: var(--theme--foreground-subdued);
}

.jrl-off code {
	font-family: var(--theme--fonts--monospace--font-family);
	font-size: 0.875em;
}

.jrl-prefix {
	font-weight: 600;
}

.jrl-loading {
	display: inline-block;
	inline-size: 3rem;
	block-size: 0.5rem;
	background-color: var(--theme--background-accent);
	border-radius: var(--theme--border-radius);
}

.jrl-more {
	flex: none;
	color: var(--theme--foreground-subdued);
	white-space: nowrap;
}
</style>
