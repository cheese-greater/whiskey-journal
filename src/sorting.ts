export interface Sort<Item> {
	// How the usual direction and its reverse read on the button that switches them.
	directions: [string, string];
	label: string;
	read: (item: Item, index: number) => number | string | null;
	startsHigh?: boolean;
}

function compare(first: number | string, second: number | string): number {
	return typeof first === 'number' && typeof second === 'number'
		? first - second
		: String(first).localeCompare(String(second), undefined, { numeric: true, sensitivity: 'base' });
}

// Items missing the value go last in both directions, and ties keep the order they came in.
export function sortItems<Item>(items: Item[], { read, startsHigh = false }: Sort<Item>, isReversed: boolean): Item[] {
	const sign = startsHigh === isReversed ? 1 : -1;
	return items
		.map((item, index) => ({ item, value: read(item, index) }))
		.sort((first, second) => {
			if (first.value === null || second.value === null) {
				return Number(first.value === null) - Number(second.value === null);
			}
			return sign * compare(first.value, second.value);
		})
		.map(({ item }) => item);
}

// Lets a search ignore capitals, accents, and punctuation.
export function simplify(text: string): string {
	return text
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^\p{Letter}\p{Number}\s]/gu, '');
}
