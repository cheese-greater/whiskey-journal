import { flushSync } from 'react-dom';

// Slides cards to their new places while the update reorders them. The browser does the drawing, and browsers without
// view transitions, or people who prefer less motion, just see the new order.
export function animateMove(list: HTMLElement | null, movingId: number, update: () => void): void {
	const focused = document.activeElement;
	const apply = () => {
		flushSync(update);
		// Reordering can drop keyboard focus from the arrow that was pressed.
		if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
	};
	if (!list || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
		apply();
		return;
	}
	const cards = [...list.children].filter((card): card is HTMLElement => {
		const { bottom, top } = card.getBoundingClientRect();
		return card instanceof HTMLElement && bottom > -innerHeight && top < innerHeight * 2;
	});
	for (const [index, card] of cards.entries()) {
		card.style.viewTransitionName = card.dataset.entry === String(movingId) ? 'moving-card' : `card-${index}`;
	}
	document.startViewTransition(apply).finished.finally(() => {
		for (const card of cards) card.style.viewTransitionName = '';
	});
}
