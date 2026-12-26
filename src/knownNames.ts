const MAX_SUGGESTIONS = 6;

// Ignores case, accents, and punctuation, so "makers" finds "Maker's Mark".
function simplify(text: string): string {
	return text
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^\p{Letter}\p{Number}\s-]/gu, '')
		.replace(/[\s-]+/g, ' ')
		.trim();
}

// Expects the most used names first and keeps that order, so a common spelling beats a rare misspelling.
export function searchKnownNames(names: string[], text: string): string[] {
	const wanted = simplify(text);
	if (!wanted) return [];
	const matches = names.filter((name) => ` ${simplify(name)}`.includes(` ${wanted}`));
	// Nothing is left to suggest once the box holds the only match.
	return matches.length === 1 && matches[0] === text ? [] : matches.slice(0, MAX_SUGGESTIONS);
}
