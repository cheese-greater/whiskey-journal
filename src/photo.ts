const MAX_EDGE = 1200;

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
	return new Promise((resolve) => canvas.toBlob(resolve, type, 0.82));
}

// Shrinks a photo before upload. Redrawing it also drops metadata such as GPS location.
export async function preparePhoto(file: File): Promise<Blob> {
	const image = await createImageBitmap(file).catch(() => {
		throw new Error('This browser cannot open that photo. Try a JPEG or PNG.');
	});
	const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(image.width * scale));
	canvas.height = Math.max(1, Math.round(image.height * scale));
	const drawing = canvas.getContext('2d');
	if (!drawing) throw new Error('This browser could not prepare the photo.');
	drawing.drawImage(image, 0, 0, canvas.width, canvas.height);
	image.close();
	const webp = await encode(canvas, 'image/webp');
	if (webp?.type === 'image/webp') return webp;
	// Browsers without WebP encoding fall back to PNG, which is far too large for photos, so use JPEG instead.
	drawing.globalCompositeOperation = 'destination-over';
	drawing.fillStyle = '#ffffff';
	drawing.fillRect(0, 0, canvas.width, canvas.height);
	const jpeg = await encode(canvas, 'image/jpeg');
	if (!jpeg) throw new Error('This browser could not prepare the photo.');
	return jpeg;
}
