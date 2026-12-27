import { useRef, useState } from 'react';

import type { PhotoReview } from '../../shared/types';
import { request, useAction, useLoad } from '../api';
import { useSession } from '../session';
import { ConfirmDialog } from './ConfirmDialog';

interface PhotoChoice {
	review: PhotoReview;
	// The new photo to use, or null to delete every new one.
	submission: PhotoReview['submissions'][number] | null;
}

function describeChoice({ review, submission }: PhotoChoice) {
	if (submission) {
		const deleted = [
			review.currentUrl && 'the current photo',
			review.submissions.length > 1 && 'the other new photos'
		].filter(Boolean);
		return {
			action: 'Use this photo',
			title: `Use the photo of ${review.name} from ${submission.displayName}?`,
			warning: `This will delete ${deleted.join(' and ')}.`
		};
	}
	if (review.currentUrl) {
		return {
			action: 'Delete new photos',
			title: `Keep the current photo of ${review.name}?`,
			warning: 'The new photos will be deleted.'
		};
	}
	return {
		action: 'Delete all',
		title: `Delete every photo of ${review.name}?`,
		warning: 'It will have no picture until someone sends another.'
	};
}

export function PhotoReviews() {
	const { refresh } = useSession();
	const { data: reviews, error: loadError, reload } = useLoad<PhotoReview[]>('/admin/photos');
	const { error, isBusy, run } = useAction();
	const dialog = useRef<HTMLDialogElement>(null);
	const [choice, setChoice] = useState<PhotoChoice | null>(null);
	const save = ({ review, submission }: PhotoChoice) =>
		run(async () => {
			const reviewedKeys = review.submissions.map((submission) => submission.key);
			await request('PUT', `/admin/photos/${review.whiskeyId}`, {
				chosenKey: submission?.key ?? null,
				reviewedKeys
			});
			reload();
			await refresh();
		});
	const choose = (nextChoice: PhotoChoice) => {
		const { review, submission } = nextChoice;
		// Using a bottle's only photo deletes nothing, so there is nothing to ask.
		if (submission && !review.currentUrl && review.submissions.length === 1) {
			save(nextChoice);
			return;
		}
		setChoice(nextChoice);
		dialog.current?.showModal();
	};
	const description = choice && describeChoice(choice);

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
									onClick={() => choose({ review, submission: null })}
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
									onClick={() => choose({ review, submission })}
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
							onClick={() => choose({ review, submission: null })}
							type='button'
						>
							Delete all
						</button>
					)}
				</section>
			))}
			<ConfirmDialog
				action={description?.action ?? ''}
				dialog={dialog}
				onConfirm={() => choice && save(choice)}
				title={description?.title ?? ''}
			>
				{description?.warning}
			</ConfirmDialog>
		</>
	);
}
