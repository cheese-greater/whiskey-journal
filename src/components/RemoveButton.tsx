import { useRef } from 'react';

import type { Whiskey } from '../../shared/types';
import { request, useAction } from '../api';
import { fullName } from './Bottle';
import { ConfirmDialog } from './ConfirmDialog';
import { IconButton } from './IconButton';

interface RemoveButtonProps {
	disabled?: boolean;
	entryId: number;
	onRemoved: () => void;
	whiskey: Whiskey;
}

// Takes a bottle off the viewer's own list. The whiskey itself is never deleted.
export function RemoveButton({ disabled, entryId, onRemoved, whiskey }: RemoveButtonProps) {
	const { error, isBusy, run } = useAction();
	const dialog = useRef<HTMLDialogElement>(null);
	const remove = () =>
		run(async () => {
			await request('DELETE', `/entries/${entryId}`);
			onRemoved();
		});
	return (
		<>
			<IconButton
				disabled={disabled || isBusy}
				icon='trash'
				isDanger
				label='Remove from my list'
				onClick={() => dialog.current?.showModal()}
				subject={fullName(whiskey)}
			/>
			<ConfirmDialog
				action='Remove'
				dialog={dialog}
				onConfirm={remove}
				title={`Remove ${fullName(whiskey)} from your list?`}
			>
				Your rank, your note, and any photo you sent that is still waiting for review will be deleted. The
				bottle stays on the site.
			</ConfirmDialog>
			{error && <p role='alert'>{error}</p>}
		</>
	);
}
