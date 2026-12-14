<script setup lang="ts">
// A number field which is also a slider: drag it sideways to change the value, click it to type one, turn the
// wheel over it or press the arrow keys to step. A line along its lower edge shows where the value is in its range.
// Enter keeps what was typed and Escape puts back what was there when the typing began; the focus stays.
//
// How a drag changes the value is the input method of the field (`Input` in scrub.ts). With `relative` the pointer
// is locked once the drag has begun, not on the press: a press which goes nowhere is a click, and a click should
// not hide the pointer. Where the lock is refused or not to be had, and for a finger, the drag goes on as the
// `drag` method does. A lock which ends while the button is held was ended by the browser, which does that on
// Escape, and counts as Escape: the value from before the press is back.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The input fills the box and is the only thing in it which takes the focus. While it is not being typed into
//   it takes no pointer events, so a press lands on the box, which decides between a drag and a click.
// - `touch-action: none` lets a finger drag the value instead of scrolling the dialog.
// - Under a contrast theme the box which is typed into or dragged has its border in the system's highlight
//   colour, as the box of the hex colour has: the colour of the theme for it is gone there.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { DEFAULT_INPUT, digitsOf, dragged, filled, nudged, placed, SLACK, stepped, typed, type Input } from './scrub';

const props = withDefaults(
	defineProps<{
		modelValue: number;
		max: number;
		label: string;
		suffix?: string;
		/** How much a pixel of a drag is worth. */
		sensitivity?: number;
		/** How the pointer changes the value. */
		input?: Input;
	}>(),
	{ suffix: '', sensitivity: 0.3, input: DEFAULT_INPUT },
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
let lastWheel = 0;

/**
 * A press of the pointer: where it came down and where it was last, the value from before it, the value of the
 * drag before it is made whole, and whether the pointer is locked.
 */
let press: { pointer: number; touch: boolean; x: number; lastX: number; before: number; raw: number; locked: boolean } | null = null;

/** Whether the document is listened to for the coming and going of the lock. */
let watching = false;

const shown = computed(() => (editing.value ? text.value : `${props.modelValue}${props.suffix}`));
const fill = computed(() => `${filled(props.modelValue, MIN, props.max)}%`);

function set(value: number) {
	if (value !== props.modelValue) emit('update:modelValue', value);
}

// What is typed is the value until something else changes the value: a drag of another number, a preset, the
// plane. The box then shows what the value has become, and that is what Escape puts back. Left as it was, the old
// text would be written back over the new value when the box is left.
watch(
	() => props.modelValue,
	(value) => {
		if (!editing.value || typed(text.value, MIN, props.max) === value) return;

		text.value = String(value);
		before = value;
	},
);

/** Steps the value, and shows the new one where a number is being typed: from what is typed there, else from the value. */
function step(steps: number) {
	const from = editing.value ? typed(text.value, MIN, props.max) : null;
	const next = stepped(from ?? props.modelValue, steps, MIN, props.max);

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
	text.value = '';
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

	press = {
		pointer: event.pointerId,
		touch: event.pointerType === 'touch',
		x: event.clientX,
		lastX: event.clientX,
		before: props.modelValue,
		raw: props.modelValue,
		locked: false,
	};

	box.value?.setPointerCapture(event.pointerId);
}

/** Asks for the pointer to be locked. Where that is refused, the drag goes on with the pointer as it is. */
function lock(element: HTMLElement) {
	if (typeof element.requestPointerLock !== 'function') return;

	if (!watching) {
		document.addEventListener('pointerlockchange', onLockChange);
		watching = true;
	}

	try {
		const asked = element.requestPointerLock() as Promise<void> | undefined;
		if (asked && typeof asked.catch === 'function') asked.catch(() => undefined);
	} catch {
		// Refused.
	}
}

function onPointerMove(event: PointerEvent) {
	const element = box.value;
	if (!press || !element || event.pointerId !== press.pointer) return;

	// A mouse which moves with no button down was let go where the page did not hear of it.
	if (event.pointerType === 'mouse' && event.buttons === 0) return void finish(false);

	if (!dragging.value) {
		if (Math.abs(event.clientX - press.x) < SLACK) return;

		dragging.value = true;
		if (props.input === 'relative' && !press.touch) lock(element);
	}

	if (props.input === 'position') {
		const rect = element.getBoundingClientRect();
		if (rect.width > 0) set(placed((event.clientX - rect.left) / rect.width, MIN, props.max));
		return;
	}

	// A locked pointer does not move on the page; what it would have moved by is all it reports. The lock is asked
	// of the document here and now: the event which announces it comes after the first movement under it.
	const locked = document.pointerLockElement === element;
	if (locked) press.locked = true;

	const moved = locked ? event.movementX : event.clientX - press.lastX;

	press.lastX = event.clientX;
	press.raw = nudged(press.raw, moved, props.sensitivity, MIN, props.max, event.shiftKey);
	set(dragged(press.before, press.raw, MIN, props.max));
}

/** The end of a press. `restore` puts back the value from before it. */
function finish(restore: boolean): boolean {
	const ended = press;
	const element = box.value;
	if (!ended) return false;

	const wasDragging = dragging.value;
	press = null;
	dragging.value = false;

	if (element) {
		try {
			if (element.hasPointerCapture(ended.pointer)) element.releasePointerCapture(ended.pointer);
		} catch {
			// The pointer is gone.
		}

		if (document.pointerLockElement === element) document.exitPointerLock();
	}

	if (restore && wasDragging) set(ended.before);
	return wasDragging;
}

function onPointerUp(event: PointerEvent, cancelled = false) {
	if (!press || event.pointerId !== press.pointer) return;

	// A press which went nowhere is a click: the number can be typed.
	if (!finish(false) && !cancelled) input.value?.focus();
}

// The lock comes and goes on its own time. One which arrives after the press is over is given back at once.
function onLockChange() {
	const element = box.value;
	const locked = element !== null && document.pointerLockElement === element;

	if (!press) {
		if (locked) document.exitPointerLock();
		return;
	}

	if (press.locked && !locked) finish(true);
	else press.locked = locked;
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
onBeforeUnmount(() => {
	box.value?.removeEventListener('wheel', onWheel);
	if (watching) document.removeEventListener('pointerlockchange', onLockChange);
	if (box.value && document.pointerLockElement === box.value) document.exitPointerLock();
});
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
	inset-block-end: 0;
	inset-inline-start: 0;
	block-size: 3px;
	background-color: var(--theme--primary);
	pointer-events: none;
}

.cp-scrub-input {
	position: relative;
	display: block;
	inline-size: 100%;
	block-size: 100%;
	margin: 0;
	padding: 0 10px;
	border: 0;
	outline: 0;
	background: none;
	color: var(--theme--form--field--input--foreground);
	font: inherit;
	font-variant-numeric: tabular-nums;
	text-align: start;
	cursor: inherit;
	pointer-events: none;
	appearance: none;
}

.cp-editing .cp-scrub-input {
	pointer-events: auto;
	user-select: text;
	-webkit-user-select: text;
}

@media (forced-colors: active) {
	.cp-scrub.cp-dragging,
	.cp-scrub.cp-editing {
		border-color: Highlight;
	}

	.cp-scrub-fill {
		background-color: Highlight;
		forced-color-adjust: none;
	}
}
</style>
