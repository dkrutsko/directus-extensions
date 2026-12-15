<script setup lang="ts">
// The two painted controls of the picker: the square plane, which sets two components of the colour at once, and
// the slider beside it, which sets the third. Both are painted pixel by pixel into a canvas, the way the colour
// is worked out, so what a click picks is what was drawn there.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The mark of the plane is a bead in the colour which is under it, with a ring which is black or white,
//   whichever shows on that colour; the mark of the slider is a line across it in that black or white. They are
//   colours of the picture and not of the theme, so they come from the script, as `--cp-here` and `--cp-ink`.
// - The bead reaches over the edge of the plane at the ends of its way, so the plane cuts off nothing which
//   leaves it; the picture has the round corners itself. The slider does cut off its line there.
// - `forced-color-adjust: none` keeps the picture and its marks in their own colours under a contrast theme: a
//   colour picker which shows no colours picks nothing.
// - `touch-action: none` lets a finger drag the mark instead of scrolling the dialog.
// - The plane and the slider are no buttons but boxes with a role. The app draws its ring of the focus on
//   everything but a `div` (app/src/styles/_base.scss:45-49 in Directus 11.17.4); a `div` gets a dotted line
//   inside it and square corners, which is meant for what scrolls (app/src/styles/_base.scss:51-60). So the two
//   draw the ring themselves, from the app's variables for its width and its colour, and say again that their
//   corners are round.
import { computed, onMounted, ref, watch } from 'vue';
import { clamp, lightness, toCss } from './color';
import { paintPlane, paintSlider, SIZE } from './paint';
import { colorAt, sliderColorAt, type Mode, type Position } from './picker';

const props = defineProps<{
	slider?: boolean;
	mode: Mode;
	position: Position;
	label: string;
	/** What a screen reader says the value is. */
	valueText: string;
	/** What one press of an arrow key is worth on each axis, as a part of the whole. */
	steps: Position;
}>();

const emit = defineEmits<{ move: [position: Position] }>();

const INK_DARK = '#000';
const INK_LIGHT = '#fff';

const root = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);

const pixels = new Uint8ClampedArray((props.slider ? 1 : SIZE) * SIZE * 4);
let pointer: number | null = null;

function paint() {
	const context = canvas.value?.getContext('2d');
	if (!context) return;

	if (props.slider) paintSlider(pixels, SIZE, props.mode, props.position.x, props.position.y);
	else paintPlane(pixels, SIZE, props.mode, props.position.z);

	context.putImageData(new ImageData(pixels, props.slider ? 1 : SIZE, SIZE), 0, 0);
}

// The plane changes with the slider and the slider with the plane; neither changes with its own mark. A place is
// taken to a millionth: red, green and blue come back from hue, saturation and brightness a hair off, and such a
// hair is no move of the other control.
const fine = (value: number) => Math.round(value * 1e6);
const painted = computed(() =>
	props.slider ? `${props.mode} ${fine(props.position.x)} ${fine(props.position.y)}` : `${props.mode} ${fine(props.position.z)}`,
);

onMounted(paint);
watch(painted, paint);

/** The colour which is painted where the mark is. */
const here = computed(() => {
	const { x, y, z } = props.position;
	return props.slider ? sliderColorAt(props.mode, x, y, z) : colorAt(props.mode, x, y, z);
});

/** Black on a light colour and white on a dark one, judged where the mark is. */
const ink = computed(() => (lightness(here.value) < (props.slider ? 128 : 150) ? INK_LIGHT : INK_DARK));

const mark = computed(() => ({
	...(props.slider ? {} : { left: `${props.position.x * 100}%` }),
	top: `${(1 - (props.slider ? props.position.z : props.position.y)) * 100}%`,
	'--cp-ink': ink.value,
	'--cp-here': toCss(here.value),
}));

/** The value a screen reader is given as a number: the slider's, or the plane's from left to right. */
const now = computed(() => Math.round((props.slider ? props.position.z : props.position.x) * 100));

function moveTo(x: number, y: number, z: number) {
	const next = { x: clamp(x, 0, 1), y: clamp(y, 0, 1), z: clamp(z, 0, 1) };
	const { position } = props;

	if (next.x !== position.x || next.y !== position.y || next.z !== position.z) emit('move', next);
}

function follow(event: PointerEvent) {
	const rect = root.value?.getBoundingClientRect();
	if (!rect || rect.width <= 0 || rect.height <= 0) return;

	const across = (event.clientX - rect.left) / rect.width;
	const up = 1 - (event.clientY - rect.top) / rect.height;

	if (props.slider) moveTo(props.position.x, props.position.y, up);
	else moveTo(across, up, props.position.z);
}

function onPointerDown(event: PointerEvent) {
	if (event.button !== 0) return;

	pointer = event.pointerId;
	root.value?.setPointerCapture(event.pointerId);
	root.value?.focus({ preventScroll: true });
	follow(event);
	event.preventDefault();
}

function onPointerMove(event: PointerEvent) {
	if (event.pointerId !== pointer) return;

	// A mouse which moves with no button down was let go where the page did not hear of it.
	if (event.pointerType === 'mouse' && event.buttons === 0) return onPointerUp(event);

	follow(event);
}

function onPointerUp(event: PointerEvent) {
	if (event.pointerId !== pointer) return;

	pointer = null;
	if (root.value?.hasPointerCapture(event.pointerId)) root.value.releasePointerCapture(event.pointerId);
}

function onKeydown(event: KeyboardEvent) {
	if (event.altKey || event.ctrlKey || event.metaKey) return;

	const { x, y, z } = props.position;
	const times = event.shiftKey ? 10 : 1;
	const { steps } = props;

	if (props.slider) {
		switch (event.key) {
			case 'ArrowUp':
			case 'ArrowRight':
				moveTo(x, y, z + steps.z * times);
				break;
			case 'ArrowDown':
			case 'ArrowLeft':
				moveTo(x, y, z - steps.z * times);
				break;
			case 'PageUp':
				moveTo(x, y, z + steps.z * 10);
				break;
			case 'PageDown':
				moveTo(x, y, z - steps.z * 10);
				break;
			case 'Home':
				moveTo(x, y, 0);
				break;
			case 'End':
				moveTo(x, y, 1);
				break;
			default:
				return;
		}
	} else {
		switch (event.key) {
			case 'ArrowRight':
				moveTo(x + steps.x * times, y, z);
				break;
			case 'ArrowLeft':
				moveTo(x - steps.x * times, y, z);
				break;
			case 'ArrowUp':
				moveTo(x, y + steps.y * times, z);
				break;
			case 'ArrowDown':
				moveTo(x, y - steps.y * times, z);
				break;
			case 'PageUp':
				moveTo(x, y + steps.y * 10, z);
				break;
			case 'PageDown':
				moveTo(x, y - steps.y * 10, z);
				break;
			case 'Home':
				moveTo(0, y, z);
				break;
			case 'End':
				moveTo(1, y, z);
				break;
			default:
				return;
		}
	}

	event.preventDefault();
	event.stopPropagation();
}
</script>

<template>
	<div
		ref="root"
		class="cp-plane"
		:class="slider ? 'cp-plane-slider' : 'cp-plane-square'"
		role="slider"
		tabindex="0"
		:aria-label="label"
		:aria-orientation="slider ? 'vertical' : undefined"
		aria-valuemin="0"
		aria-valuemax="100"
		:aria-valuenow="now"
		:aria-valuetext="valueText"
		@pointerdown="onPointerDown"
		@pointermove="onPointerMove"
		@pointerup="onPointerUp"
		@pointercancel="onPointerUp"
		@keydown="onKeydown"
	>
		<canvas ref="canvas" class="cp-plane-picture" :width="slider ? 1 : SIZE" :height="SIZE"></canvas>
		<span class="cp-plane-mark" :style="mark"></span>
	</div>
</template>

<style scoped>
.cp-plane {
	position: relative;
	flex: none;
	border-radius: var(--theme--border-radius);
	outline: 0;
	touch-action: none;
	user-select: none;
	-webkit-user-select: none;
	forced-color-adjust: none;
}

.cp-plane:focus-visible {
	outline: var(--focus-ring-width, 2px) solid var(--focus-ring-color, var(--theme--primary));
	outline-offset: 2px;
	border-radius: var(--theme--border-radius);
}

.cp-plane-square {
	inline-size: var(--cp-plane-size);
	block-size: var(--cp-plane-size);
	cursor: crosshair;
}

.cp-plane-slider {
	inline-size: var(--cp-slider-size);
	block-size: var(--cp-plane-size);
	overflow: hidden;
	cursor: ns-resize;
}

.cp-plane-picture {
	display: block;
	inline-size: 100%;
	block-size: 100%;
	border-radius: inherit;
}

.cp-plane-mark {
	position: absolute;
	box-sizing: border-box;
	inline-size: 16px;
	block-size: 16px;
	margin: -8px 0 0 -8px;
	border: 3px solid var(--cp-ink);
	border-radius: 50%;
	background-color: var(--cp-here);
	pointer-events: none;
}

.cp-plane-slider .cp-plane-mark {
	left: 0;
	inline-size: 100%;
	block-size: 2px;
	margin: -1px 0 0;
	border: 0;
	border-radius: 0;
	background-color: var(--cp-ink);
}

@media (forced-colors: active) {
	.cp-plane:focus-visible {
		outline-color: Highlight;
	}
}
</style>
