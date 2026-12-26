import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import type { BottleView, Whiskey } from '../../shared/types';
import { request, useAction, useLoad, useTitle } from '../api';
import { BarrelHead, Bottle, fullName, WhiskeyName } from '../components/Bottle';
import { BottleEditor } from '../components/BottleEditor';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { MergeTool } from '../components/Merge';
import { RemoveButton } from '../components/RemoveButton';
import { useScrollMemory } from '../scrollMemory';
import { useSession } from '../session';

function Facts({ whiskey: { abv, age, country, region, type } }: { whiskey: Whiskey }) {
	const facts = {
		Type: type,
		Region: region,
		Country: country,
		Age: age && `${age} years`,
		Strength: abv && `${abv}% ABV (${Number((abv * 2).toFixed(2))} proof)`
	};
	return (
		<dl className='bottle-facts'>
			{Object.entries(facts).map(
				([label, value]) =>
					value && (
						<div key={label}>
							<dt>{label}</dt>
							<dd>{value}</dd>
						</div>
					)
			)}
		</dl>
	);
}

export function BottlePage() {
	const { id } = useParams();
	const { user } = useSession();
	const { state } = useLocation();
	const navigate = useNavigate();
	const { data: bottle, error, reload } = useLoad<BottleView>(`/bottles/${id}`);
	const [mode, setMode] = useState<'edit' | 'merge' | 'view'>('view');
	const { error: withdrawError, isBusy, run } = useAction();
	useScrollMemory(!!bottle);
	useTitle(bottle ? fullName(bottle.whiskey) : 'Bottle');
	if (error) {
		return (
			<main className='narrow'>
				<Breadcrumbs />
				<p role='alert'>{error}</p>
			</main>
		);
	}
	if (!bottle) return <main>Loading bottle...</main>;

	const { listings, pendingEdit, pendingPhotoUrl, whiskey } = bottle;
	const ownListing = listings.find((listing) => listing.username === user?.username);
	const finish = () => {
		setMode('view');
		reload();
	};
	const withdrawEdit = () =>
		run(async () => {
			await request('DELETE', `/whiskeys/${whiskey.id}/edit`);
			reload();
		});

	return (
		<main>
			<Breadcrumbs current={fullName(whiskey)} />
			<div className='bottle-page'>
				<Bottle whiskey={whiskey} />
				<div>
					<h1>
						<WhiskeyName whiskey={whiskey} />
					</h1>
					<p className='distillery'>{whiskey.distillery}</p>
					<Facts whiskey={whiskey} />
					{pendingEdit && (
						<p className='facts'>
							Your changes to this bottle are waiting for an admin.{' '}
							<button className='link' disabled={isBusy} onClick={withdrawEdit} type='button'>
								Withdraw them
							</button>
						</p>
					)}
					{pendingPhotoUrl && <p className='facts'>Your photo is waiting for an admin.</p>}
					{withdrawError && <p role='alert'>{withdrawError}</p>}
					{mode === 'view' && (
						<div className='actions'>
							{!ownListing && (
								<Link className='button' to={`/add?bottle=${whiskey.id}`}>
									Add to list
								</Link>
							)}
							<button className='quiet' onClick={() => setMode('edit')} type='button'>
								{ownListing ? 'Edit' : user?.isAdmin ? 'Edit details' : 'Suggest an edit'}
							</button>
						</div>
					)}
				</div>
			</div>
			{mode === 'edit' && (
				<BottleEditor
					bottle={bottle}
					onDone={finish}
					onMerge={user?.isAdmin ? () => setMode('merge') : undefined}
				/>
			)}
			{mode === 'merge' && (
				<div className='editor'>
					<MergeTool
						onCancel={() => setMode('edit')}
						onMerged={(target) => {
							setMode('view');
							navigate(`/bottle/${target.id}`, { replace: true, state });
						}}
						source={whiskey}
					/>
				</div>
			)}
			<section className='listings'>
				<h2>Who ranks it</h2>
				{!listings.length && <p>This bottle is not on anyone's list right now.</p>}
				<ul>
					{listings.map((listing) => (
						<li key={listing.entryId}>
							<BarrelHead rank={listing.rank} />
							<div>
								<h3>
									<Link to={`/list/${listing.username}`}>
										{listing.username === user?.username ? 'You' : listing.displayName}
									</Link>
								</h3>
								{listing.note && <p className='note'>{listing.note}</p>}
							</div>
							{/* The edit form has its own. */}
							{mode === 'view' && listing === ownListing && (
								<RemoveButton entryId={listing.entryId} onRemoved={finish} whiskey={whiskey} />
							)}
						</li>
					))}
				</ul>
			</section>
		</main>
	);
}
