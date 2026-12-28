import { describe, expect, it } from 'vitest';

import {
	fillFrame,
	fillHeight,
	fitBottle,
	FRAME,
	MAX_ZOOM,
	MIN_ZOOM,
	moveTo,
	placePhoto,
	WHOLE_PHOTO,
	zoomTo
} from '../src/framing';

const wide = { height: 1000, width: 2000 };
const tall = { height: 4000, width: 1000 };

function expectClose(actual: object, expected: Record<string, number>) {
	expect(actual).toEqual(
		Object.fromEntries(Object.entries(expected).map(([key, value]) => [key, expect.closeTo(value, 6)]))
	);
}

describe('photo framing', () => {
	it('shows the whole photo at first, whatever its shape', () => {
		expectClose(placePhoto(wide, WHOLE_PHOTO), { height: 450, left: 0, top: 375, width: 900 });
		expectClose(placePhoto(tall, WHOLE_PHOTO), { height: 1200, left: 300, top: 0, width: 300 });
	});

	it('fills the frame without leaving a gap', () => {
		for (const photo of [wide, tall, FRAME]) {
			const placed = placePhoto(photo, fillFrame(photo));
			expect(placed.left).toBeLessThanOrEqual(0.001);
			expect(placed.top).toBeLessThanOrEqual(0.001);
			expect(placed.left + placed.width).toBeGreaterThanOrEqual(FRAME.width - 0.001);
			expect(placed.top + placed.height).toBeGreaterThanOrEqual(FRAME.height - 0.001);
		}
	});

	it('makes a cut-out bottle nearly as tall as the frame, with an even gap at both ends', () => {
		expectClose(placePhoto(tall, fillHeight(tall)), { height: 1128, left: 309, top: 36, width: 282 });
		expectClose(placePhoto(wide, fillHeight(wide)), { height: 1128, left: -678, top: 36, width: 2256 });
	});

	it('shows all of a new cut-out without touching the edges', () => {
		expectClose(placePhoto(tall, fitBottle(tall)), { height: 1128, left: 309, top: 36, width: 282 });
		expectClose(placePhoto(wide, fitBottle(wide)), { height: 423, left: 27, top: 388.5, width: 846 });
	});

	it('keeps the centered point centered while zooming, within limits', () => {
		expect(zoomTo(FRAME, { x: 0.2, y: -0.1, zoom: 1 }, 2)).toEqual({ x: 0.4, y: -0.2, zoom: 2 });
		expect(zoomTo(FRAME, WHOLE_PHOTO, 99).zoom).toBe(MAX_ZOOM);
		expect(zoomTo(FRAME, WHOLE_PHOTO, 0).zoom).toBe(MIN_ZOOM);
	});

	it('lets an edge reach the middle but never loses the photo', () => {
		expect(moveTo(FRAME, { x: 9, y: -9, zoom: 1 })).toEqual({ x: 0.5, y: -0.5, zoom: 1 });
	});
});
