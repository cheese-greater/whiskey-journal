import { applyD1Migrations, reset } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
	AdminOverview,
	BottleReview,
	BottleView,
	EditReview,
	IndexedWhiskey,
	KnownNames,
	MemberShelf,
	PhotoReview,
	SessionInfo,
	Whiskey
} from '../shared/types';
import { inferType, syncCatalog, toSearchText } from '../worker/catalog';

const ORIGIN = 'https://whiskey.test';
const PASSWORD = 'a'.repeat(64);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const testEnv = env as unknown as Env & { TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1] };

class Client {
	cookie = '';
	async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> {
		const response = await exports.default.fetch(
			new Request(`${ORIGIN}/api${path}`, {
				body:
					body === undefined
						? undefined
						: body instanceof Uint8Array
							? new Blob([body.slice()])
							: JSON.stringify(body),
				headers: { cookie: this.cookie, origin: ORIGIN, ...headers },
				method
			})
		);
		const setCookie = response.headers.get('set-cookie');
		if (setCookie) this.cookie = setCookie.split(';')[0];
		return response;
	}
	async json<Result>(method: string, path: string, body?: unknown): Promise<Result> {
		const response = await this.send(method, path, body);
		expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
		return response.json<Result>();
	}
}

const details = (name: string) => ({
	abv: 50.5,
	age: null,
	country: 'USA',
	distillery: 'Wild Turkey',
	name,
	region: 'Kentucky',
	type: 'Bourbon'
});

async function join(admin: Client, username: string): Promise<Client> {
	const { path } = await admin.json<{ path: string }>('POST', '/admin/invites', { label: username });
	const friend = new Client();
	const account = { displayName: username, passwordKey: PASSWORD, username };
	await friend.json('POST', `/invites/${path.split('/').pop()}`, account);
	return friend;
}

let admin: Client;
beforeEach(async () => {
	vi.restoreAllMocks();
	await reset();
	await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
	vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
		Response.json({
			data: [
				{
					abv: 45,
					age: null,
					country: 'USA',
					distillery: "Maker's Mark",
					id: 'catalog-1',
					image_url: 'https://evil.test/image.png',
					nickname: "Maker's Mark",
					region: 'Kentucky'
				}
			],
			meta: { pages: 1 }
		})
	);
	admin = new Client();
	await admin.json('POST', '/setup', {
		displayName: 'Admin',
		passwordKey: PASSWORD,
		setupCode: 'test-setup-code',
		username: 'admin'
	});
	await syncCatalog(testEnv.DB);
});

describe('accounts', () => {
	it('allows setup only once and only with the code', async () => {
		const account = { displayName: 'Other', passwordKey: PASSWORD, username: 'other' };
		expect((await new Client().send('POST', '/setup', { ...account, setupCode: 'wrong' })).status).toBe(403);
		expect((await new Client().send('POST', '/setup', { ...account, setupCode: 'test-setup-code' })).status).toBe(
			409
		);
	});

	it('signs in, signs out, and throttles repeated failures', async () => {
		const client = new Client();
		await client.json('POST', '/session', { passwordKey: PASSWORD, username: 'Admin' });
		expect((await client.json<SessionInfo>('GET', '/session')).user?.username).toBe('admin');
		const signedInCookie = client.cookie;
		await client.json('DELETE', '/session');
		client.cookie = signedInCookie;
		expect((await client.json<SessionInfo>('GET', '/session')).user).toBeNull();
		for (let attempt = 0; attempt < 10; attempt++) {
			const wrong = { passwordKey: 'b'.repeat(64), username: 'admin' };
			expect((await client.send('POST', '/session', wrong)).status).toBe(401);
		}
		expect((await client.send('POST', '/session', { passwordKey: PASSWORD, username: 'admin' })).status).toBe(429);
	});

	it('uses each invite once and keeps it when the username is taken', async () => {
		const { path } = await admin.json<{ path: string }>('POST', '/admin/invites', { label: 'Sam' });
		const endpoint = `/invites/${path.split('/').pop()}`;
		const account = { displayName: 'Sam', passwordKey: PASSWORD, username: 'admin' };
		expect((await new Client().send('POST', endpoint, account)).status).toBe(409);
		expect((await new Client().send('POST', endpoint, { ...account, username: 'sam' })).status).toBe(200);
		expect((await new Client().send('POST', endpoint, { ...account, username: 'sam2' })).status).toBe(404);
	});

	it('resets a password and ends old sessions', async () => {
		const friend = await join(admin, 'sam');
		const { members } = await admin.json<AdminOverview>('GET', '/admin');
		const memberId = members.find((member) => member.username === 'sam')?.id;
		const { path } = await admin.json<{ path: string }>('POST', `/admin/members/${memberId}/reset`);
		const newPassword = 'c'.repeat(64);
		await new Client().json('POST', `/invites/${path.split('/').pop()}`, { passwordKey: newPassword });
		expect((await friend.json<SessionInfo>('GET', '/session')).user).toBeNull();
		await friend.json('POST', '/session', { passwordKey: newPassword, username: 'sam' });
	});

	it("saves each member's theme and rejects unknown ones", async () => {
		const friend = await join(admin, 'sam');
		await admin.json('PUT', '/account/theme', { theme: 'dark' });
		expect((await admin.send('PUT', '/account/theme', { theme: 'plaid' })).status).toBe(400);
		expect((await new Client().send('PUT', '/account/theme', { theme: 'dark' })).status).toBe(401);
		expect((await admin.json<SessionInfo>('GET', '/session')).user?.theme).toBe('dark');
		expect((await friend.json<SessionInfo>('GET', '/session')).user?.theme).toBeNull();
	});

	it('rejects cross-site writes and non-admin access', async () => {
		const response = await admin.send('DELETE', '/session', undefined, { origin: 'https://evil.test' });
		expect(response.status).toBe(403);
		const friend = await join(admin, 'sam');
		expect((await friend.send('GET', '/admin')).status).toBe(403);
		expect((await new Client().send('POST', '/admin/invites', { label: 'x' })).status).toBe(401);
	});
});

describe('lists', () => {
	it('finds catalog bottles without punctuation and ignores images from other hosts', async () => {
		const results = await admin.json<Whiskey[]>('GET', '/whiskeys?q=makers%20kentucky');
		expect(results).toHaveLength(1);
		expect(results[0].imageUrl).toBeNull();
		const { distillery, id: whiskeyId, name } = results[0];
		const chosen = { ...details(name), distillery };
		expect((await admin.send('POST', '/entries', { whiskeyId })).status).toBe(400);
		await admin.json('POST', '/entries', { details: chosen, whiskeyId });
		expect((await admin.send('POST', '/entries', { whiskeyId })).status).toBe(409);
	});

	it('shows visitors only the top six of each list', async () => {
		for (let bottle = 1; bottle <= 7; bottle++) {
			await admin.json('POST', '/entries', { details: details(`Bottle ${bottle}`) });
		}
		const visitor = new Client();
		const [shelf] = await visitor.json<MemberShelf[]>('GET', '/members');
		expect(shelf.entries.map((entry) => entry.position)).toEqual([1, 2, 3, 4, 5, 6]);
		expect(shelf.entryCount).toBe(7);
		expect((await visitor.send('GET', '/members/admin')).status).toBe(401);
		const friend = await join(admin, 'sam');
		expect((await friend.json<MemberShelf>('GET', '/members/admin')).entries).toHaveLength(7);
	});

	it('adds, reorders, edits, and removes bottles', async () => {
		const first = await admin.json<{ id: number }>('POST', '/entries', { details: details('101'), note: 'Spice' });
		const second = await admin.json<{ id: number }>('POST', '/entries', { details: details('Rare Breed') });
		await admin.json('PUT', '/entries/order', { entryIds: [second.id, first.id] });
		await admin.json('PATCH', `/entries/${first.id}`, { note: 'Baking spice' });
		const shelf = await admin.json<MemberShelf>('GET', '/members/admin');
		expect(shelf.entries.map((entry) => entry.whiskey.name)).toEqual(['Rare Breed', '101']);
		expect(shelf.entries[1].note).toBe('Baking spice');
		expect((await admin.send('PUT', '/entries/order', { entryIds: [first.id] })).status).toBe(409);
		await admin.json('DELETE', `/entries/${first.id}`);
		expect((await admin.json<MemberShelf>('GET', '/members/admin')).entries).toHaveLength(1);
		// The whiskey outlives its last listing, and can be added again.
		const [kept] = await admin.json<Whiskey[]>('GET', '/whiskeys?q=101');
		expect(kept.name).toBe('101');
		expect((await admin.json<BottleView>('GET', `/bottles/${kept.id}`)).listings).toEqual([]);
		await admin.json('POST', '/entries', { whiskeyId: kept.id });
	});

	it('shows everyone who lists a bottle, with the viewer first and ranks that skip gaps', async () => {
		const [sam, alex] = [await join(admin, 'sam'), await join(admin, 'alex')];
		const gone = await admin.json<{ id: number }>('POST', '/entries', { details: details('Gone') });
		await admin.json('POST', '/entries', { details: details('Rare Breed') });
		const { id, whiskeyId } = await admin.json<{ id: number; whiskeyId: number }>('POST', '/entries', {
			details: details('101'),
			note: 'Spice'
		});
		await admin.json('DELETE', `/entries/${gone.id}`);
		await sam.json('POST', '/entries', { note: 'Smooth', whiskeyId });
		const path = `/bottles/${whiskeyId}`;
		const view = await admin.json<BottleView>('GET', path);
		expect(view.listings).toEqual([
			{ displayName: 'Admin', entryId: id, note: 'Spice', rank: 2, username: 'admin' },
			expect.objectContaining({ note: 'Smooth', rank: 1, username: 'sam' })
		]);
		expect(view.ownEntryIds[1]).toBe(id);
		const friendView = await alex.json<BottleView>('GET', path);
		expect(friendView.listings.map((listing) => listing.username)).toEqual(['sam', 'admin']);
		expect(friendView.ownEntryIds).toEqual([]);
		expect((await new Client().send('GET', path)).status).toBe(401);
		expect((await sam.send('GET', '/bottles/99999')).status).toBe(404);
	});

	it('keeps favorite members with the account', async () => {
		const [sam, alex] = [await join(admin, 'sam'), await join(admin, 'alex')];
		const starred = async (client: Client) =>
			(await client.json<MemberShelf[]>('GET', '/members'))
				.filter((member) => member.isFavorite)
				.map((member) => member.username);
		const path = '/members/alex/favorite';
		await sam.json('PUT', path);
		await sam.json('PUT', path);
		expect(await starred(sam)).toEqual(['alex']);
		expect((await sam.json<MemberShelf>('GET', '/members/alex')).isFavorite).toBe(true);
		for (const other of [admin, alex, new Client()]) expect(await starred(other)).toEqual([]);
		expect((await new Client().send('PUT', path)).status).toBe(401);
		expect((await sam.send('PUT', '/members/sam/favorite')).status).toBe(400);
		expect((await sam.send('PUT', '/members/nobody/favorite')).status).toBe(404);
		await sam.json('DELETE', path);
		expect(await starred(sam)).toEqual([]);
	});

	it("blocks changes to someone else's list", async () => {
		const entry = await admin.json<{ id: number }>('POST', '/entries', { details: details('101') });
		const friend = await join(admin, 'sam');
		expect((await friend.send('PATCH', `/entries/${entry.id}`, { note: 'x' })).status).toBe(404);
		expect((await friend.send('DELETE', `/entries/${entry.id}`)).status).toBe(404);
	});

	it('holds edits for approval, merges them, and keeps them through a sync', async () => {
		const findBottle = async () => (await admin.json<Whiskey[]>('GET', '/whiskeys?q=makers'))[0];
		const listEdits = () => admin.json<EditReview[]>('GET', '/admin/edits');
		const { id } = await findBottle();
		const original = {
			abv: 45,
			age: null,
			country: 'USA',
			distillery: "Maker's Mark",
			name: "Maker's Mark",
			region: 'Kentucky',
			type: 'Bourbon'
		};
		const [sam, alex] = [await join(admin, 'sam'), await join(admin, 'alex')];
		expect((await new Client().send('PATCH', `/whiskeys/${id}`, original)).status).toBe(401);
		expect(
			(await sam.send('POST', '/entries', { details: { ...original, type: 'Gin' }, whiskeyId: id })).status
		).toBe(400);

		// Details sent while adding a catalog bottle are an edit like any other.
		await sam.json('POST', '/entries', { details: original, whiskeyId: id });
		await alex.json('PATCH', `/whiskeys/${id}`, { ...original, abv: 46 });
		expect((await findBottle()).type).toBeNull();
		expect((await admin.json<SessionInfo>('GET', '/session')).reviewCount).toBe(2);
		expect((await sam.send('GET', '/admin/edits')).status).toBe(403);
		const pendingFor = async (client: Client) =>
			(await client.json<BottleView>('GET', `/bottles/${id}`)).pendingEdit;
		expect(await pendingFor(sam)).toEqual({ type: 'Bourbon' });
		expect(await pendingFor(alex)).toEqual({ abv: 46, type: 'Bourbon' });
		expect(await pendingFor(admin)).toBeNull();

		// Replacing an edit gives it a new id, so the version the admin was looking at can no longer be approved.
		const [, staleEdit] = await listEdits();
		await alex.json('PATCH', `/whiskeys/${id}`, { ...original, abv: 47 });
		expect((await admin.send('PUT', `/admin/edits/${staleEdit.id}`, { approve: true })).status).toBe(409);

		const [samEdit, alexEdit] = await listEdits();
		expect(alexEdit.changes).toEqual([
			{ field: 'abv', from: 45, to: 47 },
			{ field: 'type', from: null, to: 'Bourbon' }
		]);
		expect((await alex.send('PATCH', `/whiskeys/${id}`, { ...original, type: null })).status).toBe(400);
		await admin.json('PUT', `/admin/edits/${samEdit.id}`, { approve: true });
		await admin.json('PUT', `/admin/edits/${alexEdit.id}`, { approve: true });
		await syncCatalog(testEnv.DB);
		expect(await findBottle()).toMatchObject({ abv: 47, type: 'Bourbon' });
		expect(await admin.json<Whiskey[]>('GET', '/whiskeys?q=bourbon')).toHaveLength(1);
		expect(await listEdits()).toEqual([]);
	});

	it('turns down and withdraws edits, and applies admin edits at once', async () => {
		const sam = await join(admin, 'sam');
		await sam.json('POST', '/entries', { details: details('101') });
		const findBottle = async () => (await admin.json<Whiskey[]>('GET', '/whiskeys?q=turkey'))[0];
		const { id } = await findBottle();
		const edit = { ...details('102'), type: 'Rye' };
		const status = async (client: Client, body: unknown) =>
			(await client.json<{ status: string }>('PATCH', `/whiskeys/${id}`, body)).status;

		expect(await status(sam, edit)).toBe('pending');
		const [{ id: editId }] = await admin.json<EditReview[]>('GET', '/admin/edits');
		await admin.json('PUT', `/admin/edits/${editId}`, { approve: false });
		expect(await status(sam, edit)).toBe('pending');
		await sam.json('DELETE', `/whiskeys/${id}/edit`);
		expect(await status(sam, details('101'))).toBe('unchanged');
		expect(await admin.json<EditReview[]>('GET', '/admin/edits')).toEqual([]);
		expect((await findBottle()).name).toBe('101');
		expect(await status(admin, edit)).toBe('applied');
		expect(await findBottle()).toMatchObject({ name: '102', type: 'Rye' });
	});

	it('keeps batches as separate bottles but refuses exact repeats', async () => {
		const batch = (code: string, abv: number) => ({ ...details('Rare Breed'), abv, batch: code });
		await admin.json('POST', '/entries', { details: batch('2023', 58.4) });
		await admin.json('POST', '/entries', { details: batch('2024', 58.4) });
		await admin.json('POST', '/entries', { details: batch('2024', 56.1) });
		await admin.json('POST', '/entries', { details: { ...batch('2024', 56.1), age: 12 } });
		const repeat = await admin.send('POST', '/entries', {
			details: { ...batch('2024', 56.1), name: 'rare breed' }
		});
		expect(repeat.status).toBe(409);
		expect((await admin.json<MemberShelf>('GET', '/members/admin')).entries).toHaveLength(4);
		const [found, ...others] = await admin.json<Whiskey[]>('GET', '/whiskeys?q=rare%20breed%202023');
		expect(found.batch).toBe('2023');
		expect(others).toEqual([]);
	});

	it('uses the catalog release year as the batch unless the name already has it', async () => {
		const bottle = { abv: 50, age: null, country: 'USA', distillery: 'D', image_url: null, region: null };
		vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
			Response.json({
				data: [
					{ ...bottle, id: 'a', nickname: 'Heart Release', release_year: 2024 },
					{ ...bottle, id: 'b', nickname: 'Small Batch 2017', release_year: 2017 }
				],
				meta: { pages: 1 }
			})
		);
		await syncCatalog(testEnv.DB);
		expect((await admin.json<Whiskey[]>('GET', '/whiskeys?q=heart%202024'))[0].batch).toBe('2024');
		expect((await admin.json<Whiskey[]>('GET', '/whiskeys?q=2017'))[0].batch).toBeNull();
	});

	it('loads the catalog once and never in part', async () => {
		expect((await admin.send('POST', '/admin/catalog')).status).toBe(409);
		await testEnv.DB.exec('DELETE FROM whiskeys');
		const page = { data: [{ id: 'one', nickname: 'One' }], meta: { pages: 2 } };
		const fetchPage = vi.spyOn(globalThis, 'fetch');
		fetchPage.mockImplementationOnce(async () => Response.json(page));
		fetchPage.mockImplementationOnce(async () => new Response('down', { status: 500 }));
		expect((await admin.send('POST', '/admin/catalog')).status).toBe(502);
		expect((await admin.json<AdminOverview>('GET', '/admin')).catalogCount).toBe(0);
		expect((await admin.send('POST', '/admin/catalog')).status).toBe(200);
		expect((await admin.json<AdminOverview>('GET', '/admin')).catalogCount).toBe(1);
	});

	it('lists known distilleries and regions for members, most used first', async () => {
		const addFrom = (name: string, distillery: string, region: string) =>
			admin.json('POST', '/entries', { details: { ...details(name), distillery, region }, note: '' });
		await addFrom('One', 'Zuidam', 'Utah');
		await addFrom('Two', 'Zuidam', 'Utah');
		await addFrom('Three', 'Zuidam', '');
		expect(await admin.json<KnownNames>('GET', '/whiskeys/known-names')).toEqual({
			distilleries: [
				{ bottleCount: 3, name: 'Zuidam' },
				{ bottleCount: 1, name: "Maker's Mark" }
			],
			regions: [
				{ bottleCount: 2, name: 'Utah' },
				{ bottleCount: 1, name: 'Kentucky' }
			]
		});
		expect((await new Client().send('GET', '/whiskeys/known-names')).status).toBe(401);
	});

	it('saves only listed countries, under one name each', async () => {
		const add = (name: string, country: string) =>
			admin.send('POST', '/entries', { details: { ...details(name), country }, note: '' });
		expect((await add('Unlisted', 'Whiskeyland')).status).toBe(400);
		expect((await add('No Country', '')).status).toBe(201);
		const [catalogBottle] = await admin.json<Whiskey[]>('GET', '/whiskeys?q=maker');
		expect(catalogBottle.country).toBe('United States');
	});

	it('queues bottles members add and merges copies', async () => {
		const [sam, alex] = [await join(admin, 'sam'), await join(admin, 'alex')];
		const addNew = (client: Client, name: string, note: string) =>
			client.json<{ id: number }>('POST', '/entries', { details: details(name), note });
		await addNew(admin, 'Rare Breed', 'Admin note');
		const listBottles = () => admin.json<BottleReview[]>('GET', '/admin/bottles');
		expect(await listBottles()).toEqual([]);
		await addNew(sam, 'Rare Bred', 'Typo note');
		await addNew(sam, '101', '');
		const [{ addedBy, whiskey: copy }, other] = await listBottles();
		expect([addedBy, copy.name, other.whiskey.name]).toEqual(['sam', 'Rare Bred', '101']);
		expect((await admin.json<SessionInfo>('GET', '/session')).reviewCount).toBe(2);
		await admin.json('PUT', `/admin/bottles/${other.whiskey.id}`, {});
		expect(await listBottles()).toHaveLength(1);

		// Sam lists both bottles, and Alex only the copy.
		const index = await sam.json<IndexedWhiskey[]>('GET', '/whiskeys/index');
		const keptId = index.find(([, name]) => name === 'Rare Breed')![0];
		await sam.json('POST', '/entries', { note: 'Real note', whiskeyId: keptId });
		await alex.json('POST', '/entries', { note: 'Alex note', whiskeyId: copy.id });
		await sam.json('PUT', `/whiskeys/${copy.id}/photo`, PNG);

		const merge = `/admin/bottles/${copy.id}/merge`;
		expect((await sam.send('POST', merge, { intoId: keptId })).status).toBe(403);
		expect((await admin.send('POST', merge, { intoId: copy.id })).status).toBe(400);
		expect((await admin.send('POST', merge, { intoId: 99999 })).status).toBe(404);
		await admin.json('POST', merge, { intoId: keptId });

		const samShelf = await sam.json<MemberShelf>('GET', '/members/sam');
		expect(samShelf.entries.map((entry) => entry.whiskey.name)).toEqual(['Rare Breed', '101']);
		expect(samShelf.entries[0].note).toBe('Real note\nTypo note');
		expect((await sam.json<BottleView>('GET', `/bottles/${keptId}`)).pendingPhotoUrl).not.toBeNull();
		const alexShelf = await alex.json<MemberShelf>('GET', '/members/alex');
		expect(alexShelf.entries).toMatchObject([{ note: 'Alex note', whiskey: { id: keptId } }]);
		expect((await admin.send('GET', `/whiskeys/${copy.id}`)).status).toBe(404);
		expect((await testEnv.PHOTOS.list()).keys).toHaveLength(1);
		expect(await listBottles()).toEqual([]);
	});

	it('does not bring back a catalog bottle after merging it away', async () => {
		await admin.json('POST', '/entries', { details: details('Rare Breed') });
		const [catalogBottle] = await admin.json<Whiskey[]>('GET', '/whiskeys?q=makers');
		const [kept] = await admin.json<Whiskey[]>('GET', '/whiskeys?q=rare');
		await admin.json('POST', `/admin/bottles/${catalogBottle.id}/merge`, { intoId: kept.id });
		await syncCatalog(testEnv.DB);
		expect(await admin.json<Whiskey[]>('GET', '/whiskeys?q=makers')).toEqual([]);
	});

	it('saves the type of a bottle a member adds', async () => {
		await admin.json('POST', '/entries', { details: { ...details('101'), type: 'Bourbon' } });
		const [whiskey] = await admin.json<Whiskey[]>('GET', '/whiskeys?q=101%20bourbon');
		await admin.json('PATCH', `/whiskeys/${whiskey.id}`, { ...details('101'), type: 'Rye' });
		expect((await admin.json<Whiskey[]>('GET', '/whiskeys?q=101'))[0].type).toBe('Rye');
	});

	it('lets an admin pick one photo per bottle and deletes the rest', async () => {
		const { id: adminEntry } = await admin.json<{ id: number }>('POST', '/entries', { details: details('101') });
		const [{ id: whiskeyId }] = await admin.json<Whiskey[]>('GET', '/whiskeys?q=101');
		const [sam, alex] = [await join(admin, 'sam'), await join(admin, 'alex')];
		const submit = async (client: Client, marker: number) => {
			await client.json('PUT', `/whiskeys/${whiskeyId}/photo`, new Uint8Array([...PNG, marker]));
		};
		for (const [index, client] of [sam, alex].entries()) {
			await client.json('POST', '/entries', { whiskeyId });
			await submit(client, index);
		}
		expect((await admin.json<SessionInfo>('GET', '/session')).reviewCount).toBe(1);
		expect((await sam.send('GET', '/admin/photos')).status).toBe(403);
		const [review] = await admin.json<PhotoReview[]>('GET', '/admin/photos');
		expect(review.submissions.map((submission) => submission.displayName)).toEqual(['sam', 'alex']);
		const [samKey, alexKey] = review.submissions.map((submission) => submission.key);

		// This one arrives after the admin loaded the page, so choosing must not delete it unseen.
		await submit(await join(admin, 'kim'), 9);
		const choice = { chosenKey: alexKey, reviewedKeys: [samKey, alexKey] };
		await admin.json('PUT', `/admin/photos/${whiskeyId}`, choice);
		const [{ submissions: lateSubmissions }] = await admin.json<PhotoReview[]>('GET', '/admin/photos');
		expect(lateSubmissions).toHaveLength(1);
		expect((await admin.send('PUT', `/admin/photos/${whiskeyId}`, choice)).status).toBe(409);
		for (const username of ['sam', 'alex']) {
			const shelf = await sam.json<MemberShelf>('GET', `/members/${username}`);
			expect(shelf.entries[0].whiskey.imageUrl).toBe(`/api/photos/${alexKey}`);
		}
		expect((await sam.json<BottleView>('GET', `/bottles/${whiskeyId}`)).pendingPhotoUrl).toBeNull();
		expect((await sam.send('GET', `/photos/${samKey}`)).status).toBe(404);

		await admin.json('PUT', `/admin/photos/${whiskeyId}`, {
			chosenKey: null,
			reviewedKeys: [lateSubmissions[0].key]
		});
		expect((await testEnv.PHOTOS.list()).keys.map((key) => key.name)).toEqual([alexKey]);

		await alex.json('DELETE', `/entries/${(await alex.json<MemberShelf>('GET', '/members/alex')).entries[0].id}`);
		expect((await testEnv.PHOTOS.list()).keys).toHaveLength(1);
		await sam.json('DELETE', `/entries/${(await sam.json<MemberShelf>('GET', '/members/sam')).entries[0].id}`);
		await admin.json('DELETE', `/entries/${adminEntry}`);
		// The bottle stays when its last listing goes, and so does its chosen photo.
		expect((await testEnv.PHOTOS.list()).keys.map((key) => key.name)).toEqual([alexKey]);
	});

	it('takes photo suggestions for bottles on other lists, without touching those lists', async () => {
		const [sam, alex] = [await join(admin, 'sam'), await join(admin, 'alex')];
		const { whiskeyId } = await sam.json<{ whiskeyId: number }>('POST', '/entries', {
			details: details('101'),
			note: 'Mine'
		});
		const photoPath = `/whiskeys/${whiskeyId}/photo`;
		const countStored = async () => (await testEnv.PHOTOS.list()).keys.length;
		const viewSam = async (client: Client) => (await client.json<MemberShelf>('GET', '/members/sam')).entries[0];
		expect((await new Client().send('PUT', photoPath, PNG)).status).toBe(401);
		expect((await alex.send('PUT', '/whiskeys/99999/photo', PNG)).status).toBe(404);
		await alex.json('PUT', photoPath, PNG);
		await alex.json('PUT', photoPath, new Uint8Array([...PNG, 7]));
		expect(await countStored()).toBe(1);

		// Only the sender sees it as waiting, and nothing personal on Sam's list changed.
		const pendingUrl = async (client: Client) =>
			(await client.json<BottleView>('GET', `/bottles/${whiskeyId}`)).pendingPhotoUrl;
		expect(await pendingUrl(alex)).not.toBeNull();
		expect(await pendingUrl(sam)).toBeNull();
		expect(await viewSam(sam)).toMatchObject({ note: 'Mine', position: 1 });
		expect((await alex.json<MemberShelf>('GET', '/members/alex')).entries).toEqual([]);
		const [review] = await admin.json<PhotoReview[]>('GET', '/admin/photos');
		expect(review.submissions.map((submission) => submission.displayName)).toEqual(['alex']);

		await sam.json('DELETE', photoPath);
		expect(await countStored()).toBe(1);
		await alex.json('DELETE', photoPath);
		expect(await countStored()).toBe(0);

		// The bottle stays once nobody lists it, and so do photos other people sent of it.
		await alex.json('PUT', photoPath, PNG);
		await sam.json('DELETE', `/entries/${(await viewSam(sam)).id}`);
		expect(await countStored()).toBe(1);
	});

	it("shows an admin's photo at once and leaves waiting ones alone", async () => {
		const sam = await join(admin, 'sam');
		const { whiskeyId } = await sam.json<{ whiskeyId: number }>('POST', '/entries', { details: details('101') });
		const photoPath = `/whiskeys/${whiskeyId}/photo`;
		const findUrl = async () => (await admin.json<Whiskey>('GET', `/whiskeys/${whiskeyId}`)).imageUrl;
		await sam.json('PUT', photoPath, PNG);
		const samUrl = await findUrl();
		expect(await admin.json('PUT', photoPath, PNG)).toEqual({ status: 'applied' });
		const firstUrl = await findUrl();
		expect(firstUrl).not.toBe(samUrl);
		await admin.json('PUT', photoPath, PNG);
		expect(await findUrl()).not.toBe(firstUrl);
		expect(await admin.json<PhotoReview[]>('GET', '/admin/photos')).toHaveLength(1);
		expect((await testEnv.PHOTOS.list()).keys).toHaveLength(2);
	});

	it('removes backgrounds for members only, with a daily limit and clear errors', async () => {
		const settings = testEnv as unknown as { IMAGES: unknown };
		const realImages = settings.IMAGES;
		let failure: Error | null = null;
		const transform = vi.fn(() => ({
			output: async () => {
				if (failure) throw failure;
				return { image: () => new Blob([PNG]).stream() };
			}
		}));
		settings.IMAGES = { input: () => ({ transform }) };
		try {
			const cutOut = (client: Client, body: Uint8Array = PNG) => client.send('POST', '/photos/cutout', body);
			expect((await cutOut(new Client())).status).toBe(401);
			expect((await cutOut(admin, new Uint8Array(50))).status).toBe(415);
			expect(transform).not.toHaveBeenCalled();
			const cutout = await cutOut(admin);
			expect(new Uint8Array(await cutout.arrayBuffer())).toEqual(PNG);
			expect(transform).toHaveBeenCalledWith(expect.objectContaining({ segment: 'foreground' }));
			vi.spyOn(console, 'error').mockImplementation(() => undefined);
			failure = Object.assign(new Error('limit'), { code: 9422 });
			const used = await cutOut(admin);
			expect([used.status, await used.text()]).toEqual([429, expect.stringContaining("This month's")]);
			failure = new Error('broken');
			expect((await cutOut(admin)).status).toBe(502);
			failure = null;
			await testEnv.DB.prepare('UPDATE cutout_usage SET used = 19').run();
			expect((await cutOut(admin)).status).toBe(200);
			expect((await cutOut(admin)).status).toBe(429);
			expect((await cutOut(await join(admin, 'sam'))).status).toBe(200);
			await testEnv.DB.prepare('UPDATE cutout_usage SET day = day - 1').run();
			expect((await cutOut(admin)).status).toBe(200);
			expect((await testEnv.PHOTOS.list()).keys).toEqual([]);
		} finally {
			settings.IMAGES = realImages;
		}
	});

	it('stores photos, shares them, and cleans up with the member', async () => {
		const friend = await join(admin, 'sam');
		const { whiskeyId } = await friend.json<{ whiskeyId: number }>('POST', '/entries', { details: details('101') });
		expect((await friend.send('PUT', `/whiskeys/${whiskeyId}/photo`, new Uint8Array(50))).status).toBe(415);
		expect((await friend.send('PUT', `/whiskeys/${whiskeyId}/photo`, new Uint8Array(2_100_000))).status).toBe(413);
		await friend.json('PUT', `/whiskeys/${whiskeyId}/photo`, PNG);
		const [whiskey] = await admin.json<Whiskey[]>('GET', '/whiskeys?q=101');
		const photo = await new Client().send('GET', whiskey.imageUrl?.replace('/api', '') ?? '');
		expect(photo.headers.get('content-type')).toBe('image/png');
		expect(new Uint8Array(await photo.arrayBuffer())).toEqual(PNG);
		const { members } = await admin.json<AdminOverview>('GET', '/admin');
		await admin.json('DELETE', `/admin/members/${members[1].id}`);
		expect((await testEnv.PHOTOS.list()).keys).toHaveLength(0);
		expect(await admin.json<Whiskey[]>('GET', '/whiskeys?q=101')).toHaveLength(1);
	});
});

it('hides lists and photos from visitors in members-only mode', async () => {
	const settings = testEnv as { PUBLIC_VIEWING: string };
	settings.PUBLIC_VIEWING = 'false';
	try {
		for (const path of ['/members', '/members/admin', '/photos/abc']) {
			expect((await new Client().send('GET', path)).status).toBe(401);
		}
		expect((await admin.send('GET', '/members')).status).toBe(200);
	} finally {
		settings.PUBLIC_VIEWING = 'true';
	}
});

it('infers a type only when the country or name states it', () => {
	expect(inferType('Lagavulin 16', 'Scotland')).toBe('Scotch');
	expect(inferType('Sazerac Rye', 'USA')).toBe('Rye');
	expect(inferType('Wild Turkey 101 Bourbon', 'United States')).toBe('Bourbon');
	expect(inferType('Rye Finished in Bourbon Barrels', 'USA')).toBeNull();
	expect(inferType('Eagle Rare 10 Years Old', 'USA')).toBeNull();
	expect(inferType('Bourbon Cask', null)).toBeNull();
});

it('normalizes search text', () => {
	expect(toSearchText("Michter's", 'W.L. Weller', 'Añejo-Cask')).toBe('michters wl weller anejo cask');
});
