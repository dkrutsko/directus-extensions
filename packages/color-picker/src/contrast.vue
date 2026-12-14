<script setup lang="ts">
// The line of the contrast: how well the colour being picked reads on each colour the field names. One contrast is
// two letters in the two colours, the ratio of WCAG 2, and a sign for what the ratio is enough for. One which is
// not enough for text is a button, which picks the nearest colour of the same hue that is. Without colours to
// compare with there is no line.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The line is a grid of columns of one width, five of them in the full dialog and fewer in a narrow window. The
//   ratio has a box as wide as its widest form, which hidden texts size, and ends at the end of it, so nothing in
//   the line moves when a ratio changes. The hidden texts are that form in each of the ten digits: tabular digits
//   are not all as wide where the system fits every glyph to whole pixels, as Linux does, and there `11.82:1` is
//   wider than `21.00:1`. A line like the one above the buttons of the dialog parts it from the numbers.
// - A contrast is two letters in a pair of squares, the new colour on the other one and the other one on the new
//   colour, then the ratio and a sign: two ticks, one tick, a large letter, a cross. The sign has the colour of
//   the app for success, for a warning or for danger, and never says by colour alone. A square whose colour is
//   hard to tell from the card has a border on its three outer sides: a frame around the pair would lie over the
//   other square too, and show as a pale edge on a dark one.
// - A contrast which is a button has a shade under the pointer. Every contrast has the room for that shade and
//   for the ring of the focus around its content, as padding which a margin takes back: so a button and one which
//   is none are one box, and nothing moves when a click turns the one into the other.
// - `forced-color-adjust: none` keeps the squares in their colours under a contrast theme.
import { computed, nextTick, ref } from 'vue';
import { ENOUGH, needsBorder, parseHex, toCss, type Level, type Rgb } from './color';
import { useTexts } from './i18n';
import type { Preset } from './options';
import { legible, versusOf, type Picked } from './picker';

const props = defineProps<{
	/** The colour being picked. */
	modelValue: Picked;
	opacity: boolean;
	/** The colours to show the contrast with: solid ones, each with its name. */
	colors: Preset[];
	/** The colour of the card the picker is on, or `null` when it is not known. */
	ground: Rgb | null;
}>();

const emit = defineEmits<{ 'update:modelValue': [picked: Picked] }>();

const text = useTexts();

const SIGNS: Record<Level, string> = { aaa: 'done_all', aa: 'check', large: 'format_size', low: 'close' };

/** The colour being picked as the contrast is measured for it: solid, unless the field takes an opacity. */
const measuring = computed<Picked>(() => (props.opacity ? props.modelValue : { ...props.modelValue, a: 1 }));

/**
 * The contrast of the new colour with each colour of the field's option. A colour which is not solid is seen with
 * the other one behind it, so that is what is measured and shown. One which is not enough for text is a button
 * (`fix`), where a colour of the same hue and opacity can be enough.
 */
const versus = computed(() =>
	props.colors.flatMap(({ name, color }) => {
		const other = parseHex(color);
		if (!other) return [];

		const { shown, ratio: measured, level, fix } = versusOf(measuring.value, other);
		const ratio = `${measured.toFixed(2)}:1`;
		const short = level === 'low' || level === 'large' ? level : null;

		return [
			{
				color,
				level,
				ratio,
				fix,
				sign: SIGNS[level],
				// Two lines: the ratio and the colour by its name, and what the ratio is enough for. The second
				// one says so where a click makes it enough.
				label: `${text('contrast_with', { ratio, name })}\n${text(short && fix ? `contrast_${short}_fix` : `contrast_${level}`)}`,
				shown: toCss(shown),
				other: toCss(other),
				otherFaint: needsBorder(other, props.ground),
				shownFaint: needsBorder({ ...shown, a: 1 }, props.ground),
			},
		];
	}),
);

const line = ref<HTMLElement | null>(null);

/**
 * Picks the nearest colour of the same hue which is enough for text on the colour of a contrast (`legible`). The
 * button which was pressed is no button once its contrast is enough: where it had the focus, what it has become
 * takes it, so the keyboard stays where it was and a screen reader says the new contrast.
 */
async function fix(at: number) {
	const other = parseHex(versus.value[at]?.color);
	const found = other && legible(measuring.value, other, ENOUGH);
	if (!found) return;

	const focused = line.value?.children[at] === document.activeElement;

	emit('update:modelValue', { ...found, a: props.modelValue.a });
	if (!focused) return;

	await nextTick();
	await nextTick();
	(line.value?.children[at] as HTMLElement | undefined)?.focus({ preventScroll: true });
}
</script>

<template>
	<div v-if="versus.length" ref="line" class="cp-contrast" role="group" :aria-label="text('contrast')">
		<component
			:is="entry.fix ? 'button' : 'span'"
			v-for="(entry, at) in versus"
			:key="at"
			v-tooltip="entry.label"
			class="cp-versus"
			:class="{ 'cp-fix': entry.fix }"
			:type="entry.fix ? 'button' : undefined"
			:role="entry.fix ? undefined : 'img'"
			:tabindex="entry.fix ? undefined : -1"
			:aria-label="entry.label"
			:data-color="entry.color"
			:data-level="entry.level"
			@click="entry.fix && fix(at)"
		>
			<span class="cp-pair">
				<span :class="{ 'cp-faint': entry.otherFaint }" :style="{ backgroundColor: entry.other, color: entry.shown }">Aa</span>
				<span :class="{ 'cp-faint': entry.shownFaint }" :style="{ backgroundColor: entry.shown, color: entry.other }">Aa</span>
			</span>
			<span class="cp-ratio" dir="ltr">{{ entry.ratio }}</span>
			<v-icon :name="entry.sign" small />
		</component>
	</div>
</template>

<style scoped>
.cp-contrast {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(121px, 1fr));
	gap: 12px 8px;
	padding-block-start: 20px;
	border-block-start: var(--theme--border-width) solid var(--theme--border-color-subdued);
}

.cp-versus {
	--v-icon-color: var(--theme--success);

	display: flex;
	gap: 5px;
	align-items: center;
	min-inline-size: 0;
	margin: -4px;
	padding: 4px;
	border-radius: var(--theme--border-radius);
}

.cp-fix {
	border: 0;
	background: none;
	color: inherit;
	font: inherit;
	text-align: start;
	cursor: pointer;
}

.cp-fix:hover {
	background-color: var(--theme--background-normal);
}

.cp-versus[data-level='large'] {
	--v-icon-color: var(--theme--warning);
}

.cp-versus[data-level='low'] {
	--v-icon-color: var(--theme--danger);
}

.cp-pair {
	display: flex;
	flex: none;
	overflow: hidden;
	border-radius: var(--theme--border-radius);
	font-weight: 600;
	font-size: 11px;
	line-height: 24px;
	text-align: center;
	forced-color-adjust: none;
}

.cp-pair > span {
	position: relative;
	inline-size: 20px;
}

.cp-pair > .cp-faint::after {
	position: absolute;
	inset: 0;
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	content: '';
	pointer-events: none;
}

.cp-pair > .cp-faint:first-child::after {
	border-inline-end: 0;
	border-start-start-radius: var(--theme--border-radius);
	border-end-start-radius: var(--theme--border-radius);
}

.cp-pair > .cp-faint:last-child::after {
	border-inline-start: 0;
	border-start-end-radius: var(--theme--border-radius);
	border-end-end-radius: var(--theme--border-radius);
}

.cp-ratio {
	display: grid;
	flex: none;
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
	text-align: end;
}

.cp-ratio::before {
	block-size: 0;
	overflow: hidden;
	content: '00.00:1\A 11.11:1\A 22.22:1\A 33.33:1\A 44.44:1\A 55.55:1\A 66.66:1\A 77.77:1\A 88.88:1\A 99.99:1';
	white-space: pre;
	visibility: hidden;
}

@media (forced-colors: active) {
	.cp-versus:focus-visible {
		outline-color: Highlight;
	}
}
</style>
