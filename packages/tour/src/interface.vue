<script lang="ts">
/*
 * One tour at a time in a window: this ends the one which is running,
 * whichever Tour field it belongs to. It is module state on purpose, since
 * every Tour field of the page is an instance of the component below.
 */
let endRunning: (() => void) | null = null;
</script>

<script setup lang="ts">
import { useStores } from '@directus/extensions-sdk';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue';
import {
	clippersOf,
	describe,
	findTarget,
	focusablesIn,
	dialogsInMotion,
	hostOf,
	isThere,
	localStore,
	menuIsOpen,
	openDialogs,
	prefersReducedMotion,
	radiusOf,
	rectOf,
} from './dom';
import { useAppText } from './i18n';
import { cutOut, holePath, mix, place, visiblePart } from './placement';
import type { Rect } from './placement';
import {
	announcement,
	arrowMove,
	hashOf,
	markSeen,
	progressText,
	readOptions,
	storageKey,
	stepBefore,
	storagePrefix,
	usesArrows,
	wasSeen,
} from './tour';
import type { Direction, Step, Target } from './tour';

/**
 * The Tour interface.
 *
 * In the form it is one button. A click starts the tour: a layer over the
 * whole window which dims the page, with a hole around the target of the
 * step, and a box beside the hole with the text of the step, the progress
 * and Back and Next. The layer is the only thing the tour adds to the page,
 * and nothing of the page is changed; it is gone when the tour ends or the
 * field goes away.
 *
 * The form passes `collection`, `field`, `loading`, `batchMode` and
 * `comparisonMode` to every interface, the field's options as further props,
 * and a good deal more (app/src/components/v-form/components/
 * form-field-interface.vue:60-85 in Directus 11.17.4). Only what is declared
 * here is used. Attributes do not fall through, and the interface never
 * emits a value: the field holds no data.
 *
 * The options are untrusted and are read once, by `readOptions`. Their texts
 * reach the page as text only; a selector is only ever handed to
 * `querySelectorAll`, inside a `try`.
 */
defineOptions({ inheritAttrs: false });

const props = defineProps<{
	collection?: string;
	field?: string;
	loading?: boolean;
	batchMode?: boolean;
	comparisonMode?: boolean;
	steps?: unknown;
	buttonLabel?: unknown;
	buttonIcon?: unknown;
	autoStart?: unknown;
}>();

/** How long a target which is not there yet is waited for, in milliseconds: long enough for a drawer to open. */
const WAIT = 500;

/** How long the cut-out takes from one target to the next, in milliseconds. */
const GLIDE = 200;

const t = useAppText();
const id = useId();

const options = computed(() => readOptions(props));

// A batch edit and a comparison of versions or revisions are no place for a
// tour: there is no button, and nothing starts by itself.
const hidden = computed(() => props.batchMode === true || props.comparisonMode === true);

const root = ref<HTMLElement | null>(null);
const startButton = ref<{ $el?: Element } | null>(null);
const primaryButton = ref<{ $el?: Element } | null>(null);
const layer = ref<HTMLElement | null>(null);
const box = ref<HTMLElement | null>(null);
const text = ref<HTMLElement | null>(null);

// The tour which is running. Its steps are a copy taken at the start: the
// form hands over new options whenever it works out its fields again, and a
// tour does not start over for that.
const active = ref(false);
const tour = shallowRef<Step[]>([]);
const index = ref(-1);
const host = shallowRef<HTMLElement>(document.body);
const outline = ref('');
const position = ref({ x: 0, y: 0 });
const placed = ref(false);
const direction = ref<Direction>('ltr');

// Paused: a dialog of the app is open which has nothing to do with the tour.
// Nothing of the tour is drawn then, and it takes no key and no focus.
const paused = ref(false);

// The step Back leads to, the height a docked box may have, whether the text
// is longer than its part of the box, and whether the layer has just come.
const backTo = ref<number | null>(null);
const maxHeight = ref<number | null>(null);
const scrolls = ref(false);
const fresh = ref(false);

const step = computed(() => tour.value[index.value] ?? null);
const last = computed(() => index.value === tour.value.length - 1);
const announced = computed(() => (step.value ? announcement(index.value, tour.value.length, step.value.title) : ''));

// What the frames in between need and the template does not.
let target: HTMLElement | null = null;
let clippers: Element[] = [];
let radius = 0;
let drawn: Rect | null = null;
let glide: { from: Rect; since: number } | null = null;
let frame = 0;
let search = 0;
let moving = false;
let shown = false;
let started = false;

// The dialogs and drawers which held the target of a step of this tour.
let visited: HTMLElement[] = [];

/** The id of the user, for what is remembered per user. `null` where the app does not say. */
function currentUser(): string | null {
	try {
		const user: unknown = useStores()['useUserStore']().currentUser?.id;
		return typeof user === 'string' ? user : null;
	} catch {
		return null;
	}
}

const user = currentUser();

// What the browser remembers a tour by: the user, the collection, the key of
// this field and the steps the tour has.
const seenPrefix = () => storagePrefix(user, props.collection ?? '', props.field ?? '');
const seenKey = (steps: Step[]) => storageKey(user, props.collection ?? '', props.field ?? '', hashOf(steps));

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

const find = (wanted: Target) => (root.value ? findTarget(root.value, props.collection, wanted) : null);

/**
 * Whether a dialog or drawer of the app belongs to the tour as it stands: it
 * holds the Tour field, or the target of the step which is shown. A step
 * without a target has nothing to be held, and stays with a drawer which
 * the tour has been led into before, so that a closing word can follow a
 * step in a drawer. Any other open dialog is the app's own business, a
 * question it asks or a drawer the user has opened, and pauses the tour.
 */
function isOurs(dialog: HTMLElement) {
	if (root.value && dialog.contains(root.value)) return true;
	if (target && dialog.contains(target)) return true;
	return step.value?.target === null && visited.includes(dialog);
}

function start() {
	if (hidden.value || options.value.steps.length === 0) return;

	endRunning?.();
	endRunning = stop;

	const dialogs = openDialogs();

	tour.value = options.value.steps;
	index.value = -1;
	placed.value = false;
	shown = false;
	visited = [];
	host.value = hostOf(dialogs);
	outline.value = holePath(viewport(), null, 0);
	fresh.value = true;

	// Under a dialog which is not the tour's, as a tour which starts by itself
	// can find itself, it waits for the dialog to go before it shows a step.
	paused.value = dialogs.some((dialog) => !isOurs(dialog));
	active.value = true;

	// On the window and while the event travels down, so the tour hears a key
	// or a click before anything in the page can keep it to itself.
	window.addEventListener('keydown', onKey, true);
	window.addEventListener('click', onClick, true);
	frame = requestAnimationFrame(follow);

	if (!paused.value) void go(0, 1);
}

function end(returnFocus = true) {
	if (!active.value) return;

	// Where the focus goes is worked out while the layer is still in the page.
	const heir = returnFocus ? focusAfter() : null;

	search++;
	active.value = false;
	paused.value = false;
	index.value = -1;
	placed.value = false;
	backTo.value = null;
	maxHeight.value = null;
	scrolls.value = false;
	moving = false;
	target = null;
	clippers = [];
	visited = [];
	drawn = null;
	glide = null;

	cancelAnimationFrame(frame);
	window.removeEventListener('keydown', onKey, true);
	window.removeEventListener('click', onClick, true);
	if (endRunning === stop) endRunning = null;

	// Finished or left, the tour has been seen. One which never found a step
	// to show has not.
	if (shown) markSeen(localStore(), seenKey(tour.value), seenPrefix());

	heir?.focus();
}

const stop = () => end();

/**
 * What gets the focus when the tour ends: the button which starts it. When
 * that button is behind an open dialog or drawer, as after a tour which led
 * from the page into a drawer, it cannot keep the focus, which the drawer
 * takes back; the first control of that drawer gets it instead.
 */
function focusAfter(): HTMLElement | null {
	const button = startButton.value?.$el?.querySelector<HTMLElement>('button') ?? null;
	const top = openDialogs().at(-1);

	if (!top || (button && top.contains(button))) return button;
	return focusablesIn(top).find((control) => layer.value?.contains(control) !== true) ?? button;
}

/**
 * Shows the first step from `from` on, in the direction `by`, which has
 * something to show. A target which is not on the page is waited for, for
 * as long as a drawer takes to open, and then the step is skipped; the
 * steps after it get no wait of their own. When nothing is left the tour
 * ends going forwards, and stays where it is going backwards.
 */
async function go(from: number, by: 1 | -1) {
	const mine = ++search;
	const deadline = performance.now() + WAIT;
	moving = true;

	for (let next = from; next >= 0 && next < tour.value.length; next += by) {
		const wanted = tour.value[next]!.target;
		const element = wanted ? await waitFor(wanted, deadline, mine) : null;

		if (mine !== search) return;
		if (wanted && !element) continue;

		await show(next, element, mine);
		return;
	}

	moving = false;
	if (by === 1) end();
}

function waitFor(wanted: Target, deadline: number, mine: number): Promise<HTMLElement | null> {
	return new Promise((resolve) => {
		const look = () => {
			if (mine !== search) return resolve(null);

			const element = find(wanted);
			if (element || performance.now() >= deadline) return resolve(element);

			requestAnimationFrame(look);
		};

		look();
	});
}

async function show(next: number, element: HTMLElement | null, mine: number) {
	const from = drawn;

	target = element;
	clippers = element ? clippersOf(element) : [];

	if (element) {
		bringIntoView(element);
		for (const dialog of openDialogs()) if (dialog.contains(element) && !visited.includes(dialog)) visited.push(dialog);
	}

	index.value = next;
	shown = true;

	// Back leads to the nearest earlier step which could be shown at this
	// moment. Looked at once, here, and without waiting for anything.
	backTo.value = stepBefore(tour.value, next, (earlier) => earlier.target === null || find(earlier.target) !== null);

	// The box has to hold the text of this step before it is measured.
	await nextTick();
	if (mine !== search) return;

	radius = layer.value ? radiusOf(layer.value) : 0;
	glide = from && element && !prefersReducedMotion() ? { from, since: performance.now() } : null;

	measure();
	placed.value = true;
	moving = false;

	// A drawer which this step led into may still be sliding in: until it has
	// arrived the layer is not in it, and the drawer keeps the focus from
	// anything outside itself. And a dialog which has just been closed, after
	// which the tour is back, hands the focus to where it was before.
	await nextTick();
	await settled(mine);
	if (mine !== search || paused.value) return;

	measure();
	await nextTick();
	if (mine !== search || paused.value) return;

	// Next or Done, so that Enter goes on. A step which waits for a click has
	// neither, and the box itself takes the focus.
	const button = primaryButton.value?.$el?.querySelector('button');
	(button ?? box.value)?.focus({ preventScroll: true });
}

/** Resolves when no dialog of the app is on its way in or out any more. */
function settled(mine: number): Promise<void> {
	return new Promise((resolve) => {
		const look = () => {
			if (mine !== search || !dialogsInMotion()) resolve();
			else requestAnimationFrame(look);
		};

		look();
	});
}

/**
 * Scrolls a target which is not in full view into the middle of what scrolls
 * it, or to its top when the target is taller than half the window. At once:
 * the cut-out is measured right after.
 */
function bringIntoView(element: HTMLElement) {
	const rect = rectOf(element);
	const view = viewport();
	const visible = visiblePart(rect, clippers.map(rectOf), view);

	if (visible && visible.width >= rect.width - 1 && visible.height >= rect.height - 1) return;

	element.scrollIntoView({ block: rect.height > view.height / 2 ? 'start' : 'center', inline: 'nearest', behavior: 'instant' });
}

/**
 * Puts the cut-out and the box where the target is now. It runs on every
 * frame for as long as the tour runs: a target moves when anything around
 * it scrolls, when the window changes size, when a drawer slides in and
 * when the form changes its layout, and one measurement per frame follows
 * all of them. Nothing is written unless something moved.
 */
function measure() {
	if (!active.value) return;

	const dialogs = openDialogs();

	// Not while a step is being looked for: a drawer which a click has just
	// opened may be where the tour is going.
	if (!moving) {
		const blocked = dialogs.some((dialog) => !isOurs(dialog));

		if (blocked && !paused.value) pause();
		else if (!blocked && paused.value) resume();
	}

	if (paused.value) return;

	const home = hostOf(dialogs);
	if (home !== host.value) rehome(home);

	const view = viewport();
	const current = step.value;

	if (layer.value) direction.value = getComputedStyle(layer.value).direction === 'rtl' ? 'rtl' : 'ltr';

	let hole: Rect | null = null;

	if (current?.target) {
		// The app may have drawn the target again, as another element.
		if (!isThere(target)) {
			target = find(current.target);
			clippers = target ? clippersOf(target) : [];
		}

		if (target) hole = cutOut(rectOf(target), clippers.map(rectOf), view);
	}

	drawn = hole;

	if (glide && hole) {
		const part = (performance.now() - glide.since) / GLIDE;
		if (part < 1) drawn = mix(glide.from, hole, 1 - (1 - part) ** 3);
		else glide = null;
	} else {
		glide = null;
	}

	const path = holePath(view, drawn, radius);
	if (path !== outline.value) outline.value = path;

	if (!box.value || !current) return;

	const size = { width: box.value.offsetWidth, height: box.value.offsetHeight };
	const next = place({ target: hole, box: size, viewport: view, side: current.side, align: current.align, direction: direction.value });

	if (next.x !== position.value.x || next.y !== position.value.y) position.value = { x: next.x, y: next.y };
	if (next.maxHeight !== maxHeight.value) maxHeight.value = next.maxHeight;

	// A text which is longer than its part of the box scrolls there, and is
	// then a stop of the Tab key, so that it can be read without a pointer.
	const overflows = text.value !== null && text.value.scrollHeight > text.value.clientHeight + 1;
	if (overflows !== scrolls.value) scrolls.value = overflows;
}

/**
 * Takes the tour out of the page for as long as a dialog of the app is open
 * which is not the tour's: the layer is gone, the keys and the focus are the
 * dialog's. The step the tour is on is kept.
 */
function pause() {
	search++;
	paused.value = true;
	placed.value = false;
	moving = false;
	drawn = null;
	glide = null;
}

/** Brings the tour back on the step it was on, or on the next one which can be shown should that one have lost its target. */
function resume() {
	paused.value = false;
	fresh.value = true;
	void go(Math.max(index.value, 0), 1);
}

/**
 * Moves the layer to where it has to live now: into a dialog which has
 * opened, or out of one which is closing. An element which is moved loses
 * the focus, so a button of the box which had it gets it back.
 */
function rehome(home: HTMLElement) {
	const focused = document.activeElement;
	const ours = focused instanceof HTMLElement && box.value?.contains(focused) === true;

	host.value = home;
	if (ours) void nextTick(() => focused.focus({ preventScroll: true }));
}

function follow() {
	measure();
	frame = requestAnimationFrame(follow);
}

function next() {
	if (!active.value || paused.value || moving || index.value < 0) return;

	if (last.value) end();
	else void go(index.value + 1, 1);
}

function back() {
	if (!active.value || paused.value || moving || backTo.value === null) return;
	void go(backTo.value, -1);
}

const swallow = (event: Event) => {
	event.preventDefault();
	event.stopPropagation();
};

/**
 * Escape leaves, Tab stays within the box and the target, and the arrows
 * move one step. All three are kept from the page: its own shortcuts listen
 * further down (packages/composables/src/use-shortcut.ts:21), where Escape
 * would close the drawer the tour is in, and the focus trap of a drawer
 * would take Tab through everything in it.
 *
 * While a menu of the target is open, the keys are the menu's: Escape
 * closes it, and the tour stays.
 */
function onKey(event: KeyboardEvent) {
	if (paused.value || event.isComposing || menuIsOpen()) return;

	if (event.key === 'Escape') {
		swallow(event);
		end();
		return;
	}

	if (event.key === 'Tab') {
		swallow(event);
		cycle(event.shiftKey ? -1 : 1);
		return;
	}

	if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

	const move = arrowMove(event.key, direction.value);
	if (move === 0 || !arrowsAreOurs()) return;

	swallow(event);

	if (move === -1) back();
	else if (step.value?.forceClick !== true) next();
}

/**
 * The arrows are left to a text field or a widget of the target which uses
 * them, to the text of the box while it scrolls and has the focus, and to
 * anything else which has the focus.
 */
function arrowsAreOurs() {
	const focused = document.activeElement;

	if (focused !== null && focused === text.value) return false;
	if (!focused || focused === document.body || box.value?.contains(focused)) return true;
	if (target?.contains(focused)) return !usesArrows(describe(focused));
	return false;
}

function cycle(by: 1 | -1) {
	const stops = [...focusablesIn(box.value), ...focusablesIn(target)];
	if (stops.length === 0) return;

	const at = stops.findIndex((stop) => stop === document.activeElement);
	const to = at === -1 ? (by === 1 ? 0 : stops.length - 1) : (at + by + stops.length) % stops.length;

	stops[to]!.focus();
}

/**
 * Click to continue: the first click inside the target moves the tour on.
 * It is heard here before the control which was clicked hears it, so one
 * which keeps its clicks to itself counts too, and it is left alone, so the
 * click still does what it does. The tour moves once that is done.
 */
function onClick(event: MouseEvent) {
	if (paused.value || step.value?.forceClick !== true || moving || !target) return;
	if (!(event.target instanceof Node) || !target.contains(event.target)) return;

	// The tour is on its way from here on: a drawer which this click opens is
	// not taken for one which has nothing to do with the tour.
	const mine = search;
	moving = true;

	setTimeout(() => {
		if (!active.value || mine !== search) return;

		moving = false;
		next();
	}, 0);
}

/**
 * Starts the tour by itself, once per mount, for a user who has not seen
 * it: when the option is on, the form has loaded, and no other tour is
 * running (a second tour of the form waits for the next visit).
 */
function startByItself() {
	if (started || !options.value.autoStart || hidden.value || props.loading === true) return;
	if (options.value.steps.length === 0 || endRunning !== null || !root.value) return;

	started = true;
	if (!wasSeen(localStore(), seenKey(options.value.steps))) start();
}

onMounted(startByItself);
watch(() => [props.loading, hidden.value, options.value.autoStart], startByItself, { flush: 'post' });
watch(hidden, (now) => now && end(false));
onBeforeUnmount(() => end(false));
</script>

<template>
	<div ref="root" class="tour">
		<template v-if="!hidden">
			<v-button v-if="options.steps.length > 0" ref="startButton" class="tour-start" secondary @click="start">
				<v-icon v-if="options.buttonIcon" :name="options.buttonIcon" left />
				<span v-text="options.buttonLabel" />
			</v-button>

			<v-notice v-else class="tour-empty" icon="tour">
				This tour has no steps yet. Add them in the settings of this field.
			</v-notice>
		</template>

		<Teleport v-if="active && !paused" :to="host">
			<div ref="layer" class="tour-layer" :class="{ 'tour-fresh': fresh }" @animationend.self="fresh = false">
				<div class="tour-dim" :style="{ clipPath: `path(evenodd, '${outline}')` }" />

				<div
					v-if="step"
					ref="box"
					class="tour-box"
					:class="{ 'tour-placed': placed }"
					:style="{ left: `${position.x}px`, top: `${position.y}px`, maxHeight: maxHeight === null ? undefined : `${maxHeight}px` }"
					role="dialog"
					tabindex="-1"
					:aria-labelledby="step.title ? `${id}-title` : undefined"
					:aria-label="step.title ? undefined : announced"
					:aria-describedby="step.description ? `${id}-text` : undefined"
				>
					<button class="tour-close" type="button" aria-label="Close" @click="end()">
						<v-icon name="close" small />
					</button>

					<div v-if="step.title" :id="`${id}-title`" class="tour-title" v-text="step.title" />
					<div
						v-if="step.description"
						:id="`${id}-text`"
						ref="text"
						class="tour-text"
						:tabindex="scrolls ? 0 : undefined"
						:role="scrolls ? 'region' : undefined"
						:aria-label="scrolls ? 'Text of the step' : undefined"
						v-text="step.description"
					/>
					<div v-if="step.forceClick" class="tour-hint">Click the highlighted part to continue.</div>

					<div class="tour-footer">
						<span class="tour-progress" v-text="progressText(index, tour.length)" />

						<v-button v-if="backTo !== null" class="tour-back" secondary small @click="back">
							{{ t('back', 'Back') }}
						</v-button>

						<v-button v-if="!step.forceClick" ref="primaryButton" class="tour-next" small @click="next">
							{{ last ? t('done', 'Done') : t('next', 'Next') }}
						</v-button>
					</div>
				</div>

				<div class="tour-live" role="status" aria-live="polite" v-text="announced" />
			</div>
		</Teleport>
	</div>
</template>

<style scoped>
/*
 * The notice of a tour without steps is for whoever sets the field up, and
 * says nothing to an editor: it is the stock notice in the quiet colour,
 * through the variables that component offers
 * (app/src/components/v-notice.vue:59-64).
 */
.tour-empty {
	--v-notice-color: var(--theme--foreground-subdued);
	--v-notice-border-color: var(--theme--foreground-subdued);
	--v-notice-icon-color: var(--theme--foreground-subdued);
}

/*
 * The layer covers the window and takes no clicks itself; the dimming and
 * the box do. It sits one level under the app's menus (600,
 * app/src/components/v-menu.vue), so a dropdown or a date picker which the
 * highlighted field opens is drawn above the dimming and can be used. While
 * a dialog or a drawer is open the layer is inside it (see `hostOf`), above
 * everything the dialog shows.
 *
 * Its radius draws nothing: it is the theme's radius, read back in pixels
 * for the corners of the cut-out.
 */
.tour-layer {
	position: fixed;
	inset: 0;
	z-index: 599;
	border-radius: var(--theme--border-radius);
	pointer-events: none;
}

/*
 * A layer which has just come fades in. Only then: an element which is
 * moved in the page starts its animations again, and the layer is moved
 * when a drawer opens or closes.
 */
.tour-layer.tour-fresh {
	animation: tour-in var(--medium, 200ms) var(--transition, ease);
}

@keyframes tour-in {
	from {
		opacity: 0;
	}
}

/*
 * The colour is the one of the app's own overlays
 * (app/src/components/v-overlay.vue:66), which follows the light and the
 * dark theme. Directus 11.17.4 has no `--theme--` token for it; this is the
 * one colour of the package which is not a theme token. The fallback is the
 * light theme's value.
 *
 * The clip path is the window with the cut-out as a hole. What is clipped
 * away is neither drawn nor hit by the pointer, so the target under the hole
 * is used as if the layer were not there, and everything else is covered.
 */
.tour-dim {
	position: absolute;
	inset: 0;
	background-color: var(--overlay-color, rgb(38 50 56 / 80%));
	pointer-events: auto;
}

/* The look of the app's menus (app/src/components/v-menu.vue), which follows the theme. */
.tour-box {
	position: absolute;
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	inline-size: max-content;
	min-inline-size: min(15rem, 100% - 32px);
	max-inline-size: min(22rem, 100% - 32px);
	max-block-size: calc(100% - 32px);
	padding: 1rem;
	color: var(--theme--foreground);
	line-height: 1.25rem;
	text-align: start;
	overflow-wrap: anywhere;
	background-color: var(--theme--popover--menu--background);
	border-radius: var(--theme--popover--menu--border-radius);
	box-shadow: var(--theme--popover--menu--box-shadow);
	visibility: hidden;
	pointer-events: auto;
}

.tour-box.tour-placed {
	visibility: visible;
}

/*
 * Docked: as wide as the window, less the margin `place` keeps on both
 * sides. The width is the same number as NARROW in placement.ts, and the
 * margin the same as MARGIN.
 */
@media (width < 600px) {
	.tour-box {
		inline-size: calc(100% - 32px);
		max-inline-size: none;
	}
}

/* Whatever comes first leaves room for the close button in the corner. */
.tour-close + * {
	padding-inline-end: 1.75rem;
}

.tour-close {
	position: absolute;
	inset-block-start: 0.75rem;
	inset-inline-end: 0.75rem;
	display: grid;
	place-items: center;
	inline-size: 1.5rem;
	block-size: 1.5rem;
	padding: 0;
	color: var(--theme--foreground-subdued);
	background: none;
	border: 0;
	cursor: pointer;
	transition: color var(--fast, 125ms) var(--transition, ease);
}

.tour-close:hover {
	color: var(--theme--foreground);
}

.tour-title {
	color: var(--theme--foreground-accent);
	font-weight: 600;
	white-space: pre-line;
}

.tour-text {
	min-block-size: 1.25rem;
	overflow-y: auto;
	white-space: pre-line;
}

/*
 * While the text scrolls it can have the focus, and the app draws its focus
 * ring just inside an element like this one (app/src/styles/_base.scss:52-60).
 * A little room at the sides keeps the ring off the letters.
 */
.tour-text[tabindex] {
	margin-inline: -0.375rem;
	padding-inline: 0.375rem;
}

.tour-title + .tour-text,
.tour-hint {
	margin-block-start: 0.375rem;
}

.tour-hint {
	color: var(--theme--foreground-subdued);
}

.tour-footer {
	display: flex;
	flex: none;
	gap: 0.5rem;
	align-items: center;
	margin-block-start: 1rem;
}

.tour-close + .tour-footer {
	margin-block-start: 0;
}

.tour-progress {
	margin-inline-end: auto;
	padding-inline-end: 1rem;
	color: var(--theme--foreground-subdued);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}

/* For a screen reader only. */
.tour-live {
	position: absolute;
	inline-size: 1px;
	block-size: 1px;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
	.tour-layer.tour-fresh {
		animation: none;
	}

	.tour-close {
		transition: none;
	}
}
</style>
