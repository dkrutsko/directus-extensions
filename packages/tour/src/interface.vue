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
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue';
import type { DirectiveBinding, ObjectDirective, VNode } from 'vue';
import {
	dialogsInMotion,
	findTarget,
	focusablesIn,
	frameOf,
	hostOf,
	isThere,
	localStore,
	movesToShow,
	openDialogs,
	prefersReducedMotion,
	radiusOf,
	rectOf,
	scrollAlong,
	scrollAround,
} from './dom';
import type { Found, Frame, Move } from './dom';
import { useAppText } from './i18n';
import { PADDING, boundsOf, cutOut, ease, grow, highlightOf, holePath, morph, place } from './placement';
import type { Point, Rect } from './placement';
import { announcement, arrowMove, hashOf, leftOutText, markSeen, progressText, readOptions, stepBefore, storageKey, storagePrefix, wasSeen } from './tour';
import type { Direction, Step, Target } from './tour';

/**
 * The Tour interface.
 *
 * In the form it is one button. A click starts the tour: a layer over the
 * whole window which dims the page, with a hole around the target of the
 * step, and a box beside the hole with the text of the step, the progress
 * and Back and Next. The layer takes every click, so nothing of the page
 * can be used while a tour runs, the highlighted part included; only the
 * box can. The layer is the only thing the tour adds to the page, and
 * nothing of the page is changed; it is gone when the tour ends or the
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
 * reach the page as text only, but for the text of a step, which is
 * Markdown and which the app itself draws and sanitises (`vRich`); a
 * selector is only ever handed to `querySelectorAll`, inside a `try`.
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
	buttonType?: unknown;
	autoStart?: unknown;
}>();

/** How long a target which is not there yet is waited for, in milliseconds: long enough for a form to draw its fields. */
const WAIT = 500;

/** How long the way from one step to the next takes, in milliseconds: the page scrolling, the cut-out and the box. */
const GLIDE = 350;

/** How often a target is looked for again while its step is shown, in milliseconds. */
const RECHECK = 500;

const NOWHERE: Frame = { clippers: [], root: null };

const t = useAppText();
const id = useId();

type Draw = (el: HTMLElement, binding: DirectiveBinding, vnode: VNode, before: VNode | null) => void;

/**
 * The app's own way of drawing Markdown, its directive `v-md`
 * (app/src/directives/markdown.ts:4-15 in Directus 11.17.4): it turns the
 * text into HTML, takes out of it whatever could run or reach beyond the
 * text, and, asked for `_blank`, makes every link open in a new tab without
 * a way back to this one (app/src/utils/md.ts:14-31). The editor of a step
 * shows its preview with the same directive, so a text looks here as it
 * looked there. `null` where the app has no such directive.
 */
function appMarkdown(): Draw | null {
	const stock: unknown = getCurrentInstance()?.appContext.directives['md'];
	const hook = typeof stock === 'function' ? stock : typeof stock === 'object' && stock !== null ? (stock as ObjectDirective).beforeMount : null;

	return typeof hook === 'function' ? (hook as Draw) : null;
}

const markdown = appMarkdown();

/**
 * Draws the text of a step. It is drawn when it comes and when it changes,
 * and not with every frame the box moves in: drawing it again would load
 * its images again, and take the place a reader has scrolled to and the
 * focus from a link. Without the app's directive the text is shown as it
 * was written.
 *
 * Markdown may hold markup, and a link which was written as markup keeps
 * the target it was written with. Like every other link of the text it is
 * made to open in a new tab, so that no link takes the form away from
 * under the tour.
 */
function drawText(el: HTMLElement, binding: DirectiveBinding<string>, vnode: VNode, before: VNode | null) {
	if (binding.value === binding.oldValue) return;

	if (markdown) markdown(el, { ...binding, value: { value: binding.value, target: '_blank' } }, vnode, before);
	else el.textContent = binding.value;

	for (const link of el.querySelectorAll('a[href]')) {
		link.setAttribute('target', '_blank');
		link.setAttribute('rel', 'noopener noreferrer');
	}

	el.classList.toggle('tour-plain', markdown === null);
	el.scrollTop = 0;
}

const vRich: ObjectDirective<HTMLElement, string> = { beforeMount: drawText, updated: drawText };

const options = computed(() => readOptions(props));

// The stock button draws Info, Success, Warning and Danger itself (`kind`,
// app/src/components/v-button.vue:14). Normal is its quiet look, and Primary
// the one it has when nothing is said.
const kind = computed(() => (options.value.buttonType === 'normal' || options.value.buttonType === 'primary' ? 'normal' : options.value.buttonType));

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
const position = ref<Point>({ x: 0, y: 0 });
const placed = ref(false);
const direction = ref<Direction>('ltr');

// Paused: a dialog of the app is open which has nothing to do with the tour.
// Nothing of the tour is drawn then, and it takes no key and no focus.
const paused = ref(false);

// The step Back leads to, the height a docked box may have, whether the text
// is longer than its part of the box, whether the layer has just come, and
// what an administrator is told about the fields of the step.
const backTo = ref<number | null>(null);
const maxHeight = ref<number | null>(null);
const scrolls = ref(false);
const fresh = ref(false);
const note = ref('');

const step = computed(() => tour.value[index.value] ?? null);
const last = computed(() => index.value === tour.value.length - 1);
const announced = computed(() => (step.value ? announcement(index.value, tour.value.length, step.value.title) : ''));

/**
 * The way from one step to the next. The page scrolls (`moves`), the
 * cut-out goes from the shape it had to the one it will have (`from`, `to`)
 * and the box from where it was (`fromBox`) to where it belongs beside
 * `to`, all by one clock. Where everything ends is measured before
 * anything moves, so nothing has to catch up with anything else.
 *
 * Without `from` there was no cut-out to come from, as on the first step:
 * the cut-out then is where its target is on every frame, and only the
 * page moves.
 */
type Glide = { since: number; moves: Move[]; from: Rect[] | null; to: Rect[]; fromBox: Point | null };

// What the frames in between need and the template does not: the elements
// which are highlighted, what clips and scrolls them, the shape of their
// cut-out from the corner of the first of them, how they lay when that was
// worked out, and when.
let targets: HTMLElement[] = [];
let frame = NOWHERE;
let shape: Rect[] = [];
let layout = '';
let located = 0;

let radius = 0;
let drawn: Rect[] = [];
let glide: Glide | null = null;
let animation = 0;
let search = 0;
let moving = false;
let shown = false;
let started = false;

// A finger which is on the dimming, by the pointer it is and where it was last.
let finger: { id: number; at: Point } | null = null;

/** The user: the id for what is remembered per user, `null` where the app does not say, and whether it is an administrator. */
function currentUser(): { id: string | null; admin: boolean } {
	try {
		const store = useStores()['useUserStore']();
		const user: unknown = store.currentUser?.id;

		return { id: typeof user === 'string' ? user : null, admin: store.isAdmin === true };
	} catch {
		return { id: null, admin: false };
	}
}

const user = currentUser();

// What the browser remembers a tour by: the user, the collection, the key of
// this field and the steps the tour has.
const seenPrefix = () => storagePrefix(user.id, props.collection ?? '', props.field ?? '');
const seenKey = (steps: Step[]) => storageKey(user.id, props.collection ?? '', props.field ?? '', hashOf(steps));

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

const find = (wanted: Target) => (root.value ? findTarget(root.value, props.collection, wanted) : null);

const inBox = (node: EventTarget | null) => node instanceof Node && box.value?.contains(node) === true;

/**
 * Whether a dialog of the app is open which is not the tour's own place.
 * The tour runs in the form its field is in: on the page, or in the drawer
 * of a related item, which then is the topmost thing open. Anything else
 * which is open above that, a question the app asks or a drawer, is the
 * app's own business and pauses the tour. A drawer under the one the field
 * is in, from which that one was opened, does not.
 */
function isBlocked(dialogs: readonly HTMLElement[]) {
	const top = dialogs.at(-1);
	return top !== undefined && !(root.value !== null && top.contains(root.value));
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
	host.value = hostOf(dialogs);
	outline.value = holePath(viewport(), [], 0);
	fresh.value = true;

	// Under a dialog which is not the tour's, as a tour which starts by itself
	// can find itself, it waits for the dialog to go before it shows a step.
	paused.value = isBlocked(dialogs);
	active.value = true;

	// On the window and while the event travels down, so the tour hears a key
	// before anything in the page can keep it to itself.
	window.addEventListener('keydown', onKey, true);
	animation = requestAnimationFrame(follow);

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
	note.value = '';
	moving = false;
	targets = [];
	frame = NOWHERE;
	shape = [];
	drawn = [];
	glide = null;
	finger = null;

	cancelAnimationFrame(animation);
	window.removeEventListener('keydown', onKey, true);
	if (endRunning === stop) endRunning = null;

	// Finished or left, the tour has been seen. One which never found a step
	// to show has not.
	if (shown) markSeen(localStore(), seenKey(tour.value), seenPrefix());

	heir?.focus();
}

const stop = () => end();

/**
 * What gets the focus when the tour ends: the button which starts it. Not
 * while a dialog of the app lies over that button, which would take the
 * focus straight back.
 */
function focusAfter(): HTMLElement | null {
	const button = startButton.value?.$el?.querySelector<HTMLElement>('button') ?? null;
	const top = openDialogs().at(-1);

	return !top || (button !== null && top.contains(button)) ? button : null;
}

/**
 * Shows the first step from `from` on, in the direction `by`, which has
 * something to show. A target which is not on the page is waited for, for
 * as long as a form takes to draw its fields, and then the step is skipped;
 * the steps after it get no wait of their own. When nothing is left the
 * tour ends going forwards, and stays where it is going backwards.
 */
async function go(from: number, by: 1 | -1) {
	const mine = ++search;
	const deadline = performance.now() + WAIT;
	moving = true;

	for (let next = from; next >= 0 && next < tour.value.length; next += by) {
		const wanted = tour.value[next]!.target;
		const found = wanted ? await waitFor(wanted, deadline, mine) : null;

		if (mine !== search) return;
		if (wanted && !found) continue;

		await show(next, found, mine);
		return;
	}

	moving = false;
	if (by === 1) end();
}

function waitFor(wanted: Target, deadline: number, mine: number): Promise<Found | null> {
	return new Promise((resolve) => {
		const look = () => {
			if (mine !== search) return resolve(null);

			const found = find(wanted);
			if (found || performance.now() >= deadline) return resolve(found);

			requestAnimationFrame(look);
		};

		look();
	});
}

/** How the highlighted elements lie to each other, as text: the same again as long as they only move together. */
function layoutOf(rects: readonly Rect[]) {
	const corner = rects[0];
	return corner ? rects.map((rect) => [rect.x - corner.x, rect.y - corner.y, rect.width, rect.height].map(Math.round).join()).join(';') : '';
}

/**
 * Takes what a step highlights from the page: the elements, what clips and
 * scrolls them, and the shape of the cut-out around them. For a step which
 * names several fields that shape depends on the fields around them, which
 * is a good deal to read, so it is kept from the corner of the first
 * element and moved with it for as long as the elements only move together.
 *
 * It gives back where the elements are, for whoever goes on from there.
 */
function locate(wanted: Target, found = find(wanted)): Rect[] {
	located = performance.now();
	targets = found?.elements ?? [];
	frame = targets.length > 0 ? frameOf(targets) : NOWHERE;

	const rects = targets.map(rectOf);
	const corner = rects[0];

	layout = layoutOf(rects);
	shape = corner ? highlightOf(rects, found!.others.map(rectOf)).map((rect) => ({ ...rect, x: rect.x - corner.x, y: rect.y - corner.y })) : [];

	// Fields which are on the page and not highlighted are a slip in the steps,
	// which whoever wrote them wants to hear of.
	const missing = found && found.elements.length < found.there ? leftOutText(found.elements.length, found.there) : '';
	if (missing !== note.value) note.value = missing;

	return rects;
}

/**
 * The cut-out around the target where it is now, as far as it shows.
 * Nothing without a target. `rects` is where the highlighted elements are,
 * for a caller which has just read that.
 */
function holeNow(view: { width: number; height: number }, rects: readonly Rect[] = targets.map(rectOf)): Rect[] {
	const corner = rects[0];
	if (!corner) return [];

	return cutOut(
		shape.map((rect) => ({ ...rect, x: rect.x + corner.x, y: rect.y + corner.y })),
		boundsOf(rects),
		frame.clippers.map(rectOf),
		view,
	);
}

async function show(next: number, found: Found | null, mine: number) {
	const first = !placed.value;
	const from = drawn;
	const fromBox = position.value;

	index.value = next;
	shown = true;
	locate(tour.value[next]!.target, found);

	// Back leads to the nearest earlier step which could be shown at this
	// moment. Looked at once, here, and without waiting for anything.
	backTo.value = stepBefore(tour.value, next, (earlier) => earlier.target === null || find(earlier.target) !== null);

	// The box has to hold the text of this step before it is measured.
	await nextTick();
	if (mine !== search) return;

	radius = layer.value ? radiusOf(layer.value) : 0;

	// A target which does not show in full is scrolled into view. Where the
	// cut-out will be then is measured with the page scrolled there, and the
	// page is put back for the way there, unless the user asks for less
	// motion: then it stays, and nothing glides.
	const view = viewport();
	const around = boundsOf(targets.map(rectOf));
	const moves = around ? movesToShow(grow(around, PADDING), frame, view) : [];

	for (const move of moves) scrollAlong(move, 1);
	const to = holeNow(view);

	if (prefersReducedMotion() || (first && moves.length === 0)) {
		glide = null;
	} else {
		for (const move of moves) scrollAlong(move, 0);
		glide = { since: performance.now(), moves, from: first ? null : from, to, fromBox: first ? null : fromBox };
	}

	measure();
	placed.value = true;
	moving = false;

	// A drawer the tour is in may still be sliding in: until it has arrived
	// the layer is not in it, and the drawer keeps the focus from anything
	// outside itself. And a dialog which has just been closed, after which the
	// tour is back, hands the focus to where it was before.
	await nextTick();
	await settled(mine);
	if (mine !== search || paused.value) return;

	measure();
	await nextTick();
	if (mine !== search || paused.value) return;

	// Next or Done, so that Enter goes on.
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
 * Puts the page, the cut-out and the box where they belong now. It runs on
 * every frame for as long as the tour runs: on the way to a step it moves
 * all three a little further, and after that it follows the target, which
 * moves when anything around it scrolls, when the window changes size, when
 * a drawer slides in and when the form changes its layout. One measurement
 * per frame follows all of them. Nothing is written unless something moved.
 */
function measure() {
	if (!active.value) return;

	const now = performance.now();
	const dialogs = openDialogs();
	const blocked = isBlocked(dialogs);

	if (blocked && !paused.value) pause();
	else if (!blocked && paused.value) resume();

	if (paused.value) return;

	const home = hostOf(dialogs);
	if (home !== host.value) rehome(home);

	const view = viewport();
	const current = step.value;

	if (layer.value) direction.value = getComputedStyle(layer.value).direction === 'rtl' ? 'rtl' : 'ltr';

	// The page first: what is measured after it is where things are on this frame.
	let part = 1;

	if (glide) {
		part = Math.min(1, (now - glide.since) / GLIDE);
		for (const move of glide.moves) scrollAlong(move, ease(part));
		if (part === 1) glide = null;
	}

	// Where the highlighted elements are is read once a frame, for the look at
	// their layout and for the cut-out.
	let rects = targets.map(rectOf);

	if (current?.target) {
		// The app may have drawn a target again, as another element, the form may
		// have changed its layout, and a field may have come or gone.
		const gone = targets.length === 0 || targets.some((target) => !isThere(target));
		if (gone || now - located > RECHECK || layoutOf(rects) !== layout) rects = locate(current.target);
	}

	const hole = holeNow(view, rects);
	drawn = glide?.from ? morph(glide.from, glide.to, ease(part)) : hole;

	const path = holePath(view, drawn, radius);
	if (path !== outline.value) outline.value = path;

	if (!box.value || !current) return;

	const size = { width: box.value.offsetWidth, height: box.value.offsetHeight };
	const beside = boundsOf(glide ? glide.to : hole);
	const next = place({ target: beside, box: size, viewport: view, side: current.side, align: current.align, direction: direction.value });
	const along = (one: number, other: number) => one + (other - one) * ease(part);
	const at = glide?.fromBox ? { x: along(glide.fromBox.x, next.x), y: along(glide.fromBox.y, next.y) } : { x: next.x, y: next.y };

	if (at.x !== position.value.x || at.y !== position.value.y) position.value = at;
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
	drawn = [];
	glide = null;
	finger = null;
}

/** Brings the tour back on the step it was on, or on the next one which can be shown should that one have lost its target. */
function resume() {
	paused.value = false;
	fresh.value = true;
	void go(Math.max(index.value, 0), 1);
}

/**
 * Moves the layer to where it has to live now: into a drawer which has
 * arrived, or out of one which is closing. An element which is moved loses
 * the focus, so a button of the box which had it gets it back. It also
 * starts its animations again, so a layer which is still fading in is
 * moved as one which has come.
 */
function rehome(home: HTMLElement) {
	const focused = document.activeElement;
	const ours = focused instanceof HTMLElement && inBox(focused);

	fresh.value = false;
	host.value = home;
	if (ours) void nextTick(() => focused.focus({ preventScroll: true }));
}

function follow() {
	measure();
	animation = requestAnimationFrame(follow);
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
 * Escape leaves, Tab stays within the box, and the arrows move one step.
 * All three are kept from the page: its own shortcuts listen further down
 * (packages/composables/src/use-shortcut.ts:21), where Escape would close
 * the drawer the tour is in, and the focus trap of a drawer would take Tab
 * through everything in it.
 */
function onKey(event: KeyboardEvent) {
	if (paused.value || event.isComposing) return;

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

	// While the text of the box scrolls and has the focus, the arrows are its own.
	const move = arrowMove(event.key, direction.value);
	if (move === 0 || (text.value !== null && document.activeElement === text.value)) return;

	swallow(event);

	if (move === -1) back();
	else next();
}

function cycle(by: 1 | -1) {
	const stops = focusablesIn(box.value);
	if (stops.length === 0) return;

	const at = stops.findIndex((stop) => stop === document.activeElement);
	const to = at === -1 ? (by === 1 ? 0 : stops.length - 1) : (at + by + stops.length) % stops.length;

	stops[to]!.focus();
}

/**
 * A press on the layer outside the box does nothing, and takes nothing
 * either: without this the button which has the focus would lose it to the
 * page, and Enter would no longer go on.
 */
function onPress(event: MouseEvent) {
	if (!inBox(event.target)) event.preventDefault();
}

/**
 * The layer lies over the page, so a wheel which is turned over it would
 * scroll nothing. It is handed on to what scrolls the target, so a target
 * which is taller than the window can still be read to its end. The box
 * keeps its own wheel, for a text which scrolls.
 */
function onWheel(event: WheelEvent) {
	if (inBox(event.target)) return;

	// A wheel counts in pixels, in lines or in pages.
	const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
	scrollAround(frame, viewport(), { x: event.deltaX * unit, y: event.deltaY * unit });
}

/** The same for a finger: one which is drawn across the dimming moves the page under it. */
function onFinger(event: PointerEvent) {
	if (event.pointerType !== 'touch') return;

	if (event.type === 'pointerdown') {
		finger = inBox(event.target) ? null : { id: event.pointerId, at: { x: event.clientX, y: event.clientY } };
	} else if (finger?.id === event.pointerId) {
		if (event.type === 'pointermove') {
			scrollAround(frame, viewport(), { x: finger.at.x - event.clientX, y: finger.at.y - event.clientY });
			finger.at = { x: event.clientX, y: event.clientY };
		} else {
			finger = null;
		}
	}
}

/**
 * Starts the tour by itself, once per mount, for a user who has not seen
 * it: when the option is on, the form has loaded, and no other tour is
 * running (a second tour of the form waits for the next visit).
 *
 * The form of a related item is there before its drawer has come in. The
 * tour waits for the drawer to arrive, so that its layer comes once, where
 * it stays.
 */
function startByItself() {
	if (started || !options.value.autoStart || hidden.value || props.loading === true) return;
	if (options.value.steps.length === 0 || endRunning !== null || !root.value) return;

	if (dialogsInMotion()) {
		requestAnimationFrame(startByItself);
		return;
	}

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
			<v-button
				v-if="options.steps.length > 0"
				ref="startButton"
				class="tour-start"
				:secondary="options.buttonType === 'normal'"
				:kind="kind"
				@click="start"
			>
				<v-icon v-if="options.buttonIcon" :name="options.buttonIcon" left />
				<span v-text="options.buttonLabel" />
			</v-button>

			<v-notice v-else class="tour-empty" icon="tour">
				This tour has no steps yet. Add them in the settings of this field.
			</v-notice>
		</template>

		<Teleport v-if="active && !paused" :to="host">
			<div
				ref="layer"
				class="tour-layer"
				:class="{ 'tour-fresh': fresh }"
				@animationend.self="fresh = false"
				@mousedown="onPress"
				@wheel.passive="onWheel"
				@pointerdown="onFinger"
				@pointermove="onFinger"
				@pointerup="onFinger"
				@pointercancel="onFinger"
			>
				<div class="tour-dim" :style="{ clipPath: `path(evenodd, '${outline}')` }" />

				<div
					v-if="step"
					ref="box"
					class="tour-box"
					:class="{ 'tour-placed': placed }"
					:style="{ left: `${position.x}px`, top: `${position.y}px`, maxHeight: maxHeight === null ? undefined : `${maxHeight}px` }"
					role="dialog"
					aria-modal="true"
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
						v-rich="step.description"
					/>
					<div v-if="note && user.admin" class="tour-note">{{ note }} Only administrators see this note.</div>

					<div class="tour-footer">
						<span class="tour-progress" v-text="progressText(index, tour.length)" />

						<v-button v-if="backTo !== null" class="tour-back" secondary small @click="back">
							{{ t('back', 'Back') }}
						</v-button>

						<v-button ref="primaryButton" class="tour-next" small @click="next">
							{{ last ? t('done', 'Done') : t('next', 'Next') }}
						</v-button>
					</div>

					<div class="tour-live" role="status" aria-live="polite" v-text="announced" />
				</div>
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
 * The layer covers the window and takes every click and every touch, in
 * the cut-out too: what a step shows is to be looked at, and only the box
 * is used. A finger on it scrolls nothing by itself (`onFinger` moves the
 * page). It sits one level under the app's menus and its centred dialogs
 * (600, app/src/components/v-menu.vue and v-dialog.vue:140-166). While the
 * tour runs in a drawer the layer is inside it (see `hostOf`), above
 * everything the drawer shows.
 *
 * Its radius draws nothing: it is the theme's radius, read back in pixels
 * for the corners of the cut-out.
 */
.tour-layer {
	position: fixed;
	inset: 0;
	z-index: 599;
	border-radius: var(--theme--border-radius);
	touch-action: none;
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
 * The clip path is the window with the cut-out as a hole: what is clipped
 * away is not drawn, so the target shows through as it is.
 */
.tour-dim {
	position: absolute;
	inset: 0;
	background-color: var(--overlay-color, rgb(38 50 56 / 80%));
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

/*
 * The text scrolls when it is longer than its part of the box. Whatever it
 * holds is drawn inside it and nowhere else (`contain`): the app lets
 * markup with a style of its own through, and without this a part of a
 * text which fixes itself to the window would lie over the page.
 */
.tour-text {
	min-block-size: 1.25rem;
	overflow-y: auto;
	contain: paint;
}

/* A text which the app could not draw as Markdown is shown as it was written. */
.tour-text.tour-plain {
	white-space: pre-line;
}

/*
 * What Markdown comes to. The app draws it into the text (`vRich`), so
 * these elements are not of this template and are reached with `:deep`.
 * The app takes the margins and the bullets from every element; here each
 * block gets its distance from the one before it, and nothing before the
 * first or after the last. Everything is in the size of the text of the
 * page, a heading too: it is told from the text by its weight and colour.
 */
.tour-text :deep(:is(p, ul, ol, blockquote, pre, table, hr, h1, h2, h3, h4, h5, h6)) {
	margin: 0;
}

.tour-text :deep(* + :is(p, ul, ol, blockquote, pre, table, hr, h1, h2, h3, h4, h5, h6)) {
	margin-block-start: 0.5rem;
}

.tour-text :deep(:is(h1, h2, h3, h4, h5, h6)) {
	color: var(--theme--foreground-accent);
	font-weight: 600;
	font-size: inherit;
}

/* Underlined, so that a link is told from the text by more than its colour. */
.tour-text :deep(a) {
	color: var(--theme--primary);
	text-decoration: underline;
}

.tour-text :deep(:is(ul, ol)) {
	padding-inline-start: 1.25rem;
}

.tour-text :deep(ul) {
	list-style: disc;
}

.tour-text :deep(ol) {
	list-style: decimal;
}

.tour-text :deep(li + li) {
	margin-block-start: 0.125rem;
}

.tour-text :deep(blockquote) {
	padding-inline-start: 0.75rem;
	color: var(--theme--foreground-subdued);
	border-inline-start: 2px solid var(--theme--border-color);
}

.tour-text :deep(code) {
	padding: 0.0625rem 0.25rem;
	font-family: var(--theme--fonts--monospace--font-family);
	background-color: var(--theme--background-normal);
	border-radius: var(--theme--border-radius);
}

.tour-text :deep(pre) {
	padding: 0.5rem 0.75rem;
	overflow-x: auto;
	background-color: var(--theme--background-normal);
	border-radius: var(--theme--border-radius);
}

.tour-text :deep(pre code) {
	padding: 0;
	overflow-wrap: normal;
	white-space: pre;
	background: none;
}

/* An image is never wider than the box, and keeps its proportions. */
.tour-text :deep(img) {
	max-inline-size: 100%;
	block-size: auto;
	vertical-align: middle;
	border-radius: var(--theme--border-radius);
}

.tour-text :deep(hr) {
	border: 0;
	border-block-start: var(--theme--border-width) solid var(--theme--border-color);
}

.tour-text :deep(table) {
	display: block;
	max-inline-size: 100%;
	overflow-x: auto;
	border-collapse: collapse;
}

.tour-text :deep(:is(th, td)) {
	padding: 0.25rem 0.5rem;
	text-align: start;
	border: var(--theme--border-width) solid var(--theme--border-color);
}

.tour-text :deep(th) {
	font-weight: 600;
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
.tour-note {
	margin-block-start: 0.375rem;
}

.tour-note {
	color: var(--theme--warning);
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

/*
 * For a screen reader only. It is in the box, which says that it is all
 * there is to use (`aria-modal`), so what is outside it may go unheard.
 */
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

/*
 * Under a contrast theme of the system the shadow of the box is not drawn
 * and its background is that of the page, so a line tells it from the page.
 * The dimming keeps how much it lets through, in the colour of the page, so
 * what is cut out still stands out from the rest.
 */
@media (forced-colors: active) {
	.tour-box {
		border: 1px solid CanvasText;
	}
}
</style>
