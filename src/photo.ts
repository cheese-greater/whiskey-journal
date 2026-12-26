import { fillFrame, FRAME, type Framing, placePhoto, type Size, WHOLE_PHOTO } from './framing';

// Enough detail to crop into, while staying quick to redraw as the photo is dragged.
const MAX_EDGE = 2400;

export interface PhotoDraft {
	// A tiny copy that turns into a soft blur when stretched over the frame. Safari has no canvas blur filter.
	backdrop: HTMLCanvasElement;
	framing: Framing;
	image: HTMLCanvasElement;
}

function createCanvas({ height, width }: Size) {
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width));
	canvas.height = Math.max(1, Math.round(height));
	const drawing = canvas.getContext('2d');
	if (!drawing) throw new Error('This browser could not prepare the photo.');
	drawing.imageSmoothingQuality = 'high';
	return { canvas, drawing };
}

export async function openPhoto(file: Blob): Promise<PhotoDraft> {
	const bitmap = await createImageBitmap(file).catch(() => {
		throw new Error('This browser cannot open that photo. Try a JPEG or PNG.');
	});
	const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
	const image = createCanvas({ height: bitmap.height * scale, width: bitmap.width * scale });
	image.drawing.drawImage(bitmap, 0, 0, image.canvas.width, image.canvas.height);
	bitmap.close();
	const backdrop = createCanvas({ height: 16, width: 12 });
	const cover = placePhoto(image.canvas, fillFrame(image.canvas));
	const shrink = backdrop.canvas.width / FRAME.width;
	backdrop.drawing.fillStyle = '#c3cabf';
	backdrop.drawing.fillRect(0, 0, backdrop.canvas.width, backdrop.canvas.height);
	backdrop.drawing.drawImage(
		image.canvas,
		cover.left * shrink,
		cover.top * shrink,
		cover.width * shrink,
		cover.height * shrink
	);
	return { backdrop: backdrop.canvas, framing: WHOLE_PHOTO, image: image.canvas };
}

export async function openSavedPhoto(url: string): Promise<PhotoDraft> {
	const response = await fetch(url).catch(() => null);
	if (!response?.ok) throw new Error('That photo could not be loaded. Try again.');
	return openPhoto(await response.blob());
}

// The preview and the saved picture are both drawn here, so what you see is what everyone gets.
export function drawPhoto(drawing: CanvasRenderingContext2D, { backdrop, framing, image }: PhotoDraft): void {
	const { height, left, top, width } = placePhoto(image, framing);
	drawing.imageSmoothingQuality = 'high';
	drawing.drawImage(backdrop, 0, 0, FRAME.width, FRAME.height);
	drawing.drawImage(image, left, top, width, height);
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
	return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
}

// Redrawing the photo also drops metadata such as GPS location.
export async function preparePhoto(photo: PhotoDraft): Promise<Blob> {
	const { canvas, drawing } = createCanvas(FRAME);
	drawPhoto(drawing, photo);
	const webp = await encode(canvas, 'image/webp');
	if (webp?.type === 'image/webp') return webp;
	// Browsers without WebP encoding fall back to PNG, which is far too large for photos, so use JPEG instead.
	const jpeg = await encode(canvas, 'image/jpeg');
	if (!jpeg) throw new Error('This browser could not prepare the photo.');
	return jpeg;
}
