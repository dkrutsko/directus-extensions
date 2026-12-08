<script setup lang="ts">
import { computed } from 'vue';
import { useAppText } from './app/i18n';
import { useItemSource } from './app/items';
import { type Labelled, useLabels } from './app/use-labels';
import { prefixOf } from './shared/labels';
import { placeOf, readDisplayOptions } from './shared/options';
import { type Entry, listOf, readEntry } from './shared/value';

/**
 * The labels of the first entries of a Builder (JSON) value as chips, then "+N more", or the number of entries alone.
 * `display.ts` says where the templates come from and how the items are loaded.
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
const options = items.optionsOf(() => props.interfaceOptions);

// A table draws this in every row: only the entries which are shown are read, however many the value holds.
const stored = computed(() => listOf(props.value));

interface Chip {
	entry: Entry | null;
	/** The item of the entry, with the template of the place it was picked at. */
	label: Labelled | null;
	/** What is shown before the item, made of its extra fields. */
	prefix: string | null;
}

const shown = computed<Chip[]>(() => {
	if (own.value.format !== 'labels') return [];

	return stored.value.slice(0, own.value.limit).map((raw) => {
		const entry = readEntry(raw);

		return {
			entry,
			prefix: prefixOf(options.value.prefix, entry),
			label: entry && {
				collection: entry.collection,
				item: entry.item,
				template: items.templateFor(entry.collection, placeOf(options.value.places, entry)?.template),
			},
		};
	});
});

const rest = computed(() => stored.value.length - shown.value.length);

const labels = useLabels(items, () => shown.value.flatMap((chip) => (chip.label ? [chip.label] : [])));

const count = computed(() => {
	const total = stored.value.length;
	return text('item_count', total === 1 ? '1 item' : `${total} items`, total);
});
</script>

<template>
	<span v-if="own.format === 'count'" class="json-relations-labels jrl-count">{{ count }}</span>

	<span v-else class="json-relations-labels">
		<template v-for="(chip, index) in shown" :key="index">
			<v-chip v-if="chip.entry === null || chip.label === null" small disabled class="jrl-chip jrl-off">?</v-chip>

			<v-chip v-else small class="jrl-chip" :class="{ 'jrl-off': labels.stateOf(chip.label) === null }">
				<span v-if="chip.prefix" class="jrl-prefix">{{ chip.prefix }}</span>

				<render-template
					v-if="labels.stateOf(chip.label)"
					:collection="chip.label.collection"
					:item="labels.stateOf(chip.label)"
					:template="chip.label.template"
				/>
				<code v-else-if="labels.stateOf(chip.label) === null">{{ chip.entry.item }}</code>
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
