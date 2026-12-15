<script setup lang="ts">
// The box of the hex colour: six digits, or eight where the field takes an opacity and the colour is not solid.
// What is typed is taken as soon as it is a whole colour, and written out in full on leaving. A colour which is
// pasted may be in another form. Enter keeps what was typed, and Escape puts back what was there.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The box is an input of the app in small: its border, its ground and the ring it has with the focus are the
//   theme's tokens for an input. It takes the width the copy button leaves in its row.
// - The digits are drawn in capitals, as they are stored, whatever is typed.
import { computed, nextTick, ref, watch } from 'vue';
import { isPlainColorText, parseHex } from './color';
import { cssColor } from './css';
import { useTexts } from './i18n';
import { fromHex, hexDigits, hexOf, isWholeHex, picking, type Picked } from './picker';

const props = defineProps<{
	/** The colour being picked. */
	modelValue: Picked;
	opacity: boolean;
}>();

const emit = defineEmits<{ 'update:modelValue': [picked: Picked] }>();

const text = useTexts();

const hexText = ref<string | null>(null);
let hexBefore: Picked | null = null;

const hex = computed(() => hexOf(props.modelValue, props.opacity).slice(1));
const hexShown = computed(() => hexText.value ?? hex.value);

// What is typed stays in the box until something else changes the colour: a number, the plane, a preset. The box
// then shows what the colour has become, and that is what Escape puts back.
watch(hex, (now) => {
	const typed = hexText.value;
	if (typed === null) return;

	const spelt = isWholeHex(typed, props.opacity) ? fromHex(typed, props.opacity, props.modelValue) : null;
	if (spelt && hexOf(spelt, props.opacity).slice(1) === now) return;

	hexText.value = now;
	hexBefore = props.modelValue;
});

function onHexFocus(event: FocusEvent) {
	hexBefore = props.modelValue;
	hexText.value = hex.value;
	(event.target as HTMLInputElement).select();
}

function onHexInput(event: Event) {
	const element = event.target as HTMLInputElement;
	const digits = hexDigits(element.value, props.opacity);

	hexText.value = digits;
	if (element.value !== digits) element.value = digits;

	if (!isWholeHex(digits, props.opacity)) return;

	const picked = fromHex(digits, props.opacity, props.modelValue);
	if (picked) emit('update:modelValue', picked);
}

/**
 * A colour which is pasted is taken in any form the browser reads: a hex colour with its `#`, `rgb(…)`, `hsl(…)`,
 * a name. Hex digits which are not yet a colour are pasted as they are, to be typed on; anything else is not
 * pasted at all, since the box would keep the letters of it which happen to be hex digits.
 */
async function onHexPaste(event: ClipboardEvent) {
	const element = event.target as HTMLInputElement;
	const pasted = event.clipboardData?.getData('text/plain').trim() ?? '';
	const color = parseHex(pasted) ?? (isPlainColorText(pasted) ? cssColor(pasted, element.parentElement) : null);

	if (!color) {
		if (!/^#?[0-9a-f]*$/i.test(pasted)) event.preventDefault();
		return;
	}

	event.preventDefault();

	const picked = picking(color, props.opacity, props.modelValue);
	emit('update:modelValue', picked);

	hexText.value = hexOf(picked, props.opacity).slice(1);
	await nextTick();
	if (document.activeElement === element) element.select();
}

function onHexBlur() {
	hexText.value = null;
	hexBefore = null;
}

/** Enter keeps what was typed and Escape puts back what was there; both write the colour out in full and select it. */
async function onHexKeydown(event: KeyboardEvent) {
	if (event.key !== 'Enter' && event.key !== 'Escape') return;
	if (event.altKey || event.ctrlKey || event.metaKey) return;

	// The dialog around the picker closes on Escape; here the key only ends the typing.
	event.preventDefault();
	event.stopPropagation();

	const element = event.target as HTMLInputElement;

	if (event.key === 'Escape' && hexBefore) emit('update:modelValue', hexBefore);
	else hexBefore = props.modelValue;

	hexText.value = null;
	await nextTick();

	if (document.activeElement !== element) return;
	hexText.value = hex.value;
	await nextTick();
	element.select();
}
</script>

<template>
	<input
		class="cp-hex"
		type="text"
		autocomplete="off"
		autocapitalize="characters"
		spellcheck="false"
		:aria-label="text('hex')"
		:maxlength="opacity ? 8 : 6"
		:value="hexShown"
		@focus="onHexFocus"
		@input="onHexInput"
		@paste="onHexPaste"
		@blur="onHexBlur"
		@keydown="onHexKeydown"
	/>
</template>

<style scoped>
.cp-hex {
	box-sizing: border-box;
	flex: 1 1 0;
	min-inline-size: 0;
	margin: 0;
	padding: 0 8px;
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	border-radius: var(--theme--border-radius);
	outline: 0;
	background-color: var(--theme--form--field--input--background);
	color: var(--theme--form--field--input--foreground);
	font: inherit;
	font-family: var(--theme--fonts--monospace--font-family);
	text-align: start;
	text-transform: uppercase;
	appearance: none;
}

.cp-hex:hover {
	border-color: var(--theme--form--field--input--border-color-hover);
}

.cp-hex:focus {
	border-color: var(--theme--form--field--input--border-color-focus);
	box-shadow: var(--theme--form--field--input--box-shadow-focus);
}

@media (forced-colors: active) {
	.cp-hex:focus {
		border-color: Highlight;
	}
}
</style>
