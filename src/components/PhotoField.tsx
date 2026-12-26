import { type ChangeEvent, type Dispatch, type SetStateAction, useId } from 'react';

import { useAction } from '../api';
import { NO_AUTOFILL } from '../autofill';
import { openPhoto, openSavedPhoto, type PhotoDraft } from '../photo';
import { useSession } from '../session';
import { isMemberPhoto } from './Bottle';
import { PhotoFramer } from './PhotoFramer';

interface PhotoFieldProps {
	currentUrl: string | null;
	onChange: Dispatch<SetStateAction<PhotoDraft | null>>;
	onRemovePending?: () => void;
	pendingUrl?: string | null;
	photo: PhotoDraft | null;
}

export function PhotoField({ currentUrl, onChange, onRemovePending, pendingUrl = null, photo }: PhotoFieldProps) {
	const id = useId();
	const { user } = useSession();
	const { error, isBusy, run } = useAction();
	const adjustableUrl = pendingUrl ?? (isMemberPhoto(currentUrl) ? currentUrl : null);
	const choose = (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		// Cleared so that choosing the same file again still counts as a change.
		event.target.value = '';
		if (file) run(async () => onChange(await openPhoto(file)));
	};
	const status = isBusy
		? 'Opening the photo...'
		: photo
			? user?.isAdmin
				? 'This replaces the photo for everyone when you save.'
				: 'This will be sent with the rest of the form.'
			: pendingUrl
				? 'You sent this one. An admin will pick which photo the bottle keeps.'
				: `Optional. Just the bottle, upright, label facing you.${user?.isAdmin ? '' : ' An admin picks the best.'}`;
	return (
		<div className='photo-field'>
			{photo && <PhotoFramer onChange={onChange} photo={photo} />}
			<div className='photo-line'>
				{!photo && pendingUrl && <img alt='The bottle photo you sent' src={pendingUrl} />}
				<label className='quiet'>
					{photo || pendingUrl
						? 'Change bottle photo'
						: currentUrl
							? 'Suggest a better bottle photo'
							: 'Add a bottle photo'}
					<input
						{...NO_AUTOFILL}
						accept='image/*'
						aria-describedby={`${id}-status`}
						className='visually-hidden'
						disabled={isBusy}
						onChange={choose}
						type='file'
					/>
				</label>
				{!photo && adjustableUrl && (
					<button
						className='quiet'
						disabled={isBusy}
						onClick={() => run(async () => onChange(await openSavedPhoto(adjustableUrl)))}
						type='button'
					>
						Adjust photo
					</button>
				)}
				{!photo && pendingUrl && onRemovePending && (
					<button className='quiet' disabled={isBusy} onClick={onRemovePending} type='button'>
						Remove my photo
					</button>
				)}
				{photo && (
					<button className='quiet' onClick={() => onChange(null)} type='button'>
						{pendingUrl || currentUrl ? 'Leave the photo as it was' : 'Remove photo'}
					</button>
				)}
				<small className='hint' id={`${id}-status`} role='status'>
					{status}
				</small>
			</div>
			{error && <p role='alert'>{error}</p>}
		</div>
	);
}
