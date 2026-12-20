<script setup lang="ts">
import { computed } from 'vue';
import { readFields } from './fields';
import { useCount, useTexts } from './i18n';
import { BETWEEN, shownOf, shownTemplate, shownText } from './shown';

/**
 * The Inline Repeater display: one line in a layout, the summaries of the
 * first rows and how many more there are, or the number of rows. What it
 * shows is worked out in shown.ts.
 *
 * A summary is drawn by the stock template renderer, as the header of a row
 * in the form is (row.vue): a value goes through the display of its
 * sub-field, so a choice shows its label and a boolean its icon in both
 * places. No more rows are drawn than the display shows, three unless it is
 * set otherwise, so a table of many cells stays cheap. A row whose summary
 * would be empty is named by its place, as in the form.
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

const own = computed(() => ({ show: props.show, format: props.format, limit: props.limit }));
const shown = computed(() => shownOf(props.value, own.value, props.interfaceOptions));

// What the template renderer needs beside a row: the sub-fields, with their displays, and the template.
const fields = computed(() => readFields((props.interfaceOptions as { fields?: unknown } | null | undefined)?.fields));
const template = computed(() => shownTemplate(own.value, props.interfaceOptions));

const rowName = (place: number) => text('row', { number: String(place) });
const line = computed(() => shownText(shown.value, rowName, count));
const more = computed(() => (shown.value.kind === 'rows' && shown.value.rest > 0 ? text('more', { count: String(shown.value.rest) }) : ''));
</script>

<template>
	<value-null v-if="line === null || line === ''" />

	<span v-else-if="shown.kind === 'rows'" class="inline-repeater-display">
		<span class="ird-line">
			<template v-for="(summary, index) in shown.summaries" :key="index">
				<span v-if="index > 0" v-text="BETWEEN" />
				<span v-if="summary === null" v-text="rowName(shown.places[index]!)" />
				<render-template v-else class="ird-row" :fields="fields" :item="shown.items[index]" :template="template" />
			</template>
		</span>

		<span v-if="more" class="ird-more" v-text="more" />
	</span>

	<span v-else class="inline-repeater-display">
		<span class="ird-line" v-text="line" />
	</span>
</template>

<!--
	The line is as wide as its content, and never wider than the cell or the template it stands in: what does not
	fit ends in an ellipsis, as the app's own text cells do. It stays inline, since a display also stands in the
	middle of a template, and sits on the bottom of its line, where cutting it off would otherwise move the baseline.

	.ird-row
		The stock template renderer of one row. By itself it is a block which cuts its own text; here it is a run of
		text in the line, as the app makes a renderer inside a renderer
		(app/src/views/private/components/render-template.vue:176-178 in Directus 11.17.4), so the rows follow each
		other and the line cuts them as one.

	.ird-more
		How many rows are not shown. It is never cut off: the summaries before it give way.
-->
<style scoped>
.inline-repeater-display {
	display: inline-flex;
	gap: 0.25rem;
	align-items: center;
	max-inline-size: 100%;
	vertical-align: bottom;
}

.ird-line {
	min-inline-size: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.ird-line > .ird-row {
	display: inline;
	padding-inline-end: 0;
}

.ird-more {
	flex: none;
	color: var(--theme--foreground-subdued);
	white-space: nowrap;
}
</style>
