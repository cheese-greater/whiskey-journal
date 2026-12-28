import { MAX_PHOTO_BYTES } from '../shared/types';
import { requestPhoto } from './api';
import { type Box, findVisibleBox, keepLargestPiece } from './cutout';
import { fitBottle, FRAME, type Framing, keepPlace, placePhoto, type Size, WHOLE_PHOTO } from './framing';

// Enough detail to crop into, while staying quick to redraw as the photo is dragged.
const MAX_EDGE = 2400;

export interface PhotoDraft {
	// Colors any space left around the photo. Null keeps a cut-out bottle's surroundings see-through.
	fill: string | null;
	framing: Framing;
	image: HTMLCanvasElement;
	// The photo as it was before its background was removed.
	original?: PhotoDraft;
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

// The color around the rim of a photo, so space beside it can blend in: white for a picture on white. The median
// ignores a bottle that touches the edge. Cut-out pictures have no background to match, so they give null.
export function findEdgeColor(image: HTMLCanvasElement | HTMLImageElement): string | null {
	const size = 32;
	const { drawing } = createCanvas({ height: size, width: size });
	drawing.drawImage(image, 0, 0, size, size);
	const { data } = drawing.getImageData(0, 0, size, size);
	const rim = Array.from({ length: size * size }, (_, index) => index).filter((index) => {
		const column = index % size;
		const row = Math.floor(index / size);
		return column === 0 || row === 0 || column === size - 1 || row === size - 1;
	});
	const [red, green, blue, alpha] = [0, 1, 2, 3].map((channel) => {
		const levels = rim.map((index) => data[index * 4 + channel]).sort((first, second) => first - second);
		return levels[levels.length / 2];
	});
	return alpha < 250 ? null : `rgb(${red} ${green} ${blue})`;
}

function cropTo(pixels: ImageData, box: Box): HTMLCanvasElement {
	const { canvas, drawing } = createCanvas(box);
	drawing.putImageData(pixels, -box.left, -box.top);
	return canvas;
}

async function readImage(file: Blob): Promise<HTMLCanvasElement> {
	const bitmap = await createImageBitmap(file).catch(() => {
		throw new Error('This browser cannot open that photo. Try a JPEG or PNG.');
	});
	const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
	const { canvas, drawing } = createCanvas({ height: bitmap.height * scale, width: bitmap.width * scale });
	drawing.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	return canvas;
}

function readPixels(image: HTMLCanvasElement): ImageData {
	return image.getContext('2d')!.getImageData(0, 0, image.width, image.height);
}

// Trims the see-through space around a cut-out, so that framing it only counts what can be seen.
function draftPhoto(image: HTMLCanvasElement, frame: (box: Box) => Framing): PhotoDraft {
	const fill = findEdgeColor(image);
	const pixels = fill ? null : readPixels(image);
	const box = pixels && findVisibleBox(pixels.data, image.width, image.height);
	if (!pixels || !box) return { fill, framing: WHOLE_PHOTO, image };
	return { fill, framing: frame(box), image: cropTo(pixels, box) };
}

export async function openPhoto(file: Blob): Promise<PhotoDraft> {
	return draftPhoto(await readImage(file), () => WHOLE_PHOTO);
}

export async function openSavedPhoto(url: string): Promise<PhotoDraft> {
	const response = await fetch(url).catch(() => null);
	if (!response?.ok) throw new Error('That photo could not be loaded. Try again.');
	const image = await readImage(await response.blob());
	// Opens looking just as it was saved.
	return draftPhoto(image, (box) => keepPlace(image, box));
}

// The preview and the saved picture are both drawn here, so what you see is what everyone gets.
export function drawPhoto(drawing: CanvasRenderingContext2D, { fill, framing, image }: PhotoDraft): void {
	const { height, left, top, width } = placePhoto(image, framing);
	drawing.imageSmoothingQuality = 'high';
	drawing.clearRect(0, 0, FRAME.width, FRAME.height);
	if (fill) {
		drawing.fillStyle = fill;
		drawing.fillRect(0, 0, FRAME.width, FRAME.height);
	}
	drawing.drawImage(image, left, top, width, height);
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
	return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
}

async function encodePhoto(canvas: HTMLCanvasElement, isCutout: boolean): Promise<Blob> {
	const webp = await encode(canvas, 'image/webp');
	if (webp?.type === 'image/webp') return webp;
	// Safari cannot make WebP. JPEG stays small but has no transparency, so a cut-out needs a PNG.
	const fallback = await encode(canvas, isCutout ? 'image/png' : 'image/jpeg');
	if (!fallback) throw new Error('This browser could not prepare the photo.');
	return fallback;
}

export async function removeBackground(photo: PhotoDraft): Promise<PhotoDraft> {
	const scale = Math.min(1, 1600 / Math.max(photo.image.width, photo.image.height));
	const upload = createCanvas({ height: photo.image.height * scale, width: photo.image.width * scale });
	upload.drawing.drawImage(photo.image, 0, 0, upload.canvas.width, upload.canvas.height);
	const image = await readImage(
		await requestPhoto('POST', '/photos/cutout', await encodePhoto(upload.canvas, false))
	);
	const pixels = readPixels(image);
	const box = keepLargestPiece(pixels.data, image.width, image.height);
	if (!box) throw new Error('No bottle stood out in that photo. Crop it instead, or try another.');
	return { fill: null, framing: fitBottle(box), image: cropTo(pixels, box), original: photo };
}

// Redrawing the photo also drops metadata such as GPS location.
export async function preparePhoto(photo: PhotoDraft): Promise<Blob> {
	const { canvas, drawing } = createCanvas(FRAME);
	drawPhoto(drawing, photo);
	const encoded = await encodePhoto(canvas, photo.fill === null);
	if (encoded.size <= MAX_PHOTO_BYTES) return encoded;
	// Only a PNG can end up too large to send.
	const smaller = createCanvas({ height: FRAME.height / 2, width: FRAME.width / 2 });
	smaller.drawing.drawImage(canvas, 0, 0, smaller.canvas.width, smaller.canvas.height);
	return encodePhoto(smaller.canvas, true);
}
