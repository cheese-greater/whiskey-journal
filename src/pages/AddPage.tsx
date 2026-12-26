import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';

import type { Whiskey } from '../../shared/types';
import { errorMessage, request, useAction, useLoad, useTitle } from '../api';
import { Bottle, describeWhiskey, WhiskeyName } from '../components/Bottle';
import { ADMIN_CHANGES_NOTE, DetailFields, Field, hasChanges, NoteField, readDetails } from '../components/Fields';
import { loadWhiskey, MatchList, useSimilarFinder } from '../components/Merge';
import { PhotoField } from '../components/PhotoField';
import { type PhotoDraft, preparePhoto } from '../photo';
import { useSession } from '../session';

// Catches most typos before they become a second copy of a bottle that is already here.
function DidYouMean({ name, onChoose }: { name: string; onChoose: (whiskey: Whiskey) => void }) {
	const { findSimilar } = useSimilarFinder();
	const { error, isBusy, run } = useAction();
	const matches = useMemo(() => findSimilar?.(name, 0.6, 3) ?? [], [findSimilar, name]);
	return (
		<div className='did-you-mean' role='status'>
			{matches.length > 0 && (
				<>
					<p>Did you mean one of these?</p>
					<MatchList
						action='Use this'
						isBusy={isBusy}
						matches={matches}
						onChoose={(id) => run(async () => onChoose(await loadWhiskey(id)))}
					/>
				</>
			)}
			{error && <p>{error}</p>}
		</div>
	);
}

interface AddFormProps {
	backLabel: string;
	initialName: string;
	onBack: () => void;
	onChoose?: (whiskey: Whiskey) => void;
	whiskey?: Whiskey;
}

function AddForm({ backLabel, initialName, onBack, onChoose, whiskey }: AddFormProps) {
	const { user } = useSession();
	const navigate = useNavigate();
	const { error, isBusy, run } = useAction();
	const [photo, setPhoto] = useState<PhotoDraft | null>(null);
	const [photoError, setPhotoError] = useState('');
	const [isNewBatch, setIsNewBatch] = useState(false);
	const [name, setName] = useState(initialName);
	const listPath = `/list/${user?.username}`;

	const save = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const details = readDetails(form);
		run(async () => {
			const isSameRelease =
				!!whiskey &&
				details.batch === (whiskey.batch ?? '') &&
				details.age === whiskey.age &&
				details.abv === whiskey.abv;
			if (isNewBatch && isSameRelease) {
				throw new Error('Change the batch, age, or ABV so people can tell the two apart.');
			}
			// Prepare the photo first so a problem with it is caught before the bottle is added.
			const preparedPhoto = photo && (await preparePhoto(photo));
			const entry = await request<{ whiskeyId: number }>('POST', '/entries', {
				note: form.get('note'),
				...(whiskey && !isNewBatch
					? { details: hasChanges(details, whiskey) ? details : undefined, whiskeyId: whiskey.id }
					: { details })
			});
			if (preparedPhoto) {
				try {
					await request('PUT', `/whiskeys/${entry.whiskeyId}/photo`, preparedPhoto);
				} catch (caught) {
					setPhotoError(errorMessage(caught));
					return;
				}
			}
			navigate(listPath);
		});
	};

	if (photoError) {
		return (
			<>
				<p role='alert'>The bottle is on your list, but the photo did not upload. {photoError}</p>
				<Link className='button' to={listPath}>
					Go to my list
				</Link>
			</>
		);
	}
	return (
		<form autoComplete='off' data-form-type='other' onSubmit={save}>
			{whiskey && (
				<div className='chosen'>
					<Bottle whiskey={whiskey} />
					<div>
						<h2>
							<WhiskeyName whiskey={whiskey} />
						</h2>
						<p className='facts'>{describeWhiskey(whiskey)}</p>
						<fieldset>
							<legend className='visually-hidden'>Is this your bottle?</legend>
							<label>
								<input
									checked={!isNewBatch}
									name='release'
									onChange={() => setIsNewBatch(false)}
									type='radio'
								/>
								This is my bottle
							</label>
							<label>
								<input
									checked={isNewBatch}
									name='release'
									onChange={() => setIsNewBatch(true)}
									type='radio'
								/>
								Mine is a different batch
							</label>
						</fieldset>
					</div>
				</div>
			)}
			{whiskey && (
				<p className='hint'>
					{isNewBatch
						? 'Set the batch, age, or ABV from your label. Yours is added as its own bottle.'
						: user?.isAdmin
							? 'Your changes show for everyone right away.'
							: 'Your changes show for everyone once an admin approves them.'}
				</p>
			)}
			{!user?.isAdmin && <p className='hint'>{ADMIN_CHANGES_NOTE}</p>}
			<DetailFields initialName={initialName} onNameChange={setName} whiskey={whiskey}>
				{!whiskey && onChoose && <DidYouMean name={name} onChoose={onChoose} />}
			</DetailFields>
			<PhotoField
				currentUrl={isNewBatch ? null : (whiskey?.imageUrl ?? null)}
				onChange={setPhoto}
				photo={photo}
			/>
			<NoteField />
			{error && <p role='alert'>{error}</p>}
			<div className='actions'>
				<button className='button' disabled={isBusy} type='submit'>
					{isBusy ? 'Adding...' : 'Add to my list'}
				</button>
				<button className='quiet' disabled={isBusy} onClick={onBack} type='button'>
					{backLabel}
				</button>
			</div>
		</form>
	);
}

// For a bottle picked from its own page.
function AddKnownBottle({ id }: { id: string }) {
	const { data: whiskey, error } = useLoad<Whiskey>(`/whiskeys/${encodeURIComponent(id)}`);
	const { key } = useLocation();
	const navigate = useNavigate();
	// The first page of a visit has nothing to go back to.
	const goBack = () => (key === 'default' ? navigate(`/bottle/${id}`) : navigate(-1));
	return (
		<main className='narrow'>
			<h1>Add to my list</h1>
			{error && (
				<>
					<p role='alert'>{error}</p>
					<Link to='/add'>Find a bottle</Link>
				</>
			)}
			{!whiskey && !error && <p>Loading bottle...</p>}
			{whiskey && <AddForm backLabel='Cancel' initialName='' onBack={goBack} whiskey={whiskey} />}
		</main>
	);
}

function FindBottle() {
	const [search, setSearch] = useState('');
	const [query, setQuery] = useState('');
	const [choice, setChoice] = useState<Whiskey | 'new' | null>(null);
	useEffect(() => {
		const timer = setTimeout(() => setQuery(search.trim()), 250);
		return () => clearTimeout(timer);
	}, [search]);
	const { data: results, error } = useLoad<Whiskey[]>(`/whiskeys?q=${encodeURIComponent(query)}`);

	if (choice) {
		return (
			<main className='narrow'>
				<h1>{choice === 'new' ? 'Add a new bottle' : 'Add to my list'}</h1>
				<AddForm
					backLabel='Back to search'
					initialName={search.trim()}
					key={choice === 'new' ? 'new' : choice.id}
					onBack={() => setChoice(null)}
					onChoose={setChoice}
					whiskey={choice === 'new' ? undefined : choice}
				/>
			</main>
		);
	}
	return (
		<main className='narrow'>
			<h1>Find a bottle</h1>
			<Field
				autoFocus
				label='Whiskey or distillery'
				onChange={(event) => setSearch(event.target.value)}
				type='search'
				value={search}
			/>
			{error && <p role='alert'>{error}</p>}
			<div aria-live='polite'>
				{query && results?.length === 0 && <p>No match for "{query}".</p>}
				{query && !!results?.length && (
					<ul className='results'>
						{results.map((whiskey) => (
							<li key={whiskey.id}>
								<button onClick={() => setChoice(whiskey)} type='button'>
									<Bottle whiskey={whiskey} />
									<span>
										<strong>
											<WhiskeyName whiskey={whiskey} />
										</strong>
										<span className='facts'>
											{[whiskey.distillery, describeWhiskey(whiskey)].filter(Boolean).join(', ')}
										</span>
									</span>
								</button>
							</li>
						))}
					</ul>
				)}
			</div>
			<p>
				Not listed?{' '}
				<button className='link' onClick={() => setChoice('new')} type='button'>
					Add it yourself
				</button>
			</p>
		</main>
	);
}

export function AddPage() {
	useTitle('Add a bottle');
	const [parameters] = useSearchParams();
	const bottleId = parameters.get('bottle');
	return bottleId ? <AddKnownBottle id={bottleId} key={bottleId} /> : <FindBottle />;
}
