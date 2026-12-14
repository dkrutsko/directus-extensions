<script setup lang="ts">
// The swatches at the foot of the picker: the default colours and the presets of the field and, after a thin
// line, the colours which were picked last. One click on a swatch picks its colour (`pick`); two say that it is
// the colour which is wanted (`select`). Without a swatch there is nothing.
//
// It is a component of its own so that it is drawn once: the picker is drawn anew for every step of a drag, and
// the app's tooltip sets itself up again on every element which has one each time
// (app/src/directives/tooltip.ts:29-51 in Directus 11.17.4). Nothing this row shows changes with the colour
// being picked.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The swatches take the width the buttons of the dialog leave and wrap in it. One line of them is centred on
//   the buttons; more lines are higher than the buttons, which then stand at the end of the row. Where the
//   buttons leave less room than nine swatches take (`--cp-count`), the swatches have a line of their own above
//   the buttons, and in a window narrower than 36rem always.
// - The presets and the recent colours are one set with one place in the order of the Tab key: the arrow keys
//   move among them, as in a toolbar. A thin line parts the two kinds. It stands in the gap between two swatches
//   and takes no room of its own (its margins take back its width and one gap), so a swatch after it is in the
//   same column as the ones of the line above, and it never begins a line.
// - A swatch has no border, as the app's have none, but one whose colour is hard to tell from the card
//   (`cp-faint`). The border is inside the size of the swatch, so it moves nothing.
// - A swatch says again that it is round where it has the focus: the app gives every button which has the focus
//   the radius of its ring (app/src/styles/_base.scss:45-49), with a selector which wins over the one of the
//   swatch.
// - A colour reaches the page through a style binding of a background, as numbers only, over the checks of the
//   picker (`--cp-check`). `forced-color-adjust: none` keeps the swatches in their colours under a contrast theme.
import { computed, ref } from 'vue';
import { faintOn, toCss, type Rgb } from './color';
import { useTexts } from './i18n';
import type { Preset } from './options';
import { bytesOf, fromHex, nextSwatch, type Picked } from './picker';

const props = defineProps<{
	/** The default colours and the presets of the field, each with its name. */
	presets: Preset[];
	/** The colours which were picked last, as hex colours. */
	recent: string[];
	opacity: boolean;
	/** The colour of the card the picker is on, or `null` when it is not known. */
	ground: Rgb | null;
}>();

const emit = defineEmits<{ pick: [color: string]; select: [color: string] }>();

const text = useTexts();

/** A colour as it is where the field takes an opacity. */
const clear = (picked: Picked | null) => (picked ? toCss(bytesOf(picked), picked.a) : undefined);

/** Whether a swatch needs its border: it has no colour, or one which is hard to tell from the card. */
const faint = (picked: Picked | null) => !picked || !props.ground || faintOn({ ...bytesOf(picked), a: props.opacity ? picked.a : 1 }, props.ground);

const swatches = computed(() => props.presets.map((preset) => ({ ...preset, picked: fromHex(preset.color, props.opacity) })));
const recents = computed(() => props.recent.map((color) => ({ color, picked: fromHex(color, props.opacity) })));

// The presets and the recent colours are one set for the keyboard: one of them takes the focus from the Tab key,
// and the arrow keys move it.
const dots = ref<HTMLElement | null>(null);
const dotAt = ref(0);
const dotCount = computed(() => swatches.value.length + recents.value.length);
const dotNow = computed(() => Math.min(dotAt.value, Math.max(0, dotCount.value - 1)));

function onDotKey(event: KeyboardEvent) {
	const row = dots.value;
	if (!row || event.altKey || event.ctrlKey || event.metaKey) return;

	const list = [...row.querySelectorAll<HTMLElement>('.cp-dot')];
	const places = list.map((dot) => ({ x: dot.offsetLeft, y: dot.offsetTop }));
	const to = nextSwatch(places, list.indexOf(event.target as HTMLElement), event.key, getComputedStyle(row).direction === 'rtl');
	if (to === null) return;

	event.preventDefault();
	event.stopPropagation();

	dotAt.value = to;
	list[to]?.focus();
}

/** The presets stand beside the buttons while there is room for this many of them in a line, or for all of fewer. */
const BESIDE = 9;
</script>

<template>
	<div
		v-if="dotCount > 0"
		ref="dots"
		class="cp-presets"
		role="toolbar"
		:aria-label="recents.length ? text('presets_recent') : text('presets')"
		:style="{ '--cp-count': Math.min(dotCount, BESIDE) }"
		@keydown="onDotKey"
	>
		<button
			v-for="(preset, index) in swatches"
			:key="index"
			v-tooltip="preset.name"
			type="button"
			class="cp-dot cp-preset"
			:class="{ 'cp-faint': faint(preset.picked) }"
			:aria-label="preset.name"
			:data-color="preset.color"
			:tabindex="index === dotNow ? 0 : -1"
			@focus="dotAt = index"
			@click="emit('pick', preset.color)"
			@dblclick="emit('select', preset.color)"
		>
			<span :style="{ backgroundColor: clear(preset.picked) }"></span>
		</button>

		<span v-if="swatches.length && recents.length" class="cp-rule" role="separator" aria-orientation="vertical"></span>

		<button
			v-for="(entry, index) in recents"
			:key="entry.color"
			v-tooltip="text('recent_tip', { color: entry.color })"
			type="button"
			class="cp-dot cp-recent"
			:class="{ 'cp-faint': faint(entry.picked) }"
			:aria-label="text('recent_label', { color: entry.color })"
			:data-color="entry.color"
			:tabindex="swatches.length + index === dotNow ? 0 : -1"
			@focus="dotAt = swatches.length + index"
			@click="emit('pick', entry.color)"
			@dblclick="emit('select', entry.color)"
		>
			<span :style="{ backgroundColor: clear(entry.picked) }"></span>
		</button>
	</div>
</template>

<style scoped>
.cp-presets {
	display: flex;
	flex: 1 1 calc(var(--cp-count) * 28px - 8px);
	flex-wrap: wrap;
	align-content: center;
	gap: 8px;
	min-inline-size: 0;
}

.cp-rule {
	flex: none;
	inline-size: var(--theme--border-width);
	block-size: 20px;
	margin-inline: calc((-8px - var(--theme--border-width)) / 2);
	border-radius: var(--theme--border-width);
	background-color: var(--theme--border-color);
}

.cp-dot {
	box-sizing: border-box;
	flex: none;
	inline-size: 20px;
	block-size: 20px;
	margin: 0;
	padding: 0;
	overflow: hidden;
	border: 0;
	border-radius: 50%;
	background: var(--cp-check);
	cursor: pointer;
	forced-color-adjust: none;
	transition: transform var(--fast, 125ms) var(--transition, ease);
}

.cp-dot.cp-faint {
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
}

.cp-dot > span {
	display: block;
	block-size: 100%;
}

.cp-dot:hover {
	transform: scale(1.2);
}

.cp-dot:focus-visible {
	border-radius: 50%;
	outline: var(--focus-ring-width, 2px) solid var(--focus-ring-color, var(--theme--primary));
	outline-offset: 2px;
}

@media (width < 36rem) {
	.cp-presets {
		flex: none;
	}
}

@media (prefers-reduced-motion: reduce) {
	.cp-dot {
		transition: none;
	}
}

@media (forced-colors: active) {
	.cp-dot:focus-visible {
		outline-color: Highlight;
	}
}
</style>
