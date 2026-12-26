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

// Sizes a cut-out bottle to fit inside the arch, standing just above the rank badge.
export function standBottle(bottle: Size): Framing {
	const { height, width } = relativeSize(bottle, 1);
	const zoom = Math.max(MIN_ZOOM, Math.min(0.82 / height, 0.72 / width));
	return moveTo(bottle, { x: 0, y: 0.38 - (height * zoom) / 2, zoom });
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
