import type { PhotoReview } from '../../shared/types';
import { request, useAction, useLoad } from '../api';
import { useSession } from '../session';

export function PhotoReviews() {
	const { refresh } = useSession();
	const { data: reviews, error: loadError, reload } = useLoad<PhotoReview[]>('/admin/photos');
	const { error, isBusy, run } = useAction();
	const choose = (review: PhotoReview, chosenKey: string | null) =>
		run(async () => {
			const reviewedKeys = review.submissions.map((submission) => submission.key);
			await request('PUT', `/admin/photos/${review.whiskeyId}`, { chosenKey, reviewedKeys });
			reload();
			await refresh();
		});
	const discard = (review: PhotoReview) => {
		const message = review.currentUrl
			? `Keep the current photo of ${review.name} and delete the new ones?`
			: `Delete every photo of ${review.name}? It will have no picture until someone sends another.`;
		if (confirm(message)) choose(review, null);
	};

	return (
		<>
			<h2>Bottle photos to review</h2>
			{(error || loadError) && <p role='alert'>{error || loadError}</p>}
			{reviews?.length === 0 && <p>Nothing waiting.</p>}
			{!!reviews?.length && <p>Pick the clearest picture of each bottle. The others are deleted.</p>}
			{reviews?.map((review) => (
				<section aria-label={review.name} className='review' key={review.whiskeyId}>
					<h3>{review.name}</h3>
					<p className='facts'>{review.distillery}</p>
					<ul>
						{review.currentUrl && (
							<li>
								<img alt={`Current photo of ${review.name}`} src={review.currentUrl} />
								<span>Current photo</span>
								<button
									className='quiet'
									disabled={isBusy}
									onClick={() => discard(review)}
									type='button'
								>
									Keep this one
								</button>
							</li>
						)}
						{review.submissions.map((submission) => (
							<li key={submission.key}>
								<a href={submission.url} rel='noreferrer' target='_blank'>
									<img
										alt={`${review.name}, sent by ${submission.displayName}`}
										src={submission.url}
									/>
								</a>
								<span>From {submission.displayName}</span>
								<button
									className='quiet'
									disabled={isBusy}
									onClick={() => choose(review, submission.key)}
									type='button'
								>
									Use this one
								</button>
							</li>
						))}
					</ul>
					{!review.currentUrl && (
						<button
							className='quiet danger'
							disabled={isBusy}
							onClick={() => discard(review)}
							type='button'
						>
							Delete all
						</button>
					)}
				</section>
			))}
		</>
	);
}
