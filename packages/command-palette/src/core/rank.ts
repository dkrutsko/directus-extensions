// How well what was typed fits a name. No Vue, DOM or Directus: the unit tests run it in Node.
//
// One word (`score`): its characters have to appear in the text in their order. Where each one lands decides the
// score: the next character of the text is best, the start of a word nearly as good, after punctuation a little less,
// and anywhere else much less. The best of all the ways to lay the word over the text counts.
//
// Several words (`fitOf`): the query is cut into words as a name is, at its spaces and at its signs, and each of its
// words has to fit a word of its own of the row, in its name or among its hidden keywords. A row of whose name each
// word of the query starts a word comes before every other row.

/** A character which follows a space or a hyphen: the start of a word. */
const WORD = 0.9;
/** A character which follows any other sign which is not a letter or a digit, such as `_`, `/`, `.` or `:`. */
const PUNCTUATION = 0.8;
/** A character in the middle of a word, reached by a jump. Two such jumps fall below the floor. */
const INSIDE = 0.2;
/** For every character of the text a jump skips. */
const SKIPPED = 0.995;
/** For a character which only matches without its case or its accent. */
const FOLDED = 0.999;
/** For text which is left after the last character of the query, and for each character of it. */
const REST = 0.99;
const REST_EACH = 0.999;
/** For two neighbouring letters typed the wrong way round. */
const SWAPPED = 0.25;
/** A keyword is hidden, so a name which fits as well comes first. */
const KEYWORD = 0.95;
/**
 * A keyword has to fit better than this to count: from its start or from the start of one of its words. A match in
 * the middle of a word nobody sees ("art" in "charts") would list a row for no reason the user can find.
 */
const KEYWORD_FROM = 0.5;

/** For a query of several words: a word of the name which no word of the query fits, and each of its characters. */
const UNUSED = 0.97;
/** For a query of several words which the name holds in another order than they were typed in. */
const TURNED = 0.8;
/** A word of the query of this many letters or fewer only fits the start of a word, never letters inside one. */
const SHORT = 2;
/** More words than this are not looked at: nobody types them, and the work grows with each. */
const MOST_WORDS = 8;

/** A row has to score more than this to be listed. One jump into a word, or one swap, stays above it; two do not. */
export const FLOOR = 0.1;

/** Longer texts are cut: no name is that long, and the work grows with the square of the length. */
const LONGEST = 200;

// All of this is asked for every name at each key, so each answer is worked out once: per character, per name and
// per query.
const FOLDS = new Map<string, string>();
const LANDINGS = new Map<string, number>();
const TEXTS = new Map<string, string>();
/** More names than a project has rows. Past it the memory starts again. */
const TEXTS_KEPT = 5000;

/** One character without its case and its accent: "É" is "e". Always one character, so positions stay the same. */
function fold(character: string): string {
	let plain = FOLDS.get(character);

	if (plain === undefined) {
		plain = character.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()[0] ?? character;
		FOLDS.set(character, plain);
	}

	return plain;
}

function folded(text: string): string {
	let plain = '';
	for (let index = 0; index < text.length; index++) plain += fold(text[index]!);
	return plain;
}

function foldedName(text: string): string {
	let plain = TEXTS.get(text);

	if (plain === undefined) {
		if (TEXTS.size >= TEXTS_KEPT) TEXTS.clear();
		plain = folded(text);
		TEXTS.set(text, plain);
	}

	return plain;
}

/** What a jump to a character is worth, by the character before it. */
function landing(before: string): number {
	let worth = LANDINGS.get(before);

	if (worth === undefined) {
		// A mark which belongs to the letter before it (an accent written apart) is a part of the word.
		worth = before === ' ' || before === '-' ? WORD : /[\p{L}\p{N}\p{M}]/u.test(before) ? INSIDE : PUNCTUATION;
		LANDINGS.set(before, worth);
	}

	return worth;
}

/** Whether the text holds the wanted characters in their order at all: most names do not, and need no more work. */
function holds(letters: string, wanted: string): boolean {
	let at = 0;
	for (let j = 0; j < letters.length && at < wanted.length; j++) if (letters[j] === wanted[at]) at++;
	return at === wanted.length;
}

/** The score of the query laid over the text in order, without a swap. `letters` and `wanted` are both without case. */
function inOrder(text: string, letters: string, query: string, wanted: string): number {
	const length = letters.length;
	const count = wanted.length;
	if (count > length || !holds(letters, wanted)) return 0;

	// reached[j] is the best score of the query up to its current character when that character lands on j.
	let reached = new Float64Array(length);
	let next = new Float64Array(length);

	for (let at = 0; at < count; at++) {
		next.fill(0);

		// The characters still to come need room after this one.
		for (let j = at; j <= length - (count - at); j++) {
			if (letters[j] !== wanted[at]) continue;
			let best = 0;

			if (at === 0) {
				best = j === 0 ? 1 : landing(text[j - 1]!) * SKIPPED ** j;
			} else {
				for (let from = at - 1; from < j; from++) {
					const so = reached[from]!;
					if (so === 0) continue;
					const step = from === j - 1 ? 1 : landing(text[j - 1]!) * SKIPPED ** (j - from - 1);
					if (so * step > best) best = so * step;
				}
			}

			if (best > 0) next[j] = text[j] === query[at] ? best : best * FOLDED;
		}

		[reached, next] = [next, reached];
	}

	let best = 0;

	for (let j = 0; j < length; j++) {
		const left = length - 1 - j;
		const total = reached[j]! * (left === 0 ? 1 : REST * REST_EACH ** left);
		if (total > best) best = total;
	}

	return best;
}

/** A query as it is laid over a text: as typed, and once for each pair of neighbouring letters turned round. */
interface Way {
	query: string;
	wanted: string;
	worth: number;
}

const WAYS = new Map<string, Way[]>();
/** A query and its words. Past it the memory starts again. */
const WAYS_KEPT = 50;

function waysOf(query: string): Way[] {
	const known = WAYS.get(query);
	if (known) return known;

	const typed = query.trim().replace(/\s+/g, ' ');
	const ways: Way[] = typed === '' ? [] : [{ query: typed, wanted: folded(typed), worth: 1 }];

	for (let at = 0; at + 1 < typed.length; at++) {
		if (fold(typed[at]!) === fold(typed[at + 1]!)) continue;
		const turned = typed.slice(0, at) + typed[at + 1] + typed[at] + typed.slice(at + 2);
		ways.push({ query: turned, wanted: folded(turned), worth: SWAPPED });
	}

	if (WAYS.size >= WAYS_KEPT) WAYS.clear();
	WAYS.set(query, ways);
	return ways;
}

/**
 * How well `query` fits `text`, from 0 (not at all) to 1 (the same text). Neither case nor accents have to match. Two
 * neighbouring letters of the query may be the wrong way round, at a heavy price.
 */
export function score(text: string, query: string): number {
	const ways = waysOf(query);
	if (ways.length === 0) return 1;

	const cut = text.length > LONGEST ? text.slice(0, LONGEST) : text;
	const letters = foldedName(cut);
	let best = 0;

	for (const way of ways) {
		// A swap can never reach what is already found.
		if (way.worth <= best) break;
		const found = inOrder(cut, letters, way.query, way.wanted) * way.worth;
		if (found > best) best = found;
	}

	return best;
}

/** What can be ranked: a name, and words which are not shown but found. */
export interface Ranked {
	name: string;
	keywords?: readonly string[];
}

/** A text cut into its words. */
interface Cut {
	words: string[];
	/** For each word, whether only signs and no space hold it apart from the word before: "in" of "Check-in". */
	glued: boolean[];
}

const CUTS = new Map<string, Cut>();

/**
 * Cuts a text into its words: what stands between its spaces and its signs. A sign is anything which is neither a
 * letter nor a digit. "Search Articles…" has two words, "Editor's picks" three, "Q&A" two. A name and a query are cut
 * by this one rule, so a sign which is typed ends a word as it does in the name, and is never itself looked for.
 */
function cut(text: string): Cut {
	let known = CUTS.get(text);

	if (known === undefined) {
		if (CUTS.size >= TEXTS_KEPT) CUTS.clear();
		known = { words: [], glued: [] };
		let word = '';
		let spaced = true;

		const end = () => {
			if (word === '') return;
			known!.words.push(word);
			word = '';
			spaced = false;
		};

		for (const character of text.length > LONGEST ? text.slice(0, LONGEST) : text) {
			if (landing(character) === INSIDE) {
				if (word === '') known.glued.push(!spaced);
				word += character;
			} else {
				end();
				if (/\s/.test(character)) spaced = true;
			}
		}

		end();
		CUTS.set(text, known);
	}

	return known;
}

const wordsOf = (text: string) => cut(text).words;

/** Whether a query has nothing to look for: it is empty, or nothing but spaces and signs. */
export function blank(query: string): boolean {
	return wordsOf(query).length === 0;
}

/**
 * How well one word of a query fits one word of a row.
 *
 * - The start of the word: 1 for the whole word, a little less for a part of it, whatever its length. Rows which hold
 *   the typed words equally keep the order they came in, which is the order of the navigation.
 * - Anything else, a place inside the word or two letters turned round: the score of `score`, for a word of three
 *   letters or more. A word of one or two letters has to start the word: two letters fit the inside of half the words
 *   there are.
 */
function part(word: string, typed: string): number {
	if (starts(word, typed)) return (word.length === typed.length ? 1 : REST) * (word.startsWith(typed) ? 1 : FOLDED);
	return typed.length > SHORT ? score(word, typed) : 0;
}

/** Whether a word of a query is the start of a word of a row, or all of it, without case and accents. */
function starts(word: string, typed: string): boolean {
	return foldedName(word).startsWith(folded(typed));
}

/** A word of a row which a word of the query may be laid on. */
interface Place {
	worth: number;
	/** Its place in the name, -1 for a hidden word. */
	at: number;
	/** The words of the row it takes, as bits: no two words of the query share one. */
	takes: number;
	/** Whether the word of the query starts it. */
	starts: boolean;
}

/**
 * The best way to lay each word of a query on a word of its own of the row: the worths multiplied, less for every word
 * of the name which is left over, and less when the name holds the words in another order than they were typed in.
 * 0 when a word of the query finds no word of the row.
 */
function laid(places: Place[][], name: readonly string[]): number {
	if (places.some((candidates) => candidates.length === 0)) return 0;
	let best = 0;

	const lay = (index: number, worth: number, used: number, last: number, ordered: boolean) => {
		if (worth <= best) return;

		if (index === places.length) {
			let total = ordered ? worth : worth * TURNED;
			for (let at = 0; at < name.length; at++) if (!(used & (1 << at))) total *= UNUSED * REST_EACH ** name[at]!.length;
			if (total > best) best = total;
			return;
		}

		for (const place of places[index]!) {
			if (used & place.takes) continue;
			const named = place.at !== -1;
			lay(index + 1, worth * place.worth, used | place.takes, named ? place.at : last, ordered && (!named || place.at > last));
		}
	};

	lay(0, 1, 0, -1, true);
	return best;
}

/**
 * What a word of a query may be laid on in a name: each of its words, and each run of words which only a sign holds
 * apart, taken as one. So "editors" fits "Editor's" and "checkin" fits "Check-in", as someone types who leaves the
 * sign out. Words with a space between them are never one: "filelibrary" is one word, and "File Library" two.
 */
function spans({ words, glued }: Cut): { text: string; at: number; takes: number; reach: number }[] {
	const all = [];

	for (let at = 0; at < words.length && at < 16; at++) {
		let text = '';
		let takes = 0;

		for (let to = at; to < words.length && to < 16 && (to === at || glued[to]); to++) {
			// A run is only for a word of the query which reaches into its last word: one which ends before that has
			// the shorter run, or the word alone, and leaves the rest of the name over as words which were not typed.
			const reach = text.length;
			text += words[to]!;
			takes |= 1 << to;
			all.push({ text, at, takes, reach });
		}
	}

	return all;
}

/** How a row fits a query: its score, and whether its name alone does it. */
export interface Fit {
	score: number;
	/**
	 * For a query of several words: whether each of them starts a word of the name. Such a row comes before every row
	 * which is not one, whatever the scores. A name which holds a word only by letters inside one of its words has no
	 * such right: against a row with a hidden word its score decides.
	 */
	named: boolean;
}

/**
 * How well a row fits a query, and whether its name has the first right (`Fit.named`). The query is cut into words
 * as a name is (`cut`): "articles: drafts" is two words, "q&a" two, "…" none, which is an empty query and fits all.
 *
 * One word: the better of the word laid over the name and over a keyword. A keyword counts a little less than a name,
 * and only where the word starts it or one of its words.
 *
 * Several words: each has to fit a word of its own of the row: a word of the name, a run of its words which only a
 * sign holds apart (`spans`), or, with two letters or more, a word of a keyword (again only from its start). The score is made of all of them: the worths multiplied, a little less for each word of the name which was
 * not typed, less when the name has them in another order. So "con ord it" finds Configure Order Items, "new art"
 * Create Article by its keyword "new", and "s a" only rows with a word which starts with s and another with a.
 */
export function fitOf(row: Ranked, query: string): Fit {
	// The query is cut into words as a name is: at its spaces and at its signs.
	const { words, glued } = cut(query);
	const fit = fitWords(row, words.slice(0, MOST_WORDS));
	if (!glued.includes(true)) return fit;

	// Words of the query which only a sign holds apart are also tried as one word, for a name which is written without
	// that sign: "check-in" finds "Checkin", "e-mail" "Email".
	const joined: string[] = [];
	words.forEach((word, at) => (glued[at] ? (joined[joined.length - 1] += word) : joined.push(word)));
	const other = fitWords(row, joined.slice(0, MOST_WORDS));
	return (other.named === fit.named ? other.score > fit.score : other.named) ? other : fit;
}

/** How well a row fits the words of a query: see `fitOf`. */
function fitWords(row: Ranked, typed: readonly string[]): Fit {
	const keywords = row.keywords ?? [];
	if (typed.length === 0) return { score: 1, named: true };

	if (typed.length === 1) {
		const word = typed[0]!;
		const named = score(row.name, word);
		let best = named;

		for (const keyword of keywords) {
			const fit = score(keyword, word);
			if (fit > KEYWORD_FROM && fit * KEYWORD > best) best = fit * KEYWORD;
		}

		return { score: best, named: named > FLOOR && named >= best };
	}

	// The words in use are kept as bits of one number, sixteen for the name and fourteen for the keywords: a row has a
	// handful of each.
	const name = wordsOf(row.name).slice(0, 16);
	const runs = spans(cut(row.name));
	const inName = typed.map((word) =>
		runs
			.filter(({ reach }) => word.length > reach)
			.map(({ text, at, takes }): Place => ({ worth: part(text, word), at, takes, starts: starts(text, word) }))
			.filter((place) => place.worth > 0),
	);

	// The name comes first when every word of the query starts a word of it, each a word of its own.
	const byStarts = laid(
		inName.map((places) => places.filter((place) => place.starts)),
		name,
	);

	if (byStarts > FLOOR) return { score: byStarts, named: true };

	// Otherwise the words may also be laid on the hidden words, and on the inside of words of the name.
	const hidden = keywords.flatMap(wordsOf).slice(0, 14);

	// One letter does not reach a word nobody sees: "c a" would list every row which creates something, for its "add".
	const anywhere = typed.map((word, index) => [
		...inName[index]!,
		...(word.length < 2 ? [] : hidden)
			.map((text, at): Place => ({ worth: part(text, word), at: -1, takes: 1 << (16 + at), starts: true }))
			.filter((place) => place.worth > KEYWORD_FROM)
			.map((place) => ({ ...place, worth: place.worth * KEYWORD })),
	]);

	return { score: laid(anywhere, name), named: false };
}

/** The score of a row for a query, without its rank among the others. */
export function scoreOf(row: Ranked, query: string): number {
	return fitOf(row, query).score;
}

/**
 * The rows which fit the query, best first: for a query of several words those whose name has a word for each of them
 * to start (`Fit.named`) before all others, whatever their scores, and each kind by its score. So "copy url" lists
 * Copy API URL before the row which is found by its hidden "url", while "log out" still lists Sign Out, by its hidden
 * words, before a collection named Blog Outlines, which only holds "log" inside a word. Rows which fit equally well keep the
 * order they came in, and rows at or under the floor are left out. An empty query keeps every row as it is.
 */
export function rank<T extends Ranked>(rows: readonly T[], query: string): { row: T; score: number }[] {
	const several = wordsOf(query).length > 1;

	return rows
		.map((row) => ({ row, ...fitOf(row, query) }))
		.filter((entry) => entry.score > FLOOR)
		.sort((a, b) => (several ? Number(b.named) - Number(a.named) : 0) || b.score - a.score)
		.map(({ row, score }) => ({ row, score }));
}
