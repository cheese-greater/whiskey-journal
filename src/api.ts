import { useCallback, useEffect, useState } from 'react';

async function send(method: string, path: string, body?: unknown): Promise<Response> {
	const isPhoto = body instanceof Blob;
	const response = await fetch(`/api${path}`, {
		body: body === undefined ? undefined : isPhoto ? body : JSON.stringify(body),
		headers: body === undefined ? undefined : { 'Content-Type': isPhoto ? body.type : 'application/json' },
		method
	}).catch(() => {
		throw new Error('Could not reach the site. Check your connection and try again.');
	});
	if (response.ok) return response;
	const result = (await response.json().catch(() => null)) as { error?: string } | null;
	throw new Error(result?.error ?? 'Something went wrong. Try again.');
}

export async function request<Result = unknown>(method: string, path: string, body?: unknown): Promise<Result> {
	return (await send(method, path, body)).json();
}

export async function requestPhoto(method: string, path: string, body?: Blob): Promise<Blob> {
	return (await send(method, path, body)).blob();
}

export function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

export function useLoad<Result>(path: string) {
	const [state, setState] = useState<{ data?: Result; error?: string; path: string }>({ path });
	const [version, setVersion] = useState(0);
	useEffect(() => {
		let isCurrent = true;
		request<Result>('GET', path).then(
			(data) => isCurrent && setState({ data, path }),
			(error) => isCurrent && setState({ error: errorMessage(error), path })
		);
		return () => {
			isCurrent = false;
		};
	}, [path, version]);
	const reload = useCallback(() => setVersion((current) => current + 1), []);
	const isStale = state.path !== path;
	return { data: isStale ? undefined : state.data, error: isStale ? undefined : state.error, reload };
}

// Tracks the busy and error state of a form or button that writes to the server.
export function useAction() {
	const [error, setError] = useState('');
	const [isBusy, setIsBusy] = useState(false);
	const run = async (action: () => Promise<unknown>) => {
		setError('');
		setIsBusy(true);
		try {
			await action();
		} catch (caught) {
			setError(errorMessage(caught));
		} finally {
			setIsBusy(false);
		}
	};
	return { error, isBusy, run };
}

export function useTitle(title: string) {
	useEffect(() => {
		document.title = `${title} | Whiskey Journal`;
	}, [title]);
}
