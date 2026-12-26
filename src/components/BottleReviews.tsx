import { useState } from 'react';
import { Link } from 'react-router';

import type { BottleReview, Whiskey } from '../../shared/types';
import { request, useAction, useLoad } from '../api';
import { useSession } from '../session';
import { Bottle, describeWhiskey, WhiskeyName } from './Bottle';
import { loadWhiskey, MatchList, MergeConfirm, MergeTool, useSimilarFinder } from './Merge';

interface BottleReviewCardProps {
	findSimilar: ReturnType<typeof useSimilarFinder>['findSimilar'];
	onDone: () => void;
	review: BottleReview;
}

function BottleReviewCard({ findSimilar, onDone, review }: BottleReviewCardProps) {
	const { addedBy, addedByUsername, whiskey } = review;
	const { error, isBusy, run } = useAction();
	const [target, setTarget] = useState<Whiskey | null>(null);
	const [isSearching, setIsSearching] = useState(false);
	const matches = findSimilar?.(whiskey.name, 0.5, 3, whiskey.id) ?? [];
	const accept = () =>
		run(async () => {
			await request('PUT', `/admin/bottles/${whiskey.id}`, {});
			onDone();
		});
	return (
		<section aria-label={whiskey.name} className='review'>
			{target ? (
				<MergeConfirm onCancel={() => setTarget(null)} onMerged={onDone} source={whiskey} target={target} />
			) : isSearching ? (
				<MergeTool onCancel={() => setIsSearching(false)} onMerged={onDone} source={whiskey} />
			) : (
				<>
					<div className='chosen'>
						<Bottle whiskey={whiskey} />
						<div>
							<h3>
								<WhiskeyName whiskey={whiskey} />
							</h3>
							<p>{whiskey.distillery}</p>
							<p className='facts'>{describeWhiskey(whiskey)}</p>
							<p className='facts'>
								Added by{' '}
								{addedByUsername ? (
									<Link to={`/list/${addedByUsername}?find=${encodeURIComponent(whiskey.name)}`}>
										{addedBy}
									</Link>
								) : (
									'a former member'
								)}
							</p>
						</div>
					</div>
					{matches.length > 0 ? (
						<>
							<p>Is it one of these?</p>
							<MatchList
								action='Compare'
								isBusy={isBusy}
								matches={matches}
								onChoose={(id) => run(async () => setTarget(await loadWhiskey(id)))}
							/>
						</>
					) : (
						<p className='hint'>Nothing similar in the database.</p>
					)}
					{error && <p role='alert'>{error}</p>}
					<div className='actions'>
						<button className='button' disabled={isBusy} onClick={accept} type='button'>
							Looks good
						</button>
						<button
							className='quiet'
							disabled={isBusy}
							onClick={() => setIsSearching(true)}
							title='Merge into another bottle'
							type='button'
						>
							Merge
						</button>
					</div>
				</>
			)}
		</section>
	);
}

export function BottleReviews() {
	const { refresh } = useSession();
	const { data: reviews, error, reload } = useLoad<BottleReview[]>('/admin/bottles');
	const { findSimilar, reload: reloadIndex } = useSimilarFinder();
	const finish = () => {
		reload();
		reloadIndex();
		refresh();
	};
	return (
		<>
			<h2>New bottles to review</h2>
			{error && <p role='alert'>{error}</p>}
			{reviews?.length === 0 && <p>Nothing waiting.</p>}
			{reviews?.map((review) => (
				<BottleReviewCard findSimilar={findSimilar} key={review.whiskey.id} onDone={finish} review={review} />
			))}
		</>
	);
}
