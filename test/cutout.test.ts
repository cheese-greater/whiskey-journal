import { expect, it } from 'vitest';

import { keepLargestPiece } from '../src/cutout';
import { FRAME, placePhoto, standBottle } from '../src/framing';

function draw(rows: string[]): Uint8ClampedArray {
	return new Uint8ClampedArray(
		[...rows.join('')].flatMap((mark) => [9, 9, 9, mark === '#' ? 255 : mark === '~' ? 10 : 0])
	);
}

it('keeps the bottle and clears a glass beside it, along with any haze between them', () => {
	const pixels = draw(['...#..', '...#.#', '#~###.', '#.###.']);
	expect(keepLargestPiece(pixels, 6, 4)).toEqual({ height: 4, left: 2, top: 0, width: 3 });
	expect(
		[...pixels]
			.filter((_, index) => index % 4 === 3)
			.map((alpha) => (alpha ? '#' : '.'))
			.join('')
	).toBe('...#.....#....###...###.');
	expect(keepLargestPiece(draw(['~.', '..']), 2, 2)).toBeNull();
});

it('stands a cut-out inside the arch and above the rank badge, whatever its shape', () => {
	for (const bottle of [
		{ height: 1100, width: 250 },
		{ height: 500, width: 700 }
	]) {
		const { height, left, top, width } = placePhoto(bottle, standBottle(bottle));
		expect(top + height).toBeCloseTo(FRAME.height * 0.88);
		expect(top).toBeGreaterThanOrEqual(FRAME.height * 0.06 - 0.001);
		expect(left).toBeGreaterThanOrEqual(FRAME.width * 0.14 - 0.001);
		expect(left + width / 2).toBeCloseTo(FRAME.width / 2);
	}
});
