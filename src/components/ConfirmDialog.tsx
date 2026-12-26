import { type ReactNode, type RefObject, useId } from 'react';

interface ConfirmDialogProps {
	action: string;
	children: ReactNode;
	// Open it with showModal().
	dialog: RefObject<HTMLDialogElement | null>;
	onConfirm: () => void;
	title: string;
}

// Asks before something that cannot be undone. A sheet on phones, like the list filters, and a card on wide screens.
export function ConfirmDialog({ action, children, dialog, onConfirm, title }: ConfirmDialogProps) {
	const titleId = useId();
	const close = () => dialog.current?.close();
	return (
		<dialog
			aria-labelledby={titleId}
			className='confirm'
			// The contents cover the whole dialog, so a click on the dialog itself landed outside it.
			onClick={(event) => event.target === event.currentTarget && close()}
			ref={dialog}
		>
			<div className='confirm-contents'>
				<h2 id={titleId}>{title}</h2>
				<p>{children}</p>
				<div className='confirm-actions'>
					<button className='quiet' onClick={close} type='button'>
						Cancel
					</button>
					<button
						className='button danger'
						onClick={() => {
							close();
							onConfirm();
						}}
						type='button'
					>
						{action}
					</button>
				</div>
			</div>
		</dialog>
	);
}
