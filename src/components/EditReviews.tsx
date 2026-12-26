import type { DetailChange, EditReview } from '../../shared/types';
import { request, useAction, useLoad } from '../api';
import { useSession } from '../session';

const FIELD_LABELS: Record<DetailChange['field'], string> = {
	abv: 'ABV',
	age: 'Age',
	batch: 'Batch',
	country: 'Country',
	distillery: 'Distillery',
	name: 'Name',
	region: 'Region',
	type: 'Type'
};

function formatValue(field: DetailChange['field'], value: DetailChange['to']): string {
	if (value === null || value === '') return 'blank';
	if (field === 'abv') return `${value}% (${Number((Number(value) * 2).toFixed(3))} proof)`;
	return field === 'age' ? `${value} years` : String(value);
}

export function EditReviews() {
	const { refresh } = useSession();
	const { data: reviews, error: loadError, reload } = useLoad<EditReview[]>('/admin/edits');
	const { error, isBusy, run } = useAction();
	const decide = (review: EditReview, approve: boolean) =>
		run(async () => {
			try {
				await request('PUT', `/admin/edits/${review.id}`, { approve });
			} finally {
				reload();
				await refresh();
			}
		});
	return (
		<>
			<h2>Bottle edits to review</h2>
			{(error || loadError) && <p role='alert'>{error || loadError}</p>}
			{reviews?.length === 0 && <p>Nothing waiting.</p>}
			{reviews?.map((review) => (
				<section aria-label={`${review.name}, from ${review.displayName}`} className='review' key={review.id}>
					<h3>{review.name}</h3>
					<p className='facts'>
						{review.distillery && `${review.distillery}. `}Sent by {review.displayName}
					</p>
					{review.changes.length ? (
						<dl className='changes'>
							{review.changes.map(({ field, from, to }) => (
								<div key={field}>
									<dt>{FIELD_LABELS[field]}</dt>
									<dd>
										<del>
											<span className='visually-hidden'>From </span>
											{formatValue(field, from)}
										</del>
										<ins>
											<span className='visually-hidden'>To </span>
											{formatValue(field, to)}
										</ins>
									</dd>
								</div>
							))}
						</dl>
					) : (
						<p className='changes'>The bottle already matches this edit.</p>
					)}
					<div className='actions'>
						{review.changes.length > 0 && (
							<button
								className='button'
								disabled={isBusy}
								onClick={() => decide(review, true)}
								type='button'
							>
								Approve
							</button>
						)}
						<button className='quiet' disabled={isBusy} onClick={() => decide(review, false)} type='button'>
							{review.changes.length ? 'Turn down' : 'Clear'}
						</button>
					</div>
				</section>
			))}
		</>
	);
}
