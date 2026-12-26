export interface Box {
	height: number;
	left: number;
	top: number;
	width: number;
}

// Fainter pixels are haze around an edge, not part of anything.
const SOLID = 24;

// Clears everything except the largest connected piece, such as a glass standing beside the bottle. Changes the pixels
// in place and returns the box around what is left, or null if there was nothing.
export function keepLargestPiece(pixels: Uint8ClampedArray, width: number, height: number): Box | null {
	const pieces = new Int32Array(width * height);
	const queue = new Int32Array(width * height);
	let pieceCount = 0;
	let largest = 0;
	let largestSize = 0;
	let box: Box | null = null;
	for (let start = 0; start < pieces.length; start++) {
		if (pieces[start] || pixels[start * 4 + 3] <= SOLID) continue;
		pieceCount++;
		pieces[start] = pieceCount;
		queue[0] = start;
		let size = 1;
		let [left, right, top, bottom] = [width, 0, height, 0];
		const visit = (index: number) => {
			if (pieces[index] || pixels[index * 4 + 3] <= SOLID) return;
			pieces[index] = pieceCount;
			queue[size++] = index;
		};
		for (let position = 0; position < size; position++) {
			const index = queue[position];
			const column = index % width;
			const row = (index - column) / width;
			left = Math.min(left, column);
			right = Math.max(right, column);
			top = Math.min(top, row);
			bottom = Math.max(bottom, row);
			if (column > 0) visit(index - 1);
			if (column < width - 1) visit(index + 1);
			if (row > 0) visit(index - width);
			if (row < height - 1) visit(index + width);
		}
		if (size > largestSize) {
			largest = pieceCount;
			largestSize = size;
			box = { height: bottom - top + 1, left, top, width: right - left + 1 };
		}
	}
	for (let index = 0; index < pieces.length; index++) {
		if (pieces[index] !== largest) pixels[index * 4 + 3] = 0;
	}
	return box;
}
