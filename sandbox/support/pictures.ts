// Comparing two pictures of a page by what an eye would see. A spec imports it beside the fixtures:
//
//   import { ALIKE, apart } from '../../../sandbox/support/pictures.ts';
//
// Two screenshots of a page in which nothing visible changed are not always the same bytes. Chromium smooths the
// edge of a shape a little differently when what lies over it changes, even where that is cut away and never
// drawn: an element whose overflow is hidden is enough. Such pixels differ by a few steps of their colour, on the
// edge of the shape and nowhere else. Something which is really drawn where it should not be, such as text which
// leaves its box, differs by most of the way between its colour and the background.
import type { Page } from '@playwright/test';

/**
 * How far apart two pictures may be and still show the same thing. Smoothing was seen to move a channel by up to
 * 30 of 255 (the Steps), and by 1 (the Switch); text which left its box was 187 apart in both.
 */
export const ALIKE = 64;

/**
 * How far two pictures are apart: the largest difference in any channel of any pixel, from 0 (the same pixels)
 * to 255. Pictures of different sizes are 255 apart. The pixels are read in the page, which decodes a PNG without
 * a dependency.
 */
export async function apart(page: Page, one: Buffer, other: Buffer): Promise<number> {
	if (one.equals(other)) return 0;

	return page.evaluate(
		async ([first, second]) => {
			const pixels = async (encoded: string) => {
				const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
				const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
				const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;

				context.drawImage(bitmap, 0, 0);
				return context.getImageData(0, 0, bitmap.width, bitmap.height);
			};

			const [a, b] = await Promise.all([pixels(first!), pixels(second!)]);
			if (a.width !== b.width || a.height !== b.height) return 255;

			let most = 0;
			for (let index = 0; index < a.data.length; index++) most = Math.max(most, Math.abs(a.data[index]! - b.data[index]!));

			return most;
		},
		[one.toString('base64'), other.toString('base64')],
	);
}
