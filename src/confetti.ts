const PIECES = 70;
const MAX_BURSTS = 4;
const GRAVITY = 900;

function randomBetween(low: number, high: number): number {
	return low + Math.random() * (high - low);
}

// Throws small copies of the mark, and paper in the season's flag colors, out from where the mark is.
export function throwConfetti(mark: Element): void {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	if (document.querySelectorAll('.confetti').length >= MAX_BURSTS) return;
	const { height, left, top, width } = mark.getBoundingClientRect();
	const style = getComputedStyle(mark);
	const colors = [1, 2, 3].map((flag) => style.getPropertyValue(`--flag-${flag}`));
	const burst = document.createElement('div');
	burst.className = 'confetti';
	burst.ariaHidden = 'true';
	document.body.appendChild(burst);

	const falls = Array.from({ length: PIECES }, (_, index) => {
		const isMark = index % 3 === 0;
		const piece = isMark ? (mark.cloneNode(true) as SVGElement) : document.createElement('i');
		const size = isMark ? randomBetween(14, 26) : randomBetween(6, 11);
		piece.style.width = `${size}px`;
		piece.style.height = `${isMark ? size : size * 0.6}px`;
		piece.style.left = `${left + (width - size) / 2}px`;
		piece.style.top = `${top + (height - size) / 2}px`;
		if (!isMark) piece.style.background = colors[index % colors.length];
		burst.appendChild(piece);

		const seconds = randomBetween(1.5, 2.4);
		// Wide screens get a wider throw, and the mark sits near the left, so most pieces go right.
		const across = randomBetween(-0.25, 0.75) * Math.min(innerWidth, 900);
		const upward = randomBetween(-60, 420);
		const turns = randomBetween(-540, 540);
		const flips = isMark ? 0 : randomBetween(360, 1440);
		const frames = Array.from({ length: 16 }, (_, step) => {
			const progress = step / 15;
			const time = progress * seconds;
			// Air slows the sideways throw but not the fall.
			const x = across * (1 - (1 - progress) ** 2);
			const y = (GRAVITY * time ** 2) / 2 - upward * time;
			return {
				opacity: progress < 0.75 ? 1 : (1 - progress) * 4,
				transform: `translate(${x}px, ${y}px) rotate(${turns * progress}deg) rotateX(${flips * progress}deg)`
			};
		});
		return piece.animate(frames, { duration: seconds * 1000, fill: 'forwards' }).finished;
	});
	Promise.allSettled(falls).then(() => burst.remove());
}
