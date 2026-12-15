<script setup lang="ts">
import { computed } from 'vue';
import { useCount, useTexts } from './i18n';
import { shownOf, shownText } from './shown';

/**
 * The Inline Repeater display: one line of text in a layout, the summaries of
 * the first rows and how many more there are, or the number of rows. What it
 * shows is worked out in shown.ts.
 *
 * The app does not call a display for `null`; a list without rows gets the
 * app's own sign for no value. Everything the app passes is declared, and
 * attributes do not fall through.
 */
defineOptions({ inheritAttrs: false });

const props = defineProps<{
	value?: unknown;
	interfaceOptions?: unknown;

	// The options of the display, as stored.
	show?: unknown;
	format?: unknown;
	limit?: unknown;

	// Passed by the app and not needed here.
	interface?: unknown;
	type?: unknown;
	collection?: unknown;
	field?: unknown;
}>();

const text = useTexts();
const count = useCount();

const shown = computed(() => shownOf(props.value, { show: props.show, format: props.format, limit: props.limit }, props.interfaceOptions));
const line = computed(() => shownText(shown.value, (place) => text('row', { number: String(place) }), count));
const more = computed(() => (shown.value.kind === 'rows' && shown.value.rest > 0 ? text('more', { count: String(shown.value.rest) }) : ''));
</script>

<template>
	<value-null v-if="line === null || line === ''" />

	<span v-else class="inline-repeater-display">
		<span class="ird-line" v-text="line" />
		<span v-if="more" class="ird-more" v-text="more" />
	</span>
</template>

<!--
	The line is as wide as its text, and never wider than the cell or the template it stands in: what does not fit
	ends in an ellipsis, as the app's own text cells do. It stays inline, since a display also stands in the middle
	of a template, and sits on the bottom of its line, where cutting it off would otherwise move the baseline.

	.ird-more
		How many rows are not shown. It is never cut off: the summaries before it give way.
-->
<style scoped>
.inline-repeater-display {
	display: inline-flex;
	gap: 0.25rem;
	max-inline-size: 100%;
	vertical-align: bottom;
}

.ird-line {
	min-inline-size: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.ird-more {
	flex: none;
	color: var(--theme--foreground-subdued);
	white-space: nowrap;
}
</style>
