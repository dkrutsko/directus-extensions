<script setup lang="ts">
// The picker itself: the plane and its slider, the new colour above the old one (compare.vue), the eyedropper, and
// the numbers in two columns (red, green, blue and opacity; hue, saturation, brightness and the hex colour). The
// letter in front of a number puts that component on the slider, and the plane then shows the other two of its
// family. The button in front of the hex colour copies it, and has a menu with the colour in other forms (copy.ts).
// Where the field names colours to compare with, a line under the numbers shows the contrast of the new colour
// with each (contrast.vue). Under all of that is one row with the swatches of the presets and of the colours which
// were picked last (swatches.vue) and, in the `actions` slot, the buttons of the dialog the picker is in. One click
// on a swatch picks its colour; two say that it is the colour which is wanted (`select`), as the main button of the
// dialog does.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The body of the picker is laid out from left to right in every language: the plane is a picture of the colour
//   space, and its axes are not text. The row under it follows the language, as the buttons of a dialog do.
// - A line parts the row at the foot from what is above it, whether or not the field has swatches. In a window
//   narrower than 36rem the app stacks the buttons of a dialog over its whole width, the main one first
//   (app/src/components/v-dialog.vue:213-227 in Directus 11.17.4). The row does the same there, under the
//   swatches.
// - The checks behind a colour which is not solid are made of two theme tokens (`--cp-check`), here for the parts
//   of the picker which show such a colour.
// - The buttons are the app's secondary ones in small: a ground without a border. The letter which is on is drawn
//   as the app draws the chosen one of a set of choices, in the primary colour.
// - Four rows of numbers are as high as the plane, so the two end on one line: the gap between the rows is what
//   the plane leaves of its height.
// - The menu of the copy button is the app's, which draws it outside the picker, at the end of the page. The
//   button says that it has one with a small corner at its lower end, as a tool with more tools behind it does.
//   The corner is a square cut in half and not a border: a contrast theme draws every border, also a clear one.
// - `forced-color-adjust: none` is on the letter which is on: without it the browser lays a plate in the colour of
//   the page behind the letter, which hides it on the highlight.
import { computed, nextTick, ref, watch } from 'vue';
import { isPlainColorText, parseHex, toCss, toHslCss, type Rgb } from './color';
import Compare from './compare.vue';
import Contrast from './contrast.vue';
import { useCopyMenu } from './copy';
import { cssColor } from './css';
import { useTexts } from './i18n';
import type { Preset } from './options';
import Plane from './plane.vue';
import {
	AXES,
	bytesOf,
	fromHex,
	hexDigits,
	hexOf,
	isWholeHex,
	LIMITS,
	moved,
	numbersOf,
	picking,
	positionOf,
	SUFFIXES,
	withNumber,
	type Field,
	type Mode,
	type Picked,
	type Position,
} from './picker';
import type { Input } from './scrub';
import Scrub from './scrub.vue';
import Swatches from './swatches.vue';

const props = defineProps<{
	/** The colour being picked. */
	modelValue: Picked;
	/** The colour to compare with, or `null` when the field was empty. */
	old: Picked | null;
	opacity: boolean;
	presets: Preset[];
	/** The colours which were picked last, as hex colours. */
	recent: string[];
	/** The component the slider starts on. */
	startMode: Mode;
	/** The colour of the card the picker is on, or `null` when it is not known. */
	ground: Rgb | null;
	/** How the pointer changes a number. */
	input: Input;
	/** The colours to show the contrast with: solid ones, each with its name. */
	contrast: Preset[];
}>();

const emit = defineEmits<{
	'update:modelValue': [picked: Picked];
	'update:old': [picked: Picked];
	/** The component which was put on the slider, so the next opening can start there. */
	mode: [mode: Mode];
	/** The colour which is picked is the one which is wanted. */
	select: [];
}>();

const text = useTexts();

interface Row {
	field: Field;
	/** The letter on the button in front of the number. It is the same in every language, as RGB and HSB are. */
	letter: string;
	sensitivity: number;
	/** The mode which the button turns on. Opacity has none: its button makes the colour solid. */
	mode: Mode | null;
}

const RGB: Row[] = [
	{ field: 'red', letter: 'R', sensitivity: 0.3, mode: 'red' },
	{ field: 'green', letter: 'G', sensitivity: 0.3, mode: 'green' },
	{ field: 'blue', letter: 'B', sensitivity: 0.3, mode: 'blue' },
];

const ALPHA: Row = { field: 'alpha', letter: 'A', sensitivity: 0.1, mode: null };

const HSB: Row[] = [
	{ field: 'hue', letter: 'H', sensitivity: 0.4, mode: 'hue' },
	{ field: 'saturation', letter: 'S', sensitivity: 0.1, mode: 'saturation' },
	{ field: 'brightness', letter: 'B', sensitivity: 0.1, mode: 'brightness' },
];

/** What a component is called, in the user's language. */
const nameOf = (field: Field) => text(field === 'alpha' ? 'opacity' : field);

const mode = ref<Mode>(props.startMode);

const columns = computed(() => [props.opacity ? [...RGB, ALPHA] : RGB, HSB]);
const numbers = computed(() => numbersOf(props.modelValue));
const position = computed(() => positionOf(props.modelValue, mode.value));
const axes = computed(() => AXES[mode.value]);

/** One press of an arrow key is one whole number of the component on that axis. */
const steps = computed<Position>(() => ({ x: 1 / LIMITS[axes.value.x], y: 1 / LIMITS[axes.value.y], z: 1 / LIMITS[axes.value.z] }));

const say = (field: Field) => `${nameOf(field)} ${numbers.value[field]}${SUFFIXES[field]}`;
const planeLabel = computed(() => text(`plane_${mode.value}`));
const planeText = computed(() => `${say(axes.value.x)}, ${say(axes.value.y)}`);

function set(picked: Picked) {
	emit('update:modelValue', picked);
}

function onMove(to: Position) {
	set(moved(props.modelValue, mode.value, to));
}

function onNumber(field: Field, value: number) {
	set(withNumber(props.modelValue, field, value));
}

function onLetter(row: Row) {
	if (!row.mode) return set({ ...props.modelValue, a: 1 });

	mode.value = row.mode;
	emit('mode', row.mode);
}

function keepNew() {
	emit('update:old', props.modelValue);
}

function backToOld() {
	if (props.old) set(props.old);
}

// The hex colour: what is typed is taken as soon as it is a whole colour, and written out in full on leaving.
// The box is drawn inside a loop, where a template ref would be a list, so the handlers take it from the event.
const hexText = ref<string | null>(null);
let hexBefore: Picked | null = null;

const hex = computed(() => hexOf(props.modelValue, props.opacity).slice(1));
const hexShown = computed(() => hexText.value ?? hex.value);

// What is typed stays in the box until something else changes the colour: a number, the plane, a preset. The box
// then shows what the colour has become.
watch(hex, (now) => {
	const typed = hexText.value;
	if (typed === null) return;

	const spelt = isWholeHex(typed, props.opacity) ? fromHex(typed, props.opacity, props.modelValue) : null;
	if (!spelt || hexOf(spelt, props.opacity).slice(1) !== now) hexText.value = now;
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
	if (picked) set(picked);
}

/**
 * A colour which is pasted is taken in any form the browser reads: a hex colour with its `#`, `rgb(…)`, `hsl(…)`,
 * a name. Hex digits which are not yet a colour are pasted as they are, to be typed on; anything else is not
 * pasted at all, since the box would keep the letters of it which happen to be hex digits.
 */
async function onHexPaste(event: ClipboardEvent) {
	const element = event.target as HTMLInputElement;
	const text = event.clipboardData?.getData('text/plain').trim() ?? '';
	const color = parseHex(text) ?? (isPlainColorText(text) ? cssColor(text, element.parentElement) : null);

	if (!color) {
		if (!/^#?[0-9a-f]*$/i.test(text)) event.preventDefault();
		return;
	}

	event.preventDefault();

	const picked = picking(color, props.opacity, props.modelValue);
	set(picked);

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

	if (event.key === 'Escape' && hexBefore) set(hexBefore);
	else hexBefore = props.modelValue;

	hexText.value = null;
	await nextTick();

	if (document.activeElement !== element) return;
	hexText.value = hex.value;
	await nextTick();
	element.select();
}

/** The colour in the forms it can be copied in. The first is the one a click on the button copies. */
const formats = computed(() => {
	const color = bytesOf(props.modelValue);
	const alpha = props.opacity ? props.modelValue.a : 1;

	return [
		{ name: 'hex', text: `#${hex.value}` },
		{ name: 'rgb', text: toCss(color, alpha) },
		{ name: 'hsl', text: toHslCss(color, alpha) },
	];
});

const { copied, menu, menuShift, hot, keepMenu, keepList, copy, onCopyClick, onCopyDown, endHold, openFormats, onCopyKey, onFormatKey } = useCopyMenu(formats);

// The eyedropper of the browser, where it has one: it picks a colour from anywhere on the screen.
interface EyeDropper {
	open(): Promise<{ sRGBHex: string }>;
}

const Dropper = (globalThis as { EyeDropper?: new () => EyeDropper }).EyeDropper;
const canSample = typeof Dropper === 'function';
const sampling = ref(false);

async function sample() {
	if (!Dropper || sampling.value) return;
	sampling.value = true;

	try {
		const { sRGBHex } = await new Dropper().open();
		const color = parseHex(sRGBHex);

		// The eyedropper knows no opacity: the one which is set stays.
		if (color) set(picking({ ...color, a: props.modelValue.a }, true, props.modelValue));
	} catch {
		// Escape ends the sampling without a colour, and the colour which was picked stays.
	} finally {
		sampling.value = false;
	}
}

function useColor(color: string) {
	const picked = fromHex(color, props.opacity, props.modelValue);
	if (picked) set(picked);
}

/** Two clicks on a swatch: the first has picked its colour, and the second says that it is the one. */
function choose(color: string) {
	useColor(color);
	emit('select');
}
</script>

<template>
	<div class="cp-picker">
		<div class="cp-body" dir="ltr">
			<div class="cp-main">
				<Plane :mode="mode" :position="position" :steps="steps" :label="planeLabel" :value-text="planeText" @move="onMove" />
				<Plane slider :mode="mode" :position="position" :steps="steps" :label="nameOf(axes.z)" :value-text="say(axes.z)" @move="onMove" />

				<div class="cp-side">
					<Compare :model-value="modelValue" :old="old" :opacity="opacity" :ground="ground" @keep="keepNew" @back="backToOld" />

					<button
						v-if="canSample"
						v-tooltip="text('sample')"
						type="button"
						class="cp-button cp-sample"
						:class="{ 'cp-on': sampling }"
						:aria-label="text('sample')"
						@click="sample"
					>
						<v-icon name="colorize" />
					</button>
				</div>
			</div>

			<div class="cp-numbers">
				<div v-for="(rows, index) in columns" :key="index" class="cp-column">
					<div v-for="row in rows" :key="row.field" class="cp-row">
						<button
							v-tooltip="row.mode ? text('on_slider', { name: nameOf(row.field) }) : text('solid')"
							type="button"
							class="cp-button cp-letter"
							:class="{ 'cp-on': row.mode === mode }"
							:aria-label="row.mode ? text('on_slider', { name: nameOf(row.field) }) : text('solid')"
							:aria-pressed="row.mode ? row.mode === mode : undefined"
							:data-field="row.field"
							@click="onLetter(row)"
						>
							{{ row.letter }}
						</button>
						<Scrub
							:model-value="numbers[row.field]"
							:max="LIMITS[row.field]"
							:label="nameOf(row.field)"
							:suffix="SUFFIXES[row.field]"
							:sensitivity="row.sensitivity"
							:input="input"
							:data-field="row.field"
							@update:model-value="onNumber(row.field, $event)"
						/>
					</div>

					<div v-if="index === 1" class="cp-row">
						<v-menu :ref="keepMenu" placement="bottom-end" :offset-x="menuShift" @update:model-value="menu = $event">
							<template #activator>
								<button
									v-tooltip="menu ? null : copied ? text('copied') : text('copy_tip')"
									type="button"
									class="cp-button cp-letter cp-copy"
									:class="{ 'cp-done': copied }"
									:aria-label="text('copy_label')"
									aria-haspopup="menu"
									:aria-expanded="menu"
									data-field="hex"
									@click="onCopyClick"
									@pointerdown="onCopyDown"
									@pointerup="endHold"
									@pointerleave="endHold"
									@pointercancel="endHold"
									@contextmenu.prevent="openFormats($event, false)"
									@keydown="onCopyKey"
								>
									<v-icon :name="copied ? 'check' : 'content_copy'" small />
								</button>
							</template>

							<v-list :ref="keepList" class="cp-formats" dir="ltr" role="menu" :aria-label="text('copy_as')" @keydown="onFormatKey">
								<v-list-item
									v-for="(format, at) in formats"
									:key="format.name"
									clickable
									:active="at === hot"
									role="menuitem"
									:data-format="format.name"
									@click="copy(format.text)"
								>
									<v-list-item-content>
										<span class="cp-format">{{ format.text }}</span>
									</v-list-item-content>
								</v-list-item>
							</v-list>
						</v-menu>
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
					</div>
				</div>
			</div>
		</div>

		<Contrast :model-value="modelValue" :opacity="opacity" :colors="contrast" :ground="ground" @update:model-value="set" />

		<div class="cp-foot">
			<Swatches :presets="presets" :recent="recent" :opacity="opacity" :ground="ground" @pick="useColor" @select="choose" />

			<div class="cp-actions">
				<slot name="actions" />
			</div>
		</div>
	</div>
</template>

<style scoped>
.cp-picker {
	--cp-plane-size: 220px;
	--cp-slider-size: 24px;
	--cp-row-size: 44px;
	--cp-gap: 16px;
	--cp-check: conic-gradient(
			var(--theme--background-accent) 25%,
			var(--theme--background) 0 50%,
			var(--theme--background-accent) 0 75%,
			var(--theme--background) 0
		)
		0 0 / 12px 12px;

	display: flex;
	flex-direction: column;
	gap: 20px;
	color: var(--theme--foreground);
	font-family: var(--theme--fonts--sans--font-family);
	line-height: 1.2;
	text-align: start;
}

.cp-body {
	display: flex;
	flex-wrap: wrap;
	gap: 20px 24px;
	align-items: flex-start;
}

@media (width < 26rem) {
	.cp-picker {
		--cp-plane-size: 180px;
		--cp-row-size: 36px;
	}
}

.cp-main {
	display: flex;
	flex: none;
	gap: var(--cp-gap);
}

.cp-side {
	display: flex;
	flex: none;
	flex-direction: column;
	align-items: center;
	inline-size: 64px;
	block-size: var(--cp-plane-size);
}

.cp-button {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	margin: 0;
	padding: 0;
	border: var(--theme--border-width) solid transparent;
	border-radius: var(--theme--border-radius);
	background-color: var(--theme--background-normal);
	color: var(--theme--foreground);
	font: inherit;
	font-weight: 600;
	cursor: pointer;
	transition: var(--fast, 125ms) var(--transition, ease);
	transition-property: background-color, border-color, color;
}

.cp-button:hover {
	background-color: var(--theme--background-accent);
}

.cp-button:focus-visible {
	outline: var(--focus-ring-width, 2px) solid var(--focus-ring-color, var(--theme--primary));
	outline-offset: 2px;
}

.cp-button.cp-on {
	border-color: var(--theme--primary);
	background-color: var(--theme--primary-background);
	color: var(--theme--primary);
}

.cp-copy {
	--v-icon-color: currentcolor;

	position: relative;
}

.cp-copy::after {
	position: absolute;
	inset-block-end: 4px;
	inset-inline-end: 4px;
	inline-size: 6px;
	block-size: 6px;
	background-color: currentcolor;
	content: '';
	opacity: 0.5;
	clip-path: polygon(100% 0, 100% 100%, 0 100%);
}

.cp-format {
	font-family: var(--theme--fonts--monospace--font-family);
	white-space: nowrap;
}

.cp-button.cp-done {
	--v-icon-color: var(--theme--success);

	border-color: var(--theme--success);
}

.cp-sample {
	--v-icon-color: currentcolor;

	align-self: stretch;
	block-size: var(--cp-row-size);
	margin-block-start: auto;
}

.cp-numbers {
	display: flex;
	flex: 1 1 260px;
	gap: var(--cp-gap);
	min-inline-size: 0;
}

.cp-column {
	display: flex;
	flex: 1 1 0;
	flex-direction: column;
	gap: calc((var(--cp-plane-size) - 4 * var(--cp-row-size)) / 3);
	min-inline-size: 0;
}

.cp-row {
	display: flex;
	gap: 6px;
	block-size: var(--cp-row-size);
}

.cp-letter {
	inline-size: var(--cp-row-size);
}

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

.cp-foot {
	display: flex;
	flex-wrap: wrap;
	gap: 16px;
	padding-block-start: 20px;
	border-block-start: var(--theme--border-width) solid var(--theme--border-color-subdued);
}

.cp-actions {
	display: flex;
	flex: none;
	gap: 0.6875rem;
	align-self: flex-end;
	margin-inline-start: auto;
}

@media (width < 36rem) {
	.cp-foot {
		flex-direction: column;
		flex-wrap: nowrap;
	}

	.cp-actions {
		--v-button-min-width: 100%;

		flex-direction: column-reverse;
		align-self: stretch;
		gap: 1.125rem;
		margin-inline-start: 0;
	}
}

@media (prefers-reduced-motion: reduce) {
	.cp-button {
		transition: none;
	}
}

@media (forced-colors: active) {
	.cp-button.cp-on {
		border-color: Highlight;
		background-color: Highlight;
		color: HighlightText;
		forced-color-adjust: none;
	}

	.cp-button:focus-visible {
		outline-color: Highlight;
	}

	.cp-copy::after {
		background-color: ButtonText;
		opacity: 1;
		forced-color-adjust: none;
	}
}
</style>
