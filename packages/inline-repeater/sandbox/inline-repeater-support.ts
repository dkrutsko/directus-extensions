// What the browser tests of the Inline Repeater share: a signed-in page of its own, for a test which needs another
// user, another language or another kind of screen than the `page` of the fixture has
// (see ../../../sandbox/README.md for the sandbox the tests run in).
import { expect, openItem } from '../../../sandbox/support/fixtures.ts';
import { ADMIN, BASE_URL } from '../../../sandbox/support/sandbox.ts';

type Page = Parameters<typeof openItem>[0];
type Browser = NonNullable<ReturnType<ReturnType<Page['context']>['browser']>>;
type ContextOptions = NonNullable<Parameters<Browser['newContext']>[0]>;

/** Who signs in: the administrator of the sandbox, or a user which a test made. */
export interface Credentials {
	email: string;
	password: string;
}

// What the Directus app logs on its own, with or without extensions: the same as the fixture of every test passes over.
const NOISE = /favicon|ResizeObserver loop|auth\/refresh/;

/**
 * A signed-in page of its own. `options` are those of the browser context, laid over a window of the size of the
 * other tests. `quiet()` fails when the page logged an error or threw, as the fixture does for its own page: a test
 * calls it at its end, and closes the context itself.
 */
export async function signedIn(browser: Browser, options: ContextOptions = {}, user: Credentials = ADMIN) {
	const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1440, height: 900 }, ...options });
	await context.addCookies([{ name: 'license-banner-dismissed', value: 'true', url: BASE_URL }]);

	const response = await context.request.post('/auth/login', { data: { ...user, mode: 'session' } });
	if (!response.ok()) throw new Error(`Could not sign in to the sandbox as ${user.email}: ${response.status()}`);

	const page = await context.newPage();
	const errors: string[] = [];

	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(`console: ${message.text()} ${message.location().url ?? ''}`);
	});

	page.on('pageerror', (error) => errors.push(`page: ${String(error)}`));

	const quiet = () =>
		expect(
			errors.filter((error) => !NOISE.test(error)),
			'errors logged or thrown by the page',
		).toEqual([]);

	return { context, page, quiet };
}
