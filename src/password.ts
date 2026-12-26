// Changing the salt prefix or the iteration count invalidates every existing password.
const SALT_PREFIX = 'whiskey-journal:v1:';
const ITERATIONS = 600_000;

// The slow hash runs here, not on the server, because free Cloudflare Workers get only 10 ms of CPU per request.
export async function derivePasswordKey(username: string, password: string): Promise<string> {
	const encoder = new TextEncoder();
	const material = await crypto.subtle.importKey('raw', encoder.encode(password.normalize('NFKC')), 'PBKDF2', false, [
		'deriveBits'
	]);
	const salt = encoder.encode(SALT_PREFIX + username.trim().toLowerCase());
	const bits = await crypto.subtle.deriveBits(
		{ hash: 'SHA-256', iterations: ITERATIONS, name: 'PBKDF2', salt },
		material,
		256
	);
	return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
