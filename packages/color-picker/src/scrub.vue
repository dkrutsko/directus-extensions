<script setup lang="ts">
// A number field which is also a slider: drag it sideways to change the value, click it to type one, turn the
// wheel over it or press the arrow keys to step. A bar behind the number shows where the value is in its range.
// Enter keeps what was typed and Escape puts back what was there when the typing began; the focus stays.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The input fills the box and is the only thing in it which takes the focus. While it is not being typed into
//   it takes no pointer events, so a press lands on the box, which decides between a drag and a click.
// - `touch-action: none` lets a finger drag the value instead of scrolling the dialog.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { digitsOf, dragged, filled, SLACK, stepped, typed } from './scrub';

const props = withDefaults(
	defineProps<{
		modelValue: number;
		max: number;
		label: string;
		suffix?: string;
		/** How much a pixel of a drag is worth. */
		sensitivity?: number;
	}>(),
	{ suffix: '', sensitivity: 0.3 },
);

const emit = defineEmits<{ 'update:modelValue': [value: number] }>();

const MIN = 0;
// A turn of a wheel is one event and one step; a trackpad sends dozens a second, which are thinned to this.
const WHEEL_PAUSE = 40;

const box = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);

const editing = ref(false);
const dragging = ref(false);
const text = ref('');

/** The value when the typing began, which Escape puts back. */
let before = 0;
let press: { pointer: number; x: number; value: number } | null = null;
let lastWheel = 0;

const shown = computed(() => (editing.value ? text.value : `${props.modelValue}${props.suffix}`));
const fill = computed(() => `${filled(props.modelValue, MIN, props.max)}%`);

function set(value: number) {
	if (value !== props.modelValue) emit('update:modelValue', value);
}

/** Steps the value, and shows the new one where a number is being typed. */
function step(steps: number) {
	const next = stepped(typed(text.value, MIN, props.max) ?? props.modelValue, steps, MIN, props.max);
	if (editing.value) text.value = String(next);
	set(next);
}

/** Ends one round of typing with a value, and starts the next with the number selected: the focus stays. */
function restart(value: number) {
	set(value);
	before = value;
	text.value = String(value);
	void nextTick(() => input.value?.select());
}

function onFocus() {
	if (editing.value) return;

	editing.value = true;
	before = props.modelValue;
	text.value = String(props.modelValue);
	void nextTick(() => input.value?.select());
}

function onBlur() {
	if (!editing.value) return;

	const value = typed(text.value, MIN, props.max);
	if (value !== null) set(value);
	editing.value = false;
}

function onInput(event: Event) {
	const element = event.target as HTMLInputElement;

	text.value = digitsOf(element.value, props.max);
	// The binding only writes a text which differs from the last one it wrote, so a letter typed after the same
	// digits would stay in the box.
	if (element.value !== text.value) element.value = text.value;

	const value = typed(text.value, MIN, props.max);
	if (value !== null) set(value);
}

function onKeydown(event: KeyboardEvent) {
	if (event.altKey || event.ctrlKey || event.metaKey) return;

	const big = event.shiftKey ? 10 : 1;

	switch (event.key) {
		case 'ArrowUp':
			step(big);
			break;
		case 'ArrowDown':
			step(-big);
			break;
		case 'PageUp':
			step(10);
			break;
		case 'PageDown':
			step(-10);
			break;
		case 'Enter':
			restart(typed(text.value, MIN, props.max) ?? props.modelValue);
			break;
		case 'Escape':
			restart(before);
			break;
		default:
			return;
	}

	// The dialog around the picker closes on Escape; here the key only ends the typing.
	event.preventDefault();
	event.stopPropagation();
}

function onPointerDown(event: PointerEvent) {
	if (editing.value || event.button !== 0) return;

	press = { pointer: event.pointerId, x: event.clientX, value: props.modelValue };
	box.value?.setPointerCapture(event.pointerId);
}

function onPointerMove(event: PointerEvent) {
	if (!press || event.pointerId !== press.pointer) return;

	const distance = event.clientX - press.x;
	if (!dragging.value && Math.abs(distance) < SLACK) return;

	dragging.value = true;
	set(dragged(press.value, distance, props.sensitivity, MIN, props.max));
}

function onPointerUp(event: PointerEvent, cancelled = false) {
	if (!press || event.pointerId !== press.pointer) return;

	const wasDragging = dragging.value;
	press = null;
	dragging.value = false;

	if (box.value?.hasPointerCapture(event.pointerId)) box.value.releasePointerCapture(event.pointerId);

	// A press which went nowhere is a click: the number can be typed.
	if (!wasDragging && !cancelled) input.value?.focus();
}

function onWheel(event: WheelEvent) {
	if (event.ctrlKey || event.deltaY === 0) return;
	event.preventDefault();

	if (event.timeStamp - lastWheel < WHEEL_PAUSE) return;
	lastWheel = event.timeStamp;

	step(event.deltaY < 0 ? 1 : -1);
}

// Vue adds wheel listeners as passive ones, which cannot keep the page from scrolling.
onMounted(() => box.value?.addEventListener('wheel', onWheel, { passive: false }));
onBeforeUnmount(() => box.value?.removeEventListener('wheel', onWheel));
</script>

<template>
	<div
		ref="box"
		class="cp-scrub"
		:class="{ 'cp-editing': editing, 'cp-dragging': dragging }"
		@pointerdown="onPointerDown"
		@pointermove="onPointerMove"
		@pointerup="onPointerUp($event)"
		@pointercancel="onPointerUp($event, true)"
		@mousedown="editing || $event.preventDefault()"
	>
		<span class="cp-scrub-fill" :style="{ inlineSize: fill }"></span>
		<input
			ref="input"
			class="cp-scrub-input"
			type="text"
			inputmode="numeric"
			autocomplete="off"
			spellcheck="false"
			role="spinbutton"
			:aria-label="label"
			:aria-valuemin="MIN"
			:aria-valuemax="max"
			:aria-valuenow="modelValue"
			:aria-valuetext="`${modelValue}${suffix}`"
			:value="shown"
			@focus="onFocus"
			@blur="onBlur"
			@input="onInput"
			@keydown="onKeydown"
		/>
	</div>
</template>

<style scoped>
.cp-scrub {
	position: relative;
	flex: 1 1 0;
	min-inline-size: 0;
	block-size: 100%;
	overflow: hidden;
	border: var(--theme--border-width) solid var(--theme--form--field--input--border-color);
	border-radius: var(--theme--border-radius);
	background-color: var(--theme--form--field--input--background);
	cursor: ew-resize;
	touch-action: none;
	user-select: none;
	-webkit-user-select: none;
}

.cp-scrub:hover {
	border-color: var(--theme--form--field--input--border-color-hover);
}

.cp-scrub.cp-dragging,
.cp-scrub.cp-editing {
	border-color: var(--theme--form--field--input--border-color-focus);
}

.cp-scrub.cp-editing {
	cursor: text;
	box-shadow: var(--theme--form--field--input--box-shadow-focus);
}

.cp-scrub-fill {
	position: absolute;
	inset-block: 0;
	inset-inline-start: 0;
	background-color: var(--theme--primary);
	opacity: 0.2;
	pointer-events: none;
}

.cp-editing .cp-scrub-fill {
	display: none;
}

.cp-scrub-input {
	position: relative;
	display: block;
	inline-size: 100%;
	block-size: 100%;
	margin: 0;
	padding: 0 8px;
	border: 0;
	outline: 0;
	background: none;
	color: var(--theme--form--field--input--foreground);
	font: inherit;
	font-variant-numeric: tabular-nums;
	text-align: end;
	cursor: inherit;
	pointer-events: none;
	appearance: none;
}

.cp-editing .cp-scrub-input {
	pointer-events: auto;
	text-align: start;
	user-select: text;
	-webkit-user-select: text;
}

@media (forced-colors: active) {
	.cp-scrub-fill {
		background-color: Highlight;
		opacity: 0.4;
		forced-color-adjust: none;
	}
}
</style>
