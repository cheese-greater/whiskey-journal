import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';

import type { BottleView } from '../../shared/types';
import { request, useAction } from '../api';
import { type PhotoDraft, preparePhoto } from '../photo';
import { useSession } from '../session';
import { fullName } from './Bottle';
import { ADMIN_CHANGES_NOTE, DetailFields, Field, hasChanges, NoteField, readDetails, TypeField } from './Fields';
import { PhotoField } from './PhotoField';

interface BottleEditorProps {
	bottle: BottleView;
	onDone: () => void;
	onMerge?: () => void;
	onRemoved: () => void;
}

// Anyone can suggest changes to the details and photo. Rank and note only appear when the bottle is on your list.
export function BottleEditor({ bottle, onDone, onMerge, onRemoved }: BottleEditorProps) {
	const { user } = useSession();
	const { error, isBusy, run } = useAction();
	const [photo, setPhoto] = useState<PhotoDraft | null>(null);
	const { ownEntryIds, pendingEdit, pendingPhotoUrl, whiskey } = bottle;
	const ownListing = bottle.listings.find((listing) => listing.username === user?.username);
	// The bottle as this person last proposed it, so reopening the form does not lose an edit that is still waiting.
	const proposed = { ...whiskey, ...pendingEdit };
	const save = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		run(async () => {
			const details = readDetails(form);
			if (hasChanges(details, proposed)) await request('PATCH', `/whiskeys/${whiskey.id}`, details);
			if (ownListing) await request('PATCH', `/entries/${ownListing.entryId}`, { note: form.get('note') });
			if (photo) await request('PUT', `/whiskeys/${whiskey.id}/photo`, await preparePhoto(photo));
			const newRank = Number(form.get('rank'));
			if (ownListing && newRank !== ownListing.rank) {
				const entryIds = ownEntryIds.filter((id) => id !== ownListing.entryId);
				entryIds.splice(newRank - 1, 0, ownListing.entryId);
				await request('PUT', '/entries/order', { entryIds });
			}
			onDone();
		});
	};
	const withdrawPhoto = () =>
		run(async () => {
			await request('DELETE', `/whiskeys/${whiskey.id}/photo`);
			onDone();
		});
	const removeEntry = (entryId: number) => {
		if (
			!confirm(
				`Remove ${fullName(whiskey)} from your list? Your note will be deleted, along with any photo still waiting for review.`
			)
		)
			return;
		run(async () => {
			await request('DELETE', `/entries/${entryId}`);
			onRemoved();
		});
	};

	return (
		<form autoComplete='off' className='editor' data-form-type='other' onSubmit={save}>
			{ownListing ? (
				<div className='editor-top'>
					<Field
						defaultValue={ownListing.rank}
						label='Rank'
						max={ownEntryIds.length}
						min={1}
						name='rank'
						required
						type='number'
					/>
					<TypeField defaultValue={proposed.type} />
				</div>
			) : (
				<div className='type-only'>
					<TypeField defaultValue={proposed.type} />
				</div>
			)}
			<div className='editor-details'>
				<DetailFields whiskey={proposed} withType={false} />
			</div>
			<p className='hint'>
				{pendingEdit
					? 'This includes your changes that are waiting for an admin.'
					: user?.isAdmin
						? "Changes to the bottle's details show for everyone right away."
						: "Changes to the bottle's details show for everyone once an admin approves them."}{' '}
				{ADMIN_CHANGES_NOTE} If yours is a different batch, <Link to='/add'>add it as its own bottle</Link>{' '}
				instead.
			</p>
			{ownListing && <NoteField defaultValue={ownListing.note} />}
			<PhotoField
				currentUrl={whiskey.imageUrl}
				onChange={setPhoto}
				onRemovePending={withdrawPhoto}
				pendingUrl={pendingPhotoUrl}
				photo={photo}
			/>
			{error && <p role='alert'>{error}</p>}
			<div className='actions'>
				<button className='button' disabled={isBusy} type='submit'>
					{isBusy ? 'Saving...' : ownListing || user?.isAdmin ? 'Save changes' : 'Send for approval'}
				</button>
				<button className='quiet' disabled={isBusy} onClick={onDone} type='button'>
					Cancel
				</button>
				{onMerge && (
					<button className='quiet' disabled={isBusy} onClick={onMerge} type='button'>
						Merge into another bottle
					</button>
				)}
				{ownListing && (
					<button
						className='quiet danger push-right'
						disabled={isBusy}
						onClick={() => removeEntry(ownListing.entryId)}
						type='button'
					>
						Remove bottle
					</button>
				)}
			</div>
		</form>
	);
}
