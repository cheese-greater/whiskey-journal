import { useState } from 'react';

import type { Sort } from './sorting';

// Backs up localStorage, which can be blocked. Choices then last until the page closes.
const choices = new Map<string, string>();

function read(key: string): string {
	try {
		return localStorage.getItem(key) ?? '';
	} catch {
		return choices.get(key) ?? '';
	}
}

function write(key: string, value: string): void {
	choices.set(key, value);
	try {
		if (value) localStorage.setItem(key, value);
		else localStorage.removeItem(key);
	} catch {
		// The copy above still works.
	}
}

// A choice this device keeps between visits. Empty means the usual.
export function useRemembered(key: string): [string, (value: string) => void] {
	const [, setVersion] = useState(0);
	const change = (value: string) => {
		write(key, value);
		setVersion((version) => version + 1);
	};
	return [read(key), change];
}

export interface SortChoice {
	isReversed: boolean;
	sort: string;
}

export function useRememberedSort<Item>(page: string, sorts: Record<string, Sort<Item>>, defaultSort: string) {
	const [saved, save] = useRemembered(`sort:${page}`);
	const [name, direction] = saved.split(' ');
	const choice: SortChoice = sorts[name]
		? { isReversed: direction === 'reversed', sort: name }
		: { isReversed: false, sort: defaultSort };
	const changeSort = ({ isReversed, sort }: SortChoice) => {
		if (isReversed) save(`${sort} reversed`);
		else save(sort === defaultSort ? '' : sort);
	};
	const isUsual = choice.sort === defaultSort && !choice.isReversed;
	return { ...choice, changeSort, isUsual };
}
