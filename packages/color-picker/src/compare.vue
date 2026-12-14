<script setup lang="ts">
// The new colour above the old one, each under or over its caption. The upper colour is the one being picked, the
// lower one the colour the field has. A click on the old one goes back to it (`back`); a click on the new one
// makes it the colour to compare with (`keep`), for a second round. Where the field takes an opacity, each is
// shown twice: solid, and beside that as it is.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The captions are one line each and end in an ellipsis where a translation is longer than the box is wide.
// - A colour reaches the page through a style binding of a background, as numbers only. The checks behind a
//   colour which is not solid are the picker's (`--cp-check`), made of two theme tokens.
// - The box has its frame under its colours: an inset shadow, which the browser draws over the checks of the box
//   and under what is in it. A solid colour covers the frame and a clear one shows it, as much as it shows the
//   checks, so nothing moves and nothing appears at once while the opacity is dragged. A colour which is hard to
//   tell from the card even when solid (`cp-faint`) has the frame over it as well, on its own half of the box:
//   the other half may hold a strong colour, which keeps its size.
// - The ring of the focus is the app's own (app/src/styles/_base.scss:45-49), turned inwards with the app's
//   variable for that, so it is not cut off where the two colours meet.
// - `forced-color-adjust: none` keeps the two colours under a contrast theme.
import { needsBorder, toCss, type Rgb } from './color';
import { useTexts } from './i18n';
import { bytesOf, cssOf, type Picked } from './picker';

const props = defineProps<{
	/** The colour being picked. */
	modelValue: Picked;
	/** The colour to compare with, or `null` when the field was empty. */
	old: Picked | null;
	opacity: boolean;
	/** The colour of the card the picker is on, or `null` when it is not known. */
	ground: Rgb | null;
}>();

const emit = defineEmits<{ keep: []; back: [] }>();

const text = useTexts();

// Each colour solid, and beside it as it is where the field takes an opacity.
const solid = (picked: Picked | null) => (picked ? toCss(bytesOf(picked)) : undefined);

/** Whether a colour needs a frame even when solid: there is none, or it is hard to tell from the card. */
const pale = (picked: Picked | null) => needsBorder(picked && { ...bytesOf(picked), a: 1 }, props.ground);
</script>

<template>
	<span class="cp-caption">{{ text('new') }}</span>
	<div class="cp-compare">
		<button
			v-tooltip="text('new_tip')"
			type="button"
			class="cp-swatch cp-new"
			:class="{ 'cp-faint': pale(modelValue) }"
			:aria-label="text('new_label')"
			@click="emit('keep')"
		>
			<span class="cp-solid" :style="{ backgroundColor: solid(modelValue) }"></span>
			<span v-if="opacity" class="cp-clear"><span :style="{ backgroundColor: cssOf(modelValue) }"></span></span>
		</button>
		<button
			v-tooltip="old ? text('old_tip') : null"
			type="button"
			class="cp-swatch cp-old"
			:class="{ 'cp-none': !old, 'cp-faint': pale(old) }"
			:aria-label="old ? text('old_label') : text('old_none')"
			:disabled="!old"
			@click="emit('back')"
		>
			<span class="cp-solid" :style="{ backgroundColor: solid(old) }"></span>
			<span v-if="opacity" class="cp-clear"><span :style="{ backgroundColor: cssOf(old) }"></span></span>
		</button>
	</div>
	<span class="cp-caption">{{ text('old') }}</span>
</template>

<style scoped>
.cp-caption {
	max-inline-size: 100%;
	overflow: hidden;
	color: var(--theme--foreground-subdued);
	font-size: 12px;
	line-height: 20px;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.cp-compare {
	display: flex;
	flex-direction: column;
	align-self: stretch;
	block-size: 96px;
	overflow: hidden;
	border-radius: var(--theme--border-radius);
	background: var(--cp-check);
	box-shadow: inset 0 0 0 var(--theme--border-width) var(--theme--form--field--input--border-color);
	forced-color-adjust: none;
}

.cp-swatch {
	position: relative;
	display: flex;
	flex: 1 1 0;
	margin: 0;
	padding: 0;
	border: 0;
	background: none;
	cursor: pointer;
}

.cp-swatch:disabled {
	cursor: default;
}

.cp-swatch.cp-faint::after {
	position: absolute;
	inset: 0;
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	content: '';
	pointer-events: none;
}

.cp-new.cp-faint::after {
	border-block-end: 0;
	border-start-start-radius: var(--theme--border-radius);
	border-start-end-radius: var(--theme--border-radius);
}

.cp-old.cp-faint::after {
	border-block-start: 0;
	border-end-start-radius: var(--theme--border-radius);
	border-end-end-radius: var(--theme--border-radius);
}

.cp-swatch:focus-visible {
	--focus-ring-offset: var(--focus-ring-offset-invert, -2px);
}

.cp-solid,
.cp-clear {
	display: block;
	flex: 1 1 0;
}

.cp-clear > span {
	display: block;
	block-size: 100%;
}

.cp-none .cp-solid,
.cp-none .cp-clear {
	visibility: hidden;
}

@media (forced-colors: active) {
	.cp-swatch:focus-visible {
		outline-color: Highlight;
	}
}
</style>
