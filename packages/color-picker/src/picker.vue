<script setup lang="ts">
// The picker itself: the plane and its slider, the new colour above the old one, the eyedropper, and the numbers
// in two columns (red, green, blue and opacity; hue, saturation, brightness and the hex colour). The letter in
// front of a number puts that component on the slider, and the plane then shows the other two of its family.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The picker is laid out from left to right in every language: the plane is a picture of the colour space, and
//   its axes are not text.
// - A colour which is picked reaches the page through style bindings (`--cp-color` and a background), as numbers
//   only. The checks behind a colour which is not solid are made of two theme tokens.
// - `forced-color-adjust: none` keeps the swatches in their colours under a contrast theme. The letter which is
//   on has it too: without it the browser lays a plate in the colour of the page behind the letter, which hides
//   it on the highlight.
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';
import { parseHex, toCss } from './color';
import type { Preset } from './options';
import Plane from './plane.vue';
import {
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
	withNumber,
	type Field,
	type Mode,
	type Picked,
	type Position,
} from './picker';
import Scrub from './scrub.vue';

const props = defineProps<{
	/** The colour being picked. */
	modelValue: Picked;
	/** The colour to compare with, or `null` when the field was empty. */
	old: Picked | null;
	opacity: boolean;
	presets: Preset[];
	/** The component the slider starts on. */
	startMode: Mode;
}>();

const emit = defineEmits<{
	'update:modelValue': [picked: Picked];
	'update:old': [picked: Picked];
	/** The component which was put on the slider, so the next opening can start there. */
	mode: [mode: Mode];
}>();

interface Row {
	field: Field;
	/** The letter on the button in front of the number. */
	letter: string;
	name: string;
	suffix: string;
	sensitivity: number;
	/** The mode which the button turns on. Opacity has none: its button makes the colour solid. */
	mode: Mode | null;
}

const RGB: Row[] = [
	{ field: 'red', letter: 'R', name: 'Red', suffix: '', sensitivity: 0.3, mode: 'red' },
	{ field: 'green', letter: 'G', name: 'Green', suffix: '', sensitivity: 0.3, mode: 'green' },
	{ field: 'blue', letter: 'B', name: 'Blue', suffix: '', sensitivity: 0.3, mode: 'blue' },
];

const ALPHA: Row = { field: 'alpha', letter: 'A', name: 'Opacity', suffix: '%', sensitivity: 0.1, mode: null };

const HSB: Row[] = [
	{ field: 'hue', letter: 'H', name: 'Hue', suffix: '°', sensitivity: 0.4, mode: 'hue' },
	{ field: 'saturation', letter: 'S', name: 'Saturation', suffix: '%', sensitivity: 0.1, mode: 'saturation' },
	{ field: 'brightness', letter: 'B', name: 'Brightness', suffix: '%', sensitivity: 0.1, mode: 'brightness' },
];

// What the plane shows in each mode, from left to right and from bottom to top.
const AXES: Record<Mode, { x: Field; y: Field; z: Field }> = {
	hue: { x: 'saturation', y: 'brightness', z: 'hue' },
	saturation: { x: 'hue', y: 'brightness', z: 'saturation' },
	brightness: { x: 'hue', y: 'saturation', z: 'brightness' },
	red: { x: 'blue', y: 'green', z: 'red' },
	green: { x: 'blue', y: 'red', z: 'green' },
	blue: { x: 'red', y: 'green', z: 'blue' },
};

const NAMES: Record<Field, string> = {
	red: 'Red',
	green: 'Green',
	blue: 'Blue',
	alpha: 'Opacity',
	hue: 'Hue',
	saturation: 'Saturation',
	brightness: 'Brightness',
};

const SUFFIXES: Record<Field, string> = { red: '', green: '', blue: '', alpha: '%', hue: '°', saturation: '%', brightness: '%' };

const mode = ref<Mode>(props.startMode);

const columns = computed(() => [props.opacity ? [...RGB, ALPHA] : RGB, HSB]);
const numbers = computed(() => numbersOf(props.modelValue));
const position = computed(() => positionOf(props.modelValue, mode.value));
const axes = computed(() => AXES[mode.value]);

/** One press of an arrow key is one whole number of the component on that axis. */
const steps = computed<Position>(() => ({ x: 1 / LIMITS[axes.value.x], y: 1 / LIMITS[axes.value.y], z: 1 / LIMITS[axes.value.z] }));

const say = (field: Field) => `${NAMES[field]} ${numbers.value[field]}${SUFFIXES[field]}`;
const planeLabel = computed(() => `${NAMES[axes.value.x]} and ${NAMES[axes.value.y].toLowerCase()}`);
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

// The swatches: each colour solid, and beside it as it is where the field takes an opacity.
const solid = (picked: Picked | null) => (picked ? toCss(bytesOf(picked)) : undefined);
const clear = (picked: Picked | null) => (picked ? toCss(bytesOf(picked), picked.a) : undefined);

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

const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

async function copyHex() {
	try {
		await navigator.clipboard.writeText(`#${hex.value}`);
	} catch {
		// The browser refused, as it does on a page without https: there is nothing to say "copied" about.
		return;
	}

	copied.value = true;
	clearTimeout(copiedTimer);
	copiedTimer = setTimeout(() => (copied.value = false), 1500);
}

onBeforeUnmount(() => clearTimeout(copiedTimer));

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

function usePreset(preset: Preset) {
	const picked = fromHex(preset.color, props.opacity, props.modelValue);
	if (picked) set(picked);
}
</script>

<template>
	<div class="cp-picker" dir="ltr">
		<div class="cp-main">
			<Plane :mode="mode" :position="position" :steps="steps" :label="planeLabel" :value-text="planeText" @move="onMove" />
			<Plane slider :mode="mode" :position="position" :steps="steps" :label="NAMES[axes.z]" :value-text="say(axes.z)" @move="onMove" />

			<div class="cp-side">
				<span class="cp-caption">New</span>
				<div class="cp-compare" :class="{ 'cp-with-opacity': opacity }">
					<button v-tooltip="'Compare with this color'" type="button" class="cp-swatch cp-new" aria-label="New color: compare with this color" @click="keepNew">
						<span class="cp-solid" :style="{ backgroundColor: solid(modelValue) }"></span>
						<span v-if="opacity" class="cp-clear"><span :style="{ backgroundColor: clear(modelValue) }"></span></span>
					</button>
					<button
						v-tooltip="old ? 'Back to this color' : null"
						type="button"
						class="cp-swatch cp-old"
						:class="{ 'cp-none': !old }"
						:aria-label="old ? 'Old color: back to this color' : 'Old color: none'"
						:disabled="!old"
						@click="backToOld"
					>
						<span class="cp-solid" :style="{ backgroundColor: solid(old) }"></span>
						<span v-if="opacity" class="cp-clear"><span :style="{ backgroundColor: clear(old) }"></span></span>
					</button>
				</div>
				<span class="cp-caption">Old</span>

				<button
					v-if="canSample"
					v-tooltip="'Pick a color from the screen'"
					type="button"
					class="cp-button cp-sample"
					:class="{ 'cp-on': sampling }"
					aria-label="Pick a color from the screen"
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
						v-tooltip="row.mode ? `${row.name} on the slider` : 'Make the color solid'"
						type="button"
						class="cp-button cp-letter"
						:class="{ 'cp-on': row.mode === mode }"
						:aria-label="row.mode ? `${row.name} on the slider` : 'Make the color solid'"
						:aria-pressed="row.mode ? row.mode === mode : undefined"
						:data-field="row.field"
						@click="onLetter(row)"
					>
						{{ row.letter }}
					</button>
					<Scrub
						:model-value="numbers[row.field]"
						:max="LIMITS[row.field]"
						:label="row.name"
						:suffix="row.suffix"
						:sensitivity="row.sensitivity"
						:data-field="row.field"
						@update:model-value="onNumber(row.field, $event)"
					/>
				</div>

				<div v-if="index === 1" class="cp-row">
					<button
						v-tooltip="copied ? 'Copied' : 'Copy the hex color'"
						type="button"
						class="cp-button cp-letter"
						:class="{ 'cp-done': copied }"
						aria-label="Copy the hex color"
						data-field="hex"
						@click="copyHex"
					>
						<v-icon v-if="copied" name="check" small />
						<template v-else>#</template>
					</button>
					<input
						class="cp-hex"
						type="text"
						autocomplete="off"
						autocapitalize="characters"
						spellcheck="false"
						aria-label="Hex color"
						:maxlength="opacity ? 8 : 6"
						:value="hexShown"
						@focus="onHexFocus"
						@input="onHexInput"
						@blur="onHexBlur"
						@keydown="onHexKeydown"
					/>
				</div>
			</div>
		</div>

		<div v-if="presets.length" class="cp-presets" role="group" aria-label="Presets">
			<button
				v-for="(preset, index) in presets"
				:key="index"
				v-tooltip="preset.name"
				type="button"
				class="cp-preset"
				:aria-label="preset.name"
				:data-color="preset.color"
				@click="usePreset(preset)"
			>
				<span :style="{ backgroundColor: clear(fromHex(preset.color, opacity)) }"></span>
			</button>
		</div>
	</div>
</template>

<style scoped>
.cp-picker {
	--cp-plane-size: 220px;
	--cp-slider-size: 24px;
	--cp-row-size: 30px;
	--cp-gap: 12px;
	--cp-check: conic-gradient(
			var(--theme--background-accent) 25%,
			var(--theme--background) 0 50%,
			var(--theme--background-accent) 0 75%,
			var(--theme--background) 0
		)
		0 0 / 12px 12px;

	display: flex;
	flex-wrap: wrap;
	gap: var(--cp-gap);
	align-items: flex-start;
	color: var(--theme--foreground);
	font-family: var(--theme--fonts--sans--font-family);
	line-height: 1.2;
	text-align: start;
}

@media (width < 26rem) {
	.cp-picker {
		--cp-plane-size: 180px;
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
	inline-size: 60px;
	block-size: var(--cp-plane-size);
}

.cp-caption {
	color: var(--theme--foreground-subdued);
	font-size: 12px;
	line-height: 20px;
}

.cp-compare {
	display: flex;
	flex-direction: column;
	align-self: stretch;
	block-size: 100px;
	overflow: hidden;
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	border-radius: var(--theme--border-radius);
	background: var(--cp-check);
	forced-color-adjust: none;
}

.cp-swatch {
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

.cp-swatch:focus-visible {
	position: relative;
	outline: 2px solid var(--theme--primary);
	outline-offset: -2px;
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

.cp-button {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	margin: 0;
	padding: 0;
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	border-radius: var(--theme--border-radius);
	background-color: var(--theme--background-normal);
	color: var(--theme--foreground);
	font: inherit;
	font-weight: 600;
	cursor: pointer;
}

.cp-button:hover {
	border-color: var(--theme--form--field--input--border-color-hover);
	background-color: var(--theme--background-accent);
}

.cp-button:focus-visible {
	outline: 2px solid var(--theme--primary);
	outline-offset: 1px;
}

.cp-button.cp-on {
	border-color: var(--theme--primary);
	background-color: var(--theme--primary-background);
	color: var(--theme--primary);
}

.cp-button.cp-done {
	--v-icon-color: var(--theme--success);

	border-color: var(--theme--success);
}

.cp-sample {
	--v-icon-color: currentcolor;

	align-self: stretch;
	block-size: 44px;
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
	gap: 8px;
	min-inline-size: 0;
}

.cp-row {
	display: flex;
	gap: 4px;
	block-size: var(--cp-row-size);
}

.cp-letter {
	inline-size: var(--cp-row-size);
}

.cp-hex {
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
	text-align: end;
	text-transform: uppercase;
	appearance: none;
}

.cp-hex:hover {
	border-color: var(--theme--form--field--input--border-color-hover);
}

.cp-hex:focus {
	border-color: var(--theme--form--field--input--border-color-focus);
	box-shadow: var(--theme--form--field--input--box-shadow-focus);
	text-align: start;
}

.cp-presets {
	display: flex;
	flex: 1 1 100%;
	flex-wrap: wrap;
	gap: 6px;
	padding-block-start: var(--cp-gap);
	border-block-start: var(--theme--border-width) solid var(--theme--border-color-subdued);
}

.cp-preset {
	flex: none;
	inline-size: 24px;
	block-size: 24px;
	margin: 0;
	padding: 0;
	overflow: hidden;
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	border-radius: 50%;
	background: var(--cp-check);
	cursor: pointer;
	forced-color-adjust: none;
}

.cp-preset > span {
	display: block;
	block-size: 100%;
}

.cp-preset:hover {
	border-color: var(--theme--form--field--input--border-color-hover);
}

.cp-preset:focus-visible {
	outline: 2px solid var(--theme--primary);
	outline-offset: 1px;
}

@media (forced-colors: active) {
	.cp-button.cp-on {
		border-color: Highlight;
		background-color: Highlight;
		color: HighlightText;
		forced-color-adjust: none;
	}

	.cp-swatch:focus-visible,
	.cp-button:focus-visible,
	.cp-preset:focus-visible {
		outline-color: Highlight;
	}
}
</style>
