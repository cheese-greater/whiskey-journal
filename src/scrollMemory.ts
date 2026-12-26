import { useLayoutEffect } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

const positions = new Map<string, number>();

// Going back to a page returns to the same place in it. The browser tries this itself, but too early: the page has no
// height until its data loads.
export function useScrollMemory(isLoaded: boolean) {
	const { key } = useLocation();
	const navigationType = useNavigationType();
	useLayoutEffect(() => {
		if (!isLoaded) return;
		const position = positions.get(key);
		if (navigationType === NavigationType.Pop && position !== undefined) scrollTo(0, position);
		return () => {
			positions.set(key, scrollY);
		};
	}, [isLoaded, key, navigationType]);
}
