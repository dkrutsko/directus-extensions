<script setup lang="ts">
// The picker itself: the plane and its slider, the new colour above the old one, the eyedropper, and the numbers
// in two columns (red, green, blue and opacity; hue, saturation, brightness and the hex colour). The letter in
// front of a number puts that component on the slider, and the plane then shows the other two of its family.
// The button in front of the hex colour copies it; held down, or with the other button of the mouse or the Down
// key, it opens a menu with the colour in other forms to copy. A pointer which is still held when the menu opens
// may go on to a row and let go there, which copies that row; let go on the button, the menu stays to be clicked. Where the field names colours to compare with, a
// line under the numbers shows the contrast of the new colour with each. Under all of that is one row with the presets, the colours which were picked last and, in the `actions` slot,
// the buttons of the dialog the picker is in. One click on a swatch of that row picks its colour; two say that it
// is the colour which is wanted (`select`), as the main button of the dialog does.
//
// Notes on the styles, which have no comments of their own (the build would ship them):
// - The body of the picker is laid out from left to right in every language: the plane is a picture of the colour
//   space, and its axes are not text. The row under it follows the language, as the buttons of a dialog do.
// - The presets take the width the buttons leave and wrap in it. One line of them is centred on the buttons; more
//   lines are higher than the buttons, which then stand at the end of the row. Where the buttons leave less room
//   than nine presets take (`--cp-count`), the presets have a line of their own above the buttons. A line parts
//   the row from what is above it, whether or not the field has presets.
// - In a window narrower than 36rem the app stacks the buttons of a dialog over its whole width, the main one
//   first (app/src/components/v-dialog.vue:213-227 in Directus 11.17.4). The row does the same there, under the
//   presets.
// - A colour which is picked reaches the page through a style binding of a background, as numbers only. The
//   checks behind a colour which is not solid are made of two theme tokens.
// - The buttons are the app's secondary ones in small: a ground without a border. The letter which is on is drawn
//   as the app draws the chosen one of a set of choices, in the primary colour.
// - Four rows of numbers are as high as the plane, so the two end on one line: the gap between the rows is what
//   the plane leaves of its height.
// - The presets and the recent colours are one set of swatches with one place in the order of the Tab key: the
//   arrow keys move among them, as in a toolbar. A thin line parts the two kinds. It stands in the gap between
//   two swatches and takes no room of its own (its margins take back its width and one gap), so a swatch after
//   it is in the same column as the ones of the line above, and it never begins a line.
// - The captions of the new and the old colour are one line each and end in an ellipsis where a translation is
//   longer than the box under them is wide.
// - A swatch has no border, as the app's have none, but one whose colour is hard to tell from the card
//   (`cp-faint`). The border is inside the size of the swatch, so it moves nothing.
// - The box of the new and the old colour has its frame under its colours: an inset shadow, which the browser
//   draws over the checks of the box and under what is in it. A solid colour covers the frame and a clear one
//   shows it, as much as it shows the checks, so nothing moves and nothing appears at once while the opacity is
//   dragged. A colour which is hard to tell from the card even when solid has the frame over it as well, on its
//   own half of the box: the other half may hold a strong colour, which keeps its size.
// - The menu of the copy button is the app's, which draws it outside the picker, at the end of the page. The
//   button says that it has one with a small corner at its lower end, as a tool with more tools behind it does.
//   The corner is a square cut in half and not a border: a contrast theme draws every border, also a clear one.
// - The line of the contrast is a grid of columns of one width, five of them in the full dialog and fewer in a
//   narrow window. The ratio has a box as wide as its longest form, which a hidden text of that form sizes, and
//   ends at the end of it, so nothing in the line moves when a ratio gains a digit. A line like the one above the
//   buttons parts it from the numbers.
// - A contrast is two letters in a pair of squares, the new colour on the other one and the other one on the new
//   colour, then the ratio and a sign for what it is enough for: two ticks, one tick, a large letter, a cross.
//   The sign has the colour of the app for success, for a warning or for danger, and never says by colour alone.
//   A square whose colour is hard to tell from the card has a border on its three outer sides, as a half of the
//   box of the new and the old colour has: a frame around the pair would lie over the other square too, and show
//   as a pale edge on a dark one.
// - A contrast which is not enough for text is a button, with a shade under the pointer. Every contrast has the
//   room for that shade and for the ring of the focus around its content, as padding which a margin takes back:
//   so a button and one which is none are one box, and nothing moves when a click turns the one into the other.
// - A swatch at the foot says again that it is round where it has the focus: the app gives every button which
//   has the focus the radius of its ring (app/src/styles/_base.scss:45-49), with a selector which wins over the
//   one of the swatch.
// - `forced-color-adjust: none` keeps the swatches in their colours under a contrast theme. The letter which is
//   on has it too: without it the browser lays a plate in the colour of the page behind the letter, which hides
//   it on the highlight.
import { computed, nextTick, onBeforeUnmount, ref, watch, type ComponentPublicInstance } from 'vue';
import { ENOUGH, faintOn, isPlainColorText, parseHex, toCss, toHslCss, type Level, type Rgb } from './color';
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
	legible,
	LIMITS,
	moved,
	nextSwatch,
	numbersOf,
	picking,
	positionOf,
	SUFFIXES,
	versusOf,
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

// The swatches: each colour solid, and beside it as it is where the field takes an opacity.
const solid = (picked: Picked | null) => (picked ? toCss(bytesOf(picked)) : undefined);
const clear = (picked: Picked | null) => (picked ? toCss(bytesOf(picked), picked.a) : undefined);

/** Whether a colour needs a frame even when solid: there is none, or it is hard to tell from the card. */
const pale = (picked: Picked | null) => !picked || !props.ground || faintOn({ ...bytesOf(picked), a: 1 }, props.ground);

/** Whether a swatch needs its border: it has no colour, or one which is hard to tell from the card. */
const faint = (picked: Picked | null) => !picked || !props.ground || faintOn({ ...bytesOf(picked), a: props.opacity ? picked.a : 1 }, props.ground);

const swatches = computed(() => props.presets.map((preset) => ({ ...preset, picked: fromHex(preset.color, props.opacity) })));
const recents = computed(() => props.recent.map((color) => ({ color, picked: fromHex(color, props.opacity) })));

const SIGNS: Record<Level, string> = { aaa: 'done_all', aa: 'check', large: 'format_size', low: 'close' };

/** The colour being picked as the contrast is measured for it: solid, unless the field takes an opacity. */
const measuring = computed<Picked>(() => (props.opacity ? props.modelValue : { ...props.modelValue, a: 1 }));

/**
 * The contrast of the new colour with each colour of the field's option. A colour which is not solid is seen with
 * the other one behind it, so that is what is measured and shown. One which is not enough for text is a button
 * (`fix`), where a colour of the same hue and opacity can be enough.
 */
const versus = computed(() =>
	props.contrast.flatMap(({ name, color }) => {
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
				label: `${text('contrast_with', { ratio, color: name })}\n${text(short && fix ? `contrast_${short}_fix` : `contrast_${level}`)}`,
				shown: toCss(shown),
				other: toCss(other),
				otherFaint: !props.ground || faintOn(other, props.ground),
				shownFaint: !props.ground || faintOn({ ...shown, a: 1 }, props.ground),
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

	set({ ...found, a: props.modelValue.a });
	if (!focused) return;

	await nextTick();
	await nextTick();
	(line.value?.children[at] as HTMLElement | undefined)?.focus({ preventScroll: true });
}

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

const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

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

async function copy(value: string) {
	try {
		await navigator.clipboard.writeText(value);
	} catch {
		// The browser refused, as it does on a page without https: there is nothing to say "copied" about.
		return;
	}

	copied.value = true;
	clearTimeout(copiedTimer);
	copiedTimer = setTimeout(() => (copied.value = false), 1500);
}

// The menu with the other forms. The button is held down for it, as a tool with more tools behind it is; the other
// button of the mouse and the Down key open it too, since a button which is held is found by nobody who was not
// told, and the keyboard cannot hold one.
const HOLD = 500;

// The menu opens and closes by its own calls (app/src/components/v-menu.vue:133 in Directus 11.17.4), which also
// keep the Tab key in it and give the focus back; `menu` only follows what it says.
//
// The button is drawn inside a loop, where a template ref would be a list, so the two are kept by functions.
interface Menu {
	activate: () => void;
	deactivate: () => void;
}

const menu = ref(false);
/** How far the menu is moved along the button, so that it ends where the hex box ends and stays over the card. */
const menuShift = ref(0);
let formatMenu: Menu | null = null;
let formatList: ComponentPublicInstance | null = null;

const keepMenu = (instance: unknown) => void (formatMenu = instance as Menu | null);
const keepList = (instance: unknown) => void (formatList = instance as ComponentPublicInstance | null);
let holdTimer: ReturnType<typeof setTimeout> | undefined;
/** The press which is going on has opened the menu: the click it ends in copies nothing. */
let held = false;

const formatRows = () => [...((formatList?.$el as HTMLElement | undefined)?.querySelectorAll<HTMLElement>('button') ?? [])];

function showFormats(button: HTMLElement) {
	clearTimeout(holdTimer);

	// The app turns a menu round in a language which is written from right to left; there it starts at the button.
	const row = button.closest<HTMLElement>('.cp-row');
	const turned = getComputedStyle(document.documentElement).direction === 'rtl';

	menuShift.value = row && !turned ? row.offsetWidth - button.offsetWidth : 0;
	formatMenu?.activate();
}

function onCopyDown(event: PointerEvent) {
	if (event.button !== 0) return;

	const button = event.currentTarget as HTMLElement;

	held = false;
	clearTimeout(holdTimer);
	holdTimer = setTimeout(() => {
		held = true;
		showFormats(button);
		follow(true);
	}, HOLD);
}

// The press which opened the menu goes on: the row under the pointer is marked, and the one it lets go on is
// copied. The button was pressed, so no row hears of the pointer by itself: the page is listened to, and the row
// is the one at the place of the pointer, which is right for a finger too, whose events stay with the button.
// Let go on the button, the menu stays open for a click; let go anywhere else, the app closes it, as it does on
// any click outside a menu.
const hot = ref(-1);

function rowAt(event: PointerEvent): number {
	const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-format]');
	return row ? formatRows().indexOf(row) : -1;
}

function onHeldMove(event: PointerEvent) {
	hot.value = rowAt(event);
}

function onHeldUp(event: PointerEvent) {
	const format = formats.value[rowAt(event)];
	follow(false);
	if (!format) return;

	void copy(format.text);
	formatMenu?.deactivate();
}

function onHeldCancel() {
	follow(false);
}

function follow(on: boolean) {
	const listen = on ? document.addEventListener : document.removeEventListener;

	listen.call(document, 'pointermove', onHeldMove as EventListener, true);
	listen.call(document, 'pointerup', onHeldUp as EventListener, true);
	listen.call(document, 'pointercancel', onHeldCancel, true);
	if (!on) hot.value = -1;
}

function endHold() {
	clearTimeout(holdTimer);
}

function onCopyClick() {
	endHold();

	if (held) held = false;
	else if (menu.value) formatMenu?.deactivate();
	else void copy(formats.value[0]!.text);
}

async function openFormats(event: Event, focus: boolean) {
	showFormats(event.currentTarget as HTMLElement);
	if (!focus) return;

	// The app draws the menu after the next turn, and takes the focus into it after one more.
	await nextTick();
	await nextTick();
	formatRows()[0]?.focus({ preventScroll: true });
}

function onCopyKey(event: KeyboardEvent) {
	if (event.key !== 'ArrowDown' || event.ctrlKey || event.metaKey) return;

	event.preventDefault();
	event.stopPropagation();
	void openFormats(event, true);
}

/** The arrow keys, Home and End move among the rows of the menu, as in any menu. */
function onFormatKey(event: KeyboardEvent) {
	const rows = formatRows();
	const at = rows.indexOf(document.activeElement as HTMLElement);
	const last = rows.length - 1;
	const to = { ArrowDown: at < last ? at + 1 : 0, ArrowUp: at > 0 ? at - 1 : last, Home: 0, End: last }[event.key];
	if (to === undefined || event.altKey || event.ctrlKey || event.metaKey) return;

	event.preventDefault();
	event.stopPropagation();
	rows[to]?.focus({ preventScroll: true });
}

// A press which opened the menu and ended somewhere else has no click to end in.
watch(menu, (open) => {
	if (open) return;

	held = false;
	follow(false);
});

onBeforeUnmount(() => {
	clearTimeout(copiedTimer);
	clearTimeout(holdTimer);
	follow(false);
});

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
					<span class="cp-caption">{{ text('new') }}</span>
					<div class="cp-compare">
						<button
							v-tooltip="text('compare')"
							type="button"
							class="cp-swatch cp-new"
							:class="{ 'cp-faint': pale(modelValue) }"
							:aria-label="text('new_label')"
							@click="keepNew"
						>
							<span class="cp-solid" :style="{ backgroundColor: solid(modelValue) }"></span>
							<span v-if="opacity" class="cp-clear"><span :style="{ backgroundColor: clear(modelValue) }"></span></span>
						</button>
						<button
							v-tooltip="old ? text('back') : null"
							type="button"
							class="cp-swatch cp-old"
							:class="{ 'cp-none': !old, 'cp-faint': pale(old) }"
							:aria-label="old ? text('old_label') : text('old_none')"
							:disabled="!old"
							@click="backToOld"
						>
							<span class="cp-solid" :style="{ backgroundColor: solid(old) }"></span>
							<span v-if="opacity" class="cp-clear"><span :style="{ backgroundColor: clear(old) }"></span></span>
						</button>
					</div>
					<span class="cp-caption">{{ text('old') }}</span>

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
									:aria-label="text('copy')"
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

		<div class="cp-foot">
			<div
				v-if="dotCount > 0"
				ref="dots"
				v-memo="[swatches, recents, dotNow, ground, text('presets'), text('presets_recent'), text('recent'), text('recent_label')]"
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
					@click="useColor(preset.color)"
					@dblclick="choose(preset.color)"
				>
					<span :style="{ backgroundColor: clear(preset.picked) }"></span>
				</button>

				<span v-if="swatches.length && recents.length" class="cp-rule" role="separator" aria-orientation="vertical"></span>

				<button
					v-for="(entry, index) in recents"
					:key="entry.color"
					v-tooltip="text('recent', { color: entry.color })"
					type="button"
					class="cp-dot cp-recent"
					:class="{ 'cp-faint': faint(entry.picked) }"
					:aria-label="text('recent_label', { color: entry.color })"
					:data-color="entry.color"
					:tabindex="swatches.length + index === dotNow ? 0 : -1"
					@focus="dotAt = swatches.length + index"
					@click="useColor(entry.color)"
					@dblclick="choose(entry.color)"
				>
					<span :style="{ backgroundColor: clear(entry.picked) }"></span>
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
	outline: var(--focus-ring-width, 2px) solid var(--focus-ring-color, var(--theme--primary));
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

.cp-versus:focus-visible {
	outline: var(--focus-ring-width, 2px) solid var(--focus-ring-color, var(--theme--primary));
	outline-offset: 2px;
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
	content: '21.00:1';
	visibility: hidden;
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

@media (prefers-reduced-motion: reduce) {
	.cp-button,
	.cp-dot {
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

	.cp-swatch:focus-visible,
	.cp-button:focus-visible,
	.cp-versus:focus-visible,
	.cp-dot:focus-visible {
		outline-color: Highlight;
	}

	.cp-copy::after {
		background-color: ButtonText;
		opacity: 1;
		forced-color-adjust: none;
	}
}
</style>
