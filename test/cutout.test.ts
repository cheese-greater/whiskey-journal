import { expect, it } from 'vitest';

import { findVisibleBox, keepLargestPiece } from '../src/cutout';
import { FRAME, keepPlace, placePhoto } from '../src/framing';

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

it('finds the box around everything visible, ignoring haze', () => {
	expect(findVisibleBox(draw(['~.....', '..#...', '....#.', '.....~']), 6, 4)).toEqual({
		height: 2,
		left: 2,
		top: 1,
		width: 3
	});
	expect(findVisibleBox(draw(['~.', '..']), 2, 2)).toBeNull();
});

it('leaves a trimmed cut-out where it was saved, whatever its shape', () => {
	for (const box of [
		{ height: 984, left: 253, top: 72, width: 394 },
		{ height: 200, left: 0, top: 900, width: 850 }
	]) {
		const placed = placePhoto(box, keepPlace(FRAME, box));
		expect(placed.height).toBeCloseTo(box.height);
		expect(placed.left).toBeCloseTo(box.left);
		expect(placed.top).toBeCloseTo(box.top);
		expect(placed.width).toBeCloseTo(box.width);
	}
});
