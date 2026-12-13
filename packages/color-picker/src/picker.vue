<script setup lang="ts">
// The picker itself: the plane and its slider, the new colour above the old one, the eyedropper, and the numbers
// in two columns (red, green, blue and opacity; hue, saturation, brightness and the hex colour). The letter in
// front of a number puts that component on the slider, and the plane then shows the other two of its family.
// Under them is one row with the presets and, in the `actions` slot, the buttons of the dialog the picker is in.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The body of the picker is laid out from left to right in every language: the plane is a picture of the colour
//   space, and its axes are not text. The row under it follows the language, as the buttons of a dialog do.
// - The presets take the width the buttons leave and wrap in it. One line of them is centred on the buttons; more
//   lines are higher than the buttons, which then stand at the end of the row. Where the buttons leave less room
//   than nine presets take (`--cp-count`), the presets have a line of their own above the buttons. The line above
//   the row belongs to the presets: without any, the buttons stand as they do in any dialog of the app. Its room
//   is then padding and not a border without a colour, which a contrast theme would draw.
// - In a window narrower than 36rem the app stacks the buttons of a dialog over its whole width, the main one
//   first (app/src/components/v-dialog.vue:213-227 in Directus 11.17.4). The row does the same there, under the
//   presets.
// - A colour which is picked reaches the page through a style binding of a background, as numbers only. The
//   checks behind a colour which is not solid are made of two theme tokens.
// - The buttons are the app's secondary ones in small: a ground without a border. The letter which is on is drawn
//   as the app draws the chosen one of a set of choices, in the primary colour.
// - Four rows of numbers are as high as the plane, so the two end on one line: the gap between the rows is what
//   the plane leaves of its height.
// - A swatch has no border, as the app's have none, but one whose colour is hard to tell from the card
//   (`cp-faint`). The border is inside the size of the swatch, so it moves nothing.
// - `forced-color-adjust: none` keeps the swatches in their colours under a contrast theme. The letter which is
//   on has it too: without it the browser lays a plate in the colour of the page behind the letter, which hides
//   it on the highlight.
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';
import { faintOn, parseHex, toCss, type Rgb } from './color';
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
import type { Input } from './scrub';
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
	/** The colour of the card the picker is on, or `null` when it is not known. */
	ground: Rgb | null;
	/** How the pointer changes a number. */
	input: Input;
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

/** Whether a swatch needs its border: it has no colour, or one which is hard to tell from the card. */
const faint = (picked: Picked | null) => !picked || !props.ground || faintOn({ ...bytesOf(picked), a: props.opacity ? picked.a : 1 }, props.ground);

const swatches = computed(() => props.presets.map((preset) => ({ ...preset, picked: fromHex(preset.color, props.opacity) })));

/** The presets stand beside the buttons while there is room for this many of them in a line, or for all of fewer. */
const BESIDE = 9;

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
	<div class="cp-picker">
		<div class="cp-body" dir="ltr">
			<div class="cp-main">
				<Plane :mode="mode" :position="position" :steps="steps" :label="planeLabel" :value-text="planeText" @move="onMove" />
				<Plane slider :mode="mode" :position="position" :steps="steps" :label="NAMES[axes.z]" :value-text="say(axes.z)" @move="onMove" />

				<div class="cp-side">
					<span class="cp-caption">New</span>
					<div class="cp-compare" :class="{ 'cp-faint': faint(modelValue) || faint(old) }">
						<button
							v-tooltip="'Compare with this color'"
							type="button"
							class="cp-swatch cp-new"
							aria-label="New color: compare with this color"
							@click="keepNew"
						>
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
							:input="input"
							:data-field="row.field"
							@update:model-value="onNumber(row.field, $event)"
						/>
					</div>

					<div v-if="index === 1" class="cp-row">
						<button
							v-tooltip="copied ? 'Copied' : 'Copy the hex color'"
							type="button"
							class="cp-button cp-letter cp-copy"
							:class="{ 'cp-done': copied }"
							aria-label="Copy the hex color"
							data-field="hex"
							@click="copyHex"
						>
							<v-icon :name="copied ? 'check' : 'content_copy'" small />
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
		</div>

		<div class="cp-foot" :class="{ 'cp-ruled': presets.length > 0 }">
			<div v-if="presets.length" class="cp-presets" role="group" aria-label="Presets" :style="{ '--cp-count': Math.min(presets.length, BESIDE) }">
				<button
					v-for="(preset, index) in swatches"
					:key="index"
					v-tooltip="preset.name"
					type="button"
					class="cp-preset"
					:class="{ 'cp-faint': faint(preset.picked) }"
					:aria-label="preset.name"
					:data-color="preset.color"
					@click="usePreset(preset)"
				>
					<span :style="{ backgroundColor: clear(preset.picked) }"></span>
				</button>
			</div>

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

.cp-caption {
	color: var(--theme--foreground-subdued);
	font-size: 12px;
	line-height: 20px;
}

.cp-compare {
	display: flex;
	flex-direction: column;
	align-self: stretch;
	box-sizing: border-box;
	block-size: 96px;
	overflow: hidden;
	border-radius: var(--theme--border-radius);
	background: var(--cp-check);
	forced-color-adjust: none;
}

.cp-faint {
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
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
	transition:
		background-color 125ms ease-out,
		border-color 125ms ease-out,
		color 125ms ease-out;
}

.cp-button:hover {
	background-color: var(--theme--background-accent);
}

.cp-button:focus-visible {
	outline: 2px solid var(--theme--primary);
	outline-offset: 2px;
}

.cp-button.cp-on {
	border-color: var(--theme--primary);
	background-color: var(--theme--primary-background);
	color: var(--theme--primary);
}

.cp-copy {
	--v-icon-color: currentcolor;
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
	padding-block-start: calc(20px + var(--theme--border-width));
}

.cp-foot.cp-ruled {
	padding-block-start: 20px;
	border-block-start: var(--theme--border-width) solid var(--theme--border-color-subdued);
}

.cp-presets {
	display: flex;
	flex: 1 1 calc(var(--cp-count) * 28px - 8px);
	flex-wrap: wrap;
	align-content: center;
	gap: 8px;
	min-inline-size: 0;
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

	.cp-presets {
		flex: none;
	}

	.cp-actions {
		--v-button-min-width: 100%;

		flex-direction: column-reverse;
		align-self: stretch;
		gap: 1.125rem;
		margin-inline-start: 0;
	}
}

.cp-preset {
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
	transition: transform 125ms ease-out;
}

.cp-preset.cp-faint {
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
}

.cp-preset > span {
	display: block;
	block-size: 100%;
}

.cp-preset:hover {
	transform: scale(1.2);
}

.cp-preset:focus-visible {
	outline: 2px solid var(--theme--primary);
	outline-offset: 2px;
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
