import type { Box } from './cutout';

export interface Size {
	height: number;
	width: number;
}

// Where a photo sits in its frame. Zoom 1 shows the whole photo, more crops it, and less leaves space around it.
// x and y move the photo's center away from the frame's center, as fractions of the frame's width and height.
export interface Framing {
	x: number;
	y: number;
	zoom: number;
}

// The same 3:4 shape as the shelf alcoves. The whole rectangle is saved, and the --arch style rounds the top there.
export const FRAME: Size = { height: 1200, width: 900 };
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 6;
export const WHOLE_PHOTO: Framing = { x: 0, y: 0, zoom: 1 };
// How much of the frame a cut-out bottle takes up, leaving a sliver of space at both ends.
const BOTTLE_SHARE = 0.94;

function clamp(value: number, limit: number): number {
	return Math.min(limit, Math.max(-limit, value));
}

// The photo's size as a fraction of the frame.
function relativeSize(photo: Size, zoom: number): Size {
	const scale = Math.min(FRAME.width / photo.width, FRAME.height / photo.height) * zoom;
	return { height: (photo.height * scale) / FRAME.height, width: (photo.width * scale) / FRAME.width };
}

// Any point of the photo can be brought to the middle, but the photo can never be lost outside the frame.
export function moveTo(photo: Size, { x, y, zoom }: Framing): Framing {
	const size = relativeSize(photo, zoom);
	return { x: clamp(x, size.width / 2), y: clamp(y, size.height / 2), zoom };
}

// Zooms around the middle of the frame, so whatever is centered stays centered.
export function zoomTo(photo: Size, framing: Framing, wantedZoom: number): Framing {
	const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, wantedZoom));
	const ratio = zoom / framing.zoom;
	return moveTo(photo, { x: framing.x * ratio, y: framing.y * ratio, zoom });
}

// The smallest zoom that leaves no space around the photo.
export function fillFrame(photo: Size): Framing {
	const { height, width } = relativeSize(photo, 1);
	return zoomTo(photo, WHOLE_PHOTO, 1 / Math.min(height, width));
}

// Shows all of a cut-out bottle, as large as fits.
export function fitBottle(bottle: Size): Framing {
	return zoomTo(bottle, WHOLE_PHOTO, BOTTLE_SHARE);
}

// Makes a cut-out bottle nearly as tall as the frame. Space beside it is fine, since its surroundings are see-through.
export function fillHeight(bottle: Size): Framing {
	return zoomTo(bottle, WHOLE_PHOTO, BOTTLE_SHARE / relativeSize(bottle, 1).height);
}

// Leaves a part cropped out of a photo exactly where it was when the whole photo was showing.
export function keepPlace(photo: Size, part: Box): Framing {
	const whole = relativeSize(photo, 1);
	return {
		x: ((part.left + part.width / 2) / photo.width - 0.5) * whole.width,
		y: ((part.top + part.height / 2) / photo.height - 0.5) * whole.height,
		zoom: ((part.height / photo.height) * whole.height) / relativeSize(part, 1).height
	};
}

export function placePhoto(photo: Size, { x, y, zoom }: Framing): Size & { left: number; top: number } {
	const size = relativeSize(photo, zoom);
	return {
		height: size.height * FRAME.height,
		left: (0.5 + x - size.width / 2) * FRAME.width,
		top: (0.5 + y - size.height / 2) * FRAME.height,
		width: size.width * FRAME.width
	};
}
