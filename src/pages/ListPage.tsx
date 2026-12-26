import { type FormEvent, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

import { type Entry, type MemberShelf, type Whiskey, WHISKEY_TYPES } from '../../shared/types';
import { request, useAction, useLoad, useTitle } from '../api';
import { BarrelHead, Bottle, describeWhiskey, fullName, WhiskeyName } from '../components/Bottle';
import {
	ADMIN_CHANGES_NOTE,
	DetailFields,
	Field,
	hasChanges,
	NoteField,
	Picker,
	readDetails,
	TypeField
} from '../components/Fields';
import { MergeTool } from '../components/Merge';
import { PhotoField } from '../components/PhotoField';
import { arrangeEntries, SORTS } from '../listView';
import { type PhotoDraft, preparePhoto } from '../photo';
import { useSession } from '../session';

// The bottle as this person last proposed it, so reopening the form does not lose an edit that is still waiting.
function withPendingEdit(entry: Entry): Whiskey {
	return { ...entry.whiskey, ...entry.pendingEdit };
}

async function saveDetails(entry: Entry, form: FormData) {
	const details = readDetails(form);
	if (!hasChanges(details, withPendingEdit(entry))) return;
	await request('PATCH', `/whiskeys/${entry.whiskey.id}`, details);
}

async function savePhoto(entry: Entry, photo: PhotoDraft | null) {
	if (photo) await request('PUT', `/whiskeys/${entry.whiskey.id}/photo`, await preparePhoto(photo));
}

async function removePhoto(entry: Entry) {
	await request('DELETE', `/whiskeys/${entry.whiskey.id}/photo`);
}

function ApprovalHint({ entry }: { entry: Entry }) {
	const { user } = useSession();
	return (
		<p className='hint'>
			{entry.pendingEdit
				? 'This includes your changes that are waiting for an admin.'
				: user?.isAdmin
					? "Changes to the bottle's details show for everyone right away."
					: "Changes to the bottle's details show for everyone once an admin approves them."}{' '}
			{ADMIN_CHANGES_NOTE} If yours is a different batch, <Link to='/add'>add it as its own bottle</Link> instead.
		</p>
	);
}

// For fixing a bottle on someone else's list, where rank and note are not yours to change.
function DetailsEditor({ entry, onDone, onMerge }: { entry: Entry; onDone: () => void; onMerge?: () => void }) {
	const { user } = useSession();
	const { error, isBusy, run } = useAction();
	const [photo, setPhoto] = useState<PhotoDraft | null>(null);
	const proposed = withPendingEdit(entry);
	const save = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		run(async () => {
			await saveDetails(entry, form);
			await savePhoto(entry, photo);
			onDone();
		});
	};
	const withdrawPhoto = () =>
		run(async () => {
			await removePhoto(entry);
			onDone();
		});
	return (
		<form autoComplete='off' className='editor' data-form-type='other' onSubmit={save}>
			<div className='editor-details'>
				<div className='type-only'>
					<TypeField defaultValue={proposed.type} />
				</div>
				<DetailFields whiskey={proposed} withType={false} />
			</div>
			<ApprovalHint entry={entry} />
			<PhotoField
				currentUrl={entry.whiskey.imageUrl}
				onChange={setPhoto}
				onRemovePending={withdrawPhoto}
				pendingUrl={entry.pendingPhotoUrl}
				photo={photo}
			/>
			{error && <p role='alert'>{error}</p>}
			<div className='actions'>
				<button className='button' disabled={isBusy} type='submit'>
					{isBusy ? 'Saving...' : user?.isAdmin ? 'Save changes' : 'Send for approval'}
				</button>
				<button className='quiet' disabled={isBusy} onClick={onDone} type='button'>
					Cancel
				</button>
				{onMerge && (
					<button className='quiet' disabled={isBusy} onClick={onMerge} type='button'>
						Merge into another bottle
					</button>
				)}
			</div>
		</form>
	);
}

interface EditorProps {
	entry: Entry;
	entryIds: number[];
	onDone: () => void;
	onMerge?: () => void;
	rank: number;
}

function EntryEditor({ entry, entryIds, onDone, onMerge, rank }: EditorProps) {
	const { error, isBusy, run } = useAction();
	const [photo, setPhoto] = useState<PhotoDraft | null>(null);
	const { whiskey } = entry;
	const proposed = withPendingEdit(entry);
	const save = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		run(async () => {
			await saveDetails(entry, form);
			await request('PATCH', `/entries/${entry.id}`, { note: form.get('note') });
			await savePhoto(entry, photo);
			const newRank = Number(form.get('rank'));
			if (newRank !== rank) {
				const reordered = entryIds.filter((id) => id !== entry.id);
				reordered.splice(newRank - 1, 0, entry.id);
				await request('PUT', '/entries/order', { entryIds: reordered });
			}
			onDone();
		});
	};
	const withdrawPhoto = () =>
		run(async () => {
			await removePhoto(entry);
			onDone();
		});
	const removeEntry = () => {
		if (
			!confirm(
				`Remove ${fullName(whiskey)} from your list? Your note will be deleted, along with any photo still waiting for review.`
			)
		)
			return;
		run(async () => {
			await request('DELETE', `/entries/${entry.id}`);
			onDone();
		});
	};

	return (
		<form autoComplete='off' className='editor' data-form-type='other' onSubmit={save}>
			<div className='editor-top'>
				<Field
					defaultValue={rank}
					label='Rank'
					max={entryIds.length}
					min={1}
					name='rank'
					required
					type='number'
				/>
				<TypeField defaultValue={proposed.type} />
			</div>
			<div className='editor-details'>
				<DetailFields whiskey={proposed} withType={false} />
			</div>
			<ApprovalHint entry={entry} />
			<NoteField defaultValue={entry.note} />
			<PhotoField
				currentUrl={whiskey.imageUrl}
				onChange={setPhoto}
				onRemovePending={withdrawPhoto}
				pendingUrl={entry.pendingPhotoUrl}
				photo={photo}
			/>
			{error && <p role='alert'>{error}</p>}
			<div className='actions'>
				<button className='button' disabled={isBusy} type='submit'>
					{isBusy ? 'Saving...' : 'Save changes'}
				</button>
				<button className='quiet' disabled={isBusy} onClick={onDone} type='button'>
					Cancel
				</button>
				{onMerge && (
					<button className='quiet' disabled={isBusy} onClick={onMerge} type='button'>
						Merge into another bottle
					</button>
				)}
				<button className='quiet danger push-right' disabled={isBusy} onClick={removeEntry} type='button'>
					Remove bottle
				</button>
			</div>
		</form>
	);
}

export function ListPage() {
	const { username = '' } = useParams();
	const { user } = useSession();
	const { data: member, error, reload } = useLoad<MemberShelf>(`/members/${encodeURIComponent(username)}`);
	const [editingId, setEditingId] = useState<number | null>(null);
	const [isMerging, setIsMerging] = useState(false);
	const listAction = useAction();
	// Kept in the address so a filtered view survives a reload and can be shared.
	const [filters, setFilters] = useSearchParams();
	useTitle(member ? `${member.displayName}'s list` : 'List');
	if (error) {
		return (
			<main className='narrow'>
				<p role='alert'>{error}</p>
				<Link to='/'>See everyone's shelves</Link>
			</main>
		);
	}
	if (!member) return <main>Loading list...</main>;

	const isOwn = member.username === user?.username;
	const entryIds = member.entries.map((entry) => entry.id);
	const move = (index: number, offset: number) => {
		const reordered = [...entryIds];
		[reordered[index], reordered[index + offset]] = [reordered[index + offset], reordered[index]];
		listAction.run(async () => {
			await request('PUT', '/entries/order', { entryIds: reordered });
			reload();
		});
	};
	const withdraw = (entry: Entry) =>
		listAction.run(async () => {
			await request('DELETE', `/whiskeys/${entry.whiskey.id}/edit`);
			reload();
		});
	const typesHere = WHISKEY_TYPES.filter((type) => member.entries.some((entry) => entry.whiskey.type === type));
	const search = filters.get('find') ?? '';
	const type = typesHere.find((candidate) => candidate === filters.get('type')) ?? '';
	const sort = SORTS[filters.get('sort') ?? ''] ? filters.get('sort')! : 'rank';
	const shown = arrangeEntries(member.entries, search, type, sort);
	const isRankView = !search.trim() && !type && sort === 'rank';
	const setFilter = (key: string, value: string) =>
		setFilters(
			(current) => {
				if (value) current.set(key, value);
				else current.delete(key);
				return current;
			},
			{ replace: true }
		);
	const startEditing = (id: number) => {
		setIsMerging(false);
		setEditingId(id);
	};
	const startMerge = user?.isAdmin ? () => setIsMerging(true) : undefined;
	const finishEditing = () => {
		setIsMerging(false);
		setEditingId(null);
		reload();
	};

	return (
		<main>
			<div className='page-heading'>
				<h1>{isOwn ? 'My list' : member.displayName}</h1>
				{isOwn && (
					<Link className='button' to='/add'>
						Add a bottle
					</Link>
				)}
			</div>
			{listAction.error && <p role='alert'>{listAction.error}</p>}
			{!member.entries.length && (
				<p>
					{isOwn
						? 'Your shelf is empty. Add the bottle you reach for first.'
						: 'No bottles on this shelf yet.'}
				</p>
			)}
			{member.entries.length > 1 && (
				<div className='list-tools'>
					<Field
						label='Find'
						onChange={(event) => setFilter('find', event.target.value)}
						placeholder='Name, distillery, region, or note'
						type='search'
						value={search}
					/>
					<Picker
						label='Type'
						onChange={(value) => setFilter('type', value)}
						options={[
							{ label: 'All types', value: '' },
							...typesHere.map((value) => ({ label: value, value }))
						]}
						value={type}
					/>
					<Picker
						label='Sort by'
						onChange={(value) => setFilter('sort', value === 'rank' ? '' : value)}
						options={Object.entries(SORTS).map(([value, { label }]) => ({ label, value }))}
						value={sort}
					/>
				</div>
			)}
			<p className='list-status' role='status'>
				{!isRankView && `Showing ${shown.length} of ${member.entries.length}. `}
				{!isRankView && (
					<button className='link' onClick={() => setFilters({}, { replace: true })} type='button'>
						Show the full ranking
					</button>
				)}
			</p>
			<ol className='ranking'>
				{shown.map(({ entry, rank }) => (
					<li className={isRankView && rank === 1 ? 'top-pick' : undefined} key={entry.id}>
						<Bottle whiskey={entry.whiskey} />
						<div className='ranking-text'>
							<div className='ranking-title'>
								<BarrelHead rank={rank} />
								<div>
									<h2>
										<WhiskeyName whiskey={entry.whiskey} />
									</h2>
									<p className='distillery'>{entry.whiskey.distillery}</p>
								</div>
							</div>
							<p className='facts'>{describeWhiskey(entry.whiskey)}</p>
							{editingId !== entry.id && (
								<>
									{entry.note && <p className='note'>{entry.note}</p>}
									{entry.pendingEdit && (
										<p className='facts pending-edit'>
											Your changes to this bottle are waiting for an admin.{' '}
											<button
												className='link'
												disabled={listAction.isBusy}
												onClick={() => withdraw(entry)}
												type='button'
											>
												Withdraw them
											</button>
										</p>
									)}
									{!isOwn && user && (
										<div className='actions'>
											<button
												className='quiet'
												onClick={() => startEditing(entry.id)}
												type='button'
											>
												{user.isAdmin ? 'Edit details' : 'Suggest an edit'}
												<span className='visually-hidden'> for {fullName(entry.whiskey)}</span>
											</button>
										</div>
									)}
									{isOwn && (
										<div className='actions'>
											<button
												className='quiet'
												onClick={() => startEditing(entry.id)}
												type='button'
											>
												Edit<span className='visually-hidden'> {fullName(entry.whiskey)}</span>
											</button>
											{isRankView && (
												<>
													<button
														className='quiet'
														disabled={rank === 1 || listAction.isBusy}
														onClick={() => move(rank - 1, -1)}
														type='button'
													>
														Move up
														<span className='visually-hidden'>
															{' '}
															{fullName(entry.whiskey)}
														</span>
													</button>
													<button
														className='quiet'
														disabled={rank === entryIds.length || listAction.isBusy}
														onClick={() => move(rank - 1, 1)}
														type='button'
													>
														Move down
														<span className='visually-hidden'>
															{' '}
															{fullName(entry.whiskey)}
														</span>
													</button>
												</>
											)}
										</div>
									)}
								</>
							)}
						</div>
						{editingId === entry.id &&
							(isMerging ? (
								<div className='editor'>
									<MergeTool
										onCancel={() => setIsMerging(false)}
										onMerged={finishEditing}
										source={entry.whiskey}
									/>
								</div>
							) : isOwn ? (
								<EntryEditor
									entry={entry}
									entryIds={entryIds}
									onDone={finishEditing}
									onMerge={startMerge}
									rank={rank}
								/>
							) : (
								<DetailsEditor entry={entry} onDone={finishEditing} onMerge={startMerge} />
							))}
					</li>
				))}
			</ol>
		</main>
	);
}
